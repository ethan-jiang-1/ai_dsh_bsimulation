/**
 * The cockpit-route verdict for the clean-profile smoke.
 *
 * The boot page proves the client bundle is served; this probe proves the host
 * half is actually ACTIVE by asking the installed profile for the workspace it
 * resolved. A PENDING `bizsim-hitl-answerer` row never registers `/bizsim/*`,
 * so the request answers 404 (or a login/document fallback) instead of JSON.
 */

import fs from 'node:fs'
import path from 'node:path'

/** The subset of the `/bizsim/workspace` response the verdict reads. */
export interface WorkspaceRouteResponse {
  readonly status?: number | undefined
  readonly body?: unknown
}

function canonical(file: string): string {
  const resolved = path.resolve(file)
  try {
    return fs.realpathSync(resolved)
  } catch {
    return resolved
  }
}

/**
 * Return the problems with a `/bizsim/workspace` probe, or an empty array.
 *
 * @param response - HTTP status plus the parsed JSON body (a string when the
 *   route answered a redirect or an error document instead of JSON).
 * @param expectedWorkspace - the workspace the smoke exported to the profile.
 */
export function workspaceRouteProblems(
  response: WorkspaceRouteResponse,
  expectedWorkspace: string,
): string[] {
  if (response.status !== 200) {
    return [
      `/bizsim/workspace answered ${String(response.status)}, not 200; `
      + 'the BizSim host row is not serving its cockpit routes (PENDING or missing)',
    ]
  }
  const body = response.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return ['/bizsim/workspace did not return a JSON object; the BizSim host row is not ACTIVE']
  }
  const workspace = (body as { workspace?: unknown }).workspace
  if (typeof workspace !== 'string' || workspace.trim() === '') {
    return ['/bizsim/workspace returned no workspace; the BizSim host row is not ACTIVE']
  }
  if (canonical(workspace) !== canonical(expectedWorkspace)) {
    return [
      `/bizsim/workspace returned ${JSON.stringify(workspace)}, `
      + `expected ${JSON.stringify(path.resolve(expectedWorkspace))}`,
    ]
  }
  return []
}
