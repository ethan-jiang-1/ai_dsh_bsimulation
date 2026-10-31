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

这是 BizSim on DSH 的产品 profile 包：五个 preset、run 模板、\`bsim\` CLI、host 行与
cockpit client。**插件内容全在包里；你的产物全在你自己的项目目录里**，产品只在你选定的
workspace 下创建 \`runs/\`。

## 零、产品形态

\`\`\`text
pack（只读）    →  profile（启动组合）  →  你的 workspace（用户所有）
                                          └─ runs/case-<slug>/   一个问题一份产物
\`\`\`

\`workspace\` 是你的项目目录；\`runs/\` 是"推演集"，里面每个 \`case-<slug>\` 是一次评审。
run 的 \`AGENTS.md\` 会被注入，模型因此知道从哪里开始；你的项目里其它文件不会被改动。

## 一、安装到 profile

首次安装需要网络（Corepack 取 pnpm）。离线机器先在联网机器跑完本节，把 Corepack 缓存
（例如 \`$HOME/.cache/node/corepack\`）带过去并设为 \`COREPACK_HOME\`。

\`\`\`sh
export DSH_HOME="\${DSH_HOME:?请先设置 DSH_HOME（通常是用户主目录下的 .dsh）}"
# 首次创建 web profile；已有 profile 可跳过（--from-default-profile 会重置同名 profile）
dsh --profile bizsim --from-default-profile web --dump-config
DSH_HOME="$DSH_HOME" dsh plugin --profile bizsim add /path/to/${tarballName}
\`\`\`

## 二、指定工作区（三选一）

\`\`\`sh
# 1) 安装时记住
bsim setup --home "$DSH_HOME" --profile bizsim --workspace ~/projects/acme
# 2) 每次启动时给
BSIM_WORKSPACE=~/projects/acme bsim start
# 3) 什么都不给：页面首次会请你选一个项目目录（取消不写任何文件）
\`\`\`

规则：workspace 必须**已存在**；它在 pack、\`$DSH_HOME\` 或其子目录里会被拒绝。
\`bsim setup --create\` 才会替你建目录。

## 三、启动

\`\`\`sh
bsim start --workspace ~/projects/acme --port 3132
# 等价于 dsh --profile bizsim --port 3132 --no-open，并带上 BSIM_WORKSPACE
\`\`\`

首选 3132 之外的端口（3080 是 DSH 全局 GUI）。

## 四、开一次评审

\`\`\`sh
bsim init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review \
  --question "华东机房：现在建还是分期？"
bsim list --workspace ~/projects/acme
\`\`\`

产物在 \`~/projects/acme/runs/case-<slug>/\`：\`state.json\`（只有 \`bsim\` 写）、\`RUN_RECORD.md\`、
basis/scenarios/panel/assessment 等，交付件是 \`deliverables/FINAL.md\`。

## 五、数据与保留

- 你的项目文件：产品**永不**创建、修改或删除 \`runs/\` 以外的东西。
- \`runs/.gitignore\`（内容 \`*\`）：默认不进你的 git；想提交审计就删掉它。
- \`runs/.bizsim.json\`：产品标记，可重建，不是权威。
- \`runs/INDEX.md\`：派生索引，删了用 \`bsim index\` 重建。
- 部署记录 \`$DSH_HOME/bizsim/setup.json\`：只有 \`bsim\` 写；\`bsim clean\` 只删这个。
- DSH session log 留在 \`$DSH_HOME/sessions\`，是执行证据，不复制进 case。
- 卸载不会删除 case；升级前建议保留旧 tarball 与 case 备份。

## 六、升级与卸载

\`\`\`sh
# 升级
DSH_HOME="$DSH_HOME" dsh plugin --profile bizsim add /path/to/${tarballName}
bsim doctor --profile bizsim
# 卸载：profile 行消失，case 不动
dsh plugin --profile bizsim remove dsh-bizsim-pack
\`\`\`

**0.1.x → ${manifest.version}**：run 的落点从"全局 case root"改为"你的 workspace 下的
\`runs/\`"。旧 root 仍可读；搬进 workspace 用
\`bsim adopt /old/cases/case-x --workspace ~/projects/acme\`（默认 copy，\`--move\` 才搬）。
在途 case 的代码 digest 会变：同 schema 先 \`bsim accept-pack <case>\`；不同 schema fail-closed。
\`--data\` 与 \`BSIM_CASES\` 仍可用但已弃用，0.3.0 移除。

## 七、故障排查

| 现象 | 处理 |
|---|---|
| \`bsim: command not found\` | 把 \`$DSH_HOME/profiles/bizsim/node_modules/.bin\` 加进 PATH |
| 页面没有 BizSim Lead | 确认 profile 有 \`preset-lead\`；重启 Web 并硬刷新；preset 只在 Web 挂载 |
| 首个页面不是我的项目 | DSH 首用会建一个 Documents 下的默认 workspace，它不是你的项目；用 BizSim 标签里的选择/打开 |
| \`no workspace resolved\` | \`bsim start --workspace <dir>\`，或 \`BSIM_WORKSPACE=<dir>\`，或 \`bsim setup --workspace <dir>\` |
| \`workspace ... is inside the DSH home\` | 换到 \`$DSH_HOME\` 外的项目目录 |
| \`case-<slug> already exists\` | 换 \`--slug\`，不要覆盖已有 run |
| doctor 报 one-of-two | 移除 vendor Agent Teams profile，或移除本 pack，只保留一边 |
| pack mismatch | 同 schema 先 \`bsim accept-pack <case>\`；不同 schema 需专门迁移 |
| publish 找不到 session log | 检查 case 内 \`logs/present.jsonl\`；没有 receipt 时执行证据仅在原 DSH_HOME |
| 首次安装/离线失败 | 先联网跑一次，或设置带缓存的 \`COREPACK_HOME\` |
| 端口被占用 | \`bsim start --port <空闲>\` |

---

本手册由 \`pnpm export-dist\` 生成；版本、安装包名、验证基线由 \`pnpm verify\` 校验，请勿手改。
`;
fs.writeFileSync(path.join(dist, manualName), manual, 'utf8');
console.log(`export-dist: ${tarballName} + ${manualName} → _dist/`);
