import React, { useState, useEffect } from 'react'
import { SETTINGS_POPOVER_STYLE, isOutsideSettings, focusSelectedTab, handleSettingsKey } from './settingsPopover'
import { useShallow } from 'zustand/react/shallow'
import { useOfficeStore, STATUS_COLORS } from '../systems/store'
import { charName, t, useLocale } from '../i18n'
import { isRunningAgentId } from '../config/roleInfo.js'
import SettingsPanel from './SettingsPanel.jsx'
import { HEALTH_TONE, HealthDot } from './settingsControls.jsx'

const statusOptions = ['idle', 'working', 'blocked', 'done']

// Pure label/format helpers were extracted to controlPanelLabels.js (testable without this JSX
// module). IMPORT them for this component's own render use, AND re-export for back-compat with
// existing importers (NarrowRoster, tests). NOTE: `export { x } from './m'` alone re-exports without
// binding x into THIS module's scope — the component's internal calls would then crash with
// "x is not defined" (regression caught only by actually loading the page).
import { taskChipLabel, blockedReasonLabel, blockedReasonGlyph, formatTokens, agentLineLabel, attentionStripState, shouldShowWatchdogDiag, isRafDebugEnabled, healthDotState, healthDotDetail } from './controlPanelLabels.js'
import { safeGet, safeSet } from '../utils/safeStorage.js'
export { taskChipLabel, blockedReasonLabel, blockedReasonGlyph, formatTokens, agentLineLabel, attentionStripState, shouldShowWatchdogDiag, isRafDebugEnabled, healthDotState, healthDotDetail }

export default function ControlPanel({ platform = 'browser', mode = 'full' }) {
  // Return full agent objects so useShallow can compare by reference. Mapping to
  // new projected objects {id,color,behavior,status} on every call means the inner
  // objects are never Object.is-equal, which breaks React 19's useSyncExternalStore
  // consistency check and causes an infinite update loop.
  const agentList = useOfficeStore(useShallow((s) => Object.values(s.agents).filter((a) => isRunningAgentId(a.id))))
  const isPaused = useOfficeStore((s) => s.isPaused)
  const togglePause = useOfficeStore((s) => s.togglePause)
  // #28: RAF-watchdog stall counter — surfaced as an opt-in DEV diagnostic chip (see render; off by
  // default, `?debug=raf`). Cheap primitive subscription; re-renders only when a stall bumps the count.
  const watchdogRestarts = useOfficeStore((s) => s.watchdogRestarts)
  const externalStatus = useOfficeStore(useShallow((s) => s.externalStatus))
  const statusSource = useOfficeStore((s) => s.statusSource)
  const tokens = useOfficeStore(useShallow((s) => s.tokens))  // AVO-108
  const integrationHealth = useOfficeStore(useShallow((s) => s.integrationHealth))
  const calmMode = useOfficeStore((s) => s.officeCalm.mode)
  const calmEnabled = useOfficeStore((s) => s.experienceFlags.calmEnabled)
  const reducedMotion = useOfficeStore((s) => s.reducedMotion)
  // Subscribe to ledger objects (clone-on-write — identity only changes on actual
  // increment or day rollover). Sum in useMemo so the reduction doesn't re-run on
  // unrelated re-renders (clock tick, agent move).
  const dailyDoneCounts = useOfficeStore(useShallow((s) => s.dailyDoneLedger?.counts))
  const dailyBlockedCounts = useOfficeStore(useShallow((s) => s.dailyBlockedLedger?.counts))
  const totalDoneToday = React.useMemo(
    () => Object.values(dailyDoneCounts || {}).reduce((sum, c) => sum + c, 0),
    [dailyDoneCounts]
  )
  const totalBlockedToday = React.useMemo(
    () => Object.values(dailyBlockedCounts || {}).reduce((sum, c) => sum + c, 0),
    [dailyBlockedCounts]
  )
  // AVO-130: collapse statusSource + integrationHealth into a single highest-severity dot state.
  const dotState = healthDotState({ statusSource, integrationHealth, externalCount: Object.keys(externalStatus).length })

  const [showTest, setShowTest] = useState(false)
  // Full mode has no bar: every control lives in this panel, opened from the floating gear.
  const [showSettings, setShowSettings] = useState(false)
  const settingsRef = React.useRef(null)
  const gearRef = React.useRef(null)
  useEffect(() => {
    if (!showSettings) return
    // AVO-208: move focus into the panel on open so Tab continues inside it.
    focusSelectedTab(settingsRef.current)
    // Esc closes and returns focus to the gear; the gear is not "outside" (its click toggles).
    const onKey = (e) => { handleSettingsKey(e, () => setShowSettings(false), gearRef.current) }
    const onDown = (e) => { if (isOutsideSettings(e.target, settingsRef.current, gearRef.current)) setShowSettings(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown) }
  }, [showSettings])
  const [showInfo, setShowInfo] = useState(() => {
    if (typeof window === 'undefined') return false
    return !safeGet('office-onboarded')
  })
  const lang = useLocale()
  const attention = React.useMemo(
    () => attentionStripState({ agents: agentList, externalStatus, nameForId: (id) => (mode !== 'panel' && externalStatus[id]?.displayName) || charName(id) }),
    [agentList, externalStatus, lang, mode]
  )
  const isPanel = mode === 'panel'
  const calm = { mode: calmMode, enabled: calmEnabled }
  const attentionText = attention.count > 0 ? `${t('chat.teamBlocked', 'Waiting on you')}: ${attention.names.join(', ')}` : ''
  const gearLabel = [
    t('aria.settings', 'Settings'),
    attentionText,
    dotState.trouble && `${t('aria.health', 'Connection status')}: ${healthDotDetail(dotState, t, calm)}`,
  ].filter(Boolean).join(' · ')
  const closeSettings = () => { setShowSettings(false); gearRef.current?.focus() }

  const setStatus = (id, status) => {
    useOfficeStore.setState((s) => {
      if (!s.agents[id]) return s
      return {
        agents: {
          ...s.agents,
          [id]: { ...s.agents[id], status },
        },
      }
    })
  }

  const dismissInfo = () => {
    setShowInfo(false)
    safeSet('office-onboarded', '1')
  }

  // ─── Panel mode: compact single-line status bar ───
  if (isPanel) {
    return (
      <div
        className="bg-white/90 dark:bg-gray-900/90 backdrop-blur border-t border-gray-200 dark:border-gray-700 px-2 py-1 text-[10px] select-none shrink-0"
        title={t('ui.todayMetricsTooltip', 'Today: {0} done, {1} blocked').replace('{0}', String(totalDoneToday)).replace('{1}', String(totalBlockedToday))}
      >
        {/* AVO-129: panel mode has no "?" popover, so the day's ✓/✗ counts are surfaced
            on-demand here — a hover tooltip plus an always-present sr-only mirror — instead
            of a persistent visible chip. Keeps the compact bar calm; a11y intact. */}
        <span className="sr-only">
          {t('ui.todayMetricsA11y', '{0} completed, {1} blocked today').replace('{0}', String(totalDoneToday)).replace('{1}', String(totalBlockedToday))}
        </span>
        {attention.count > 0 && (
          <div
            className="mb-1 -mx-1 rounded border border-red-200/70 bg-red-50/90 px-1.5 py-0.5 text-[10px] font-medium text-red-700 dark:border-red-800/70 dark:bg-red-900/25 dark:text-red-300 truncate"
            aria-live="polite"
            title={`${t('chat.teamBlocked', 'Waiting on you')}: ${attention.names.join(', ')}`}
          >
            ⚠ {t('chat.teamBlocked', 'Waiting on you')}: {attention.names.join(', ')}
          </div>
        )}
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 flex-1 overflow-x-auto">
            {agentList.map((agent) => {
              const ext = externalStatus[agent.id]
              return (
                <div key={agent.id} className="flex items-center gap-0.5 shrink-0" title={`${charName(agent.id)}: ${ext ? (blockedReasonLabel(ext) || taskChipLabel(ext.task) || ext.status) : agent.behavior}`}>
                  <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: agent.color }} />
                  <span className="inline-block w-1 h-1 rounded-full" style={{ backgroundColor: STATUS_COLORS[agent.status] || '#888' }} aria-hidden="true" />
                </div>
              )
            })}
          </div>
          {/* AVO-130: one health dot (was separate live + offline pills). */}
          <HealthDot dot={dotState} reducedMotion={reducedMotion} calm={{ mode: calmMode, enabled: calmEnabled }} />
          {/* AVO-129: ✓/✗ KPI removed from the persistent bar (the day's rhythm is felt
              through events, not read off a tally). Data path (ledgers) is unchanged. */}
          <button onClick={togglePause} className="px-1 py-0.5 rounded border border-gray-300 dark:border-gray-600 text-gray-500 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800" aria-label={isPaused ? t('aria.resume', 'Resume') : t('aria.pause', 'Pause')}>
            {isPaused ? '▶' : '⏸'}
          </button>
        </div>
      </div>
    )
  }

  // ─── Full mode: one floating gear button; everything else opens from it ───
  // While the panel is open it lies above the activity feed (z-50), which would cover its close button.
  return (
    <div className={`fixed bottom-3 right-3 text-xs select-none ${showSettings ? 'z-[60]' : 'z-50'}`}>
      {/* Onboarding popover */}
      {showInfo && !showSettings && (
        <div className="absolute bottom-full right-0 mb-2 w-72 max-w-[calc(100vw-1.5rem)] bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-lg text-xs z-50">
        <div className="p-3" style={SETTINGS_POPOVER_STYLE}>
          <p className="text-gray-700 dark:text-gray-200 mb-2">
            {t('onboarding.description')}
          </p>
          <div className="text-gray-400 dark:text-gray-500 space-y-0.5 mb-2">
            <div>{t('onboarding.shortcutPause')}</div>
            <div>{t('onboarding.shortcutLang')}</div>
            <div>{t('onboarding.shortcutClick')}</div>
            <div>{t('onboarding.shortcutBoss')}</div>
          </div>
          {/* AVO-127 + AVO-129: today's metrics + token usage live here on-demand,
              demoted from the persistent bar to keep the office calm. */}
          <div className="border-t border-gray-100 dark:border-gray-700 pt-2 mb-2 text-gray-500 dark:text-gray-400 space-y-0.5 font-mono text-[11px]">
            <div title={t('ui.todayMetricsTooltip', 'Today: {0} done, {1} blocked').replace('{0}', String(totalDoneToday)).replace('{1}', String(totalBlockedToday))}>
              <span aria-hidden="true">✓ {totalDoneToday} · ✗ {totalBlockedToday}</span>
              <span className="sr-only">{t('ui.todayMetricsA11y', '{0} completed, {1} blocked today').replace('{0}', String(totalDoneToday)).replace('{1}', String(totalBlockedToday))}</span>
            </div>
            {tokens && (
              <div title={t('ui.tokensTooltip', 'Context: {0} tokens · last output {1}{2}').replace('{0}', tokens.ctx.toLocaleString(lang)).replace('{1}', tokens.out.toLocaleString(lang)).replace('{2}', tokens.model ? ' · ' + tokens.model : '')}>
                <span aria-hidden="true">🪙 {formatTokens(tokens.ctx)}</span>
                <span className="sr-only">{t('ui.tokensA11y', '{0} context tokens, {1} output tokens').replace('{0}', String(tokens.ctx)).replace('{1}', String(tokens.out))}</span>
              </div>
            )}
            {/* AVO-130: platform label demoted from the persistent bar to here. */}
            <div>🖥 {t('ui.platforms.' + platform, platform)}</div>
          </div>
          <button
            onClick={dismissInfo}
            className="w-full px-2 py-1 rounded bg-blue-500 text-white hover:bg-blue-600 transition-colors text-[11px] font-medium"
          >
            {t('onboarding.gotIt')}
          </button>
        </div>
          {/* Triangle pointer */}
          <div className="absolute top-full right-3.5 w-0 h-0 border-l-[6px] border-r-[6px] border-t-[6px] border-l-transparent border-r-transparent border-t-white dark:border-t-gray-800" />
        </div>
      )}

      {/* Live status and every control, in groups. Esc, the close button and a click outside close it. */}
      {showSettings && (
        <SettingsPanel panelRef={settingsRef} onClose={closeSettings} waiting={attention.count}
          attentionText={attentionText} dotState={dotState} calm={calm}
          platform={platform} showTest={showTest} onShowTest={setShowTest} />
      )}

      {/* Always mounted so assistive tech announces a new blocked/waiting agent while the panel is closed. */}
      <span className="sr-only" aria-live="polite">{attentionText}</span>

      <button
        ref={gearRef}
        type="button"
        onClick={() => setShowSettings((v) => !v)}
        className="relative w-10 h-10 rounded-full bg-white/90 dark:bg-gray-800/90 backdrop-blur border border-gray-200 dark:border-gray-700 shadow-lg flex items-center justify-center text-base text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
        title={gearLabel}
        aria-label={gearLabel}
        aria-haspopup="dialog"
        aria-expanded={showSettings}
        data-settings-toggle
      >
        <span aria-hidden="true">⚙</span>
        {attention.count > 0 && (
          <span aria-hidden="true" data-attention-badge className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white text-[9px] flex items-center justify-center font-bold">
            {attention.count > 9 ? '9+' : attention.count}
          </span>
        )}
        {dotState.trouble && (
          <span aria-hidden="true" className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border border-white ${HEALTH_TONE[dotState.tone].bg}`} />
        )}
      </button>

      {/* #28: DEV-only, OPT-IN RAF-watchdog diagnostic. Off by default for everyone — it's a
          non-actionable internal signal that was just visual noise — and only appears when a dev
          explicitly opts in via `?debug=raf` (or localStorage `avo.debug.raf=on`). The gate still
          LEADS with the literal `import.meta.env.DEV` so esbuild statically evaluates `false && …` in
          prod and dead-code-eliminates this whole branch (JSX + strings) — true zero prod cost. The
          always-on `console.warn` in AgentCharacter's watchdog remains the default dev signal. */}
      {import.meta.env.DEV && shouldShowWatchdogDiag(watchdogRestarts) && (
        <div
          className="fixed top-3 left-3 text-[10px] text-amber-600 dark:text-amber-400"
          data-watchdog-diag={watchdogRestarts}
          title="AgentCharacter RAF walk-loop watchdog restarts — a rising count means dropped frames (tab throttling, HMR, or an exception in animate()). Opt-in DEV diagnostic (?debug=raf)."
        >
          ⚠ {watchdogRestarts} RAF watchdog restart{watchdogRestarts === 1 ? '' : 's'} (dev)
        </div>
      )}

      {showTest && (
        <div className="fixed bottom-3 left-3 right-16 max-h-[40vh] overflow-y-auto rounded-lg border border-gray-200 bg-white/95 p-2 shadow-lg dark:border-gray-700 dark:bg-gray-900/95">
          <div className="flex flex-wrap gap-2">
            {agentList.map((agent) => (
              <div key={agent.id} className="flex items-center gap-1 bg-gray-50 dark:bg-gray-800 rounded px-2 py-1">
                <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: agent.color }} />
                <span className="font-medium text-gray-700 dark:text-gray-200 mr-1">{charName(agent.id)}</span>
                {statusOptions.map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatus(agent.id, st)}
                    className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                      agent.status === st
                        ? 'text-white font-bold'
                        : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300 bg-gray-200 dark:bg-gray-700'
                    }`}
                    style={agent.status === st ? { backgroundColor: STATUS_COLORS[st] } : {}}
                  >
                    {t(`statusLabels.${st}`, st)}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-1 text-[10px] text-gray-400">
            {t('ui.testHint')}
          </div>
        </div>
      )}
    </div>
  )
}
