#!/usr/bin/env node
/**
 * Static release-tag manifest check.
 *
 * Usage: tsx checks/release/tag-manifest.ts <tag> [--at-head]
 */
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { errorExitStatus, errorStderrOrMessage } from '../gates/lib.ts'

const REQUIRED_FILES = ['LICENSE', 'icon.svg', 'locale/*.json'] as const

interface ManifestShape {
  version?: unknown
  bin?: unknown
  dsh?: {
    bundle?: { patch?: unknown } | undefined
    client?: { platform?: unknown; inject?: unknown } | undefined
  } | undefined
  exports?: Record<string, unknown> | undefined
  files?: unknown
  engines?: {
    dsh?: unknown
    node?: unknown
  } | undefined
}

export function tagManifestProblems(manifest: unknown, tag: string): string[] {
  const problems: string[] = []
  const expected = tag.replace(/^v/, '')
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    return ['manifest is not an object']
  }
  const m = manifest as ManifestShape
  const versionText = typeof m.version === 'string' || typeof m.version === 'number' ? String(m.version) : ''
  if (versionText !== expected) {
    problems.push(`version ${versionText || '(missing)'} != tag ${expected}`)
  }
  if (m.bin !== undefined) {
    problems.push('bin is not allowed (the data CLI is a pack script, not a package bin)')
  }
  const patches = m.dsh?.bundle?.patch
  if (!Array.isArray(patches) || patches.length === 0) {
    problems.push('missing dsh.bundle.patch')
  }
  const client = m.dsh?.client
  if (!client || client.platform !== 'web' || !Array.isArray(client.inject) || client.inject.length === 0) {
    problems.push('missing dsh.client (platform web + inject list)')
  }
  for (const exportName of ['./client', './locale/*.json', './icon'] as const) {
    if (typeof m.exports?.[exportName] !== 'string') {
      problems.push(`missing exports["${exportName}"]`)
    }
  }
  const files = Array.isArray(m.files) ? m.files : []
  for (const required of REQUIRED_FILES) {
    if (!files.includes(required)) problems.push(`files does not include ${required}`)
  }
  if (typeof m.engines?.dsh !== 'string' || m.engines.dsh.trim() === '') {
    problems.push('missing engines.dsh')
  } else if (!/<\s*\d/.test(m.engines.dsh)) {
    problems.push('engines.dsh must declare a tested upper bound')
  }
  if (typeof m.engines?.node !== 'string' || m.engines.node.trim() === '') {
    problems.push('missing engines.node')
  }
  return problems
}

export function tagHeadProblems({
  tag,
  currentVersion,
  head,
  tagCommit,
  atHead = false,
  ancestor = true,
}: {
  tag: string
  currentVersion: string
  head: string
  tagCommit: string | null
  atHead?: boolean
  ancestor?: boolean
}): string[] {
  if (tag !== currentVersion) return []
  if (!tagCommit) return [`tag ${tag} does not resolve to a commit`]
  if (tagCommit === head) return []
  if (atHead) {
    return [`tag ${tag} points at ${tagCommit}, but HEAD is ${head}; release tags must point at the release commit`]
  }
  if (!ancestor) {
    return [`tag ${tag} points at ${tagCommit}, which is not an ancestor of HEAD ${head}`]
  }
  return []
}

export function readTagManifest(tag: string): unknown {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
  const raw = execFileSync('git', ['show', `${tag}:packages/bizsim-pack/package.json`], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  return JSON.parse(raw)
}

function main(): void {
  const args = process.argv.slice(2)
  const atHead = args.includes('--at-head')
  const tag = args.find(arg => !arg.startsWith('--'))
  if (!tag) {
    console.error('usage: tsx checks/release/tag-manifest.ts <tag> [--at-head]')
    process.exit(2)
  }
  let manifest: unknown
  try {
    manifest = readTagManifest(tag)
  } catch (error) {
    console.error(`tag ${tag}: cannot read packages/bizsim-pack/package.json: ${errorStderrOrMessage(error)}`)
    process.exit(1)
  }
  const problems = tagManifestProblems(manifest, tag)
  let behind = false
  try {
    const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
    const currentPkg = JSON.parse(fs.readFileSync(path.join(root, 'packages/bizsim-pack/package.json'), 'utf8')) as { version: string }
    const currentVersion = currentPkg.version
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
    const tagCommit = execFileSync('git', ['rev-list', '-n1', tag], { cwd: root, encoding: 'utf8' }).trim()
    let ancestor = true
    if (tagCommit !== head) {
      behind = true
      try {
        execFileSync('git', ['merge-base', '--is-ancestor', tagCommit, head], { cwd: root, stdio: 'ignore' })
      } catch (error) {
        if (errorExitStatus(error) === 1) ancestor = false
        else throw error
      }
    }
    problems.push(...tagHeadProblems({ tag, currentVersion, head, tagCommit, atHead, ancestor }))
  } catch (error) {
    problems.push(`cannot check tag HEAD: ${errorStderrOrMessage(error)}`)
  }
  if (problems.length > 0) {
    console.error(`tag ${tag}: FAIL`)
    for (const problem of problems) console.error(`  - ${problem}`)
    process.exit(1)
  }
  console.log(`tag ${tag}: PASS${behind && !atHead ? ' (ancestor of HEAD; HEAD is ahead)' : ''}`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
