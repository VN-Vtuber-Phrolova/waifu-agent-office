import React, { useId } from 'react'
import './ChibiScenes.css'

export function sceneFor(behavior, status, seated) {
  if (behavior === 'meeting' || behavior === 'whiteboard') return 'meeting'
  if (behavior === 'chat' || behavior === 'phone-call') return 'chat'
  if (behavior === 'nap' && status === 'idle') return 'nap'
  if (seated || behavior === 'typing') return 'code'
  return 'idle'
}

function Face({ blue, scene }) {
  const talking = scene === 'chat' || scene === 'meeting'
  return (
    <g transform={blue ? 'translate(653 609) rotate(-10)' : 'translate(624 568) rotate(-4)'}>
      <ellipse rx="75" ry="53" fill="#fff0ec" />
      {talking ? <g className="puppet-mouth">
        <path d="M-53 -22 Q0 -36 53 -22 Q41 54 0 44 Q-43 43 -53 -22" fill="#a64756" stroke="#783649" strokeWidth="7" />
        <ellipse cy="20" rx="29" ry="18" fill="#ff9f9d" />
      </g> : <path d="M-34 0 Q0 24 34 0" fill="none" stroke="#8b4653" strokeWidth="10" strokeLinecap="round" />}
    </g>
  )
}

function Speech({ meeting }) {
  return <g transform="translate(887 84)">
    <g className="puppet-bubble">
      <path d="M69 0 H275 Q355 0 355 77 V155 Q355 221 276 221 H143 L38 288 L61 221 Q0 212 0 144 V78 Q0 0 69 0" fill="#fff" />
      {meeting ? <path d="M65 164 L140 85 L205 139 L283 51 M214 51 H283 V120" fill="none" stroke="#4eae9e" strokeWidth="30" />
        : [90,178,266].map((x,i) => <circle key={x} className="puppet-dot" style={{animationDelay:`${i * .16}s`}} cx={x} cy="111" r="26" fill="var(--coat)" />)}
    </g>
  </g>
}

// Split along the knitted collar. The overlapping edges keep the neck covered during nods.
export function Puppet({ vendor, scene, lids }) {
  const id = useId().replace(/:/g, '')
  const blue = vendor === 'codex'
  const portrait = <image href={`/skins/${vendor}.png`} width="1254" height="1254" />
  return (
    <g className={`puppet puppet-${scene} puppet-${vendor}`} style={{
      '--coat': blue ? '#5964a3' : '#df8155', '--trim': blue ? '#78dce4' : '#ffb475',
    }} stroke="#54344a" strokeWidth="18" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        <clipPath id={id+'head'}><path d="M0 0H1254V738Q620 645 0 748Z" /></clipPath>
        <clipPath id={id+'body'}><path d="M0 709Q620 590 1254 700V1254H0Z" /></clipPath>
      </defs>
      <g clipPath={`url(#${id}body)`}>{portrait}</g>
      <g className="puppet-head" stroke="none">
        <g clipPath={`url(#${id}head)`}>{portrait}</g>
        {lids}
        <Face blue={blue} scene={scene} />
      </g>
      <Speech meeting={scene === 'meeting'} />
    </g>
  )
}
