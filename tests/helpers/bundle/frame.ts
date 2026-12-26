import fs from 'node:fs'
import path from 'node:path'
import { bsim } from './env.ts'

/**
 * A filled H0 frame; the negative tests write their own broken variants.
 * @param {string} runDir
 * @param {{ evidence?: string }} [options]
 * @returns {void}
 */
export function writeFrame(runDir: string, options: { readonly evidence?: string } = {}): void {
  const evidence = options.evidence ?? 'bp_only'
  fs.writeFileSync(
    path.join(runDir, 'frame/GOAL.md'),
    [
      '# GOAL — fixture',
      '',
      '## Objective',
      '',
      'Decide whether the plan holds.',
      '',
      '## Intended outcome',
      '',
      'A defensible go/no-go.',
      '',
      '## Success measures',
      '',
      '| id | measure | target | horizon | owner |',
      '|---|---|---|---|---|',
      '| SM-1 | gross margin | 0.4 | 12 months | founder |',
      '',
      '## Fixed constraints',
      '',
      '| id | constraint | source |',
      '|---|---|---|',
      '| FC-1 | budget | BP |',
      '',
      '## Decision preferences',
      '',
      '| id | preference | tradeoff |',
      '|---|---|---|',
      '| DP-1 | speed | cost |',
      '',
      '## Decision owner',
      '',
      'founder',
      '',
      '## Non-goals',
      '',
      '- hiring',
      '',
      '## Risk posture',
      '',
      'balanced',
      '',
      '## Run posture',
      '',
      '| field | value | source | note |',
      '|---|---|---|---|',
      '| family | underwriting | derived | unit economics decide this plan |',
      `| evidence | ${evidence} | declared | |`,
      '| output | brief | declared | |',
      '',
    ].join('\n'),
    'utf8',
  )
  const runFile = path.join(runDir, 'RUN.md')
  fs.writeFileSync(
    runFile,
    fs.readFileSync(runFile, 'utf8').replace('TBD in H0.', 'Should the plan hold?'),
    'utf8',
  )
}

/**
 * A filled H0 frame plus a confirmed frame_run, for happy-path advances.
 * @param {string} runDir
 * @returns {void}
 */
export function confirmFrame(runDir: string): void {
  writeFrame(runDir)
  const result = bsim(['decide', runDir, '--type', 'frame_run', '--option', 'confirm', '--owner', 'operator'])
  if (result.status !== 0) throw new Error(`frame_run: ${result.stderr}`)
}
