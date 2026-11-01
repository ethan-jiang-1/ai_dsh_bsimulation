#!/usr/bin/env node
// Export the handoff directory: _dist/<tarball> + _dist/安装手册.md.
// The tarball is ignored; the manual is the only tracked file. The manual is
// generated from the manifest and the pinned host tag, never hand-edited.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkPackArtifact } from './artifact.mjs';
import { manualFacts } from './manual-facts.mjs';
import { repoRoot } from '../gates/lib.mjs';

const root = repoRoot();
const pack = path.join(root, 'packages/bizsim-pack');
const dist = path.join(root, '_dist');
const manualName = '安装手册.md';
const manifest = JSON.parse(fs.readFileSync(path.join(pack, 'package.json'), 'utf8'));
const vendor = JSON.parse(fs.readFileSync(path.join(root, 'vendor/MANIFEST.json'), 'utf8'));
const tarballName = `${manifest.name}-${manifest.version}.tgz`;
const date = new Date().toISOString().slice(0, 10);

const artifact = checkPackArtifact(root);
if (!artifact.ok) {
  console.error(`export-dist: artifact shape failed:\n${artifact.errors.join('\n')}`);
  process.exit(2);
}

fs.mkdirSync(dist, { recursive: true });
for (const name of fs.readdirSync(dist)) {
  if (name === manualName || (name.startsWith(`${manifest.name}-`) && name.endsWith('.tgz'))) {
    fs.rmSync(path.join(dist, name), { force: true });
  }
}

const packed = spawnSync('pnpm', ['pack', '--pack-destination', dist], {
  cwd: pack,
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'pipe'],
  timeout: 300000,
});
if (packed.status !== 0) {
  console.error(`export-dist: pnpm pack failed:\n${(packed.stderr ?? '').trim()}`);
  process.exit(2);
}
const tarball = path.join(dist, tarballName);
if (!fs.existsSync(tarball)) {
  console.error(`export-dist: pnpm pack did not produce ${tarball}`);
  process.exit(2);
}

const facts = manualFacts({ manifest, vendorTag: vendor.tag, date, tarballPath: tarball });

const manual = `# ${facts.name} 安装手册

| | |
|---|---|
| 版本 | ${facts.version} |
| 安装包 | \`${facts.tarball}\`（与本手册同目录） |
| SHA-256 | \`${facts.digest ?? '(not packed)'}\` |
| 打包日期 | ${facts.date} |
| 验证基线 | DSH \`${facts.baseline}\`（Node 22.19+ / 24+） |

这是 BizSim on DSH 的**插件产品**：pack 提供五个 preset、run 模板、\`bsim\` CLI、
host 行与 cockpit client；产品由它自己的 named profile 启动。**插件内容全在包里；
你的产物全在你自己的项目目录里**，产品只在你选定的 workspace 下创建 \`runs/\`。

## 零、产品形态

\`\`\`text
pack（只读内容） → profile（启动组合） → 你的 workspace（用户项目）
                                      └─ runs/case-<slug>/   一次评审的产物
\`\`\`

- 产品入口：\`dsh --profile ${facts.profile}\`（或薄封装 \`bsim start\`）。
- workspace：你的项目目录；产品只在其中创建 \`runs/\`。
- run bundle：\`<workspace>/runs/case-<slug>/\`；会话的 \`header.cwd\` 是项目，
  有效工作目录才是 run。

## 一、前置条件

- Node \`^22.19.0 || >=24.0.0\`；pnpm/Corepack 可用。
- 已安装 DSH：支持范围 \`${facts.enginesDsh}\`；
  低于地板会在安装前被拒绝。
- 当前发布物是 tarball；Plugins 页可以直接选择本地 tarball/解包路径。
  发布到 registry 后可用包名；本手册不声称未发布的包名。
- 首次从市场安装时，把生成的 format-1 索引 URL 填进 Discover（或
  \`pluginMarket.setIndexes\`），客户端会装 \`${facts.name}@${facts.version}\`。索引由
  \`node checks/release/market-index.mjs --published-at <unix>\` 生成，规则属于 DSH，
  不由本包发明。
- 端口：默认 ${facts.port}；不要占用 3080（DSH 全局 GUI）。

## 二、安装（DSH Plugins 页，推荐）

以下步骤走 DSH 的原生安装路径；不要求你使用产品的安装器。

### 2.1 创建专用 profile（一次性）

\`\`\`sh
# CLI 自动化；已有 ${facts.profile} profile 可跳过
dsh --profile ${facts.profile} --from-default-profile web --dump-config
\`\`\`

### 2.2 在应用内 Plugins 页安装

启动这个 profile：

\`\`\`sh
dsh --profile ${facts.profile} --port ${facts.port} --no-open
\`\`\`

在 Web/Desktop 的 **Plugins** 页 → 添加插件，输入本 tarball 的绝对路径
（或解包后的本地绝对路径；发布到 registry 后也可用 \`dsh-${facts.profile}-pack@${facts.version}\`）。
DSH 会先读 spec、再安装；装完启用，必要时重启 profile。当前 tarball 是
本地分发物，不要求 npm 发布；Plugins 页接受本地路径/压缩包。

### 2.3 写部署记录与默认值

pack 已经安装后，再运行配置命令（它只写记录与默认值，不重复安装）。
命令会打印装好的 \`bsim\` 绝对路径，下面用它，不必改 \`PATH\`：

\`\`\`sh
"$DSH_HOME/profiles/${facts.profile}/node_modules/.bin/bsim" setup --profile ${facts.profile} --workspace ~/projects/acme
\`\`\`

\`bsim setup\` 在 pack 已安装时只写 workspace 记录、workspace-controller、Lead
默认和中文 locale，且只对**产品自己的** profile（\`${facts.profile}\`）或显式
\`--profile-mode dedicated\` 生效；其它 profile 一律按共享处理，不改它的补丁。
它不重置已有 profile，也不写 \`--profile desktop\`。

### 2.4 CLI 自动化（仅 web/headless/sdk）

不想用 Plugins 页时：

\`\`\`sh
dsh plugin --profile ${facts.profile} add /path/to/${facts.tarball}
\`\`\`

CLI 是面绑定的：可管理 web/headless/sdk 显式 profile，**不能** \`--profile desktop\`。
装完必须重启；\`--dump-config\` 只合成补丁栈，不能证明 row 激活。

## 三、指定 workspace

解析顺序：

1. \`bsim start --workspace <dir>\` / \`bsim setup --workspace <dir>\`；
2. \`BSIM_WORKSPACE\`；
3. \`setup.json#profiles.${facts.profile}.workspace.path\`；
4. 从当前目录向上最近的、含合格 \`runs/\` 的目录；
5. 都没有：页面首启询问；不静默退回 home/Documents/进程 cwd。

规则：workspace 必须已存在；它在 pack、\`$DSH_HOME\` 或其子目录里会被拒绝。
\`bsim setup --workspace W --create\` 才会替你建目录。

## 四、启动

\`\`\`sh
"$DSH_HOME/profiles/${facts.profile}/node_modules/.bin/bsim" start --workspace ~/projects/acme --port ${facts.port}
# 等价于 dsh --profile ${facts.profile} --port ${facts.port} --no-open，并带上 BSIM_WORKSPACE
\`\`\`

\`bsim start\` 只做三件事：解析 workspace、设环境、exec 原生 \`dsh\`；不建 profile、
不探端口、不写 run。也可以直接 \`DSH_HOME=... dsh --profile ${facts.profile} --port ${facts.port}\`；
页面通过 \`GET /${facts.profile}/workspace\` 读取环境/记录，没有时进入首启选择。

## 五、首启

DSH 原生首启只有 token 门：启动打印的 URL 带 token；无 token 401，带 token 303
+ 30 天 HttpOnly cookie 后进 SPA。没有欢迎页/向导；第一次看到什么由 BizSim client
回答：D88 三行任务陈述 + 选择/确认项目目录。取消不写盘、不建 session；可推迟。

## 六、开一次评审

页面：Cases 首页选/确认项目 → 新建推演 → 填问题与 BP → 创建。
CLI：

\`\`\`sh
bsim init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review \
  --question "华东机房：现在建还是分期？"
bsim list --workspace ~/projects/acme
\`\`\`

产物在 \`~/projects/acme/runs/case-<slug>/\`：\`state.json\`（只有 \`bsim\` 写）、
\`RUN_RECORD.md\`、basis/scenarios/panel/assessment 等，交付件是
\`deliverables/FINAL.md\`。打开 run 时会话开在项目 workspace 上，再把 run 绑为
有效工作目录。

## 七、数据与保留

- 你的项目文件：产品**永不**创建、修改或删除 \`runs/\` 以外的东西。
- \`runs/.gitignore\`（内容 \`*\`）：默认不进你的 git；想提交审计就删掉它。
- \`runs/.${facts.profile}.json\`：run set 标记，可重建，不是权威。
- \`runs/INDEX.md\`：派生索引，删了用 \`bsim index --workspace <dir>\` 重建。
- 部署记录 \`$DSH_HOME/${facts.profile}/setup.json\`：只有 \`bsim\` 写；\`bsim clean\` 只删这个。
- DSH session log 留在 \`$DSH_HOME/sessions\`，是执行证据，不复制进 run。
- 旧 case root / \`BSIM_CASES\` / \`--data\` 在 0.3.0 已移除；旧数据用
  \`bsim adopt <case> --workspace <dir>\` 一次性搬入（默认 copy）。
- 卸载不会删除 run；升级前建议保留旧 tarball 与 run 备份。

## 八、升级与卸载

\`\`\`sh
# 升级：先停 profile，再装新 tarball，再启动
dsh plugin --profile ${facts.profile} add /path/to/${facts.tarball}
bsim doctor --profile ${facts.profile} --workspace ~/projects/acme
# 卸载：先收回产品写进 profile 的行与部署记录，再移除包；run 不动
"$DSH_HOME/profiles/${facts.profile}/node_modules/.bin/bsim" uninstall --profile ${facts.profile}
dsh plugin --profile ${facts.profile} remove dsh-${facts.profile}-pack
\`\`\`

\`bsim uninstall\` 只移除仍与 setup 写入值逐字一致的三行（\`workspace-controller\`、
\`agent-preset-registry\`、\`locale\`），并删掉该 profile 的部署记录；你改过的行会留下并被点名。

**0.2.x → ${facts.version}**：session 身份改为“项目 workspace + bound run”；
旧 cwd=run session 不再通过 trace gate，请在新 session 上继续。旧 case root /
\`BSIM_CASES\` / \`--data\` 已移除；用 \`bsim adopt\` 搬入。在途 run 的代码 digest
会变：同 schema 先 \`bsim accept-pack <run>\`；不同 schema fail-closed。

## 九、故障排查

| 现象 | 处理 |
|---|---|
| \`bsim: command not found\` | 用 \`bsim setup\` 打印的 \`bsim: '<绝对路径>'\`（即 \`$DSH_HOME/profiles/<profile>/node_modules/.bin/bsim\`），不必改 PATH |
| 页面没有 BizSim Lead | 确认 profile 有 \`preset-lead\`；重启 Web 并硬刷新；preset 只在 Web 挂载 |
| 首个页面不是我的项目 | DSH 首用会建一个 Documents 下的默认 workspace，它不是你的项目；用 BizSim 标签里的选择/打开 |
| \`no workspace resolved\` | \`bsim start --workspace <dir>\`，或 \`BSIM_WORKSPACE=<dir>\`，或 \`bsim setup --workspace <dir>\` |
| \`workspace ... is inside the DSH home\` | 换到 \`$DSH_HOME\` 外的项目目录 |
| \`BSIM_CASES was removed\` / \`--data was removed\` | 改用 \`--workspace <项目目录>\`；旧数据用 \`bsim adopt\` |
| \`legacy-cwd-is-run\` | 旧 session 不能作为新模型证据；在项目 workspace 上新开 session |
| \`case-<slug> already exists\` | 换 \`--slug\`，不要覆盖已有 run |
| doctor 报 one-of-two | 移除 vendor Agent Teams profile，或移除本 pack，只保留一边 |
| pack mismatch | 同 schema 先 \`bsim accept-pack <run>\`；不同 schema 需专门迁移 |
| publish 找不到 session log | 检查 run 内 \`logs/present.jsonl\`；没有 receipt 时执行证据仅在原 DSH_HOME |
| 首次安装/离线失败 | 先联网跑一次，或设置带缓存的 \`COREPACK_HOME\` |
| 端口被占用 | \`bsim start --port <空闲>\` |

## 十、已知限制与证据

- 当前 pack 是 source-mode tarball，未发布 npm；Plugins 页可选本地 tarball/路径。
- 只支持 Web preset 组合；headless/SDK 不走 preset/cockpit。
- 只支持 Web 面：Desktop 的 \`desktop\` profile 由 Electron 独占，安装与 \`bsim setup\` 都不写它。
- 本环境没有 built Web client，页面/真人证据未采集；不要把手冊当页面验收。
- Agent Teams 是 one-of-two，依赖两个实验插件；\`bsim doctor\` 会点名冲突。

---

本手册由 \`pnpm export-dist\` 生成；版本、安装包名、验证基线由 \`pnpm verify\` 校验，请勿手改。
`

fs.writeFileSync(path.join(dist, manualName), manual, 'utf8');
console.log(`export-dist: ${facts.tarball} + ${manualName} → _dist/`);
