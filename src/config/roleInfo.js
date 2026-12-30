import { t } from '../i18n.js'

// Activity roles a hook reports. Their names and duties are in the language files, under roles.
const ROLES = ['pm', 'arch', 'dev', 'qa', 'ops', 'res', 'gate', 'designer']

export function describeAgent(id, ext) {
  const role = [ext?.duty, id.split('~').pop()].find((name) => ROLES.includes(name)) ?? 'dev'
  if (ext?.displayName) {
    const vendor = ext.vendor === 'codex' ? 'Codex' : ext.vendor === 'claude' ? 'Claude' : ext.vendor
    return { title: `${ext.displayName} · ${vendor}`, duty: t(`roles.${role}.name`) }
  }
  const tool = ext?.vendor === 'codex' ? 'Codex' : 'Claude'
  return { title: `${tool}${ext?.isSub ? ' · sub' : ''} · ${t(`roles.${role}.name`)}`, duty: t(`roles.${role}.duty`) }
}

// Only composite "session~role" ids are real running agents; bare ids are the decorative roster.
export const isRunningAgentId = (id) => id.includes('~')
