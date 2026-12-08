import { test } from 'vitest'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { expandHome, isGlobalHome, resolveHome } from '../../packages/bizsim-pack/scripts/bsim/env.ts'

function withEnv(env: Record<string, string | undefined>, fn: () => unknown) {
  const previous: Record<string, string | undefined> = { BSIM_HOME: process.env.BSIM_HOME, DSH_HOME: process.env.DSH_HOME }
  for (const key of ['BSIM_HOME', 'DSH_HOME']) {
    if (env[key] === undefined) Reflect.deleteProperty(process.env, key)
    else process.env[key] = env[key]
  }
  try {
    return fn()
  } finally {
    for (const key of ['BSIM_HOME', 'DSH_HOME']) {
      if (previous[key] === undefined) Reflect.deleteProperty(process.env, key)
      else process.env[key] = previous[key] ?? ''
    }
  }
}

test('an unset or blank home falls back to the DSH default, never the cwd', () => {
  for (const env of [{}, { DSH_HOME: '' }, { DSH_HOME: '   ' }]) {
    withEnv(env, () => {
      assert.equal(resolveHome({}), path.join(os.homedir(), '.dsh'))
      assert.equal(isGlobalHome(resolveHome({})), true)
    })
  }
})

test('the home expands the same narrow tilde form DSH accepts', () => {
  withEnv({ DSH_HOME: '~/bizsim-home' }, () => {
    assert.equal(resolveHome({}), path.join(os.homedir(), 'bizsim-home'))
  })
  withEnv({}, () => {
    assert.equal(resolveHome({ home: '~' }), os.homedir())
    assert.equal(expandHome('~alice/x'), '~alice/x')
  })
})

test('BSIM_HOME wins, but a blank BSIM_HOME falls through to DSH_HOME', () => {
  withEnv({ BSIM_HOME: '/tmp/bsim-home', DSH_HOME: '/tmp/dsh-home' }, () => {
    assert.equal(resolveHome({}), '/tmp/bsim-home')
  })
  withEnv({ BSIM_HOME: '   ', DSH_HOME: '~/dsh-home' }, () => {
    assert.equal(resolveHome({}), path.join(os.homedir(), 'dsh-home'))
  })
})

test('a relative home resolves against the cwd like DSH', () => {
  withEnv({ DSH_HOME: 'relative-home' }, () => {
    assert.equal(resolveHome({}), path.resolve('relative-home'))
  })
})
