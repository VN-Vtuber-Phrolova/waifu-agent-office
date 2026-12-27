//! Read-only snapshot of active agents. Port of `scripts/live-office.mjs`; keep both in step.

use serde_json::Value;
use sha2::{Digest, Sha256};
use std::collections::HashSet;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{mpsc, Mutex, PoisonError};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

const ORCA_TIMEOUT: Duration = Duration::from_secs(5);
const ORCA_MAX_OUTPUT: u64 = 8 * 1024 * 1024;
const ORCA_REUSE: Duration = Duration::from_secs(15);
const HOOK_MAX_SIZE: u64 = 1024 * 1024;
const HOOK_MAX_AGE: Duration = Duration::from_secs(300);

type Cached = Option<(Value, Instant)>;

struct Hook {
    name: String,
    data: Value,
}

#[derive(Debug, PartialEq)]
struct Agent {
    session: String,
    vendor: String,
    chat: bool,
}

#[derive(Debug, PartialEq)]
struct Snapshot {
    mode: &'static str,
    agents: Vec<Agent>,
}

impl Snapshot {
    /// Vendors hold only `[a-z0-9-]` and sessions add hex, so nothing needs escaping.
    fn to_json(&self) -> String {
        let agents: Vec<String> = self
            .agents
            .iter()
            .map(|Agent { session, vendor, chat }| {
                format!(
                    r#"{{"agentId":"{session}~dev","session":"{session}","vendor":"{vendor}","label":"{vendor}","status":"working","chat":{chat}}}"#
                )
            })
            .collect();
        format!(r#"{{"mode":"{}","agents":[{}]}}"#, self.mode, agents.join(","))
    }
}

/// JavaScript truthiness: the script relies on `||` for defaults.
pub(crate) fn truthy(value: &Value) -> bool {
    match value {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::Number(n) => n.as_f64() != Some(0.0),
        Value::String(s) => !s.is_empty(),
        Value::Array(_) | Value::Object(_) => true,
    }
}

pub(crate) fn text(value: &Value) -> String {
    match value {
        Value::String(s) => s.clone(),
        other => other.to_string(),
    }
}

fn vendor_of(value: &Value) -> String {
    let raw = if truthy(value) { text(value).to_lowercase() } else { String::new() };
    let vendor: String = raw
        .strip_suffix("-cli")
        .unwrap_or(&raw)
        .chars()
        .filter(|c| matches!(c, 'a'..='z' | '0'..='9' | '-'))
        .take(24)
        .collect();
    if vendor.is_empty() { "agent".into() } else { vendor }
}

pub(crate) fn busy(status: &Value) -> bool {
    matches!(status.as_str(), Some("working" | "planning" | "running" | "testing"))
}

pub(crate) fn items(value: &Value) -> &[Value] {
    value.as_array().map_or(&[], Vec::as_slice)
}

/// The only name a session has outside this process: a hash, so the UI never holds an Orca ID.
fn hashed(vendor: &str, key: &str) -> String {
    let digest = Sha256::digest(key.as_bytes());
    let hex: String = digest.iter().take(8).map(|byte| format!("{byte:02x}")).collect();
    format!("{vendor}-{hex}")
}

/// A missing host indexes to Null, as JSON.stringify writes undefined.
fn row_key(row: &Value, id: &Value) -> String {
    Value::from(vec![row["hostId"].clone(), id.clone()]).to_string()
}

/// The same name for one row of `orca agent list`, for chat. Only rows with a session ID can chat.
pub(crate) fn chat_session(row: &Value) -> Option<String> {
    let id = &row["orcaSessionId"];
    truthy(id).then(|| hashed(&vendor_of(&row["agent"]), &row_key(row, id)))
}

fn is_complete(result: &Value) -> bool {
    result["agents"].is_array() && !truthy(&result["truncated"])
}

fn snapshot(result: &Value, hooks: &[Hook], now_ms: f64) -> Snapshot {
    let complete = is_complete(result);
    let mut vendors = HashSet::new();
    let mut seen = HashSet::new();
    let mut agents = Vec::new();
    let mut add = |vendor: &str, key: String, chat: bool| {
        let session = hashed(vendor, &key);
        if seen.insert(session.clone()) {
            agents.push(Agent { session, vendor: vendor.to_owned(), chat });
        }
    };

    for a in if complete { items(&result["agents"]) } else { &[] } {
        let Some(id) = [&a["orcaSessionId"], &a["paneKey"]].into_iter().find(|id| truthy(id)) else {
            continue;
        };
        let vendor = vendor_of(&a["agent"]);
        if busy(&a["state"]) {
            add(&vendor, row_key(a, id), truthy(&a["orcaSessionId"]));
        }
        vendors.insert(vendor);
    }

    for Hook { name, data } in hooks {
        let seq = &data["_seq"];
        let Some(seq) = seq.as_f64().or_else(|| seq.as_str()?.trim().parse().ok()) else { continue };
        if !(-5_000.0..300_000.0).contains(&(now_ms - seq)) || !data["agents"].is_array() {
            continue;
        }
        let vendor = vendor_of(&data["source"]);
        let session_id = &data["sessionId"];
        let key = if truthy(session_id) { text(session_id) } else { name.clone() };
        if !vendors.contains(&vendor) && items(&data["agents"]).iter().any(|a| busy(&a["status"])) {
            add(&vendor, format!("hook:{key}"), false);
        }
        for h in items(&data["helpers"]) {
            let id = h["id"].as_str().unwrap_or("");
            if !id.is_empty() && (!truthy(&h["status"]) || busy(&h["status"])) {
                add(&vendor, format!("helper:{key}:{id}"), false);
            }
        }
    }
    Snapshot { mode: if complete { "Orca + hooks" } else { "Hooks only" }, agents }
}

/// Matches `office-status(-[\w.-]+)?.json`.
fn is_hook_file(name: &str) -> bool {
    let Some(middle) = name.strip_prefix("office-status").and_then(|n| n.strip_suffix(".json")) else {
        return false;
    };
    middle.is_empty()
        || middle.strip_prefix('-').is_some_and(|id| {
            !id.is_empty() && id.chars().all(|c| c.is_ascii_alphanumeric() || "_.-".contains(c))
        })
}

fn read_hook(path: &Path) -> Option<Value> {
    // symlink_metadata does not follow links, so a link is never a regular file here.
    let info = std::fs::symlink_metadata(path).ok()?;
    let stale = info.modified().ok()?.elapsed().is_ok_and(|age| age > HOOK_MAX_AGE);
    if !info.is_file() || info.len() > HOOK_MAX_SIZE || stale {
        return None;
    }
    let mut bytes = Vec::new();
    std::fs::File::open(path).ok()?.take(HOOK_MAX_SIZE + 1).read_to_end(&mut bytes).ok()?;
    if bytes.len() as u64 > HOOK_MAX_SIZE {
        return None;
    }
    serde_json::from_str(&String::from_utf8_lossy(&bytes)).ok()
}

/// Unreadable files are skipped: a writer may be replacing one. The next poll retries.
fn read_hooks(dir: &Path) -> Vec<Hook> {
    let Ok(entries) = std::fs::read_dir(dir) else { return Vec::new() };
    entries
        .flatten()
        .filter_map(|entry| {
            let name = entry.file_name().into_string().ok().filter(|name| is_hook_file(name))?;
            let data = read_hook(&entry.path())?;
            Some(Hook { name, data })
        })
        .collect()
}

/// What became of a command.
pub(crate) enum Outcome {
    NotStarted,
    /// It passed the time or output limit, so nobody knows what it did.
    Unclear,
    Exited { success: bool, stdout: Vec<u8> },
}

/// Returns stdout of a command that exits successfully in time, within the output cap.
fn run(command: Command, timeout: Duration, max_output: u64) -> Option<Vec<u8>> {
    match launch(command, timeout, max_output) {
        Outcome::Exited { success: true, stdout } => Some(stdout),
        _ => None,
    }
}

fn launch(mut command: Command, timeout: Duration, max_output: u64) -> Outcome {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x0800_0000); // CREATE_NO_WINDOW
    }
    let deadline = Instant::now() + timeout;
    let spawned = command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null()).spawn();
    let Ok(mut child) = spawned else { return Outcome::NotStarted };
    match collect(&mut child, deadline, max_output) {
        Some((success, stdout)) => Outcome::Exited { success, stdout },
        None => {
            let _ = child.kill();
            let _ = child.wait();
            Outcome::Unclear
        }
    }
}

fn collect(child: &mut Child, deadline: Instant, max_output: u64) -> Option<(bool, Vec<u8>)> {
    let stdout = child.stdout.take()?;
    let (sender, receiver) = mpsc::channel();
    // Not joined: a grandchild could hold the pipe open after the child is killed.
    std::thread::Builder::new()
        .spawn(move || {
            let mut bytes = Vec::new();
            let read = stdout.take(max_output + 1).read_to_end(&mut bytes);
            let _ = sender.send(read.ok().map(|_| bytes));
        })
        .ok()?;
    let bytes = receiver.recv_timeout(deadline.saturating_duration_since(Instant::now())).ok()??;
    if bytes.len() as u64 > max_output {
        return None;
    }
    loop {
        if let Some(status) = child.try_wait().ok()? {
            return Some((status.success(), bytes));
        }
        if Instant::now() >= deadline {
            return None;
        }
        std::thread::sleep(Duration::from_millis(10));
    }
}

fn orca_command(args: &[&str]) -> Option<Command> {
    let cli = PathBuf::from(std::env::var_os("LOCALAPPDATA")?)
        .join("Programs/orca/resources/bin/orca.exe");
    let mut command = Command::new(cli);
    command.args(args);
    Some(command)
}

/// Runs Orca without a shell. Unlike `run`, it keeps the output of a failed command.
pub(crate) fn orca(args: &[&str], timeout: Duration) -> Outcome {
    orca_command(args).map_or(Outcome::NotStarted, |command| launch(command, timeout, ORCA_MAX_OUTPUT))
}

fn read_orca() -> Option<Value> {
    let bytes = run(orca_command(&["agent", "list", "--json"])?, ORCA_TIMEOUT, ORCA_MAX_OUTPUT)?;
    let mut reply: Value = serde_json::from_str(&String::from_utf8_lossy(&bytes)).ok()?;
    reply.get_mut("result").map(Value::take)
}

/// Orca reads fail now and then. Reuse the last complete one briefly so characters do not
/// vanish for a poll. A complete empty list is a success and clears the office at once.
fn with_last_good(fresh: Option<Value>, last: &mut Cached, now: Instant) -> Value {
    let fresh = fresh.unwrap_or(Value::Null);
    if is_complete(&fresh) {
        *last = Some((fresh.clone(), now));
        return fresh;
    }
    match last {
        Some((good, at)) if now.saturating_duration_since(*at) < ORCA_REUSE => good.clone(),
        _ => fresh,
    }
}

/// Blocks for up to five seconds. Call it off the UI thread.
pub fn read_office() -> String {
    static LAST_ORCA: Mutex<Cached> = Mutex::new(None);
    let fresh = read_orca();
    let result = {
        let mut last = LAST_ORCA.lock().unwrap_or_else(PoisonError::into_inner);
        with_last_good(fresh, &mut last, Instant::now())
    };
    let hooks = std::env::home_dir().map_or_else(Vec::new, |home| read_hooks(&home.join(".claude")));
    let now_ms = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0.0, |t| t.as_millis() as f64);
    snapshot(&result, &hooks, now_ms).to_json()
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const NOW: f64 = 1_800_000_000_000.0;

    fn hook(source: &str) -> Hook {
        let data = json!({"source": source, "_seq": NOW, "agents": [{"status": "working"}]});
        Hook { name: "a".into(), data }
    }

    fn orca() -> Value {
        let agent = |id, state| json!({"agent": "claude", "orcaSessionId": id, "state": state});
        json!({"agents": [agent("a", "working"), agent("a", "working"), agent("b", "working"),
            agent("c", "waiting"), agent("d", "done")]})
    }

    fn count(result: &Value, hooks: &[Hook], now: f64) -> usize {
        snapshot(result, hooks, now).agents.len()
    }

    #[test]
    fn mirrors_the_script_checks() {
        let claude = [hook("claude-cli")];
        assert_eq!(count(&orca(), &claude, NOW), 2);
        assert_eq!(count(&Value::Null, &claude, NOW), 1);
        assert_eq!(count(&Value::Null, &claude, NOW + 299_999.0), 1);
        assert_eq!(count(&Value::Null, &claude, NOW + 300_000.0), 0);
        assert_eq!(count(&Value::Null, &claude, NOW - 5_000.0), 1);
        assert_eq!(count(&Value::Null, &claude, NOW - 5_001.0), 0);
        let mut truncated = orca();
        truncated["truncated"] = json!(true);
        assert_eq!(count(&truncated, &claude, NOW), 1);
        assert_eq!(snapshot(&truncated, &claude, NOW).mode, "Hooks only");
        assert_eq!(count(&orca(), &[hook("harness")], NOW), 3);
        assert_eq!(count(&json!({"agents": []}), &[], NOW), 0);
    }

    #[test]
    fn normalizes_vendors() {
        assert_eq!(vendor_of(&json!("Claude-CLI")), "claude");
        assert_eq!(vendor_of(&json!("My Tool_1")), "mytool1");
        assert_eq!(vendor_of(&json!("x".repeat(40))), "x".repeat(24));
        for empty in [json!(null), json!(""), json!("!!"), json!("-cli")] {
            assert_eq!(vendor_of(&empty), "agent");
        }
    }

    #[test]
    fn accepts_only_hook_file_names() {
        for name in ["office-status.json", "office-status-a_B.1-2.json"] {
            assert!(is_hook_file(name), "{name}");
        }
        for name in ["office-status-.json", "office-statusx.json", "office-status-a b.json",
            "office-status.json.tmp", "x-office-status.json", "office-status-é.json"] {
            assert!(!is_hook_file(name), "{name}");
        }
    }

    #[test]
    fn survives_malformed_input() {
        let odd = [json!(null), json!(1), json!("x"), json!([]), json!({}), json!([null, 1, "x", []])];
        for value in &odd {
            let hooks = [
                Hook { name: "a".into(), data: value.clone() },
                Hook { name: "b".into(), data: json!({"_seq": NOW, "agents": value, "helpers": value}) },
                Hook { name: "c".into(), data: json!({"_seq": value, "agents": []}) },
            ];
            assert_eq!(count(value, &hooks, NOW), 0);
            assert_eq!(count(&json!({"agents": value}), &hooks, NOW), 0);
        }
    }

    #[test]
    fn reuses_the_last_good_orca_read_for_fifteen_seconds() {
        let start = Instant::now();
        let mode = |result: &Value| snapshot(result, &[], NOW).mode;
        let mut last = None;
        assert_eq!(mode(&with_last_good(None, &mut last, start)), "Hooks only");
        with_last_good(Some(orca()), &mut last, start);

        let soon = start + Duration::from_millis(14_999);
        for failed in [None, Some(json!({"agents": [], "truncated": true})), Some(json!("x"))] {
            let reused = with_last_good(failed, &mut last, soon);
            assert_eq!(count(&reused, &[], NOW), 2);
            assert_eq!(mode(&reused), "Orca + hooks");
        }
        // Reuse must not extend the window.
        let late = with_last_good(None, &mut last, start + Duration::from_secs(15));
        assert_eq!(mode(&late), "Hooks only");
    }

    #[test]
    fn a_complete_empty_list_clears_at_once() {
        let start = Instant::now();
        let mut last = None;
        with_last_good(Some(orca()), &mut last, start);
        let empty = json!({"agents": []});
        assert_eq!(with_last_good(Some(empty.clone()), &mut last, start), empty);
        assert_eq!(with_last_good(None, &mut last, start), empty);
    }

    #[cfg(windows)]
    #[test]
    fn bounds_the_child_process() {
        let cmd = |script: &str| {
            let mut command = Command::new("cmd.exe");
            command.args(["/d", "/c", script]);
            command
        };
        let limit = Duration::from_secs(5);
        assert!(run(cmd("echo ok"), limit, 100).is_some_and(|out| out.starts_with(b"ok")));
        assert!(run(cmd("echo ok& exit 1"), limit, 100).is_none());
        assert!(run(cmd("echo too long"), limit, 3).is_none());
        let failed = launch(cmd("echo why& exit 1"), limit, 100);
        assert!(matches!(failed, Outcome::Exited { success: false, stdout } if stdout.starts_with(b"why")));
        assert!(matches!(launch(cmd("echo too long"), limit, 3), Outcome::Unclear));
        let missing = Command::new("no-such-program-for-this-test.exe");
        assert!(matches!(launch(missing, limit, 100), Outcome::NotStarted));
        let started = Instant::now();
        let mut ping = Command::new("ping.exe");
        ping.args(["-n", "20", "127.0.0.1"]);
        assert!(run(ping, Duration::from_millis(300), 10_000).is_none());
        assert!(started.elapsed() < Duration::from_secs(5));
    }

    /// Expected text is the output of the script's `snapshot` for the same input.
    #[test]
    fn matches_the_script_output() {
        let result = json!({"agents": [
            {"agent": "claude", "orcaSessionId": "a", "state": "working"},
            {"agent": "Codex-CLI", "hostId": "h\"\n\u{e9}", "paneKey": "p1", "state": "testing"},
        ]});
        let hooks = [
            Hook { name: "office-status-x.json".into(), data: json!({"source": "harness", "_seq": NOW,
                "agents": [{"status": "running"}], "helpers": [{"id": "h1"}, {"id": "h2", "status": "done"}]}) },
            Hook { name: "n".into(), data: json!({"source": "claude", "sessionId": "s", "_seq": NOW,
                "agents": [{"status": "working"}], "helpers": [{"id": "z", "status": "planning"}]}) },
        ];
        let expected = concat!(
            r#"{"mode":"Orca + hooks","agents":["#,
            r#"{"agentId":"claude-1ad98cfc6e0ed6f9~dev","session":"claude-1ad98cfc6e0ed6f9","vendor":"claude","label":"claude","status":"working","chat":true},"#,
            r#"{"agentId":"codex-8a49a5b76a83bcb7~dev","session":"codex-8a49a5b76a83bcb7","vendor":"codex","label":"codex","status":"working","chat":false},"#,
            r#"{"agentId":"harness-03179d058ff3a246~dev","session":"harness-03179d058ff3a246","vendor":"harness","label":"harness","status":"working","chat":false},"#,
            r#"{"agentId":"harness-36d8f4cbde839ff9~dev","session":"harness-36d8f4cbde839ff9","vendor":"harness","label":"harness","status":"working","chat":false},"#,
            r#"{"agentId":"claude-b6a7feb30c389694~dev","session":"claude-b6a7feb30c389694","vendor":"claude","label":"claude","status":"working","chat":false}]}"#,
        );
        assert_eq!(snapshot(&result, &hooks, NOW).to_json(), expected);
    }
}
