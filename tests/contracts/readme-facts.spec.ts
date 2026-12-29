import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/run.ts'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const manifest = JSON.parse(read('packages/bizsim-pack/package.json')) as { version: string; engines: { dsh: string } }
const readme = read('README.md')
const readmeEn = read('README.en.md')
const packReadme = read('packages/bizsim-pack/README.md')
const srcReadme = read('packages/bizsim-pack/src/README.md')
const clientReadme = read('packages/bizsim-pack/src/client/README.md')
const routes = read('packages/bizsim-pack/src/cockpit/routes.ts')
const exportDist = read('tools/release/export-dist.ts')
const manual = read('_dist/安装手册.md')

test('both root READMEs repeat the release version, tarball, and DSH range', () => {
  for (const [name, text] of [['README.md', readme], ['README.en.md', readmeEn]] as const) {
    assert.match(text, new RegExp(`dsh-bizsim-pack-${manifest.version.replaceAll('.', '\\.')}\\.tgz`), `${name} must name current tarball`)
    assert.ok(text.includes(`DSH \`${manifest.engines.dsh}\``), `${name} DSH range must equal engines.dsh`)
    assert.ok(text.includes(`\`${manifest.version}\` is the tagged release`), `${name} Status must carry the generated tag/version`)
    assert.match(text, /dsh plugin --profile bizsim add \/path\/to\/dsh-bizsim-pack-[\d.]+\.tgz/, `${name} must show local tarball install`)
  }
})

test('both root READMEs keep the port and first-screen facts honest', () => {
  assert.doesNotMatch(readme, /3132\s*(?:is the default|为默认端口|是默认端口)/i)
  assert.match(readme, /dsh default:\s*3080|默认端口\s*3080/i)
  assert.match(readme, /开始页/)
  assert.match(readme, /\*\*BizSim\*\*\s*座舱标签页/)
  assert.match(readme, /过程/)
  assert.match(readme, /\*\*案件\*\*/)
  assert.match(readme, /\*\*决策\*\*\s*视图/)

  assert.doesNotMatch(readmeEn, /3132 is the default/)
  assert.match(readmeEn, /dsh default: 3080/i)
  assert.match(readmeEn, /Start page/)
  assert.match(readmeEn, /\*\*BizSim\*\* cockpit tab/)
  assert.match(readmeEn, /\bProcess\b/)
  assert.match(readmeEn, /left sidebar has \*\*Cases\*\*/)
  assert.match(readmeEn, /\*\*Decision\*\* \(`决策`\) view/)

  assert.match(packReadme, /\*\*BizSim\*\* cockpit tab/)
  assert.match(packReadme, /\bProcess\b/)
  assert.match(packReadme, /left sidebar has \*\*Cases\*\*/)
  assert.match(packReadme, /\*\*Decision\*\* view/)
  assert.match(exportDist, /\*\*BizSim\*\* 座舱标签页（含 \\`简报\\` \/ \\`过程\\` \/ \\`推演设置\\` 分段），左侧栏出现 \*\*案件\*\* 入口，会话内提供 \*\*决策\*\* 视图/)
  assert.match(manual, /\*\*BizSim\*\* 座舱标签页（含 `简报` \/ `过程` \/ `推演设置` 分段），左侧栏出现 \*\*案件\*\* 入口，会话内提供 \*\*决策\*\* 视图/)
})

test('the code maps agree with the registered routes and tabs', () => {
  const routeCount = (routes.match(/ctx\.webServer\.register\(/g) ?? []).length
  assert.equal(routeCount, 12, 'routes.ts must register twelve routes')
  assert.match(srcReadme, /twelve routes: six read-only \+ five write \+ settings/)
  assert.match(clientReadme, /one unified right-sidebar tab/)
  assert.match(clientReadme, /sidebar\.panellist/)
  assert.doesNotMatch(clientReadme, /no write control/)
  assert.match(clientReadme, /one entry is a new session plus a pasted BP/i)
})
