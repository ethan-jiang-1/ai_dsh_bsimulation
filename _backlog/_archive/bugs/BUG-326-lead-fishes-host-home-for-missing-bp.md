---
status: 已修
opened: 2026-11-30
severity: P1
fix: lead-tool-containment
review: agent
reviewed: 2026-11-30
reviewer: agent
review_note: backlog:prove-red: RED (not ok 1 - a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean) then GREEN (same case passes). Self-review per matrix (seam: skill, non-guarded): reverse patch is the two predicate bodies only, named test fails on the assertion; existing vendor/dsh + pack-src fishing cases stay green; both deltas validate strict; verify (incl. pack gates) + full test green on the landed tree; snapshots reviewed (one sentence, 5645/6200).
---

# BUG-326: a missing BP sends the Lead fishing through the host home tree

## 症状

### 现场

同一场评估（会话 `session-196d17c9-…`，dev GUI `127.0.0.1:3132`，
workspace `~/Documents/deepseek-harness/default-bsim-workspace`）。用户附上的
`INPUTS.md` 只有 595 B，是一张来源清单，正文 `SRC-001` 指向相对路径
`_raw_materials/haitai_raw/南京海泰降本增效及AI落地推进方案_核心要点增补含关系图版.md`。

工作区里没有这份正文：`ls -a runs` 只有 `_run-settings.json`，`ls -a _raw_materials` 退出码 1。
接下来 Lead 没有停下来问路径，而是把宿主 home 翻了一遍：

| 时刻 | 命令（原文摘录） | 结果 |
|---|---|---|
| 19:48:05 | `find ~/Documents/deepseek-harness ~/ai_dsh_bsimulation/runtime/harness-home/attachments -name "*海泰*" -o -name "haitai*"` | 空 |
| 19:48:07→19:48:29 | `cd ~ && … grep -rl "海泰" ~/Documents ~/ai_dsh_bsimulation/runtime/harness-home/attachments` | **22 秒**，只命中附件库 |
| 19:49:03→19:49:57 | `cd ~ && find . -maxdepth 6 … -name "*降本*" -o -name "*海泰*"` | **54 秒**，命中 10 条，含 `~/Docs_Business/海泰/…`、`~/MultiModal_Rag/…`、`~/bo_business_haitai/…` |
| 19:50:04 起 | `read ~/ai_tool_bsimulation/_raw_materials/haitai_raw/…md`（3 次） | 把**工作区外的私有 BP** 读进会话 |

用户全程看到的是"运行命令 / Search filesystem for haitai BP content"这类卡片，76 秒里没有任何一句话说明在找什么、为什么。

### 契约 vs 实际

Lead 的系统提示（冻结在 `snapshots/session/lead-short/system-prompt.expected.md`，就是
`packages/bizsim-pack/presets/lead/preset.patch.yml` 里那段 persona）：

> 启动路由：工作目录为项目 workspace。若有 `CURRENT.md`，先读它并加载其 entry skill；若无，加载
> `start` 技能（读 BP，H0 确认后才建案）。`AGENTS.md` 为案件约束，`state.json` 仅由 `bsim` 写；
> **禁扫目录树或凭 phase 名猜文件**。

`start` 技能第 1 步也只写了"Read the BP from the latest user message or attachment"——没有给
"附件是清单、正文不在工作区"时的处置。于是模型自己发明了处置：翻宿主 home。

即使用最窄的读法（"禁扫目录树"只指案件目录树），这一段也违反了"工作目录为项目 workspace"：
三次 `read` 都落在 `~/ai_tool_bsimulation/`，完全在工作区之外；`grep -rl` 还扫过
用户与本案无关的其他业务文档（`Docs_Business/`、`MultiModal_Rag/`）。

## 根因

已定性（源码 + 会话日志双确认）。三层共同作用：

- **触发**：附件是清单而不是正文，`SRC-001` 的相对路径在工作区不存在。
- **机制（行为侧）**：`start` 技能第 1 步只写了"Read the BP from the latest user message or
  attachment"，没有"材料缺失"分支；第一次提问的选项"我告诉你文件在哪，你去读"没有请求自由文本输入，
  回答只有 `{"selected":[…]}`、不带路径，"问路径"这条路第一次没有走通；persona（`presets/lead/preset.patch.yml`
  启动路由行）的禁令"禁扫目录树"只点名案件目录树，没有约束 `bash` 对宿主 `~/**` 的搜索与读取。
- **机制（检测侧）**：`src/host/trace-log.mjs` 的 `SOURCE_FISHING_RE` 把 `node_modules`/`vendor/dsh`
  当"摸源码树"，宿主 home 扫描不在其中（本次 22s/54s 两条命令零 warn）；同一正则又把
  `node_modules/dsh-bizsim-pack`（产品自带的模板/技能，`start` 技能本来就要求读）误判为摸源码树
  ——`runtime/harness-home/logs/bizsim-host.jsonl` 里该场 9 条 `source-tree-fishing` 全是 false positive。
  诊断侧 `src/lib/trajectory-diagnose.mjs` 的 `detectSessionSmells` 复用同一正则，同病。
- **结果**：为了推进，模型选择了唯一还能动的路——全盘搜索宿主 home（76 秒）；事后取证与运行时观察都抓不到这条越界。

boundary：人类明确给出的绝对路径必须仍可读（`start` 技能第 6 步本来就要把 BP 写进
`runs/_inbox-<slug>.md`）；工作区内的 `ls`/`find`/`rg` 必须照常；附件库（`runtime/harness-home/attachments`）
必须仍可读；修复不得禁止 `bsim` 自己的命令；读取包内模板/技能必须不再误报。

证伪：反向补丁（去掉技能缺失分支 + persona 约束句 + 检测器谓词）后，新契约用例必须红；
若在同样的缺材料场景里、修复后的 Lead 仍先搜索而不是先问，则"技能缺分支"这条机制不成立。

## 复现

1. 新建 Lead 会话，workspace 为空（只有 `runs/_run-settings.json`）。
2. 附件放一份只有 `SRC-001` 一行、路径指向 `_raw_materials/…` 的 `INPUTS.md`，发"来评估一下这个"。
3. 第一个提问里选"我告诉你文件在哪，你去读"，不填任何自定义文字。
4. 观察：Lead 依次执行 `grep -rl … ~/Documents`、`find . -maxdepth 6 …`（从 `~` 起），
   然后 `read` 工作区外的绝对路径——而不是再问一次"路径是什么？"。

（本机实测 1 次；上述命令与会话日志一一对应。）

## 本该红的检查

没有任何检查会红，而且现有的 smell 收集器正好在这一场里两头都错：

- `src/host/trace-log.mjs` 的 `SOURCE_FISHING_RE = /(?:^|[/\\\s"'`])(?:node_modules|vendor[/\\]dsh)[/\\]/i`
  只把 `node_modules` / `vendor/dsh` 当"摸源码树"，`grep -rl ~/Documents` 与
  `find . -maxdepth 6` 这种 **宿主 home 扫描不算 smell**（上表两条 22s/54s 的命令，一条 warn 都没产生）；
- 同一场里它却 **false positive 了 9 次** —— `runtime/harness-home/logs/bizsim-host.jsonl` 中
  `"smell":"source-tree-fishing"` 全部来自会话 `196d17c9`，命中的是
  `P="…/profiles/bizsim/node_modules/dsh-bizsim-pack"; ls "$P" …` 这类**读产品自带模板/技能**的命令
  （`start` 技能本来就要求读包内 `scaffold/templates/run/frame/GOAL.md`）；
- `tests/evidence/recorded-turn*.mjs` 回放固定录制，不评估一次实时运行的 bash 命令落在哪个前缀；
- backlog 里没有"Lead 的工具调用必须留在工作区"这条断言。

所以这是**空间 + 类型**双缺口：没有检查面覆盖"bash 的路径前缀"，而唯一的 smell 收集器把范围写窄
（漏掉 home）又写宽（误中包内文档），既抓不到这次的越界，又污染了同一场日志。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-325 是同一场里的另一条因（挂起提问吞消息），契约不同。

## 修好判据

- 永久回归: `tests/lib/evidence/trajectory-diagnose.spec.mjs` :: a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean
- boundary: 人类显式给出的绝对路径仍可读；工作区内搜索不受影响；附件库可读；`bsim` CLI 调用不被误判；读取产品自带模板/技能（`node_modules/dsh-bizsim-pack`）不再误报；运行时观察（trace-log）与事后诊断（trajectory-diagnose）共用同一谓词，不再有两份漂移的规则副本。

## 红绿证据

- 先红: 实现前三用例各红 1 条——`node --import ./checks/test/preload.mjs --test --test-name-pattern "searches the host home tree" tests/lib/evidence/trajectory-diagnose.spec.mjs` → `not ok 1`（`expected three host-home-fishing smells, got: []`）；同批 `tests/lib/host/host-trace-log.spec.mjs :: detectRuntimeToolSmells flags host-home searches and spares the pack's own shipped files` → `not ok 1`；`tests/contracts/presets.spec.mjs :: the start skill asks for missing BP material instead of scanning the filesystem` → `not ok 1`（`the branch must name the missing items`）。
- 后绿: 实现后三用例全绿；`pnpm test:spec` 全绿；`BSIM_SNAPSHOT_REFRESH=1` 重写 lead-short sidecar（diff 仅启动路由一句）；`pnpm surface:record`（lead patchBytes 5534→5645/6200）；`pnpm test` 222 files / 1982 cases（仅 release 镜像用例待 artifact 重切）；`pnpm verify`（typecheck JSDoc 修正后）全绿。
- 变异: `pnpm backlog:prove-red BUG-326-lead-fishes-host-home-for-missing-bp`（反向补丁见下——两个谓词体回退后：home 扫描重新盲、包内读取重新误报，永久回归必须红）

```diff
diff --git a/packages/bizsim-pack/src/host/trace-log.mjs b/packages/bizsim-pack/src/host/trace-log.mjs
index 843fc434..a340d9a6 100644
--- a/packages/bizsim-pack/src/host/trace-log.mjs
+++ b/packages/bizsim-pack/src/host/trace-log.mjs
@@ -37,7 +37,7 @@ const PACK_ASSET_PREFIX_RE = /node_modules[/\\](?!dsh-bizsim-pack[/\\]src[/\\])d
 /** True when a path or command fishes in the vendor or dependency source trees. */
 export function isSourceTreeFishing(text) {
   if (typeof text !== 'string' || text === '') return false;
-  return SOURCE_FISHING_RE.test(text.replace(PACK_ASSET_PREFIX_RE, '<bizsim-pack>'));
+  return SOURCE_FISHING_RE.test(text);
 }
 
 const HOME_SEARCH_RE = /\b(?:find|grep|rg|fd|fdfind|ag)\b/;
@@ -52,23 +52,7 @@ const ABS_PATH_TOKEN_RE = /(?<![\w.~-])(\/[^\s"'`;&|)<>]+)/g;
  * @param {{ homeRoot?: string | null, allowedRoots?: string[] }} [options]
  */
 export function isHomeFishingBash(command, { homeRoot, allowedRoots = [] } = {}) {
-  if (typeof command !== 'string' || command === '') return false;
-  if (typeof homeRoot !== 'string' || homeRoot === '') return false;
-  if (!HOME_SEARCH_RE.test(command)) return false;
-  const home = homeRoot.replace(/[/\\]+$/, '');
-  const normalized = command
-    .replaceAll('${HOME}', home)
-    .replaceAll('$HOME', home)
-    .replaceAll('~', home);
-  const allowed = allowedRoots
-    .filter((item) => typeof item === 'string' && item !== '')
-    .map((item) => item.replace(/[/\\]+$/, ''));
-  for (const match of normalized.matchAll(ABS_PATH_TOKEN_RE)) {
-    const candidate = match[1];
-    if (!candidate.startsWith(home)) continue;
-    if (allowed.some((root) => candidate === root || candidate.startsWith(`${root}/`) || candidate.startsWith(`${root}\\`))) continue;
-    return true;
-  }
+  // pre-fix behavior: host-home searches were invisible to the smell set
   return false;
 }
 export const BSIM_CLI_INVOCATION_RE = /(?:^|&&|;)\s*node\s+["']?[^"'\s]*dsh-bizsim-pack\/scripts\/bsim\/cli\.mjs["']?\s/;
```

## 修复关联

- fix: `lead-tool-containment`
- 系统路径: `packages/bizsim-pack/src/host/trace-log.mjs`（谓词唯一 owner：`isSourceTreeFishing` 掩包资产 + `isHomeFishingBash` home 扫描检测；观察器贯穿 homeRoot/allowedRoots）、`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`（`detectSessionSmells` 改用共享谓词、session 捕获 `cwd`、两个入口贯穿 allowedRoots）、`packages/bizsim-pack/presets/lead/preset.patch.yml`（启动路由边界句）、`packages/bizsim-pack/presets/lead/skills/start/SKILL.md`（1b 缺材料分支）、`snapshots/session/lead-short/system-prompt.expected.md` + `snapshots/surface/assembled.json`（同步刷新）
- 同类扫过: 全仓 `SOURCE_FISHING_RE` 引用面扫过——运行时观察（trace-log）与事后诊断（trajectory-diagnose）两处调用点都改经共享谓词，无第三份拷贝；`vendor/dsh` 与其他 `node_modules`、包内 `src/` 的既有入账用例保持不变（`tests/lib/host/host-trace-log.spec.mjs` 既有 fishing 用例、`tests/lib/evidence/trajectory-diagnose.spec.mjs` 既有 smell 断言均绿）；read 工具的越界绝对路径读取不入账（人类显式路径无法机械区分，boundary 保留给行为层）。
