/**
 * The served-document verdict for the clean-profile smoke (L2 诊断 D3/U1).
 *
 * "No activation error" only proves the loader did not shout. The receiver's
 * first screen is the boot document, and it must carry the pack's client module
 * or the page installs without a BizSim surface. This module turns that into a
 * pure, testable verdict so the smoke's green is an assertion, not an absence.
 */

/** The client module id the pack registers in the boot payload. */
export const CLIENT_ENTRY = 'dsh-bizsim-pack/client.js';

/**
 * @param {{status: number, body?: string}} page the document the launcher served
 * @returns {string[]} one line per problem; empty when the surface is mounted
 */
export function bootPayloadProblems({ status, body } = {}) {
  const problems = [];
  if (status !== 200) {
    problems.push(`the Web surface answered ${status}, not 200`);
    return problems;
  }
  if (!String(body ?? '').includes(CLIENT_ENTRY)) {
    problems.push(`the boot payload does not ship ${CLIENT_ENTRY}: the host rows composed but the page never mounts BizSim`);
  }
  return problems;
}
