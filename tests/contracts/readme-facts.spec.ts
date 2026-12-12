import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/run.ts'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const manifest = JSON.parse(read('packages/bizsim-pack/package.json')) as { version: string; engines: { dsh: string } }
const readme = read('README.md')
const packReadme = read('packages/bizsim-pack/README.md')
const srcReadme = read('packages/bizsim-pack/src/README.md')
const clientReadme = read('packages/bizsim-pack/src/client/README.md')
const routes = read('packages/bizsim-pack/src/cockpit/routes.ts')
const exportDist = read('tools/release/export-dist.ts')
const manual = read('_dist/安装手册.md')

test('the root README repeats the release version, tarball, and DSH range', () => {
  assert.match(readme, new RegExp(`dsh-bizsim-pack-${manifest.version.replaceAll('.', '\\.')}\\.tgz`))
  assert.ok(readme.includes(`DSH \`${manifest.engines.dsh}\``), 'README DSH range must equal engines.dsh')
  assert.ok(readme.includes(`\`${manifest.version}\` is the tagged release`), 'README Status must carry the generated tag/version')
  assert.match(readme, /dsh plugin --profile bizsim add \/path\/to\/dsh-bizsim-pack-[\d.]+\.tgz/)
})

test('the README keeps the port and first-screen facts honest', () => {
  assert.doesNotMatch(readme, /3132 is the default/)
  assert.match(readme, /dsh default: 3080/i)
  assert.match(readme, /Start page/)
  assert.match(readme, /\*\*BizSim\*\* cockpit tab/)
  assert.match(readme, /\bProcess\b/)
  assert.match(readme, /left sidebar has \*\*Cases\*\*/)
  assert.match(readme, /\*\*Decision\*\* \(`决策`\) view/)
  assert.match(packReadme, /\*\*BizSim\*\* cockpit tab/)
  assert.match(packReadme, /\bProcess\b/)
  assert.match(packReadme, /left sidebar has \*\*Cases\*\*/)
  assert.match(packReadme, /\*\*Decision\*\* view/)
  assert.match(exportDist, /\*\*BizSim\*\* 座舱标签页（含 \\`简报\\` \/ \\`过程\\` \/ \\`推演设置\\` 分段），左侧栏出现 \*\*案件\*\* 入口，会话内提供 \*\*决策\*\* 视图/)
  assert.match(manual, /\*\*BizSim\*\* 座舱标签页（含 `简报` \/ `过程` \/ `推演设置` 分段），左侧栏出现 \*\*案件\*\* 入口，会话内提供 \*\*决策\*\* 视图/)
})

test('the code maps agree with the registered routes and tabs', () => {
  const routeCount = (routes.match(/ctx\.webServer\.register\(/g) ?? []).length
  assert.equal(routeCount, 9, 'routes.mjs must register nine routes')
  assert.match(srcReadme, /nine routes: four read-only \+ four write \+ settings/)
  assert.match(clientReadme, /one unified right-sidebar tab/)
  assert.match(clientReadme, /sidebar\.panellist/)
  assert.doesNotMatch(clientReadme, /no write control/)
  assert.match(clientReadme, /one entry is a new session plus a pasted BP/i)
})
