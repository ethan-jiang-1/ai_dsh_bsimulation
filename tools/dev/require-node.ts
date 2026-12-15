#!/usr/bin/env node
/**
 * Refuse a Node runtime the repository does not support.
 *
 * `engines.node` is `^24.22.3 || >=26.13.1`; the shell on this machine may still be Node 22.
 * Every maintenance entry point calls this guard when it is the main module, so
 * a stale shell fails with the version and the fix instead of a downstream type
 * or test error. `preinstall` carries the same check for a fresh install.
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** The supported Node range, mirrored from `package.json#engines.node`. */
export const SUPPORTED_NODE_RANGE = '^24.22.3 || >=26.13.1'

/**
 * Return one message per unsupported Node version, empty when supported.
 * @param version - a `process.versions.node` string, or a fixture value
 */
export function nodeVersionProblems(version: string = process.versions.node): string[] {
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(version)
  if (!match) return [`cannot parse Node version ${JSON.stringify(version)}`]
  const major = Number(match[1])
  const minor = Number(match[2])
  const patch = Number(match[3])
  const supported = (major === 24 && (minor > 22 || (minor === 22 && patch >= 3)))
    || (major === 26 && (minor > 13 || (minor === 13 && patch >= 1)))
    || major > 26
  if (!supported) {
    return [`Node ${SUPPORTED_NODE_RANGE} is required; current ${version}; use nvm use 24.23.0`]
  }
  return []
}

/**
 * Exit 2 when the running Node is older than the repository floor.
 * @param version - a `process.versions.node` string, or a fixture value
 */
export function assertSupportedNode(version: string = process.versions.node): void {
  const problems = nodeVersionProblems(version)
  if (problems.length === 0) return
  process.stderr.write(`bizsim: ${problems.join('; ')}\n`)
  process.exit(2)
}

const isMain = process.argv[1] !== undefined
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) assertSupportedNode()
