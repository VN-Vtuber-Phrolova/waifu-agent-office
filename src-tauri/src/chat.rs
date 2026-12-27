//! Sends the user's message to one agent and reads its conversation, through Orca (ADR-015).
//! Port of `scripts/office-chat.mjs`; keep both in step. Both are tested with
//! `tests/fixtures/orca-chat/cases.json`. Nothing here is logged: the text is private, and Orca's
//! errors can contain paths.

use crate::office::{busy, chat_session, items, orca, text, truthy, Outcome};
use serde_json::{json, Value};
use std::time::Duration;

const MESSAGE_MAX: usize = 8_000;
const LIST_TIMEOUT: Duration = Duration::from_secs(5);
const READ_TIMEOUT: Duration = Duration::from_secs(10);
const SEND_TIMEOUT: Duration = Duration::from_secs(20);

/// Blocks for up to 30 seconds. Call it off the UI thread.
pub fn send_message(session: &str, message: &str) -> Value {
    json!({ "result": send(&mut orca, session, message) })
}

/// Blocks for up to 15 seconds. Call it off the UI thread.
pub fn read_messages(session: &str) -> Value {
    read(&mut orca, session).unwrap_or_else(
        || json!({ "ok": false, "state": null, "busy": false, "entries": [], "limited": false, "last": null }),
    )
}

/// Matches `^[a-z0-9-]{1,24}-[0-9a-f]{16}$`.
fn is_session(session: &str) -> bool {
    session.rsplit_once('-').is_some_and(|(vendor, hash)| {
        (1..=24).contains(&vendor.len())
            && vendor.bytes().all(|b| matches!(b, b'a'..=b'z' | b'0'..=b'9' | b'-'))
            && hash.len() == 16
            && hash.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
    })
}

/// JavaScript's `trim` also removes the byte order mark.
fn trim(value: &str) -> &str {
    value.trim_matches(|c: char| c.is_whitespace() || c == '\u{feff}')
}

/// What is really sent: "\n" line ends, no control characters except newline and tab, trimmed.
fn message_text(raw: &str) -> String {
    let kept: String = raw
        .replace("\r\n", "\n")
        .replace('\r', "\n")
        .chars()
        .filter(|c| !c.is_control() || matches!(c, '\n' | '\t'))
        .collect();
    trim(&kept).to_owned()
}

/// A terminal agent may run "/" and "!" lines as commands.
fn is_sendable(message: &str) -> bool {
    !message.is_empty() && message.chars().count() <= MESSAGE_MAX && !message.starts_with(['/', '!'])
}

fn parse(stdout: &[u8]) -> Option<Value> {
    serde_json::from_str(&String::from_utf8_lossy(stdout)).ok()
}

/// The `result` of a command that succeeded and holds the array `field`.
fn listed(outcome: Outcome, field: &str) -> Option<Value> {
    let Outcome::Exited { success: true, stdout } = outcome else { return None };
    let result = parse(&stdout)?.get_mut("result").map(Value::take)?;
    result[field].is_array().then_some(result)
}

fn orca_id(row: &Value) -> String {
    let id = text(&row["orcaSessionId"]);
    format!("orca_session_id:{}", id.strip_prefix("orca_session_id:").unwrap_or(&id))
}

fn send_result(outcome: Outcome) -> &'static str {
    let (success, stdout) = match outcome {
        Outcome::NotStarted => return "unavailable",
        Outcome::Unclear => return "unknown",
        Outcome::Exited { success, stdout } => (success, stdout),
    };
    let Some(answer) = parse(&stdout) else { return "unknown" };
    if success && answer["ok"] == true {
        let result = &answer["result"];
        let sent = if result["send"].is_null() { result } else { &result["send"] };
        if sent["accepted"] != true {
            return "unknown";
        }
        let started = items(&sent["prompt"]["stages"]).iter().any(|stage| stage == "turn_started");
        return if started { "started" } else { "accepted" };
    }
    if answer["ok"] != false {
        return "unknown";
    }
    let error = &answer["error"];
    let effects = error["data"]["effectsApplied"].as_bool();
    match error["code"].as_str() {
        None => "unknown",
        Some(_) if effects == Some(true) => "unknown",
        Some("agent_prompt_blocked") => "blocked",
        Some("terminal_handle_stale") => "closed",
        Some("agent_unknown") => "not_found",
        Some(_) if effects == Some(false) => "refused",
        Some(_) => "unknown",
    }
}

fn is_live_pane_of(pane: &Value, rows: &[&Value]) -> bool {
    let (Some(tab), Some(leaf)) = (pane["tabId"].as_str(), pane["leafId"].as_str()) else { return false };
    let key = format!("{tab}:{leaf}");
    pane["verdict"] == "live"
        && pane["connected"] == true
        && pane["writable"] == true
        && rows.iter().any(|row| row["paneKey"].as_str() == Some(key.as_str()))
}

/// Matches `^\w[\w-]*$`, so a handle can never be read as an option.
fn is_handle(handle: &str) -> bool {
    !handle.is_empty()
        && !handle.starts_with('-')
        && handle.bytes().all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
}

fn send<F>(run: &mut F, session: &str, raw: &str) -> &'static str
where
    F: FnMut(&[&str], Duration) -> Outcome,
{
    let message = message_text(raw);
    if !is_session(session) || !is_sendable(&message) {
        return "invalid";
    }
    let Some(agents) = listed(run(&["agent", "list", "--json"], LIST_TIMEOUT), "agents") else {
        return "unavailable";
    };
    let rows: Vec<&Value> = items(&agents["agents"])
        .iter()
        .filter(|row| chat_session(row).as_deref() == Some(session))
        .collect();
    let Some(&row) = rows.first() else {
        return if truthy(&agents["truncated"]) { "unavailable" } else { "not_found" };
    };
    let message = format!("--text={message}"); // one argument, so a leading "-" stays text
    match row["kind"].as_str() {
        Some("chat") => {
            let id = orca_id(row);
            return send_result(run(&["agent", "send", "--id", id.as_str(), message.as_str(), "--json"], SEND_TIMEOUT));
        }
        Some("terminal") => {}
        _ => return "refused",
    }
    let Some(terminals) = listed(run(&["terminal", "list", "--json"], LIST_TIMEOUT), "terminals") else {
        return "unavailable";
    };
    let live: Vec<&Value> =
        items(&terminals["terminals"]).iter().filter(|pane| is_live_pane_of(pane, &rows)).collect();
    // Two matches would mean guessing which agent gets the message.
    let &[pane] = live.as_slice() else {
        return if live.is_empty() && truthy(&terminals["truncated"]) { "unavailable" } else { "closed" };
    };
    let Some(handle) = pane["handle"].as_str().filter(|handle| is_handle(handle)) else { return "closed" };
    send_result(run(
        &["terminal", "send", "--terminal", handle, message.as_str(), "--enter", "--wait-submit", "3", "--json"],
        SEND_TIMEOUT,
    ))
}

fn read<F>(run: &mut F, session: &str) -> Option<Value>
where
    F: FnMut(&[&str], Duration) -> Outcome,
{
    if !is_session(session) {
        return None;
    }
    let agents = listed(run(&["agent", "list", "--json"], LIST_TIMEOUT), "agents")?;
    let row = items(&agents["agents"]).iter().find(|row| chat_session(row).as_deref() == Some(session))?;
    let id = orca_id(row);
    let reply = run(&["agent", "read", "--id", id.as_str(), "--limit", "100", "--json"], READ_TIMEOUT);
    let result = listed(reply, "entries")?;
    let entries: Vec<Value> = items(&result["entries"])
        .iter()
        .filter(|entry| entry["kind"] == "message")
        .filter_map(|entry| {
            let role = entry["role"].as_str().filter(|role| matches!(*role, "user" | "assistant"))?;
            let text = entry["text"].as_str().filter(|text| !trim(text).is_empty())?;
            Some(json!({ "role": role, "text": text }))
        })
        .collect();
    Some(json!({
        "ok": true,
        "state": result["state"].as_str(),
        "busy": busy(&row["state"]),
        "entries": entries,
        "limited": result["limited"] == true,
        "last": row["lastAssistantMessage"].as_str().filter(|text| !trim(text).is_empty()),
    }))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::VecDeque;

    fn load(name: &str) -> Value {
        let path = format!("{}/../tests/fixtures/orca-chat/{name}", env!("CARGO_MANIFEST_DIR"));
        serde_json::from_str(&std::fs::read_to_string(path).unwrap()).unwrap()
    }

    fn outcome(name: &str, replies: &Value) -> Outcome {
        let reply = match name {
            "not started" => return Outcome::NotStarted,
            "timeout" => return Outcome::Unclear,
            _ if replies[name].is_null() => load(name),
            _ => replies[name].clone(),
        };
        Outcome::Exited { success: reply["exitCode"] == 0, stdout: text(&reply["stdout"]).into_bytes() }
    }

    /// The same cases as `scripts/office-chat-check.mjs`. Orca is replaced by recorded output.
    #[test]
    fn matches_the_script() {
        let file = load("cases.json");
        let cases = items(&file["cases"]);
        assert!(cases.len() > 40);
        for case in cases {
            let name = case["name"].as_str().unwrap();
            let mut queue: VecDeque<&str> =
                items(&case["replies"]).iter().map(|reply| reply.as_str().unwrap()).collect();
            let mut ran: Vec<Vec<String>> = Vec::new();
            let mut run = |args: &[&str], _: Duration| -> Outcome {
                ran.push(args.iter().map(|arg| arg.to_string()).collect());
                outcome(queue.pop_front().unwrap_or_else(|| panic!("{name}: unexpected command")), &file["replies"])
            };
            let session = case["session"].as_str().unwrap();
            let message = match case["repeat"].as_array() {
                Some(repeat) => {
                    repeat[0].as_str().unwrap().repeat(repeat[1].as_u64().unwrap() as usize)
                }
                None => case["text"].as_str().unwrap_or("").to_owned(),
            };
            let found = if case["call"] == "send" {
                json!({ "result": send(&mut run, session, &message) })
            } else {
                read(&mut run, session).unwrap_or_else(
                    || json!({ "ok": false, "state": null, "busy": false, "entries": [], "limited": false, "last": null }),
                )
            };
            assert_eq!(found, case["expect"], "{name}");
            assert!(queue.is_empty(), "{name}");
            if !case["ran"].is_null() {
                assert_eq!(json!(ran), case["ran"], "{name}");
            }
        }
    }
}
