---
status: 已结
opened: 2026-11-12
type: Feature
review: agent
reviewed: 2026-11-12
reviewer: agent
review_note: New entry is a session + pasted BP; no form tab/CTA; route retained; client contract tests green; live Cases empty state not reachable (workspace had cases).
---

# Issue: 退役「新建推演」表单入口：BP 只从对话进

## 问题与期望结果

`run-settings-surface` 落地时，为了避免 H0 建案路径成为唯一入口，保留了旧的
「新建推演」表单（`bizsim-new` tab + Cases 页内联表单）。今天有两条入口：

- 新路径：新会话 → 贴 BP → `start` 技能 → H0 → 建案（已 live 验证）；
- 旧路径：右栏「新建推演」表单 → `/bizsim/cases/new` → 建案（表单先建，H0 前就有 case）。

两条路意味着两套规则、两处文案、两处测试；旧路径还违反「H0 确认后才建案」。
期望：移除 `bizsim-new` tab 与 Cases 的内联表单 CTA；入口只剩「新会话 + 贴 BP」。
`POST /bizsim/cases/new` 路由保留给 CLI/测试与紧急回退，不从 UI 暴露。

## 当前情况

- 已落地的新路径：`start` 技能（[SKILL.md](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)），
  live case `case-east-china-dc`（`session_id` + `workingDirectory` 绑定）。
- 仍存在：`60-registration.js` 的 `NEW_ID` tab 注册、`51-surfaces-cases.js` 的
  `Creating` 内联表单与 `new.open` CTA、`NewCaseTab` / `NewCaseForm` 组件。
- 相关的双语键（`new.*`）仍在使用；移除 UI 后是否删键，由 change 决定。
- 来由：[run-settings change 3](../../openspec/changes/archive/2026-11-12-run-settings-surface/proposal.md)
  的 non-scope 明确写了「removing the legacy form tab (follow-up card)」。

## 未决问题

- Cases 空态还需要一个「怎么开始」的指引：改成「新会话 → 贴 BP」的一句，还是留一个
  「新建会话」按钮（调用 `sessions.create`）？
- `new.*` 字典键是保留（旧会话/文档引用）还是同 change 删除？倾向保留一版，标记 legacy。
- 表单移除后，`/bizsim/cases/new` 的测试与 CLI 入口是否要保留 smoke？倾向保留。

## 下一步

1. `pnpm openspec:new retire-new-case-form --issue 2026-11-12-retire-new-case-form`。
2. 移除 tab/CTA/内联表单；Cases 空态改为「新会话 + 贴 BP」指引。
3. 更新 client 契约测试（tab 数、chip、registrations、fetch 集合若变化）。
4. 真页面 zh/en：Cases 空态与「新会话」入口各一张。

## 方案与取舍

**S1（采用）· 移除 UI，保留路由**

- 删 `NEW_ID` 的三个注册、Cases 的 `creating` 分支与 `new.open` CTA；`NewCaseTab`/
  `NewCaseForm` 组件可留一版但不可达，或同 change 删除。
- `POST /bizsim/cases/new` 保留：CLI/测试/紧急回退仍可用，产品面不暴露。
- 收益：一个入口、一套规则；与 `run-start-at-h0` 的「H0 后建案」一致。
- 代价：老用户习惯的「新建推演」按钮消失，需要一句空态指引。

**S2 · 保留表单但改成 H0 后建**

- 否决：等于把表单塞进 H0 卡，重复 `start` 技能已经做的事，且表单先收集 BP 与
  「BP 从对话进」的目标冲突。

## 验收标准

- **A1**：右栏不再有「新建推演」tab；Cases 页不再有内联表单/`new.open` CTA。
- **A2**：Cases 空态给出一句「新会话 → 贴 BP」的指引（zh + en）。
- **A3**：`/bizsim/cases/new` 路由仍存在（CLI/测试 smoke 通过）。
- **A4**：client 契约测试更新并通过；无硬编码 CJK；`pnpm test`、`verify:fast` 绿。
- **A5**：真页面 zh/en：Cases 空态与入口各一张。

## Change map

- change_count: 1
- changes: `retire-new-case-form`
- why_this_many: 一个 cockpit surface 的独立行为：移除第二入口并把空态指引补上；不碰
  run-protocol，不碰创建顺序。
- not_split_because: 不按文件拆；tab、CTA、内联表单、空态文案是同一个入口问题。
- landing_order: `retire-new-case-form`

## 落地关联

- change: `retire-new-case-form` (archived 2026-11-13)
