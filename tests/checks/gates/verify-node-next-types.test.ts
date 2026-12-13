import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, test } from 'vitest'
import { fileURLToPath } from 'node:url'
import { checkNodeNextTypes, checkNodeNextTypesAsync } from '../../../checks/gates/verify-node-next-types.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

function makeFixturePack(): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-nodenext-gate-'))
  const packDir = path.join(tmp, 'packages/bizsim-pack')
  fs.mkdirSync(path.join(packDir, 'lib/types/src'), { recursive: true })
  fs.writeFileSync(path.join(packDir, 'package.json'), `${JSON.stringify({
    name: 'dsh-bizsim-pack',
    version: '0.6.0',
    type: 'module',
    main: './lib/index.js',
    types: './lib/types/src/index.d.ts',
    exports: {
      '.': {
        types: './lib/types/src/index.d.ts',
        default: './lib/index.js',
      },
    },
  }, null, 2)}\n`, 'utf8')
  return tmp
}

test('verify-node-next-types fails RED when declarations are missing', () => {
  const tmp = makeFixturePack()
  try {
    const res = checkNodeNextTypes(tmp)
    assert.equal(res.ok, false)
    assert.match(res.errors.join('\n'), /missing packages\/bizsim-pack\/lib\/types\/src\/index\.d\.ts/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify-node-next-types fails RED on extensionless relative specifiers and bare .. in .d.ts', () => {
  const tmp = makeFixturePack()
  try {
    const typesSrc = path.join(tmp, 'packages/bizsim-pack/lib/types/src')
    const nestedDir = path.join(typesSrc, 'nested')
    fs.mkdirSync(nestedDir, { recursive: true })
    fs.writeFileSync(path.join(typesSrc, 'helper.d.ts'), 'export declare const helper: string;\n', 'utf8')
    fs.writeFileSync(path.join(nestedDir, 'bad.d.ts'), 'export * from \'..\';\n', 'utf8')
    fs.writeFileSync(path.join(typesSrc, 'index.d.ts'), 'export { helper } from \'./helper\';\n', 'utf8')

    const res = checkNodeNextTypes(tmp)
    assert.equal(res.ok, false)
    const joined = res.errors.join('\n')
    assert.match(joined, /extensionless relative declaration specifier "\.\/helper"/)
    assert.match(joined, /extensionless relative declaration specifier "\.\."/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

test('verify-node-next-types fails RED when .d.ts references non-shipped .mjs/.mts/.d.mts declaration', () => {
  const tmp = makeFixturePack()
  try {
    const typesSrc = path.join(tmp, 'packages/bizsim-pack/lib/types/src')
    fs.writeFileSync(path.join(typesSrc, 'legacy.d.mts'), 'export declare const x: number;\n', 'utf8')
    fs.writeFileSync(path.join(typesSrc, 'index.d.ts'), 'export { x } from \'./legacy.mjs\';\n', 'utf8')

    const res = checkNodeNextTypes(tmp)
    assert.equal(res.ok, false)
    assert.match(res.errors.join('\n'), /shipped \.d\.ts references non-shipped declaration specifier "\.\/legacy\.mjs"/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})

describe.concurrent('NodeNext tsc consumer checks', () => {
  test('verify-node-next-types fails RED when NodeNext consumer typecheck hits broken declaration type', { timeout: 120_000 }, async () => {
    const tmp = makeFixturePack()
    try {
      const typesSrc = path.join(tmp, 'packages/bizsim-pack/lib/types/src')
      fs.writeFileSync(path.join(typesSrc, 'index.d.ts'), 'export declare const broken: NonExistentType;\n', 'utf8')

      const res = await checkNodeNextTypesAsync(tmp)
      assert.equal(res.ok, false)
      const joined = res.errors.join('\n')
      assert.match(joined, /NodeNext consumer typecheck failed/)
      assert.match(joined, /NonExistentType/)
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })

  test('verify-node-next-types passes GREEN on valid NodeNext declarations and real repo', { timeout: 120_000 }, async () => {
    const tmp = makeFixturePack()
    try {
      const typesSrc = path.join(tmp, 'packages/bizsim-pack/lib/types/src')
      fs.writeFileSync(path.join(typesSrc, 'helper.d.ts'), 'export declare const helper: string;\n', 'utf8')
      fs.writeFileSync(
        path.join(typesSrc, 'index.d.ts'),
        'export { helper } from \'./helper.js\';\nexport declare const name = "bizsim-host";\n',
        'utf8',
      )

      const [fixtureRes, repoRes] = await Promise.all([
        checkNodeNextTypesAsync(tmp),
        checkNodeNextTypesAsync(ROOT),
      ])
      assert.deepEqual(fixtureRes, { ok: true, errors: [] })
      assert.deepEqual(repoRes, { ok: true, errors: [] })
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  })
})
