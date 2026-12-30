import React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useOfficeStore, STATUS_COLORS } from '../systems/store'
import { describeAgent, isRunningAgentId } from '../config/roleInfo.js'
import { t, useLocale } from '../i18n'
import { agentLineLabel, blockedReasonGlyph, blockedReasonLabel } from './controlPanelLabels.js'

export default function RunningAgents() {
  useLocale()
  const externalStatus = useOfficeStore(useShallow((s) => s.externalStatus))
  const ids = Object.keys(externalStatus).filter(isRunningAgentId).sort()
  const heading = t('ui.runningAgents', 'Running agents: {0}').replace('{0}', String(ids.length))
  return (
    <section className="roster" aria-label={heading}>
      <strong className="text-gray-800 dark:text-gray-100">{heading}</strong>
      {ids.map((id) => {
        const ext = externalStatus[id]
        const { title, duty } = describeAgent(id, ext)
        const session = id.split('~')[0]
        const detail = blockedReasonLabel(ext) || ext.label
        const status = t(`statusLabels.${ext.status}`, ext.status)
        const activity = agentLineLabel(ext, t)
        return (
          <div key={id} className={`pill ${ext.vendor === 'codex' ? 'pill-lilac' : 'pill-orange'}`} title={detail ? `${session} · ${detail}` : session}>
            <span className="inline-block w-1.5 h-1.5 rounded-full mr-1.5" style={{ backgroundColor: STATUS_COLORS[ext.status] || '#888' }} aria-hidden="true" />
            <b>{title}</b> {duty} · {[blockedReasonGlyph(ext), status].filter(Boolean).join(' ')}{activity !== status && ` · ${activity}`}
          </div>
        )
      })}
    </section>
  )
}
