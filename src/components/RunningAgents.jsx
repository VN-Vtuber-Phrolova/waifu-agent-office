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
      <h3 className="set-heading">{heading}</h3>
      {ids.map((id) => {
        const ext = externalStatus[id]
        const { title, duty } = describeAgent(id, ext)
        const session = id.split('~')[0]
        const detail = blockedReasonLabel(ext) || ext.label
        const status = t(`statusLabels.${ext.status}`, ext.status)
        const activity = agentLineLabel(ext, t)
        return (
          <div key={id} className="pill" title={detail ? `${session} · ${detail}` : session}>
            <i style={{ backgroundColor: STATUS_COLORS[ext.status] || '#888' }} aria-hidden="true" />
            <span><b>{title}</b> {duty}</span>
            <span>{[blockedReasonGlyph(ext), status].filter(Boolean).join(' ')}{activity !== status && ` · ${activity}`}</span>
          </div>
        )
      })}
    </section>
  )
}
