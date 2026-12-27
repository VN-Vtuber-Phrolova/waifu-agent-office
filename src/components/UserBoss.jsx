import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useOfficeStore } from '../systems/store'
import { charName, t, useLocale } from '../i18n'
import { subscribeBossPreferences, isBossModeOn } from '../systems/bossPreferences.js'
import { BOSS_SPEED, BOSS_START, followRoute, pickTarget, planRoute, stepBoss } from '../systems/bossMotion.js'
import { VISITOR_FEET_OFFSET } from '../systems/visitorRoutes.js'
import { computeLabelScale } from './AgentCharacter'
import { bossKeyAction, heldDirection } from './bossInput.js'
import { useBossPreferences } from './useBossPreferences.js'
import { openChat, useOfficeChat } from './OfficeChat.jsx'
import BossSprite from './BossSprite.jsx'

// The user's own character (ADR-014): user input, not an agent. It reads the agent store and never
// writes to it.

// In no store and not saved. Kept here so that the roster view, which unmounts the scene, does not
// lose it. Leaving Boss mode forgets it.
let position = null
subscribeBossPreferences(() => { if (!isBossModeOn()) position = null })

// The agent in range, shared with the prompt (drawn above everyone) and the live region (HTML).
let target = { id: null, blocked: false }
const targetListeners = new Set()
function setTarget(id, blocked) {
  if (target.id === id && target.blocked === blocked) return
  target = { id, blocked }
  targetListeners.forEach((listener) => listener())
}
const subscribeTarget = (listener) => { targetListeners.add(listener); return () => targetListeners.delete(listener) }
const useTarget = () => useSyncExternalStore(subscribeTarget, () => target, () => target)

const agentName = (id) => useOfficeStore.getState().externalStatus[id]?.displayName || charName(id)

// Settings, the inspector, the postcard and the chat are dialogs. While one is open the Boss stands still.
export const isDialogOpen = () => Boolean(document.querySelector('[role="dialog"]'))
// The same without the inspector (an SVG <g>) and the chat. The prompt reads those from their stores,
// because a check that runs only now and then would leave it on screen for a moment after it is used.
const isPanelOpen = () => Boolean(document.querySelector('[role="dialog"]:not(g, [data-office-chat])'))

// `walkRef.current(point)` walks the Boss to a clicked scene point.
export default function UserBoss({ walkRef, onFeetY }) {
  const lang = useLocale()
  const { name, look } = useBossPreferences()
  const sceneScale = useOfficeStore((s) => s.sceneScale)
  const bounds = useOfficeStore((s) => s.sceneBounds)
  const [view, setView] = useState(() => ({ ...(position ||= { ...BOSS_START }), left: false, walking: false }))
  const held = useRef(new Set())
  const route = useRef([])

  useEffect(() => {
    let frame = null
    let last = null

    const refreshTarget = () => {
      const { agents, externalStatus } = useOfficeStore.getState()
      setTarget(pickTarget(position, agents, externalStatus), isPanelOpen())
    }
    const moveTo = (next, walking) => {
      const dx = next.x - position.x
      const moved = dx !== 0 || next.y !== position.y
      position = { x: next.x, y: next.y }
      setView((v) => ({ ...position, left: dx ? dx < 0 : v.left, walking: walking && moved }))
      if (moved) onFeetY(position.y)
      refreshTarget()
    }
    const stop = () => { held.current.clear(); route.current = [] }
    const tick = (now) => {
      const distance = last === null ? 0 : BOSS_SPEED * Math.min((now - last) / 1000, 0.1)
      last = now
      if (isDialogOpen()) stop()
      if (held.current.size) {
        moveTo(stepBoss(position, heldDirection(held.current), distance), true)
      } else if (route.current.length) {
        const { pos, rest } = followRoute(position, route.current, distance)
        route.current = rest
        moveTo(pos, true)
      } else {
        frame = last = null
        moveTo(position, false)
        return
      }
      frame = requestAnimationFrame(tick)
    }
    const wake = () => { if (frame === null) frame = requestAnimationFrame(tick) }

    walkRef.current = (point) => {
      const path = planRoute(position, point)
      if (!path) return
      if (useOfficeStore.getState().reducedMotion) {
        route.current = []
        moveTo(path[path.length - 1], false)
      } else {
        route.current = path.slice(1)
        wake()
      }
    }
    const onKeyDown = (e) => {
      const action = bossKeyAction(e, isDialogOpen())
      if (!action) return
      if (action === 'open') {
        refreshTarget()
        if (!target.id || e.repeat) return
        e.preventDefault()
        openChat(target.id)
        return
      }
      e.preventDefault() // arrows also scroll
      route.current = []
      held.current.add(e.code)
      wake()
    }
    const onKeyUp = (e) => { held.current.delete(e.code) }
    const onBlur = () => { held.current.clear() }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', onBlur)
    const unsubscribe = useOfficeStore.subscribe((s, prev) => {
      if (s.agents !== prev.agents || s.externalStatus !== prev.externalStatus) refreshTarget()
    })
    const poll = setInterval(refreshTarget, 200) // notices dialogs, which live outside the store
    onFeetY(position.y)
    refreshTarget()
    // React's development mode runs this twice when the Boss changes place in the paint order, so a
    // walk in progress has to continue.
    if (held.current.size || route.current.length) wake()
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', onBlur)
      unsubscribe()
      clearInterval(poll)
      if (frame !== null) cancelAnimationFrame(frame)
      walkRef.current = null
      setTarget(null, false)
    }
  }, [walkRef, onFeetY])

  const reducedMotion = useOfficeStore((s) => s.reducedMotion)
  const label = name || t('boss.defaultName')
  const scale = computeLabelScale(sceneScale)
  // Rough half width of the 8-unit label, to keep it inside the scene.
  const half = Array.from(label).reduce((w, ch) => w + (ch.codePointAt(0) > 0x2E7F ? 8 : 5), 0) / 2 * scale
  const labelX = Math.max(bounds.minX + half + 2, Math.min(bounds.minX + bounds.w - half - 2, view.x))
  const below = view.y + 14 * scale < bounds.minY + bounds.h

  return (
    <g data-boss="user" data-boss-look={look} data-walking={view.walking ? '1' : '0'} lang={lang}
      role="img" aria-label={label} pointerEvents="none">
      <g transform={`translate(${view.x}, ${view.y - VISITOR_FEET_OFFSET.boss}) scale(${view.left ? -1.35 : 1.35}, 1.35)`} data-boss-body="1">
        <BossSprite look={look} bob={view.walking && !reducedMotion} />
      </g>
      <g transform={`translate(${labelX}, ${below ? view.y + 5 : view.y - 44}) scale(${scale})`}>
        <text y={7} textAnchor="middle" fontSize="8" fontWeight="700" fontFamily="'Segoe UI', sans-serif"
          fill="#1F3A5F" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" paintOrder="stroke">{label}</text>
      </g>
    </g>
  )
}

const PROMPT_W = 66, PROMPT_H = 18

// Drawn after everyone, so no character covers it.
export function BossPrompt() {
  useLocale()
  const { id, blocked } = useTarget()
  const inspecting = useOfficeStore((s) => Boolean(s.agents[s.selectedAgent]))
  const at = useOfficeStore((s) => (id ? s.agents[id]?.position : null))
  const sceneScale = useOfficeStore((s) => s.sceneScale)
  const bounds = useOfficeStore((s) => s.sceneBounds)
  const chatting = useOfficeChat().target !== null
  if (!id || !at) return null
  const scale = computeLabelScale(sceneScale)
  const w = PROMPT_W * scale, h = PROMPT_H * scale
  const x = Math.max(bounds.minX + 2, Math.min(bounds.minX + bounds.w - w - 2, at.x - w / 2))
  const y = Math.max(bounds.minY + 2, at.y - 51 - 14 * scale - h) // above the agent's name tag
  const open = (e) => { e.stopPropagation(); openChat(id) }
  return (
    <g data-boss-prompt={id} role="button" tabIndex={0}
      // Hidden, not removed, so that focus can come back to it.
      style={{ cursor: 'pointer', display: blocked || inspecting || chatting ? 'none' : undefined }}
      aria-label={t('boss.promptAria').replace('{0}', () => agentName(id))}
      transform={`translate(${x}, ${y}) scale(${scale})`} onClick={open}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        if (!e.repeat) open(e)
      }}>
      <rect width={PROMPT_W} height={PROMPT_H} rx={6} fill="#1F3A5F" stroke="#fff" strokeWidth="1.2" />
      <rect x={4} y={3.5} width={11} height={11} rx={2.5} fill="#fff" />
      <text x={9.5} y={12} textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#1F3A5F" fontFamily="'Segoe UI', sans-serif">E</text>
      <text x={40} y={12.2} textAnchor="middle" fontSize="8.5" fontWeight="600" fill="#fff" fontFamily="'Segoe UI', sans-serif">{t('boss.prompt')}</text>
    </g>
  )
}

// HTML, outside the SVG. Waits a little so that walking past a row of desks stays quiet.
const ANNOUNCE_AFTER_MS = 500
export function BossLiveRegion() {
  useLocale()
  const { id } = useTarget()
  const [text, setText] = useState('')
  useEffect(() => {
    setText('')
    if (!id) return
    const timer = setTimeout(() => {
      setText(t('boss.inRange').replace('{0}', () => agentName(id)))
    }, ANNOUNCE_AFTER_MS)
    return () => clearTimeout(timer)
  }, [id])
  return <span className="sr-only" role="status" aria-live="polite" data-boss-live>{text}</span>
}
