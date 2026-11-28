---
status: 调查中
opened: 2026-11-28
severity: P1
fix: none
---

# BUG-313: Decision Brief 渲染存在 route 重复前缀、decisions recorded 矛盾及 verified crux 尾随 no owner/no route

## 症状

在 `~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/deliverables/FINAL.md`（由 `./bin/bsim brief . --write` 于 H2 之后渲染，且 `check:brief` 与 `check:final` 均已 PASS）的 `<!-- bizsim:brief:start --> ... <!-- bizsim:brief:end -->` 区域中，存在四处向最终决策人呈现的渲染失真与自相矛盾：

1. **`### What we don't know` 出现 `route evidence:evidence:` / `route decision:decision:` 双重前缀**（`FINAL.md` L52–57 全部 6 行均有）：
   - 例如 L52：`... route evidence:evidence:提供三数并定 N（6/9/12）...`
   - 例如 L53：`... route decision:decision:在欧盟与东南亚之间指定首选与备选国别...`
2. **同一份简报内部前后 15 行对 `decisions recorded` 自相矛盾**（`FINAL.md` L65 vs L80）：
   - `### How this run was made`（L65）：`- decisions recorded: none`
   - `### Provenance`（L80）：`- decisions recorded: DEC-001, DEC-002`
3. **H1/H2 之后重新运行 `bsim brief --write`（`seq 1438`, `07:22:33Z`），`### Provenance` 中的 `decisions recorded` 仍然过时且门禁未拦**：
   - `decisions/DECISIONS.md` 已记录 `DEC-001`..`DEC-004`（含 H1 `DEC-003` 与 H2 `DEC-004`），`FINAL.md` 下文 `## Human decision record`（L187–192）也列出了 `DEC-001..DEC-004`；但简报头部的 `### Provenance` 依然只写 `DEC-001, DEC-002`，而 `bsim check . --gate brief` 和 `--gate final` 均放行。
4. **`[verified]` 的 crux 行尾随令人误解的 `; no owner/no route`**（`FINAL.md` L27、L29、L30）：
   - 例如 L27：`[verified] 出海的支配约束是垫资强度... (B-1, B-2, B-3, B-7, B-19, SRC-2; no owner/no route)`，把已验证结论渲染成似乎缺失责任人和验证路径。

## 根因

触发条件：Lead 按 `DECISION.json` schema 编写结构化简报，执行 `bsim brief --write` 并在 H1/H2 后重渲染 `FINAL.md`。

机制（位于 `packages/bizsim-pack/src/lib/brief-render.mjs`、`packages/bizsim-pack/src/lib/brief-core.mjs`、`packages/bizsim-pack/src/lib/gates/brief.mjs`）：
1. `renderGaps` 无条件拼接 `` `route ${item.route_kind}:${item.route}` ``；由于同文件内的 `crux[].route` 没有单独的 `route_kind` 字段、习惯直接写 `evidence:...`，作者（模型）在 `gaps[].route` 也写了 `evidence:...` / `decision:...`，`validateGaps` 未去重或校验，导致渲染出 `evidence:evidence:`。
2. `renderInstrument` 读取 `instrument.decisions` 并渲染 `- decisions recorded: ${list(instrument.decisions)}`；但 `validateInstrument` 从不要求或校验 `instrument.decisions`，`synthesize/SKILL.md` 与 `OPERATIONS.md` 也未列出该字段，导致 `instrument.decisions` 几乎总是缺失并在简报中固定输出 `none`，与紧随其后的 `Provenance` 冲突。
3. `renderCrux` 对所有 `crux[]` 项无条件拼接 `; ${item.owner || 'no owner'}/${item.route || 'no route'}`，未区分 `item.status === 'verified'`（在 `validateCrux` 中 `verified` 项只需要 `refs` 或 `formula_ref`，并不需要 `owner`/`route`）。
4. `writeBrief` 只回写 `provenance.brief_digest`，从不同步也不校验 `provenance.decisions_recorded` 与 `decisions/DECISIONS.md` 账本的一致性；`checkBrief` 也只核对摘要与区域 digest，不检查 `decisions_recorded` 是否漏掉当前已确认的 `DEC-*`（尤其是 H1/H2 记录后）。

边界条件：
- 对 `status === 'not_verified'` 或 `rejected` 且提供了 `owner`/`route`（或确实缺失）的 crux 行，仍需清晰展示其验证归属与路径。
- `briefDigest` 的确定性计算（`withoutBriefDigest` + `dispositionSignature`）在 `writeBrief`、`checkBrief`、`checkFinal` 之间必须保持严格一致，不能破坏已有的 digest 验证链路。

## 复现

1. 读取 `~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/assessment/DECISION.json` 与 `deliverables/FINAL.md`。
2. 或用最小 fixture：构造含 `gaps[0] = { ..., route_kind: 'evidence', route: 'evidence:foo' }`、`crux[0] = { ..., status: 'verified', refs: ['B-1'] }`（无 `owner`/`route`）、`instrument` 无 `decisions` 字段、且 `decisions/DECISIONS.md` 有 `DEC-001..DEC-004` 而 `provenance.decisions_recorded` 仅含 `['DEC-001','DEC-002']` 的 v11 案例，运行 `bsim brief <run> --write` 与 `bsim check <run> --gate brief`。
3. 观察输出的 `FINAL.md` 存在 `route evidence:evidence:foo`、`- decisions recorded: none` vs `DEC-001, DEC-002`、`; no owner/no route`，且 `check:brief` 返回 `PASS`。

## 本该红的检查

断言面：现有 `brief-render` 与 `brief` 门禁测试未覆盖 `gaps[].route` 含冗余前缀、`instrument.decisions` 与 `provenance.decisions_recorded` 重复渲染、`verified` crux 渲染可读性，以及 H1/H2 决策写入后 `decisions_recorded` 与账本脱节的负例。

## 修复编组

- 编组: solo
- 共同契约: `decision-brief/1` 渲染输出与 `DECISION.json` 校验一致性的单一契约（`brief-render.mjs`、`brief-core.mjs`、`gates/brief.mjs`、`synthesize/SKILL.md`）

## 修好判据

- 永久回归: `tests/lib/gates/brief.e2e.mjs` :: `brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise`
- 必须保持绿色的边界：`not_verified` crux 保留 owner/route 展示；`brief_digest` 在 H2 前后及 `checkFinal` 中计算一致；缺少必填字段的占位符仍被 `validateBrief` 与 `checkBrief` 拒绝。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 待修路径：`packages/bizsim-pack/src/lib/brief-render.mjs`、`packages/bizsim-pack/src/lib/brief-core.mjs`、`packages/bizsim-pack/src/lib/gates/brief.mjs`、`packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`。
- 实跑证据：`~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/deliverables/FINAL.md` L27–80 与 `assessment/DECISION.json`。
