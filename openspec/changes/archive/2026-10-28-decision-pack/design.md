# Design

## Context

`assessment/DECISION.json` 已经是完整的决策数据（call/crux/change/against/gaps/ask/instrument/provenance），`FINAL.md` 是终稿，`state.json` 有 run id 与 as_of。`bsim brief` 已经能渲染一份面向机器的文本，`bsim export` 导出整个案件包，但没有"一页纸"。

本 change 增加一个只读渲染器与命令，把 brief 变成可带走的 Markdown 页。它不改数据、不跑 gate、不写案件。

## Goals / Non-Goals

**Goals**

- 一页纸在系统外独立成立：结论、理由、风险、缺口、决定、复查。
- 附录能追到证据、情景、评审、验证。
- 旧案件/未就绪案件明确降级，不编造。
- 输出到 stdout 或 `--out`，不写案件。

**Non-Goals**

- 不生成 PDF（用浏览器或编辑器打印）。
- 不合并多个案件。
- 不替代 `FINAL.md` 的权威地位。
- 不复制 DSH session log、不写 `state.json`、不新增字段。
- 不做模板引擎或主题系统。

## Decisions

### D1 — 纯 Markdown，结构固定

输出是 Markdown，标题层级固定，方便 `present`、打印、粘贴到邮件。不引入模板引擎；一个渲染函数返回字符串。

### D2 — 一页纸只读 brief，附录读证据文件

第一页从 `DECISION.json` 取；附录从 `basis/basis.json`、`scenarios/SCENARIOS.md`、`panel/verdicts/*.json`、`pev/*/iter-*/VALIDATE.md` 取。缺文件时附录对应块显示"未提供"，不中断。

### D3 — 降级是显式的

- `run_schema_version < 9`：只输出 `旧版：仅 FINAL` + FINAL 路径。
- `readiness === 'not_ready'`：输出 `未就绪：缺 <fields>` + 已有的 FINAL 链接。
- 单个字段缺失：`未提供`。

### D4 — 页脚固定 provenance

`FINAL`、run id、`as_of`、`brief_digest`（没有则 `未提供`）。这样打印页也能核对版本。

### D5 — 只写 stdout 或 `--out`

命令不写案件目录；`--out` 是显式路径。测试用哈希证明案件字节不变。

### D6 — 不新增 gate

一页纸是衍生视图；它不参与 publish，也不改变 `FINAL` 的门禁。

## Alternatives

- **引入 PDF 库**：否决。增加依赖与平台差异；浏览器打印已足够，Markdown 也更可审计。
- **裁剪 `FINAL.md` 生成一页纸**：否决。FINAL 是审计文档，结构不保证；裁剪会制造第二套叙事。
- **只做 cockpit 页面**：否决。管理者要带走、要打印、要在会前离线读。
- **新增 `pack.json` 数据文件**：否决。派生数据不进案件，避免第二个真相与 digest 变化。

## Risks / Trade-offs

- **旧案件没有 brief**：降级为 FINAL 链接；不试图重建。
- **打印分页**：Markdown 由阅读器决定分页；页脚 provenance 保证可核对。
- **字段语言**：页面沿用 `decision-brief` 的中文 prose + 英文标识符；不新增双语模板。
- **digest 缺失**：显示 `未提供`，不计算伪 digest。
- **命令发现性**：`bsim --help` 自动列出 `usage`；case 的 `reference/OPERATIONS.md` 命令清单追加一行。

## Migration Plan

- 无状态迁移，无 schema 变更。
- 新命令对旧案件可用（降级）；回滚只需删除命令与渲染器。
