/**
 * The served-document verdict for the clean-profile smoke (L2 诊断 D3/U1).
 */

/** The client module id the pack registers in the boot payload. */
export const CLIENT_ENTRY = 'dsh-bizsim-pack/client.js'

export function bootPayloadProblems({ status, body }: { status?: number | undefined; body?: string | undefined } = {}): string[] {
  const problems: string[] = []
  if (status !== 200) {
    problems.push(`the Web surface answered ${String(status)}, not 200`)
    return problems
  }
  if (!(body ?? '').includes(CLIENT_ENTRY)) {
    problems.push(`the boot payload does not ship ${CLIENT_ENTRY}: the host rows composed but the page never mounts BizSim`)
  }
  return problems
}
