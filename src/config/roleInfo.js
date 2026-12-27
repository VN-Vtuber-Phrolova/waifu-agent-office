// Display names for the activity role a hook reports.
export const ROLE_INFO = {
  pm: { name: 'PM', duty: 'Phân tích, lập kế hoạch' },
  arch: { name: 'Kiến trúc', duty: 'Thiết kế kiến trúc' },
  dev: { name: 'Developer', duty: 'Viết và sửa code' },
  qa: { name: 'QA', duty: 'Kiểm thử, review' },
  ops: { name: 'DevOps', duty: 'Chạy lệnh, triển khai' },
  res: { name: 'Research', duty: 'Đọc code, tra cứu' },
  gate: { name: 'Gatekeeper', duty: 'Kiểm tra, phê duyệt' },
  designer: { name: 'Designer', duty: 'Giao diện, hình ảnh' },
}

export function describeAgent(id, ext) {
  const role = ROLE_INFO[ext?.duty] || ROLE_INFO[id.split('~').pop()] || ROLE_INFO.dev
  if (ext?.displayName) {
    const vendor = ext.vendor === 'codex' ? 'Codex' : ext.vendor === 'claude' ? 'Claude' : ext.vendor
    return { title: `${ext.displayName} · ${vendor}`, duty: role.name }
  }
  const tool = ext?.vendor === 'codex' ? 'Codex' : 'Claude'
  return { title: `${tool}${ext?.isSub ? ' · sub' : ''} · ${role.name}`, duty: role.duty }
}

// Only composite "session~role" ids are real running agents; bare ids are the decorative roster.
export const isRunningAgentId = (id) => id.includes('~')
