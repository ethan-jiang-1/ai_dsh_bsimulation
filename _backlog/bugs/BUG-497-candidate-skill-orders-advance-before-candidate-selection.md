---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-497: presets/lead/skills/candidate/SKILL.md orders advance --to candidates before decide --type candidate_selection which fails gate

## 症状

`packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` 的 Route 步骤指示先执行 `bsim advance <run> --to candidates`，然后再执行 `bsim decide <run> --type candidate_selection --option select --candidates <ids>`。但 `bsim advance --to candidates` 已把 `state.phase` 推进到 `candidates`，紧接着执行 `bsim decide --type candidate_selection` 会直接报错失败：`candidate_selection is recorded at reviewed (current: candidates)`。

## 根因

`presets/lead/skills/candidate/SKILL.md` 的步骤顺序与 `DECISION_PHASES.candidate_selection`（`packages/bizsim-pack/src/lib/decisions.mjs` 规定仅允许在 `reviewed` 记录 `candidate_selection`）直接冲突，导致遵循技能指导运行的 Lead 必败。

- Boundary：门禁规则本身（`candidate_selection` 必须在 `reviewed` 确认方案，再推进 `candidates`）不变，技能文本必须先 `decide --type candidate_selection` 再 `advance --to candidates`。
- Falsification：若 `candidate/SKILL.md` 指示的命令顺序能通过真实 `bsim decide` 与 `bsim advance` 执行而不被 `decisionRejection` 拒绝，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { decisionRejection } from "./packages/bizsim-pack/src/lib/decisions.mjs";
console.log(decisionRejection(null, { phase: "candidates", status: "draft_by_agent", run_type: "decision_review" }, "candidate_selection", "select"));
'
```

实测输出：`candidate_selection is recorded at reviewed (current: candidates)`。

## 本该红的检查

`tests/` 仅按正确顺序（先 `decide` 再 `advance`）跑流程测试，未按 `presets/lead/skills/candidate/SKILL.md` 文档中的步骤顺序执行并校验。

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
