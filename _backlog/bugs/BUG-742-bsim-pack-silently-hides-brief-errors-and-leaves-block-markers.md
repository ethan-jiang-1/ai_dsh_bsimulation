---
status: 修就绪
opened: 2026-12-13
severity: P1
fix: pack-explicit-degrade-scalars
family: none
---

# BUG-742: bsim pack 对空/非法/TBD 占位 DECISION.json 返回 degraded: false 且未剥离标量前导 Markdown 块标记

## 症状

对 `reviewed` 阶段 `decision_review` 案件执行 `bsim pack <run> --json` 与 `bsim pack <run>` 时：
1. 将 `assessment/DECISION.json` 设为完全空对象 `{}`，`bsim pack <run> --json` 输出 `{"degraded": false, "errors": []}`；
2. 将 `call.recommendation` 设为非法枚举 `"not_valid_enum"`、`crux.summary` 设为 `"TBD"` 且 `ask.question` 设为 `"- Injected Bullet"`：`bsim pack <run> --json` 仍返回 `{"degraded": false, "errors": []}`，并且 `bsim pack <run>` 渲染出 `- 建议：not_valid_enum` 与 `问题：- Injected Bullet`，未剥离前导 Markdown 块标记。

违反 `openspec/specs/artifacts/decision-brief/spec.md`（"Incomplete, legacy, or gate-rejected briefs SHALL degrade explicitly without inventing values, and rendered case scalars SHALL fold line breaks and strip leading block markers so scalars never inject Markdown structure"）。

## 根因

1. `packages/bizsim-pack/src/lib/pack.ts` 中的 `renderDecisionPack` 虽然调用 `validateBrief`，但只筛选匹配 `/single line/` 的错误，将 schema 缺字段、枚举越界、`TBD` 占位符及门禁驳回等其余错误全部丢弃，导致非合法 `DECISION.json` 对象的 `degraded` 恒为 `false`、`errors` 为 `[]`；
2. `packages/bizsim-pack/src/lib/pack.ts` 中的 `scalar()`（及摘要标量格式化路径）仅折叠换行符，未剥离前导 Markdown 块语法前缀（如 `# `、`> `、`- `、````` ``` `````），导致标量字符串仍保留块级语法标志。

- 边界（boundary）：全部校验通过的完整合法简报必须继续返回 `degraded: false, errors: []`，并保留标量中的正常中英文标点与数值单位。
- 证伪观察：空 `{}`、非法枚举或含 `TBD` 的 `DECISION.json` 必须产出 `degraded: true` 且 `errors` 非空；含前导 `- ` / `> ` / `# ` 的标量在渲染产物中不得保留未转义/未剥离的块语法前缀。
- 已查 `openspec/rejected/`：无允许静默吞掉 `validateBrief` 失败的条款。

## 复现

在 `reviewed` 阶段 `decision_review` 案件上：
1. 将 `assessment/DECISION.json` 覆盖为 `{}`，运行 `bsim pack <run> --json` -> exit 0，输出 `degraded: false`, `errors: []`；
2. 在原有 `DECISION.json` 基础上修改 `call.recommendation = "not_valid_enum"`、`crux.summary = "TBD"`、`ask.question = "- Injected Bullet"`，运行 `bsim pack <run> --json` -> `{"degraded":false,"errors":[]}`；运行 `bsim pack <run>` -> 输出含 `- 建议：not_valid_enum` 与 `问题：- Injected Bullet`。

## 本该红的检查

`tests/contracts/` 与 `tests/lib/` 下针对 `pack` 的测试仅覆盖了 `DECISION.json` 缺失、JSON 语法损坏与多行换行折叠，未验证“JSON 语法合法但 `validateBrief` 不通过的对象（`{}` / 非法枚举 / `TBD`）”及“所有输出标量字段的前导块标记剥离”。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/brief-readiness.spec.ts` :: `renderDecisionPack sets degraded=true with errors on incomplete/invalid DECISION.json and strips leading Markdown block markers from scalars`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`
- 测试: `tests/lib/cockpit/brief-readiness.spec.ts`, `tests/contracts/cockpit-documents.spec.ts`
- 契约: `openspec/specs/artifacts/decision-brief/spec.md`
