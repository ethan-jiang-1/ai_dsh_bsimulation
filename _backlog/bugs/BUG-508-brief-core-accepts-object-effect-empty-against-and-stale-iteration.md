---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-508: brief-core validateBrief accepts object values in change.effect, empty {} in against.dissent/red_team, and stale source_iteration

## 症状

`validateBrief(briefObj, { runType: 'decision_review' })` 面对三类明显的 `DECISION.json` 结构/时效缺陷直接返回 `{ errors: [], missing: [] }`：

1. `change[].effect` 传入 `{}` 对象（`String({}) === "[object Object]"`）；
2. `against.dissent` / `against.red_team` 传入空对象 `[{}]`（缺失 `lens`/`claim` 与 `failure_mode`/`kill_criterion`）；
3. `provenance.source_iteration` 为旧迭代 `0`（而 `state.iteration === 3`）。

## 根因

`validateChange`、`validateAgainst` 与 `validateProvenance`（`packages/bizsim-pack/src/lib/brief-core.mjs`）：

- `validateChange` 使用 `!text(String(item[key] ?? ''))` 未校验类型是否为字符串，放过了 `{}`；
- `validateAgainst` 只检查 `isObject(item)`，完全未检必须子字段；
- `validateProvenance` 未比对 `state.iteration` 与 `state.basis_digest`（不像 `gates/assessment.mjs` 会拒绝过期简报来源）。

- Boundary：所有必填键类型合法、非空且 `source_iteration` 匹配的正常简报继续零错误通过。
- Falsification：若上述 `{}` 效应、空 `{}` 异议/红队与过期 `source_iteration` 分别被 `validateBrief` 报告明确错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { validateBrief } from "./packages/bizsim-pack/src/lib/brief-core.mjs";
const res = validateBrief({
  schema: "decision-brief/1",
  call: { recommendation: "conditional_go", confidence: "medium", confidence_reason: "ok", owner: "Founder", clock: "before Q4", reversibility: "two_way", review_date: "2026-12-31" },
  criteria: { opposite_branch: "Reject", used: ["Runway >= 12m"] },
  crux: [{ id: "C1", claim: "Churn < 3%", why: "CAC", refs: ["B-1"], owner: "Founder", resolve_by: "2026-12-15", status: "verified" }],
  change: [{ variable: "churn", current: "3%", threshold: "< 5%", effect: {}, effect_kind: "delta", unit: "EUR", period: "12m", source: "B-1" }],
  against: { dissent: [{}], red_team: [{}] },
  gaps: [{ basis_id: "B-2", gap: "Survey", critical: true, impact: "high", owner: "GTM", route: "interviews", route_kind: "evidence", due: "2026-12-15" }],
  instrument: { inputs: "1 BP", analysis: "3 scenarios", panel: { nature: "split", confidence: 0.7, scale: "1..5" }, validation: { assessment: "pass", candidate: "A1", conditions: [{ id: "C1", severity: "minor", text: "LOI", status: "satisfied", owner: "Founder", due: "2026-12-20" }] }, not_done: "Field survey" },
  ask: { question: "Approve pilot?", recommended: "Conditional go", options: [{ label: "Conditional go", protocol_option: "conditional_go", consequence: "Cap" }, { label: "Hold", protocol_option: "hold", consequence: "Defer" }] },
  provenance: { as_of: "2026-12-04T00:00:00Z", decisions_recorded: [], source_iteration: 0, source_basis_digest: "0".repeat(64) },
}, { runType: "decision_review" });
console.log(res);
'
```

实测输出：`{ errors: [], missing: [] }`。

## 本该红的检查

`tests/` 依赖 `writeBrief` 事后字符串扫 `[object Object]` 兜底，未测 `validateBrief` 单体对非字符串 `{}`、空 `{}` 数组项与过期 `source_iteration` 的拦截。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
