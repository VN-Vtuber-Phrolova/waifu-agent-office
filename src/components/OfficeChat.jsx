import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useOfficeStore } from '../systems/store'
import { charName, t, useLocale } from '../i18n'
import { describeAgent } from '../config/roleInfo.js'
import { officeChat } from '../systems/officeChat.js'
import { CHAT_BUILT_IN } from '../transport/chatHost.js'
import { countChars, MESSAGE_MAX, messageText, pageText } from '../systems/chatText.mjs'
import { formatTimeAgo } from '../utils/formatTime'

// The dialogue box (docs/design/office-chat.md). A character's name plate appears only above text the
// agent really wrote. Everything the app says is narration, without a plate and in italics.

const LETTER_MS = 30

export const useOfficeChat = () => useSyncExternalStore(officeChat.subscribe, officeChat.getSnapshot, officeChat.getSnapshot)

// Opens the box for an agent. It keeps this name and look, even when the agent leaves the office.
export function openChat(id) {
  const ext = useOfficeStore.getState().externalStatus[id]
  officeChat.open({
    id,
    session: id.split('~')[0],
    identity: { duty: ext?.duty, displayName: ext?.displayName, vendor: ext?.vendor, isSub: ext?.isSub },
    name: ext?.displayName || charName(id),
    title: describeAgent(id, ext).title,
    vendor: ext?.vendor === 'codex' ? 'codex' : 'claude',
    chat: ext?.chat === true,
  })
}

// Enter sends and Shift+Enter adds a line. While an input method is composing, keys belong to it.
export function fieldKey(event) {
  const composing = event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229
  if (composing) return 'compose'
  return event.key === 'Enter' && !event.shiftKey ? 'send' : null
}

const say = (key, name, other = '') => t(`officeChat.${key}`).replace('{0}', () => name).replace('{1}', () => other)

function noteText({ key, reason, other, full }, { id, name }) {
  if (key !== 'status') return say(`note.${key}${reason ? `_${reason}` : ''}`, name, other)
  const { agents, externalStatus } = useOfficeStore.getState()
  const ext = externalStatus[id]
  if (!agents[id]) return say('gone', name)
  const status = say('note.status', name, t(`statusLabels.${agents[id].status}`, agents[id].status))
  const since = full && ext?.changedAt && Date.now() - ext.changedAt > 60000
  return since ? `${status} ${say('since', name, formatTimeAgo(ext.changedAt, { compact: true }))}` : status
}

// Text that appears letter by letter. The first press shows all of it, the next one moves on.
function Page({ text, narration, last, onNext }) {
  const letters = Array.from(text)
  const [shown, setShown] = useState(() => (useOfficeStore.getState().reducedMotion ? letters.length : 0))
  const typing = shown < letters.length
  useEffect(() => {
    if (!typing) return
    const start = Date.now() - shown * LETTER_MS
    const timer = setInterval(() => setShown(Math.min(letters.length, Math.floor((Date.now() - start) / LETTER_MS))), LETTER_MS)
    return () => clearInterval(timer)
  }, [typing])
  return (
    <button type="button" data-autofocus data-chat-text aria-label={t('officeChat.next')}
      className="chat-page"
      onClick={() => (typing ? setShown(letters.length) : onNext())}>
      <span>
        <span aria-hidden="true" className={narration ? 'chat-text chat-note' : 'chat-text'}>
          {letters.slice(0, shown).join('')}
        </span>
        {!typing && <span aria-hidden="true" className="chat-more">{last ? '■' : '▼'}</span>}
      </span>
    </button>
  )
}

// One message or one narration, page by page.
function Line({ text, narration, last, onEnd }) {
  const [page, setPage] = useState(0)
  const [all, setAll] = useState(false)
  const pages = pageText(text)
  return (
    <div className="chat-main">
      {all
        ? <div tabIndex={0} data-autofocus data-chat-all className="chat-text chat-all">{text}</div>
        : <Page key={page} text={pages[page] ?? ''} narration={narration} last={last && page + 1 >= pages.length}
            onNext={() => (page + 1 < pages.length ? setPage(page + 1) : onEnd())} />}
      <div className="chat-tools">
        {all && <button type="button" className="chat-button" onClick={onEnd}>{t('officeChat.next')}</button>}
        {!all && pages.length > 1 && <>
          <button type="button" className="chat-button" onClick={() => setAll(true)}>{t('officeChat.showAll')}</button>
          <span data-chat-page>{page + 1}/{pages.length}</span>
        </>}
      </div>
    </div>
  )
}

function Field({ target, draft }) {
  const length = countChars(messageText(draft))
  return (
    <form className="chat-main" onSubmit={(e) => { e.preventDefault(); officeChat.send() }}>
      <label htmlFor="office-chat-field" className="chat-note">{say('field', target.name)}</label>
      <textarea id="office-chat-field" data-autofocus rows={4} value={draft}
        onChange={(e) => officeChat.setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (fieldKey(e) !== 'send') return
          e.preventDefault()
          if (!e.repeat && length > 0 && length <= MESSAGE_MAX) officeChat.send()
        }}
        />
      <div className="chat-tools">
        <span data-chat-count className={length > MESSAGE_MAX ? 'chat-over' : undefined}>{length}/{MESSAGE_MAX}</span>
        <button type="button" className="chat-button" onClick={officeChat.back}>{t('officeChat.back')}</button>
        <button type="submit" className="chat-button" disabled={length < 1 || length > MESSAGE_MAX}>{t('officeChat.send')}</button>
      </div>
    </form>
  )
}

// Where focus goes back to: the agent, when the place itself is gone.
function giveFocusBack(opener, id) {
  if (opener === document.body) return
  const place = opener?.isConnected ? opener
    : [...document.querySelectorAll('[data-agent-id]')].find((agent) => agent.dataset.agentId === id)
  place?.focus({ preventScroll: true })
}

function ChatBox({ state }) {
  useLocale()
  useOfficeStore((s) => s.agents[state.target.id]?.status) // keeps the status line current
  const { target: saved, view, note, lines, turn, drafts } = state
  const target = saved.identity ? {
    ...saved,
    name: saved.identity.displayName || charName(saved.id),
    title: describeAgent(saved.id, saved.identity).title,
  } : saved
  const boxRef = useRef(null)
  const openerRef = useRef(null)
  const [read, setRead] = useState({ turn, line: 0 })
  const [said, setSaid] = useState('')
  const at = read.turn === turn ? read.line : 0 // each new set of lines starts at the first
  const line = view === 'lines' ? lines[at] : null
  const speaking = line && !line.key

  const narration = line || view === 'talk' ? '' : noteText(note, target)
  const full = line ? (speaking ? line.text : noteText(line, target)) : narration
  // The whole text at once, after the region exists, so that a screen reader hears it once.
  useEffect(() => { setSaid(full) }, [full])

  useEffect(() => {
    openerRef.current ??= document.activeElement // once: development mode runs effects twice, with focus already inside
    // Keys pressed while focus is outside the box, for example on the page itself, stay out of the scene.
    const guard = (e) => {
      if (boxRef.current?.contains(e.target)) return
      e.stopImmediatePropagation()
      e.preventDefault()
      if (e.key === 'Escape') officeChat.choose('leave')
      else boxRef.current?.focus()
    }
    window.addEventListener('keydown', guard, true)
    return () => {
      window.removeEventListener('keydown', guard, true)
      giveFocusBack(openerRef.current, target.id)
    }
  }, [])
  const focusInside = () => (boxRef.current.querySelector('[data-autofocus]') || boxRef.current).focus({ preventScroll: true })
  useEffect(focusInside, [view])
  useEffect(() => { if (!boxRef.current.contains(document.activeElement)) focusInside() })

  const onKeyDown = (e) => {
    e.stopPropagation() // Boss keys, Space and L listen on the window
    if (fieldKey(e) === 'compose') return
    const inText = e.target.tagName === 'TEXTAREA'
    if (e.key === 'Escape') {
      e.preventDefault()
      officeChat.choose('leave')
    } else if (e.repeat && !inText && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault() // a held key must not run through the pages or the menu
    } else if (e.key === 'Tab') {
      const stops = [...boxRef.current.querySelectorAll('button:not(:disabled), textarea, [tabindex="0"]')]
      const from = stops.indexOf(document.activeElement)
      if (e.shiftKey ? from <= 0 : from === stops.length - 1) {
        e.preventDefault()
        stops.at(e.shiftKey ? -1 : 0)?.focus()
      }
    } else if (e.target.dataset.chatOption && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
      e.preventDefault()
      const options = [...boxRef.current.querySelectorAll('[data-chat-option]')]
      const step = e.key === 'ArrowDown' ? 1 : -1
      options.at((options.indexOf(document.activeElement) + step) % options.length)?.focus()
    }
  }

  const options = view === 'menu' || view === 'failed' ? officeChat.options() : []
  return (
    <div className="chat-backdrop"
      onMouseDown={(e) => { if (!e.target.closest('button, textarea, [tabindex="0"]')) e.preventDefault() }}>
      <div ref={boxRef} role="dialog" aria-modal="true" aria-label={target.title} tabIndex={-1} data-office-chat={view} onKeyDown={onKeyDown}
        className="chat-box">
        <div className="chat-face">
          <img src={`/skins/${target.vendor}.png`} alt="" />
          {speaking && <span data-chat-name>{target.title}</span>}
        </div>
        <p className="sr-only" aria-live="polite" data-chat-live>{said}</p>
        <div className="chat-body">
          {CHAT_BUILT_IN && line && <Line key={`${turn}.${at}`} text={full} narration={!speaking} last={at + 1 === lines.length}
            onEnd={() => (at + 1 < lines.length ? setRead({ turn, line: at + 1 }) : officeChat.finish())} />}
          {CHAT_BUILT_IN && view === 'talk' && <Field target={target} draft={drafts[target.id] ?? ''} />}
          {narration && <p aria-hidden="true" data-chat-note={note.key} className="chat-main chat-note">{narration}</p>}
          {options.length > 0 && (
            <div className="chat-menu">
              {options.map((option, i) => (
                <button key={option} type="button" data-chat-option={option} data-autofocus={i === 0 ? '' : undefined}
                  onClick={() => officeChat.choose(option)}>{t(`officeChat.options.${option}`)}</button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// Left behind when the box is closed while a message is pending.
function PendingButton({ pending }) {
  useLocale()
  return (
    <button type="button" data-chat-pending={pending.status} onClick={() => officeChat.open(pending.target)}
      className="chat-button chat-pending">
      {say(`pending.${pending.status}`, pending.target.name)}
    </button>
  )
}

export default function OfficeChat() {
  const state = useOfficeChat()
  const { target, pending } = state
  if (target) return <ChatBox key={target.id} state={state} />
  return pending && <PendingButton pending={pending} />
}
