---
status: 已修
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
review: agent
reviewed: 2026-11-19
reviewer: subagent:cddf6c64-d7ed-482b-9974-9ddc164da946
review_note: backlog:prove-red BUG-179-assessment-brief-markers-impossible RED then GREEN (its own named regression, minimal carrier patch)
---

# BUG-179: synthesize says keep ASSESSMENT brief markers that no template or skill names

## 症状

[synthesize/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md)
v9+ 说 “Keep the `## Decision brief` region markers in ASSESSMENT, and run
`./bin/bsim brief <run> --write`”。但 init 后的 `assessment/` 是空的，没有
`ASSESSMENT.template.md`；`writeBrief` 要求精确的
`<!-- bizsim:brief:start -->` / `<!-- bizsim:brief:end -->`，否则失败；唯一
包含这个 literal 的文件是 `deliverables/FINAL.template.md`，不是 ASSESSMENT，
也不在任何 skill/reference。新 case 按 skill 写一个普通 `## Decision brief`
标题后，`bsim brief --write` 直接失败。

## 根因

owner：`packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md` +
`packages/bizsim-pack/src/lib/brief-render.mjs` +
`packages/bizsim-pack/scaffold/templates/run/assessment/`（缺失模板，待新增）。
boundary：已有 markers 的 ASSESSMENT 仍绿；普通标题仍失败；新 case 要有模板或
skill 明确 literal。证伪：按 skill 写能 `brief --write`，这个观察就不成立。

## 复现

init（schema 11）；写一个普通 `## Decision brief` 标题的 ASSESSMENT.md；
`./bin/bsim brief . --write` → `assessment/ASSESSMENT.md has no marked
<!-- bizsim:brief:start --> region`；`check --gate brief` 失败。

## 本该红的检查

decision-brief 的 rendered region/digest、legacy-runs 的 “write each real
artifact from its phase skill”。现有 brief 测试直接构造带 marker 的
ASSESSMENT，没有从 shipped scaffold/skill 开始。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-177（the shipped carriers name the gate contract）
- 同组: BUG-177-h1-h2-card-contract-contradiction（primary）

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.mjs` :: `a fresh case can write the ASSESSMENT brief region from the shipped scaffold`
  同时保持已有 marker、digest、FINAL region。

## 红绿证据

- 先红: `node --test --test-name-pattern="a fresh case can write the ASSESSMENT brief region from the shipped scaffold" tests/lib/gates/artifact-gates.spec.mjs` -> 载体文本/文件缺失，断言失败
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-179-assessment-brief-markers-impossible`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
index 5d43210..8989f3b 100644
--- b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
@@ -40,12 +40,6 @@ For a v9+ case (`run_schema_version >= 9`), before the reviewed advance:
    evidence route is not the candidate decision. The `brief` gate names a
    missing or placeholder field.
-2. Write the `## Decision brief` region into ASSESSMENT with these exact markers
-   (the writer reads them), then run `./bin/bsim brief <run> --write`:
-
-   ```markdown
-   <!-- bizsim:brief:start -->
-   ## Decision brief
-   <!-- bizsim:brief:end -->
-   ```
+2. Keep the `## Decision brief` region markers in ASSESSMENT, and run
+   `./bin/bsim brief <run> --write`.
 3. Run `./bin/bsim check <run> --gate assessment` and `--gate brief`, then
    `./bin/bsim advance <run> --to reviewed`; the v9+ structure gate requires the
@@ -57,5 +51,5 @@ At `reviewed`, record the H1 route:
 `./bin/bsim decide <run> --type review_route --option <finalize|candidates|stop>`.
 If `finalize`, load `deliver`; if `candidates`, load `candidate`; if `stop`, stay
-at `reviewed`. Each checkpoint is one card: for a run without candidates, the H1 answer records
-`review_route`, and `deliver` asks a separate H2 `candidate_disposition` card. Do not record H2, write FINAL, or publish from this
+at `reviewed`. For a run without candidates, H1 and H2 are one human card; the
+answer supplies both rows. Do not record H2, write FINAL, or publish from this
 skill.
```

## 修复关联

fixed by `preset-skill-contract`；owner `packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md` 等载体文件，回归在 `tests/lib/gates/artifact-gates.spec.mjs`。本卡补丁只回退该载体的文本/模板。
