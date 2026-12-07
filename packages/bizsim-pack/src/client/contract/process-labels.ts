export function subagentChatAddress(parentSessionId?: string | null, childSessionId?: string | null, mode?: string | null): string {
  const validMode = mode === 'one-shot' || mode === 'continuable' ? mode : 'unknown'
  return `dsh-resource://subagentchat/session/${encodeURIComponent(childSessionId ?? '')}`
    + `?parent=${encodeURIComponent(parentSessionId ?? '')}`
    + `&mode=${encodeURIComponent(validMode)}`
}
