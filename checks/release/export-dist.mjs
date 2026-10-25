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

\`\`\`sh
# 首次创建 web profile；已有 profile 可跳过
dsh --profile bizsim --from-default-profile web --dump-config

# 安装当前版本的 tarball
dsh plugin --profile bizsim add /path/to/${tarballName}
\`\`\`

安装后把 profile 的 bin 放进 PATH，再跑 doctor：

\`\`\`sh
export PATH="$DSH_HOME/profiles/bizsim/node_modules/.bin:$PATH"
bsim doctor --profile bizsim
\`\`\`

\`--dump-config\` 应能看到 \`preset-lead\`、\`agent-team\`、
\`tool-agent-team\` 和 \`bizsim-hitl-answerer\`。若同一 profile 还选了
\`@deepseek-ai/dsh-experimental-agent-team-profile\`，doctor 会报 one-of-two；
只保留一边。

## 二、启动 Web 并打开 case

\`\`\`sh
dsh --profile bizsim --port 3132 --no-open
\`\`\`

preset 只在 Web surface 挂载；headless 不组合 preset。新 profile 首次启动会显示
Developer Preview 提示，继续后使用“选择工作区 / Choose workspace”打开 case 目录。
首个页面默认打开的是 DSH 的 default workspace，不是 case；case 需要显式选择。

## 三、独立目录启动（不依赖本仓库）

\`\`\`sh
bsim setup --home /path/to/bizsim-home --data /path/to/cases \\
  --from-tarball /path/to/${tarballName}
export DSH_HOME=/path/to/bizsim-home
export BSIM_CASES=/path/to/cases
export PATH="$DSH_HOME/profiles/bizsim/node_modules/.bin:$PATH"
bsim doctor --profile bizsim
dsh --profile bizsim --port 3132 --no-open
\`\`\`

\`setup\` 会创建独立 home、web profile、workspace-documents 和 case root；
\`--from-tarball\` 安装本手册旁边的发布物。它不会启动服务器，也不会把 case 写进包目录。

## 四、数据与兼容

- case 数据在 \`BSIM_CASES\` 或显式目录；pack 目录只读。
- v10 case 记录 \`agent_pack\`；版本/摘要不匹配时只读命令警告，写命令 fail-closed。
- \`state.json#session_id\` 指向 DSH session log；raw log 不复制进 case。
- \`bsim setup\` 的 \`$DSH_HOME/bizsim/setup.json\` 是部署元数据，不是模型可见业务状态。
- session log 是本地执行证据；换 home 后无法重新证明原 present，publish 会明确失败。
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

## 六、故障排查

| 现象 | 处理 |
|---|---|
| \`bsim: command not found\` | 把 \`$DSH_HOME/profiles/bizsim/node_modules/.bin\` 加入 PATH |
| Web 里没有 BizSim Lead | 确认 profile 有 \`preset-lead\`；重启 Web 并硬刷新；preset 只在 Web 挂载 |
| doctor 报 one-of-two | 移除 vendor Agent Teams profile，或移除本 pack，只保留一边 |
| 首个页面不是 case | 用“选择工作区”添加 case；默认 workspace 不是 case |
| pack mismatch | 安装 case 记录的 pack 版本；不要用新代码静默跑旧 case |
| publish 找不到 session log | 执行证据仅在原 DSH_HOME；换 home 无法复验 present |
| 安装被拒绝 | 检查 DSH 是否满足 \`engines.dsh\`；不要强制绕过 |

---

本手册由 \`pnpm export-dist\` 生成；版本、安装包名、验证基线由 \`pnpm verify\` 校验，请勿手改。
`;
fs.writeFileSync(path.join(dist, manualName), manual, 'utf8');
console.log(`export-dist: ${tarballName} + ${manualName} → _dist/`);
