import React from 'react'
import { useShallow } from 'zustand/react/shallow'
import { useOfficeStore } from '../systems/store'
import { describeAgent, isRunningAgentId } from '../config/roleInfo.js'

export default function RunningAgents() {
  const rows = useOfficeStore(useShallow((s) => Object.keys(s.externalStatus)
    .filter(isRunningAgentId)
    .sort()
    .map((id) => {
      const ext = s.externalStatus[id]
      const { title, duty } = describeAgent(id, ext)
      return [ext.vendor || 'claude', title, duty, ext.displayName ? ext.status : ext.label || ext.status, id.split('~')[0]].join('\u0001')
    })))
  return (
    <section className="roster" aria-label="Agent đang chạy">
      <strong>{rows.length} agent đang chạy</strong>
      {rows.map((row) => {
        const [vendor, title, duty, activity, session] = row.split('\u0001')
        return (
          <span key={`${session}-${title}-${activity}`} className={`pill ${vendor === 'codex' ? 'pill-lilac' : 'pill-orange'}`} title={session}>
            <b>{title}</b> {duty} · {activity}
          </span>
        )
      })}
    </section>
  )
}
