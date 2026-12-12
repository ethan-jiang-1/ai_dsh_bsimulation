#!/usr/bin/env node
// Export the handoff directory: _dist/<tarball> + _dist/安装手册.md.
// The tarball is ignored; the manual is the only tracked file. The manual is
// generated from the manifest and the pinned host tag, never hand-edited.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync, spawnSync } from 'node:child_process'
import { readJson, readJsonOrNull } from '../lib/json.ts'
import { checkPackArtifact } from '../../checks/release/artifact.ts'
import { artifactManifestFor } from '../../checks/release/artifact-manifest.ts'
import { dirtyTreeProblem } from './dirty-guard.ts'
import { refreshDist } from './dist-refresh.ts'
import { manualFacts } from './manual-facts.ts'
import { assertSupportedNode } from '../dev/require-node.ts'
import { artifactFieldProblems, taggedArtifactProblems } from '../../checks/release/tag-artifact.ts'
import { errorStderrOrMessage, repoRoot } from '../../checks/gates/lib.ts'

assertSupportedNode()
const root = repoRoot()
// `--check` reproduces the bytes without touching `_dist/` or the tracked manifest.
const checkOnly = process.argv.includes('--check')
// The two JSON shapes this command reads: the pack manifest and the pinned vendor record.
const asPackManifest = (value: unknown): PackManifestForExport => value as PackManifestForExport
const asVendorManifest = (value: unknown): VendorManifest => value as VendorManifest
const allowDirty = process.argv.includes('--allow-dirty')
if (!checkOnly) {
  let status = ''
  try {
    status = execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' })
  } catch (error) {
    console.error(`export-dist: cannot read git status: ${errorStderrOrMessage(error)}`)
    process.exit(2)
  }
  const dirty = dirtyTreeProblem(status, allowDirty)
  if (dirty) {
    console.error(`export-dist: ${dirty}`)
    process.exit(2)
  }
} else {
  // Only the pack bytes matter for reproduction; docs edits elsewhere are fine.
  const packStatus = execFileSync('git', ['status', '--porcelain', '--', 'packages/bizsim-pack'], {
    cwd: root,
    encoding: 'utf8',
  }).trim()
  if (packStatus !== '') {
    console.error(`export-dist --check: packages/bizsim-pack is dirty; the bytes cannot match a committed cut:\n${packStatus}`)
    process.exit(2)
  }
}
const pack = path.join(root, 'packages/bizsim-pack')
const dist = path.join(root, '_dist')
const manualName = '安装手册.md'
interface PackManifestForExport { name: string; version: string; engines?: { dsh?: string; node?: string } }
interface VendorManifest { tag: string; commit?: string }

const manifest = readJson(path.join(pack, 'package.json'), asPackManifest)
const vendor = readJson(path.join(root, 'vendor/MANIFEST.json'), asVendorManifest)
const headCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
const tarballName = `${manifest.name}-${manifest.version}.tgz`
const date = new Date().toISOString().slice(0, 10)

const packBuild = spawnSync(process.execPath, [path.join(root, 'tools/build/pack.ts')], {
  cwd: root,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
  timeout: 300000,
})
if (packBuild.status !== 0) {
  console.error(`export-dist: pnpm build:pack failed:\n${(packBuild.stderr || packBuild.stdout || '').trim()}`)
  process.exit(2)
}

const artifact = checkPackArtifact(root)
if (!artifact.ok) {
  console.error(`export-dist: artifact shape failed:\n${artifact.errors.join('\n')}`)
  process.exit(2)
}

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'bizsim-dist-'))
const discardStage = (): void => {
  fs.rmSync(stage, { recursive: true, force: true })
}
const packed = spawnSync('pnpm', ['pack', '--pack-destination', stage], {
  cwd: pack,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
  timeout: 300000,
})
if (packed.status !== 0) {
  discardStage()
  console.error(`export-dist: pnpm pack failed:\n${packed.stderr.trim()}`)
  process.exit(2)
}
const stagedTarball = path.join(stage, tarballName)
if (!fs.existsSync(stagedTarball)) {
  discardStage()
  console.error(`export-dist: pnpm pack did not produce ${stagedTarball}`)
  process.exit(2)
}
const artifactManifest = artifactManifestFor({ manifest, tarballPath: stagedTarball, vendorTag: vendor.tag, commit: headCommit })
// One version, one artifact: a tagged version may only be re-cut when the bytes
// match the tag's record. Otherwise bump the version; a released version is not
// a moving target.
const taggedArtifact = (() => {
  try {
    const text = execFileSync('git', ['show', `${manifest.version}:checks/release/artifact-manifest.json`], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    return null
  }
})()
const identity: { errors: string[]; warnings: string[] } = taggedArtifact
  ? taggedArtifactProblems({ tag: manifest.version, taggedArtifact, worktreeArtifact: artifactManifest })
  : { errors: [], warnings: [] }
for (const warning of identity.warnings) console.error(`export-dist: warning: ${warning}`)
if (checkOnly) {
  const trackedPath = path.join(root, 'checks/release/artifact-manifest.json')
  const tracked = readJsonOrNull(trackedPath, (value: unknown) => value as Record<string, unknown>)
  const trackedProblems = tracked
    ? artifactFieldProblems({
      expected: tracked,
      actual: artifactManifest,
      prefix: 'checks/release/artifact-manifest.json',
      expectedLabel: 'in the tracked record',
      actualLabel: 'rebuilt from the current tree',
      remedy: 'run pnpm export-dist to refresh it',
    })
    : ['checks/release/artifact-manifest.json is missing or unreadable; run pnpm export-dist']
  const problems = [...identity.errors, ...trackedProblems]
  const tagSha = typeof taggedArtifact?.sha256 === 'string' ? taggedArtifact.sha256 : '(none)'
  discardStage()
  if (problems.length === 0) {
    process.stdout.write(`export-dist --check: PASS (${tarballName} ${artifactManifest.sha256} matches ${manifest.version})\n`)
    process.stdout.write(`  tag ${manifest.version} ${tagSha}\n`)
  } else {
    process.stderr.write(`export-dist --check: FAIL (${tarballName})\n`)
    for (const problem of problems) process.stderr.write(`  - ${problem}\n`)
  }
  process.exit(problems.length === 0 ? 0 : 1)
}
let applied: ReturnType<typeof refreshDist>
try {
  // Validation happens before the destination is touched: a refused re-cut
  // preserves the existing tarball instead of deleting the only handoff file.
  applied = refreshDist({
    dist,
    stagedTarball,
    tarballName,
    packName: manifest.name,
    taggedProblems: identity,
  })
} finally {
  discardStage()
}
if (!applied.ok) {
  console.error(`export-dist: refusing to re-cut ${manifest.version}:`)
  for (const problem of applied.errors) console.error(`  - ${problem}`)
  if (applied.preserved) {
    console.error(`export-dist: preserved ${path.relative(root, applied.preserved)}`)
  } else {
    console.error(`export-dist: no existing ${tarballName} was present`)
  }
  process.exit(2)
}
fs.writeFileSync(
  path.join(root, 'checks/release/artifact-manifest.json'),
  `${JSON.stringify(artifactManifest, null, 2)}\n`,
)
const tarball = path.join(dist, tarballName)

const facts = manualFacts({
  manifest,
  vendorTag: vendor.tag,
  date,
  tarballPath: tarball,
  indexAvailable: fs.existsSync(path.join(root, 'market-index.json')),
})

const discover = facts.indexAvailable
  ? `### 4.4 从市场安装（Discover）

DSH 没有托管市场；市场是**索引源**，加一次即可：

1. 侧栏 **插件** → 启用**自定义插件市场**（实验性 bundle），重新打开插件页，出现 **发现** 标签；
2. **发现** → **添加索引源** → 填本仓库根 \`market-index.json\` 的 raw/jsDelivr URL；
3. 搜索 \`BizSim\` → 安装：索引会钉住版本与 registry。

索引由本 manifest 在发布时生成（\`pnpm market:index --published-at <unix>\`），只列
registry 上真实存在的版本。`
  : `### 4.4 从市场安装（首次发布后）

本版本还没有可托管的 \`market-index.json\`，Discover 里暂时没有可添加的索引源。
发布第一个 registry 版本时生成索引，再按“插件 → 自定义插件市场 → 发现 → 添加索引源”
的顺序加入。索引只列 registry 上真实存在的版本，因此它随发布一起出现。`

const manual = `# ${facts.name} 安装手册

| | |
|---|---|
| 版本 | ${facts.version} |
| 安装包 | \`${facts.tarball}\`（与本手册同目录） |
| SHA-256 | \`${facts.digest ?? '(not packed)'}\` |
| 打包日期 | ${facts.date} |
| 验证基线 | DSH \`${facts.baseline}\`（Node \`${facts.enginesNode}\`） |

它给 DSH 加了一层受治理的业务推演：业务计划（BP）进，Basis、情景、专家面板、
决策简报出；产物写进你自己的项目目录。**它不是独立应用，也不是新运行时**：
\`dsh --profile ${facts.profile}\` 启动它，产品只在你的项目下创建 \`runs/\`。
机制与交付 owner 见仓库内 \`docs/distribution/contract.md\`；本手册只讲安装与使用。

## 一、这是什么

你会得到一次**受治理的推演**：BP → Basis（带来源的假设）→ 情景 → 独立专家面板 →
决策简报。人保留最终业务决策。

\`\`\`text
pack（只读内容） → profile（启动组合） → 你的 workspace（用户项目）
                                      └─ runs/case-<slug>/   一次推演的产物
\`\`\`

- 启动入口：\`dsh --profile ${facts.profile}\`（或薄封装 \`bsim start\`）。
- workspace：你的项目目录；产品只在其中创建 \`runs/\`。
- run bundle：\`<workspace>/runs/case-<slug>/\`；会话的 \`header.cwd\` 是项目，
  有效工作目录才是 run。
- 不是：一个新运行时、一个自建桌面壳、一个可发布的 profile。

## 二、前置条件

- Node \`${facts.enginesNode}\`；pnpm/Corepack 可用。
- 已安装 DSH：支持范围 \`${facts.enginesDsh}\`（两端都是声明值，\`engines.dsh\` 同时收上限）；
  用 \`dsh --version\` 确认；低于地板会在写入依赖前被拒绝。
- 当前发布物是 tarball；Plugins 页可以直接选择本地 tarball 或解包路径。
  发布到 registry 后可用包名；本手册不声称未发布的包名。
- 端口：本手册使用 ${facts.port}；直接 \`dsh\` 的默认是 3080，务必显式 \`--port\`；不要占用 3080（DSH 全局 GUI）。
- 不需要 root；安装只写 \`$DSH_HOME\` 与目标 profile。
- 数据 CLI 不在 PATH。下文的 \`${facts.cli}\` 是安装后的绝对路径；\`DSH_HOME\` 未导出时
  默认 \`${facts.defaultHome}\`，先让它成立：

  \`\`\`sh
  ${facts.homeExport}
  \`\`\`

  后文所有 \`$DSH_HOME\` 命令都假定这一行已执行；换 shell 重新 export。
  若你用自定义 home，先把 \`DSH_HOME\` 设成它；\`bsim setup\` 会打印同一条路径。

## 三、选择运行时

DSH 由你提供：npm 全局、官方 Desktop 内置或源码树，只要 §二 的 \`dsh --version\` 在范围内。
容器/镜像属于部署包装，不是第四种运行时。

## 四、安装

本插件是普通 DSH bundle：一个 profile、\`dsh plugin add\`、\`dsh --profile\`。
打开产品不要求任何产品自己的命令。

### 4.1 建 profile（一次性）

\`\`\`sh
dsh --profile ${facts.profile} --from-default-profile web --dump-config
\`\`\`

\`--from-default-profile\` 是**破坏性重建**：只用于首次创建或救援，不要当升级。
已有 \`${facts.profile}\` profile 就跳过这一步；它会丢弃该 profile 的 patch。
\`--dump-config\` 让这一步只创建、不启动。

### 4.2 装插件（当前可用路径：本地 tarball）

当前发布物是本地 tarball（与本手册同目录），这是唯一已发布的安装路径：

\`\`\`sh
dsh plugin --profile ${facts.profile} add /path/to/${facts.tarball}
\`\`\`

也可以在首次装包前于 Web 的 **Plugins** 页添加同一个 spec（tarball 的绝对路径）。装完
**重启 profile**：bundle 成员变化只在启动时生效；重启后本包默认隐藏侧栏 **Plugins** 等非推演入口（见 §六）。

\`dsh plugin add\` 可能打印 \`Issues with peer dependencies found\`；这些包由 DSH
宿主内置，\`engines.dsh\` 才是安装门，警告不代表安装失败。\`bsim doctor\` 是判据。

registry 上有版本后（首次发布后），推荐用包名：

\`\`\`sh
dsh plugin --profile ${facts.profile} add ${facts.name}@${facts.version}
\`\`\`

本版本尚未发布到 registry，所以这条命令现在不可用；不要把它当作当前路径。

### 4.3 可选：记录 workspace（不装包、不改 profile）

\`bsim setup\` **不是启动的前提**。它只给这个 profile 写一条部署记录
（\`${facts.setupRecord}\`），让后续命令与页面命中同一个项目；缺 profile 时它
可能补建一个裸 web profile（只有 DSH 的 web 层），但不会安装 pack，也不写
profile row/patch，不写 Lead 默认值或界面语言。Lead 默认预设与界面语言默认中文均来自 bundle
base；用户可在 DSH Settings 改。安装并重启后，可选地运行：

\`\`\`sh
${facts.cli} setup --profile ${facts.profile} --workspace ~/projects/acme
\`\`\`

若 pack 还不在 \`dsh.profile.bundles\` 里，它会在写部署记录前失败，并让你先走
4.2；若 profile 是这次补建的，它会留下一个裸 web profile，装包后重跑即可。
CLI 是面绑定的：可管理 web/headless/sdk 显式 profile，**不能** \`--profile desktop\`。

${discover}

## 五、首次启动

### 5.1 打开并选择项目

\`\`\`sh
dsh --profile ${facts.profile} --port ${facts.port}
\`\`\`

打开打印的 \`http://127.0.0.1:${facts.port}/?token=…\`；首次启动先出现 DSH 的预览
提示（Continue）。新环境会继承你已有环境里的模型凭据（默认 DSH home，或
\`$BSIM_CREDENTIALS_HOME\`；\`BSIM_INHERIT_CREDENTIALS=0\` 关闭），所以只有整台机器
从未配过凭据时才会提示登录/API Key。在
**Start 页**新建一个会话，选择项目目录后贴 BP：已有业务项目，
不要选 \`runs/\` 本身。第一次选择后，页面会记住这个 workspace。

### 5.2 第一次推演

1. 在 Start 页新建一个会话，选择项目目录，贴 BP 并选择推演类型（quick review / stress test / decision review）。
2. 放入 BP，写清这次要回答的业务问题。
3. 回答 H0（问题与目标），等 Basis 与情景生成。
4. 审阅专家面板与证据，回答 H1（路线）与 H2（采纳/修改/拒绝）。
5. 在 case 目录的 \`deliverables/FINAL.md\` 阅读决策简报；确认后 \`present\` 与
   \`publish\`（present 记录交付回执，publish 核对 present 与 session 证据）。

不想走页面时，可以从项目目录用 CLI 创建同一种 run：

\`\`\`sh
${facts.cli} init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review --question "East-China DC: build now or phase it?"
${facts.cli} list --workspace ~/projects/acme
\`\`\`

### 5.3 token 与访问

DSH 原生首启的访问门是 token：无 token 401，带 token 303 + 30 天 HttpOnly cookie
后进 SPA。本插件不要求你在页面里再填一次 provider key：新 home 启动时会把用户
默认 DSH home（或 \`$BSIM_CREDENTIALS_HOME\`）里已有的凭据引用补进当前 home；只有整台
机器没有可用凭据时 DSH 才会提示登录/API Key。启动 URL 带 process token，是凭据；
不要截图或贴日志。

## 六、验证

装好的标志（先看界面，再看配置）：

1. Start 页/右侧栏出现 **BizSim** 座舱标签页（含 \`简报\` / \`过程\` / \`推演设置\` 分段），左侧栏出现 **案件** 入口，会话内提供 **决策** 视图；
   创建推演后的会话显示 **BizSim Lead** preset。（注：\`cordis.patch.yml\` 默认以 \`ui-plugin-manager: disabled: true\` 隐藏侧栏 Plugins 页；如需恢复，在 \`<profile>/cordis.patch.yml\` 添加 \`- id: ui-plugin-manager\` + \`disabled: false\`。）
2. 真启动一次：stderr 没有 \`did not activate\` / \`skipping profile bundle\`。

再看机器状态：

3. 检查合成配置：

   \`\`\`sh
   dsh --profile ${facts.profile} --dump-config
   \`\`\`

   输出里能看到 \`bizsim-hitl-answerer\` 与 \`preset-lead\` 等 preset 行，不含实验性 Agent Teams profile 包，
   且 \`ui-agent-team\` / \`ui-brand-official\` / \`skill-office\` 默认 \`disabled: true\`；dump 只合成补丁栈，**不证明 row 激活**。
4. \`${facts.cli} doctor --profile ${facts.profile} --workspace ~/projects/acme --no-port\`
   输出 PASS；profile 正在运行时必须加 \`--no-port\`，否则端口检查会把运行中的
   端口判为占用。官方 Agent Teams profile 冲突会被点名。

## 七、配置

日常设置先看这里：

- Lead preset 由客户端在创建会话时显式选择（\`agentPreset: 'lead'\`）；不需要你写 profile row。
- 界面语言默认中文（bundle base）；要英文就在 DSH Settings 里选一次，用户选择优先。
- 对话页的工作明细默认**紧凑**（bundle base）：已完成的回合折叠、步骤标题不显示命令/路径、思考行不预览首行。业务读者想看过程，在 DSH Settings → 通用 → 工作明细 选一次"标准/详细/详尽"，用户选择优先；轨迹与技术明细本身不删。
- Trajectory 标签等是用户设置，在 DSH Settings 里改，不要写进本 pack。
- 部署记录 \`${facts.setupRecord}\` 只记“部署在哪”，不是设置袋。

机制（需要时再看）：配置层从低到高是 bundle patch → profile patch（Settings UI 写这里）
→ home patch → CLI \`--patch\`。本 pack 只提供 bundle 默认值；**不写你的 profile**。

## 八、升级

\`\`\`sh
# 停 profile → 装新 tarball → 重启
dsh plugin --profile ${facts.profile} add /path/to/${facts.tarball}
${facts.cli} doctor --profile ${facts.profile} --workspace ~/projects/acme --no-port
\`\`\`

bundle 成员变化要重启 profile；安装成功后**没有命令级回滚**，回退 = 重装旧版本
（被兼容性检查拒绝的那次安装由 DSH 自己恢复 manifest 与 lockfile）。
升级前保留旧 tarball 与 run 备份。注意：DSH 0.2.2 写入命名子代理目录（\`subagent/catalog\` v3）后会话存储为单向升级，旧版 DSH 0.2.1 无法再打开新会话；回退前请另备会话目录。

## 九、卸载与数据

\`\`\`sh
${facts.cli} uninstall --home "$DSH_HOME" --profile ${facts.profile}   # 只删部署记录
dsh plugin --profile ${facts.profile} remove ${facts.name}
\`\`\`

新安装不写 profile 行，所以默认卸载只删部署记录；包由 \`dsh plugin remove\` 回收。
从 0.3.x 升级上来的 profile 还会带 4 行旧默认值，需要清一次：

\`\`\`sh
${facts.cli} uninstall --home "$DSH_HOME" --profile ${facts.profile} --legacy-rows
\`\`\`

它只删仍与 0.3.x 写入值逐字一致的 \`workspace-controller\`、\`agent-preset-registry\`、
\`locale\`、\`ui-trajectory\` 四行；你改过的行会留下并被点名。**卸载不会删除 run**；
项目、run 集与 DSH session log 都留下。

**0.2.x → ${facts.version}**：session 身份改为“项目 workspace + bound run”；
旧 cwd=run session 不再通过 trace gate，请在新 session 上继续。旧 case root /
\`BSIM_CASES\` / \`--data\` 已移除；用 \`bsim adopt\` 搬入。在途 run 的代码 digest
会变：同 schema 先 \`bsim accept-pack <run>\`；不同 schema fail-closed。

## 十、故障排查

下表用 \`bsim\` 指 §二 的绝对路径；它不在 PATH。

先看最常遇到的四条：

| 现象 | 处理 |
|---|---|
| \`bsim: command not found\` | 数据 CLI 不在 PATH。用 \`${facts.cli}\`（或 run 内 \`./bin/bsim\`） |
| 页面没有 BizSim Lead | 确认 profile 有 \`preset-lead\`；重启 Web 并硬刷新；preset 只在 Web 挂载 |
| 首个页面不是我的项目 | DSH 首用会建一个 Documents 下的默认 workspace，它不是你的项目；用 BizSim 里的选择/打开 |
| \`no workspace resolved\` | \`bsim start --workspace <dir>\`，或 \`BSIM_WORKSPACE=<dir>\`，或 \`bsim setup --workspace <dir>\` |

其余问题：

| 现象 | 处理 |
|---|---|
| \`workspace ... is inside the DSH home\` | 换到 \`$DSH_HOME\` 外的项目目录 |
| \`BSIM_CASES was removed\` / \`--data was removed\` | 改用 \`--workspace <项目目录>\`；旧数据用 \`bsim adopt\` |
| \`legacy-cwd-is-run\` | 旧 session 不能作为新模型证据；在项目 workspace 上新开 session |
| \`case-<slug> already exists\` | 换 \`--slug\`，不要覆盖已有 run |
| doctor 报 Agent Teams profile 冲突 | 官方 profile 会禁用固定角色工具；移除它，或移除本 pack |
| pack mismatch | 同 schema 先 \`bsim accept-pack <run>\`；不同 schema 需专门迁移 |
| \`bsim setup\` 说 pack 未安装 | 先在 Plugins 页或 \`dsh plugin add\` 装包；setup 不再代装 |
| publish 找不到 session log | 检查 run 内 \`logs/present.jsonl\`；没有 receipt 时执行证据仅在原 DSH_HOME |
| 首次安装/离线失败 | 先联网跑一次，或设置带缓存的 \`COREPACK_HOME\` |
| 端口被占用 | \`bsim start --port <空闲>\` |

## 十一、安全

- 启动 URL 带 process token，是凭据；不要截图、不要贴日志。
- 远程访问用具体地址 + 反向代理 + TLS + \`--trusted-host\`；不要 wildcard bind。
- 凭据走 DSH credentials / 环境变量，不要写进 profile patch、Config 或 run。

## 十二、已知限制与证据

- 当前 pack 是预编译 tarball（含 \`lib/index.js\`、\`lib/bsim-cli.js\`、\`lib/client.js\` 与 \`lib/types/\`），未发布 npm；Plugins 页可选本地 tarball/路径。
- 只支持 Web preset 组合；headless/SDK 不走 preset/cockpit，Desktop 的 \`desktop\` profile 也不写。
- 完整 run 的角色是固定 subagent 工具；不要安装官方 Agent Teams profile（它会禁用这些工具），\`bsim doctor\` 会点名冲突。
- 页面证据是开发证据，不是随包交付的验收；证据记录见仓库 \`docs/engineering/evaluation.md\` 与
  \`docs/distribution/release.md\`；真人（L4）走查尚未采集。

---

本手册由 \`pnpm export-dist\` 生成；版本、安装包名、验证基线、CLI 路径由 \`pnpm verify\` 校验，请勿手改。
`

fs.writeFileSync(path.join(dist, manualName), manual, 'utf8')
console.log(`export-dist: ${facts.tarball} + ${manualName} → _dist/; checks/release/artifact-manifest.json updated`)
