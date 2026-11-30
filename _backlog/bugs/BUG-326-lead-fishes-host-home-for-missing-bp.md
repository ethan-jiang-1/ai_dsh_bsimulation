---
status: 调查中
opened: 2026-11-30
severity: P1
fix: none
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

暂定（调查中）：

- **触发**：附件是清单而不是正文，`SRC-001` 的相对路径在工作区不存在。
- **机制**：`start` 技能没有"材料缺失"分支；用户选的那条选项——"我告诉你文件在哪，你去读"——
  本身无法携带路径（`ask_user_question` 只回 `{"selected":[…]}`，本次回答里没有 `custom`），
  所以"问路径"这条路在第一次并没有真的走通。persona 的禁令只点名了案件目录树，
  没有任何工具层或提示层的东西约束 `bash` 读 `~/**`。
- **结果**：为了推进，模型选择了唯一还能动的路——全盘搜索；76 秒后拿到文件，继续 H0。

boundary：人类明确给出的绝对路径必须仍可读（`start` 技能第 6 步本来就要把 BP 写进
`runs/_inbox-<slug>.md`）；工作区内的 `ls`/`find`/`rg` 必须照常；附件库（`runtime/harness-home/attachments`）
必须仍可读；修复不得禁止 `bsim` 自己的命令。

证伪：若在同样的缺材料场景里，Lead 每次都只问路径而不搜索，则"技能缺分支 + 选项不可携带输入"
这条机制不成立。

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

- 永久回归: `tests/…/trajectory-diagnose` 用例 :: a recorded Lead turn that runs `find ~` / `grep -rl` over the host home is flagged, and a turn that reads only the attachment + workspace paths is clean
- boundary: 人类显式给出的绝对路径仍可读；工作区内搜索不受影响；附件库可读；`bsim` CLI 调用不被误判。

## 红绿证据

（待 `已落修` 时填：先红、后绿、变异 + 反向补丁。）

## 修复关联

（待 `已落修` 时填：fix change + 系统路径。）
