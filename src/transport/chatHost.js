// The two chat calls of the desktop host (docs/specs/office-chat.md, "Host interface"), or null in the
// web version, which has no way to reach an agent.
// False only in the web build. That build has no host, so the code for messages is left out of it.
export const CHAT_BUILT_IN = import.meta.env.MODE !== 'production'

const tauri = import.meta.env.MODE === 'desktop' && window.__TAURI__?.core

export const chatHost = (import.meta.env.MODE === 'desktop' && window.officeChat) || (tauri ? {
  send: (session, text) => tauri.invoke('chat_send', { session, text }),
  read: (session) => tauri.invoke('chat_read', { session }),
} : null)
