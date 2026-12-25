// The integration owns validation and ordering across channels. The web adapter
// owns request state, timers, EventSource connections and their cleanup.
export function createWebStatusTransport({ normalizeStatusMessage, newContext }) {
  // ─── File polling via /api/status (CLI hook writes ~/.claude/office-status.json)
  // This is the primary channel for real CLI integration

  function createFilePollingState() {
    return {
      lastEtag: null,
      lastSeq: null,
      lastBody: null,    // raw JSON text — dedup fallback when ETag is absent (mirrors SSE wire-byte dedup)
      consecutive404: 0,
      skipTick: 0,       // separate tick counter for backoff cadence (not consecutive404)
      inFlight: false,
      idlePolls: 0,      // consecutive polls with no new data (drives adaptive interval)
    }
  }

  async function pollFileStatusOnce(fetchImpl, state, callback) {
    if (state.inFlight) return { ok: true, skipped: true, reason: 'in-flight' }
    // Back off when server is unreachable: skip 2 of every 3 ticks after 10 consecutive failures.
    // Uses a separate skipTick counter (incremented on every call including skips) so the
    // recovery poll fires unconditionally every 3rd tick regardless of consecutive404 value.
    // If consecutive404 drove the modulo instead, it would freeze at 11 (11%3=2, never advances)
    // and recovery polls would never run.
    if (state.consecutive404 > 10) {
      state.skipTick = (state.skipTick || 0) + 1
      if (state.skipTick % 3 !== 0) return { ok: false, skipped: true, reason: 'backoff' }
    }

    state.inFlight = true
    const transportContext = newContext()
    const clearObservation = () => {
      try { callback(null, transportContext) } catch {
        console.warn('[Office] Status polling callback failed', {
          operation: 'clear-observation',
          code: 'STATUS_OBSERVATION_CLEAR_CALLBACK_FAILED',
        })
      }
    }
    try {
      const headers = {}
      if (state.lastEtag) headers['If-None-Match'] = state.lastEtag
      const resp = await fetchImpl('/api/status', { headers })
      if (resp.status === 304) { state.consecutive404 = 0; state.skipTick = 0; return { ok: true, unchanged: true } }
      if (!resp.ok) {
        clearObservation()
        if (resp.status === 404) {
          state.consecutive404 = Math.min(state.consecutive404 + 1, 30)
        } else {
          // Non-404 errors (401, 500, etc.) — don't back off, just skip this cycle
          state.consecutive404 = 0; state.skipTick = 0
        }
        return { ok: false, status: resp.status }
      }

      state.consecutive404 = 0; state.skipTick = 0
      const prevEtag = state.lastEtag
      state.lastEtag = resp.headers.get('ETag')

      let rawBody, data
      try {
        rawBody = await resp.text()
        data = JSON.parse(rawBody)
      } catch {
        // Restore the previous ETag so a *changed* body (e.g. recovered valid JSON)
        // is re-fetched on the next poll. An unchanged malformed body harmlessly yields
        // 304 — but if the server recovers, the hash differs and no 304 occurs.
        state.lastEtag = prevEtag
        clearObservation()
        return { ok: false, parseError: true }
      }
      if (!data) { clearObservation(); return { ok: true, empty: true } }
      // Dedup: prefer ETag (server-authoritative), then raw body text (mirrors SSE wire-byte
      // dedup — guards against same-ms _seq collision when ETag is intermittently absent).
      const etagChanged = state.lastEtag && state.lastEtag !== prevEtag
      if (!etagChanged && rawBody === state.lastBody) return { ok: true, duplicate: true }

      state.lastBody = rawBody
      state.lastSeq = data._seq || null
      const msg = normalizeStatusMessage(data, transportContext)
      // Invoke callback OUTSIDE the main catch so store/rendering exceptions don't
      // masquerade as network failures and trip the consecutive404 backoff counter.
      if (msg) { try { callback(msg, transportContext) } catch {} }
      else clearObservation()
      return { ok: true, delivered: Boolean(msg) }
    } catch {
      clearObservation()
      state.consecutive404 = Math.min(state.consecutive404 + 1, 30)
      return { ok: false, networkError: true }
    } finally {
      state.inFlight = false
    }
  }

  function startFilePolling(callback, baseIntervalMs = 1000, onProbe = null) {
    // Skip file polling when /api/status can't work:
    // - file:// protocol (no server)
    if (typeof window !== 'undefined') {
      const proto = window.location.protocol
      if (proto === 'file:') {
        console.info('[Office] Skipping API polling (file:// protocol). Use URL hash or postMessage instead.')
        return () => {}
      }
    }

    const pollingState = createFilePollingState()
    let currentIntervalMs = baseIntervalMs
    let timer = null
    let stopped = false

    function schedulePoll() {
      if (stopped) return
      timer = setTimeout(async () => {
        const result = await pollFileStatusOnce(fetch, pollingState, (m, context) => { if (!stopped) callback(m, context) })
        if (!stopped && onProbe && result) onProbe(result)
        // Adaptive interval: double after 5 consecutive idle polls, reset on activity.
        // Idle = unchanged (304/dup/parse-error), active = delivered a new message.
        // parseError counts as idle so a server persistently returning malformed JSON
        // doesn't get hammered at 1s rate indefinitely.
        if (stopped) return
        if (result?.delivered) {
          pollingState.idlePolls = 0
          currentIntervalMs = baseIntervalMs
        } else if (result?.unchanged || result?.duplicate || result?.empty || result?.parseError) {
          pollingState.idlePolls = (pollingState.idlePolls || 0) + 1
          if (pollingState.idlePolls >= 5) {
            currentIntervalMs = Math.min(currentIntervalMs * 2, Math.max(8000, baseIntervalMs))
          }
        }
        schedulePoll()
      }, currentIntervalMs)
    }

    schedulePoll()
    return () => { stopped = true; clearTimeout(timer) }
  }

  // SSE listener for /api/status/stream — receives push updates instead of polling.
  // Falls back to HTTP polling if EventSource is unavailable or the endpoint errors.
  // onGiveUp is called with no arguments when the SSE connection permanently fails
  // (5 consecutive errors with no successful event), so the caller can restore fast polling.
  // onOpen is called with no arguments the moment the underlying connection's network-level
  // 'open' event fires — this is the earliest genuine proof the endpoint is reachable (a real
  // EventSource only fires 'open' once the server has responded; if the server is down it never
  // fires, 'error' does instead). R1 fix: the caller uses this (not "startSSEListening returned a
  // cleanup function", which happens synchronously for every attempt including ones about to fail)
  // to decide when it is safe to drop from fast polling down to the slow heartbeat cadence.
  function startSSEListening(callback, onProbe = null, onGiveUp = null, onOpen = null) {
    if (typeof EventSource === 'undefined') return null
    if (typeof window !== 'undefined') {
      const proto = window.location.protocol
      if (proto === 'file:') return null
    }

    let es = null
    let reconnectTimer = null
    let stabilityTimer = null  // hoisted so cleanup can always cancel it
    let reconnectDelay = 2000
    let stopped = false
    let consecutiveErrors = 0
    let lastSseData = null  // dedup on exact wire bytes; _seq is not unique across same-ms processes
    const MAX_CONSECUTIVE_ERRORS = 5
    // After this many ms of uptime the error streak resets, even if no events arrived.
    // Fixes the R24 regression where quiet servers (no tool calls) never sent a 'status'
    // event after the initial snapshot, so consecutiveErrors could never decay.
    const MIN_STABLE_MS = 10_000

    function connect() {
      if (stopped) return
      // Reset wire-dedup on every new connection so the reconnect snapshot is always delivered.
      // Without this, a state that round-trips (working→done→working same labels) during an
      // outage would produce byte-identical wire bytes and be silently dropped.
      lastSseData = null
      es = new EventSource('/api/status/stream')

      es.addEventListener('open', () => {
        // R1 fix: tell the caller the connection is genuinely live BEFORE the MIN_STABLE_MS
        // stability wait below — the caller needs this to switch off fast polling safely.
        if (onOpen) onOpen()
        // Schedule streak reset after MIN_STABLE_MS of connection uptime.
        // Fires regardless of whether the server has sent any events — covers quiet
        // servers where no tool calls are in flight for extended periods.
        clearTimeout(stabilityTimer)
        stabilityTimer = setTimeout(() => {
          if (!stopped && es) {
            consecutiveErrors = 0
            reconnectDelay = 2000
            // Emit success probe so integrationHealth transitions back to 'online'
            // after a quiet reconnect (server alive but no tool calls firing events).
            if (onProbe) onProbe({ ok: true })
          }
        }, MIN_STABLE_MS)
      })

      es.addEventListener('status', (e) => {
        const context = newContext()
        try {
          // Dedup: server fires broadcastSSE on both POST and file-watcher; the same
          // merged payload can arrive twice with identical wire bytes. Dedup on the raw
          // data string (not _seq) so two distinct events that share a _seq due to
          // same-millisecond hook writes are both delivered.
          if (e.data === lastSseData) return
          lastSseData = e.data
          const data = JSON.parse(e.data)
          const msg = normalizeStatusMessage(data, context)
          if (msg) callback(msg, context)
          else callback(null, context)
          if (onProbe) onProbe({ ok: true, delivered: Boolean(msg) })
        } catch {
          callback(null, context)
        }
      })

      es.onerror = () => {
        clearTimeout(stabilityTimer)
        const failureContext = newContext()
        callback(null, failureContext)
        // Capture and null-out es before closing — onerror can fire multiple times
        // for the same connection; calling .close() on a nulled variable throws TypeError.
        const dead = es
        es = null
        if (dead) { try { dead.close() } catch {} }
        if (stopped) return
        // Report failure probe so integrationHealth transitions to degraded/offline.
        // Without this, health stays frozen at 'online' during outages when SSE is active,
        // because the success-only 'status' handler is the only path that called onProbe.
        if (onProbe) onProbe({ ok: false })
        consecutiveErrors++
        if (consecutiveErrors >= MAX_CONSECUTIVE_ERRORS) {
          // Endpoint is permanently unavailable — stop reconnecting and signal caller
          stopped = true
          if (onGiveUp) onGiveUp()
          return
        }
        // Exponential backoff: 2s → 4s → 8s → 16s → cap at 30s
        reconnectTimer = setTimeout(connect, reconnectDelay)
        reconnectDelay = Math.min(reconnectDelay * 2, 30_000)
      }
    }

    connect()

    return () => {
      stopped = true
      clearTimeout(reconnectTimer)
      clearTimeout(stabilityTimer)
      if (es) { es.close(); es = null }
    }
  }

  return { createFilePollingState, pollFileStatusOnce, startFilePolling, startSSEListening }
}
