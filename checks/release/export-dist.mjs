#!/usr/bin/env node
// Export the handoff directory: _dist/<tarball> + _dist/安装手册.md.
// The tarball is ignored; the manual is the only tracked file. The manual is
// generated from the manifest and the pinned host tag, never hand-edited.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkPackArtifact } from './artifact.mjs';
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

const manual = `# dsh-bizsim-pack 安装手册

| | |
|---|---|
| 版本 | ${manifest.version} |
| 安装包 | \`${tarballName}\`（与本手册同目录） |
| 打包日期 | ${date} |
| 验证基线 | DSH \`${vendor.tag}\`（Node 22.19+ / 24+） |

这是 BizSim on DSH 的 bundle 安装包。它包含五个 preset、run 模板、\`bsim\`
CLI、HITL host 行和预构建 cockpit client；DSH 本体由宿主提供，包内不复制
\`@deepseek-ai/*\` 代码。安装前请确认 DSH 满足 \`engines.dsh\`。

## 一、安装到 profile

首次安装需要网络：\`dsh plugin add\` 会通过 Corepack 取 pnpm。离线机器先在一台联网
机器跑完本节，把 Corepack 缓存目录（例如 macOS 的 \`$HOME/.cache/node/corepack\`）
带过去，并把它设为 \`COREPACK_HOME\`。

\`\`\`sh
# DSH_HOME 未设置时，先设为 DSH 安装时使用的 home
# （通常在用户主目录下的 .dsh；以安装器/环境为准）
export DSH_HOME="\${DSH_HOME:?请先设置 DSH_HOME（通常为用户主目录下的 .dsh）}"
# 首次创建 web profile；已有 profile 可跳过
# 注意：--from-default-profile 会重置同名 profile，已有 profile 不要直接跑
dsh --profile bizsim --from-default-profile web --dump-config

# 安装当前版本的 tarball
dsh plugin --profile bizsim add /path/to/${tarballName}
\`\`\`

只走 \`dsh plugin add\` 是 **shared** 安装：bundle 不会改 profile 的默认
preset、locale 或 host subagent 行；已有 profile 的行为保持不变。要
Lead 默认 + 中文 + workspace 限制，请用第三节的 \`bsim setup\`
（dedicated）。

安装后把 profile 的 bin 放进 PATH，再跑 doctor：

\`\`\`sh
export PATH="$DSH_HOME/profiles/bizsim/node_modules/.bin:$PATH"
bsim doctor --profile bizsim --port 3132
\`\`\`

\`--port\` 可换成任意空闲端口；3132 被占用时 doctor 会报 \`FAIL port\`。
shared profile 的 \`WARN workspace-documents\` 表示未限制 DSH 默认工作区，
不是安装失败；dedicated setup 会把它变成 PASS。

\`--dump-config\` 应能看到 \`preset-lead\`、\`agent-team\`、
\`tool-agent-team\` 和 \`bizsim-hitl-answerer\`。\`default: lead\` 与
\`preference: zh\` 只在 dedicated setup 中由 profile patch 添加。若同一
profile 还选了 \`@deepseek-ai/dsh-experimental-agent-team-profile\`，
doctor/setup 会报 one-of-two；只保留一边。

## 二、启动 Web 并打开 case

\`\`\`sh
dsh --profile bizsim --port 3132 --no-open
\`\`\`

preset 只在 Web surface 挂载；headless 不组合 preset。新 profile 首次启动会显示
Developer Preview 提示，继续后使用“选择工作区 / Choose workspace”打开 case 目录。
首个页面默认打开的是 DSH 的 default workspace，不是 case；case 需要显式选择。
只有 profile、还没跑独立 \`setup\` 时，这个默认工作区可能在系统 Documents；
需要限制在 \`$DSH_HOME\` 内时，先做第三节的 \`setup\`。

## 三、独立目录启动（不依赖本仓库）

先解包 tarball；\`setup\` 在装进 profile 之前还没有 \`bsim\` 命令，所以用包内的 CLI。
已经按第一节把 \`bsim\` 放进 PATH 时，也可以直接用 \`bsim setup ...\`。

\`\`\`sh
mkdir -p /path/to/bizsim-pack
tar -xzf /path/to/${tarballName} -C /path/to/bizsim-pack
node /path/to/bizsim-pack/package/scripts/bsim/cli.mjs setup \\
  --home /path/to/bizsim-home --data /path/to/cases \\
  --profile-mode auto \\
  --from-tarball /path/to/${tarballName}
export DSH_HOME=/path/to/bizsim-home
export BSIM_CASES=/path/to/cases
export PATH="$DSH_HOME/profiles/bizsim/node_modules/.bin:$PATH"
bsim doctor --profile bizsim
dsh --profile bizsim --port 3132 --no-open
\`\`\`

\`setup\` 会创建独立 home、web profile 和 case root；\`--from-tarball\`
安装本手册旁边的发布物。它不会启动服务器，也不会把 case 写进包目录。

\`--profile-mode\` 取值：

- \`auto\`（默认）：只有 base/web/pack 且无用户 patch 时为 dedicated，否则 shared；
- \`dedicated\`：添加 Lead 默认、中文 locale，并要求 workspace-controller
  指向 \`<home>/workspace-documents\`；
- \`shared\`：保留已有 profile 的默认 preset、locale、subagent 和
  workspace-controller；默认不限制 DSH 首次 workspace，可用
  \`--confine-workspace\` 显式选择。

dedicated 若遇到已有但不可用/在 home 外的 workspace-controller row，会直接
失败并给出行号/原因，不会追加第二个同名 row。

## 四、数据与兼容

- case 数据默认在 DSH home 同级：\`<home>/../BizSim/cases\`（默认 home 下即
  \`~/BizSim/cases\`）；\`--data\` 与 \`BSIM_CASES\` 可覆盖。pack、profile、
  sessions、\`bizsim\`、workspace-documents 和 home 自身都不能作为 case root；
  显式把 case root 放在 home 内时 doctor 会给出 \`WARN cases-root-in-home\`。
- 数据卡：\`docs/design/80-case-data.md\`；运行 \`bsim doctor --data\` 可打印
  每块数据的路径、归属与删除方式。
- case 记录 \`agent_pack {name, version, digest, behaviorDigest, assetsDigest}\`。
  同一 \`run_schema_version\` 下的 digest 差异会被拒绝，先运行
  \`bsim accept-pack <case>\` 显式接受；不同 schema 会 fail-closed；
  \`bsim migrate-case <old> <new>\` 只复制受支持的 case，不改变 schema。
- \`setup.json\` 是按 profile 的 schema-2 registry，记录绝对路径；移动/复制 home
  后 \`bsim doctor\` 会报 \`setup-home\`；换目录请重新跑 \`setup\`。
- shared profile 的 \`WARN workspace-documents\` 表示 DSH 首次 workspace 仍可能
  在系统 Documents；要限制到 home，重跑 \`setup --confine-workspace\` 或改
  workspace-controller row。
- \`state.json#session_id\` 指向 DSH session log；raw log 不复制进 case。
- mount 了 host half 时，\`present\` 会在 case 内写 \`logs/present.jsonl\`
  （相对路径、session、seq）；\`publish\` 优先用 receipt，没有时才读日志。
  带 receipt 的 case 移动后仍可 publish；receipt 是可伪造的 checkpoint，不是签名。
- \`bsim export <case> [--out <file>]\` 生成 USTAR tar + manifest（pack identity、case identity、文件哈希）；\`bsim import\` 校验后在新目录创建同一 \`run_id\` 的 case，不覆盖旧目录。导出不包含 session log、\`.bsim.lock\` 或临时文件。
- \`bsim archive <case> --yes\` 把 case 移到 \`<root>/.archive/\`；\`restore\` 恢复；\`purge --id <run_id> --yes\` 只删除 archived case 并写审计。没有自动 retention/prune，\`history/\` 和 \`logs/\` 由用户管理。
- \`bsim setup\` 的 \`$DSH_HOME/bizsim/setup.json\` 是部署元数据，不是模型可见业务状态；
  \`bsim clean --home <dir> [--profile <p>] --yes\` 只删这个记录。
- session log 是本地执行证据；没有 receipt 且换 home 时，publish 会明确失败并给出两条路径。
- DSH 兼容由 \`engines.dsh\` 执行；Agent Teams 是 one-of-two；preset 只在 Web 挂载。

## 五、升级与卸载

\`\`\`sh
# 升级：安装更高版本 tarball；profile copy 更新
dsh plugin --profile bizsim add /path/to/${manifest.name}-<new-version>.tgz
bsim doctor --profile bizsim

# 卸载：profile 行消失，case 不删除
dsh plugin --profile bizsim remove ${manifest.name}
\`\`\`

卸载不会删除 case；升级前建议保留旧 tarball 和 case 备份。
卸载后 standalone 里已经没有 profile 的 \`bsim\`：保留解包目录并设置
\`BSIM_PACK=<pack目录>\`，或把可用的 \`bsim\` 放回 PATH，才能继续读 case。
旧 case 在更高版本下会提示 agent pack 差异：同 schema 时先运行
\`bsim accept-pack <case>\`（显式接受并记审计）；不同 schema 会 fail-closed，
\`bsim migrate-case <old> <new>\` 只复制受支持的 case，不改变 schema。也可以装回它记录的
tarball，完全避免新代码接触旧 case。
用 \`dsh plugin add\` 升级 profile 后，\`setup.json\` 仍记录旧 pack；\`bsim doctor\`
会报 \`WARN setup-pack\`；同版本但不同 digest 会报 \`FAIL setup-pack-digest\`。
要更新部署记录，重跑 \`bsim setup --from-tarball <新 tarball>\`。

**0.1.5 → 0.1.6 升级注意**：\`setup.json\` 变为按 profile 的 schema-2 registry；
默认 case root 只影响新 setup（同级 \`BizSim/cases\`），已有记录保持原路径。在途 case
同 schema 先 \`bsim accept-pack <case>\`；不同 schema 需支持该 schema 的 pack 与专门迁移，
\`bsim migrate-case\` 只复制受支持的 case；旧 v10 case 没有 behavior/assets 字段时继续按 full digest 比较，不会被改写。

**0.1.2 → 0.1.5 升级注意**：默认 preset 和中文 locale 已从 bundle 移到 dedicated
setup。从 0.1.2 的 dedicated profile 直接 \`dsh plugin add\` 会暂时回到
\`standard\`/无 locale；\`bsim doctor\` 会报 \`WARN profile-defaults\`。重跑
\`bsim setup --from-tarball <0.1.5 tgz> --profile-mode dedicated\`（旧 setup
记录也会被识别为 dedicated）即可恢复。

## 六、故障排查

| 现象 | 处理 |
|---|---|
| \`bsim: command not found\` | 把 \`$DSH_HOME/profiles/bizsim/node_modules/.bin\` 加入 PATH |
| Web 里没有 BizSim Lead | 确认 profile 有 \`preset-lead\`；重启 Web 并硬刷新；preset 只在 Web 挂载 |
| doctor 报 one-of-two | 移除 vendor Agent Teams profile，或移除本 pack，只保留一边 |
| 首个页面不是 case | 用“选择工作区”添加 case；默认 workspace 不是 case |
| pack mismatch | 同 schema 先 \`bsim accept-pack <case>\`；不同 schema 需专门迁移；或安装记录的 pack |
| publish 找不到 session log | 检查 case 内 \`logs/present.jsonl\`；没有 receipt 时执行证据仅在原 DSH_HOME |
| \`WARN cases-root-in-home\` | case root 在 DSH home 内；删除/重装 home 会删 case，移到 home 外 |
| 安装被拒绝 | 检查 DSH 是否满足 \`engines.dsh\`；不要强制绕过 |
| \`WARN workspace-documents\` | shared profile 未限制首次 workspace；要限制到 \`$DSH_HOME\` 时跑第三节 \`--confine-workspace\` |
| \`FAIL setup-home\` | home 被移动/复制；重跑 \`bsim setup\`，不要只搬目录 |
| \`FAIL setup-pack-digest\` | 安装包内容与 setup 记录不同；重装记录的 tarball 或重跑 setup |
| \`FAIL cases-root\` | case root 缺失/是文件/在 profile 等受保护目录；换独立目录并重跑 setup |
| \`WARN profile-defaults\` | 0.1.2 dedicated profile 升级后默认/locale 尚未迁移；重跑 \`bsim setup --profile-mode dedicated\` |
| 首次安装/离线失败 | 先联网跑一次，或设置带缓存的 \`COREPACK_HOME\` |
| 移动 home 后 doctor 报 workspace-documents | 重新跑 \`setup\`；\`setup.json\` 记录绝对路径 |
| \`WARN setup-pack\` | \`setup.json\` 记录与已安装 pack 不同；重跑 \`bsim setup --from-tarball\` |
| \`invalid setup.json\` | 修正/删除 \`$DSH_HOME/bizsim/setup.json\`，或重跑 \`bsim setup\` |
| \`home ... is not a directory\` | \`--home\`/\`--data\` 指向了文件；换一个目录 |
| 3132 被占用 | \`doctor --port <空闲>\` / \`dsh --port <空闲>\` |

---

本手册由 \`pnpm export-dist\` 生成；版本、安装包名、验证基线由 \`pnpm verify\` 校验，请勿手改。
`;
fs.writeFileSync(path.join(dist, manualName), manual, 'utf8');
console.log(`export-dist: ${tarballName} + ${manualName} → _dist/`);
