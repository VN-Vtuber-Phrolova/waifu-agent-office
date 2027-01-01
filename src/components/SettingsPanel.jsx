import React, { useEffect, useRef, useState } from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useOfficeStore } from '../systems/store'
import { AUTO, t, setLocale, languageChoices, useLanguagePreference, useLocale, eventName } from '../i18n'
import { requestNotificationPermission, getNotificationState } from '../inference/desktopNotifier'
import { PET_MODES, PET_TYPES } from '../systems/petState.js'
import { AUTO_THEME, THEMES } from '../systems/theme.js'
import { setCozyInteractionsEnabled } from '../systems/cozyPreferences.js'
import { BOSS_LOOKS, BOSS_NAME_MAX, updateBossPreferences } from '../systems/bossPreferences.js'
import { BOSS_SUITS } from './BossSprite.jsx'
import PetSprite from './petSprites.jsx'
import RunningAgents from './RunningAgents'
import { useBossPreferences } from './useBossPreferences.js'
import { useCozyInteractions } from './useCozyInteractions.js'
import { Choices, HealthDot, Icon, Row, Section, SwitchRow } from './settingsControls.jsx'
import { SETTINGS_GROUPS, SETTINGS_PANEL_STYLE, openingGroup, rememberGroup, stepIn } from './settingsPopover.js'

// Only the named fields, because the store changes with every step of an agent.
const useSettings = (...names) => useOfficeStore(useShallow((s) => Object.fromEntries(names.map((name) => [name, s[name]]))))

function OfficeGroup({ attentionText, dotState, calm }) {
  const { hour, minute, activeEvent, isPaused, togglePause, rosterMode, toggleRosterMode, reducedMotion } = useSettings('hour', 'minute', 'activeEvent', 'isPaused', 'togglePause', 'rosterMode', 'toggleRosterMode', 'reducedMotion')
  return (
    <>
      <div className="set-now">
        <strong>{String(hour).padStart(2, '0')}:{String(minute).padStart(2, '0')}</strong>
        {activeEvent && <span>{activeEvent.id ? eventName(activeEvent.id) : activeEvent.name}</span>}
        <div className="ml-auto"><HealthDot dot={dotState} reducedMotion={reducedMotion} calm={calm} showDetail /></div>
      </div>
      {attentionText && <div data-attention-strip="1" className="set-attention"><Icon name="warning" /><span>{attentionText}</span></div>}
      <RunningAgents />
      <Section>
        <Row label={isPaused ? t('settings.officePaused') : t('settings.officeRunning')}>
          <button type="button" className="set-button" onClick={togglePause} title={`${isPaused ? t('aria.resume') : t('aria.pause')} (Space)`}>
            {isPaused ? t('aria.resume') : t('aria.pause')}
          </button>
        </Row>
        <Row label={t('settings.view')}>
          <Choices label={t('settings.view')} className="set-segments" value={rosterMode ? 'list' : 'office'}
            options={[{ id: 'office', name: t('settings.viewOffice') }, { id: 'list', name: t('settings.viewList') }]}
            onChange={(view) => { if ((view === 'list') !== rosterMode) toggleRosterMode() }} />
        </Row>
      </Section>
    </>
  )
}

const SEASONS = ['#FFB7D0', '#7CC48A', '#E0954F', '#A9C6E4'] // spring, summer, autumn, winter

function ThemePicture({ theme }) {
  return (
    <svg viewBox="0 0 96 60" aria-hidden="true">
      <path d="M0 0h96v38H0z" fill="#F8F4E8" />
      <path d="M0 38h96v22H0z" fill="#DCC39B" />
      <path d="M0 38h96" stroke="#B99B6E" strokeWidth="1.5" />
      <path d="M12 9h26v18H12z" fill="#BFE3F7" stroke="#A98A5D" strokeWidth="2" />
      <path d="M25 9v18M12 18h26" stroke="#A98A5D" strokeWidth="1.2" />
      <path d="M61 18h20v13H61z" fill="#3A4A5E" />
      <path d="M71 31v4" stroke="#3A4A5E" strokeWidth="3" />
      <path d="M50 35h42v5H50z" fill="#A8763F" />
      <path d="M54 40v13M88 40v13" stroke="#8A5E30" strokeWidth="3" />
      {theme.id === AUTO_THEME
        ? SEASONS.map((color, i) => <path key={color} d={`M${i * 24} 0h24v60h-24z`} fill={color} opacity="0.55" />)
        : theme.opacity > 0 && <path d="M0 0h96v60H0z" fill={theme.fill} opacity={theme.opacity * 3.5} />}
    </svg>
  )
}

function LookGroup() {
  const { theme, setTheme, weatherEffects, toggleWeatherEffects, lightingEnabled, toggleLighting } = useSettings('theme', 'setTheme', 'weatherEffects', 'toggleWeatherEffects', 'lightingEnabled', 'toggleLighting')
  return (
    <>
      <Section title={t('settings.theme')}>
        <Choices label={t('settings.theme')} className="set-cards set-themes" value={theme} onChange={setTheme}
          options={THEMES.map((th) => ({ id: th.id, name: t(`settings.themeNames.${th.id}`), picture: <ThemePicture theme={th} /> }))} />
      </Section>
      <Section>
        <SwitchRow label={t('settings.weather')} checked={weatherEffects} onChange={toggleWeatherEffects} />
        <SwitchRow label={t('settings.lighting')} checked={lightingEnabled} onChange={toggleLighting} />
      </Section>
    </>
  )
}

// The user's own character (spec: boss-mode). Name and look appear only while it is on.
export function BossSettings() {
  const { enabled, name, look } = useBossPreferences()
  // The field keeps what was typed; the stored name is trimmed, which would eat a space mid-word.
  const [draft, setDraft] = useState(name)
  return (
    <>
      <SwitchRow label={t('boss.mode')} help={t('boss.help')} checked={enabled} onChange={(on) => updateBossPreferences({ enabled: on })} data-boss-switch />
      {enabled && (
        <div className="set-indent">
          <label className="set-row">
            <span>{t('boss.name')}</span>
            <input type="text" value={draft} maxLength={BOSS_NAME_MAX} placeholder={t('boss.defaultName')} data-boss-name className="set-field"
              onChange={(e) => { setDraft(e.target.value); updateBossPreferences({ name: e.target.value }) }} />
          </label>
          <Row label={t('boss.look')}>
            <Choices label={t('boss.look')} className="set-segments" attribute="data-boss-look-option" value={look} onChange={(id) => updateBossPreferences({ look: id })}
              options={BOSS_LOOKS.map((id) => ({ id, name: t(`boss.looks.${id}`), picture: <b style={{ backgroundColor: BOSS_SUITS[id] }} /> }))} />
          </Row>
        </div>
      )}
    </>
  )
}

function CharactersGroup() {
  const { officePet, toggleOfficePet, petType, setPetType } = useSettings('officePet', 'toggleOfficePet', 'petType', 'setPetType')
  return (
    <>
      <Section><BossSettings /></Section>
      <Section>
        <SwitchRow label={t('settings.pet')} checked={officePet} onChange={toggleOfficePet} />
        {officePet && (
          <div className="set-indent">
            <Choices label={t('settings.petSkin')} className="set-cards set-pets" value={petType} onChange={setPetType}
              options={PET_TYPES.map((id) => ({
                id,
                name: t(`settings.skin.${id}`),
                picture: <svg viewBox="-20 -13 40 22" aria-hidden="true"><PetSprite type={id} mode={PET_MODES.WANDER} reducedMotion /></svg>,
              }))} />
          </div>
        )}
      </Section>
    </>
  )
}

// A native select brings the arrow keys, type-ahead and screen reader output (spec: language-setting).
export function LanguageSetting() {
  const preference = useLanguagePreference()
  return (
    <label className="set-row">
      <span>{t('settings.language')}</span>
      <select value={preference} onChange={(e) => setLocale(e.target.value)} data-language-setting className="set-field">
        <option value={AUTO}>{t('settings.languageAuto')}</option>
        {languageChoices().map(({ code, name }) => <option key={code} value={code} lang={code}>{name}</option>)}
      </select>
    </label>
  )
}

function NotificationSetting() {
  const [state, setState] = useState(getNotificationState)
  const asked = useRef(false)
  const answer = useRef(null)
  // The answer takes the place of the button, and with it the focus that would fall to the page.
  useEffect(() => { if (asked.current && document.activeElement === document.body) answer.current?.focus() }, [state])
  const ask = async () => {
    asked.current = true
    setState(await requestNotificationPermission())
  }
  if (state === 'unsupported') return null
  return (
    <Row label={t('settings.notifications')} help={state === 'denied' && t('settings.notificationsBlocked')}>
      {state === 'default'
        ? <button type="button" className="set-button" onClick={ask}>{t('settings.enable')}</button>
        : <span ref={answer} tabIndex={-1} className="set-value">{state === 'granted' ? t('settings.on') : t('settings.blocked')}</span>}
    </Row>
  )
}

function GeneralGroup() {
  const { soundscapeEnabled, toggleSoundscape } = useSettings('soundscapeEnabled', 'toggleSoundscape')
  const cozyEnabled = useCozyInteractions()
  return (
    <>
      <Section>
        <LanguageSetting />
        <NotificationSetting />
      </Section>
      <Section>
        {/* The toggle is the mute (AVO-122). */}
        <SwitchRow label={t('settings.soundscape')} checked={soundscapeEnabled} onChange={toggleSoundscape} />
        <SwitchRow label={t('cozy.enable')} help={t('cozy.help')} checked={cozyEnabled} onChange={setCozyInteractionsEnabled} />
      </Section>
    </>
  )
}

const total = (ledger) => Object.values(ledger?.counts || {}).reduce((sum, count) => sum + count, 0)

function HelpGroup({ platform, showTest, onShowTest }) {
  const { dailyDoneLedger, dailyBlockedLedger, tokens } = useSettings('dailyDoneLedger', 'dailyBlockedLedger', 'tokens')
  const lang = useLocale()
  const number = (value) => value.toLocaleString(lang)
  const facts = [
    [t('settings.doneToday'), number(total(dailyDoneLedger))],
    [t('settings.blockedToday'), number(total(dailyBlockedLedger))],
    ...(tokens ? [[t('settings.contextTokens'), number(tokens.ctx)], [t('settings.outputTokens'), number(tokens.out)]] : []),
    ...(tokens?.model ? [[t('settings.model'), tokens.model]] : []),
    [t('settings.platform'), t(`ui.platforms.${platform}`, platform)],
  ]
  return (
    <>
      <Section title={t('onboarding.shortcuts')}>
        <dl className="set-facts">
          {[
            [t('settings.shortcuts.pause'), [t('settings.shortcuts.space')]],
            [t('settings.shortcuts.language'), ['L']],
            [t('settings.shortcuts.inspect'), t('settings.shortcuts.click')],
            [t('settings.shortcuts.walk'), ['↑', '↓', '←', '→'], ['W', 'A', 'S', 'D']],
            [t('settings.shortcuts.talk'), ['E']],
          ].map(([action, ...sets]) => (
            <div key={action}>
              <dt>{action}</dt>
              <dd>{sets.map((keys) => (typeof keys === 'string' ? keys : <span key={keys[0]}>{keys.map((key) => <kbd key={key}>{key}</kbd>)}</span>))}</dd>
            </div>
          ))}
        </dl>
      </Section>
      <Section title={t('settings.numbers')}>
        <dl className="set-facts">
          {facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
      </Section>
      <Section title={t('settings.developers')}>
        <SwitchRow label={t('settings.testPanel')} checked={showTest} onChange={onShowTest} />
      </Section>
    </>
  )
}

const GROUPS = { office: OfficeGroup, look: LookGroup, characters: CharactersGroup, general: GeneralGroup, help: HelpGroup }

// `onClose` also returns the focus to the gear. Escape, outside clicks and the first focus are in ControlPanel.
export default function SettingsPanel({ panelRef, onClose, waiting, ...rest }) {
  const [group, setGroup] = useState(() => openingGroup(waiting))
  const Group = GROUPS[group]
  const choose = (key) => { setGroup(key); rememberGroup(key) }
  const onKeyDown = (event) => {
    const next = stepIn(SETTINGS_GROUPS, group, event)
    if (!next) return
    event.preventDefault()
    choose(next)
    event.currentTarget.children[SETTINGS_GROUPS.indexOf(next)].focus()
  }
  return (
    <div ref={panelRef} role="dialog" aria-labelledby="set-title" data-settings-panel className="set-panel" style={SETTINGS_PANEL_STYLE}>
      <h2 id="set-title">{t('aria.settings')}</h2>
      <div className="set-body">
        <div role="tablist" aria-labelledby="set-title" aria-orientation="vertical" className="set-tabs" onKeyDown={onKeyDown}>
          {SETTINGS_GROUPS.map((key) => (
            <button key={key} type="button" role="tab" id={`set-tab-${key}`} data-settings-tab={key} aria-selected={key === group}
              aria-controls={key === group ? 'set-group' : undefined} tabIndex={key === group ? 0 : -1} onClick={() => choose(key)}>
              <Icon name={key} /><span>{t(`settings.groups.${key}`)}</span>
            </button>
          ))}
        </div>
        {/* The key starts every group at its top. Help is mostly text, so it takes the focus to be scrolled. */}
        <div key={group} role="tabpanel" id="set-group" aria-labelledby={`set-tab-${group}`} data-settings-group={group}
          tabIndex={group === 'help' ? 0 : undefined} className="set-group">
          <Group {...rest} />
        </div>
      </div>
      {/* Last in the order of Tab, after the content. */}
      <button type="button" className="set-close" onClick={onClose} aria-label={t('settings.close')} title={t('settings.close')} data-settings-close><Icon name="close" /></button>
    </div>
  )
}
