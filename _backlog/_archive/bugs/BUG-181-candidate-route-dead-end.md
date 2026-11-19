---
status: 已修
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
review: agent
reviewed: 2026-11-19
reviewer: subagent:cddf6c64-d7ed-482b-9974-9ddc164da946
review_note: backlog:prove-red BUG-181-candidate-route-dead-end RED then GREEN (its own named regression, minimal carrier patch)
---

# BUG-181: no skill advances to candidates or validated, so H2 is unreachable

## 症状

按 shipped skill 走 candidate route：[synthesize/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md)
在 H1 `review_route candidates` 后说 “load candidate”，但没有
`advance --to candidates`；[candidate/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md)
记录 `candidate_selection`、建 PLAN、跑 `check --gate plan/pev`，但没有
`advance --to validated`。[deliver/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md)
只在 validated/closed 入口。照字面执行会停在 reviewed/candidates，H2/FINAL
不可达；advance 只藏在 `reference/PHASES.md` 的 gate 表里。

## 根因

owner：`packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` +
`synthesize/SKILL.md`。boundary：已有 review_route/H2 的显式 advance 不变；
candidate route 的 skill 要像 basis/simulate/deliver 一样命名 advance+gate。
证伪：按两个 skill 能到 validated，这个观察就不成立。

## 复现

文本：`grep -n "advance" packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md`
→ 没有 candidates/validated 的 advance；对照
[PHASES.md](../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md)
的 reviewed/candidates 行。行为影响：按 skill 走会卡住（未跑完整 run）。

## 本该红的检查

run-protocol 的 “entry skill resolves from case state” 与 CHARTER §9
(skill is the procedure)。没有测试读 skill 步骤；run-protocol 测试直接
`advance`。[presets.spec.mjs](../../tests/contracts/presets.spec.mjs) 只
pattern-match frontmatter。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-177（the shipped carriers name the gate contract）
- 同组: BUG-177-h1-h2-card-contract-contradiction（primary）

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the candidate route skills name their advance and gate`
  同时保持 PHASES 表、deliver/start/simulate 的现有步骤。

## 红绿证据

- 先红: `node --test --test-name-pattern="the candidate route skills name their advance and gate" tests/contracts/doc-contract.spec.mjs` -> 载体文本/文件缺失，断言失败
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-181-candidate-route-dead-end`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md a/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
index bbb44e0..deb7e75 100644
--- b/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md
@@ -39,12 +39,2 @@ description: Use when the H1 route is candidates and the Lead must build or revi
    `block_disposition`. The route stays terminal-blocked with no H2 or FINAL.
 8. Do not judge whether the strategy is good; PEV-C and the human H2 do that.
-
-## Route
-
-- After `bsim check <run> --gate plan` passes and the H1 `review_route` is
-  `candidates`, `bsim advance <run> --to candidates` enters the comparison.
-- Record the H1 set with `bsim decide --type candidate_selection --option select
-  --candidates <ids>`; each member needs a passing `bsim check --gate pev` lane in
-  the current comparison round.
-- When every member passes, `bsim advance <run> --to validated`; H2 then records
-  the disposition in `deliver`.
```

## 修复关联

fixed by `preset-skill-contract`；owner `packages/bizsim-pack/presets/lead/skills/candidate/SKILL.md` 等载体文件，回归在 `tests/contracts/doc-contract.spec.mjs`。本卡补丁只回退该载体的文本/模板。
