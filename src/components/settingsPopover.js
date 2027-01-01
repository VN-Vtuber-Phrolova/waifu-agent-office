// AVO-208 / AVO-209: pure helpers for the settings panel (kept DOM-framework-free so they are unit-testable).

// The first-run card. Bounded to the viewport and scrollable when short. 7.25rem = gear (bottom-3 + 40px = 3.25rem) + gap
// (mb-2 = 0.5rem) + the collapsed Activity Feed toggle at the top-right (3.25rem) + 0.25rem of air.
export const SETTINGS_POPOVER_STYLE = { maxHeight: 'calc(100dvh - 7.25rem)', overflowY: 'auto' }

// The panel has one height for every group, so that it does not jump when the group changes.
export const SETTINGS_PANEL_STYLE = { height: 'min(460px, calc(100dvh - 7.25rem))' }

export const SETTINGS_GROUPS = ['office', 'look', 'characters', 'general', 'help']

let lastGroup = SETTINGS_GROUPS[0] // for this session only
export const rememberGroup = (key) => { lastGroup = key }
// Someone who waits for the user comes first, without changing which group was used last.
export const openingGroup = (waiting) => (waiting > 0 ? SETTINGS_GROUPS[0] : lastGroup)

const STEPS = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }
// The item that a key moves to in a list that wraps around, or null when the key is not for the list.
export function stepIn(ids, current, { key, ctrlKey, altKey, metaKey }) {
  if (ctrlKey || altKey || metaKey) return null
  if (key === 'Home') return ids[0]
  if (key === 'End') return ids.at(-1)
  if (!Object.hasOwn(STEPS, key)) return null
  return ids[(ids.indexOf(current) + STEPS[key] + ids.length) % ids.length]
}

// A mousedown on the gear is NOT "outside": the gear's own click toggles, so pre-closing would re-open it.
export function isOutsideSettings(target, menu, gear) {
  if (!menu) return false
  if (menu.contains(target)) return false
  if (gear && gear.contains(target)) return false
  return true
}

export function focusSelectedTab(panel) {
  const tab = panel && panel.querySelector('[role="tab"][aria-selected="true"]')
  if (!tab) return false
  tab.focus()
  return true
}

// Escape closes the panel and hands focus back to the gear.
export function handleSettingsKey(e, close, gear) {
  if (e.key !== 'Escape') return false
  // Settings listens on document, the agent inspector on window: stop here so one Escape closes
  // only the menu, not an inspector that is open underneath it.
  if (typeof e.stopPropagation === 'function') e.stopPropagation()
  close()
  if (gear && typeof gear.focus === 'function') gear.focus()
  return true
}
