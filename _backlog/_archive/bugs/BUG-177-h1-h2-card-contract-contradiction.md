---
status: 已修
opened: 2026-11-19
severity: P2
fix: preset-skill-contract
review: agent
reviewed: 2026-11-19
reviewer: subagent:cddf6c64-d7ed-482b-9974-9ddc164da946
review_note: backlog:prove-red BUG-177 RED then GREEN (not ok 1 - the human checkpoint card contract agrees across carriers); independent review PASS WITH FINDINGS (run-local template path, no-Recommended clause, init assertion) — all fixed; carriers only, no src change; verify:fast PASS
---

# BUG-177: shipped carriers disagree on whether H1 and H2 are one card or two

## 症状

同一个 pack 里三套互相矛盾的 H1/H2 指示：

- Lead preset persona、[OPERATIONS.md](../../packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md)、
  [synthesize/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md)：
  no-candidate run 把 H1+H2 合成一张卡，无 timeout，无 `(Recommended)`。
- [deliver/SKILL.md](../../packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md)
  step 2：no-candidate run 的 H1 route 和 H2 disposition 是**两张独立卡**。
- [COMMUNICATION.md](../../packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md)
  §3：三个检查点各一张 `ask_user_question` 卡，H1/H2 的 option 1 带
  `(Recommended)`。

run-protocol 的 “Each human checkpoint is one decision card” 支持“每个
H0/H1/H2 一张”，从没有授权合并两个 checkpoint；模型读到哪份文件，行为就不同。

## 根因

owner 文件：[lead preset](../../packages/bizsim-pack/presets/lead/preset.patch.yml)、
`scaffold/templates/run/reference/OPERATIONS.md`、`presets/lead/skills/synthesize/SKILL.md`
vs `presets/lead/skills/deliver/SKILL.md`、`scaffold/templates/run/reference/COMMUNICATION.md`。
boundary：H0/H1/H2 各一张（或 spec 明确记录合并 exception）要一致；现有
preset pattern 测试不变。证伪：三份文本一致，这个观察就不成立。

## 复现

`grep -n "separate cards" packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md`；
`grep -n "合成一张\|without candidates" packages/bizsim-pack/presets/lead/preset.patch.yml packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`；
`grep -n "Recommended\|三个检查点" packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`。
四份都随 pack 发布。

## 本该红的检查

run-protocol 的 one-card checkpoint 规则与 skill/persona 的一致性。
[presets.spec.mjs](../../tests/contracts/presets.spec.mjs) 只 pattern-match
Lead preset 文本；没有测试 cross-check card-count/tag prose。

## 修复编组

- 编组: cluster
- 共同契约: the shipped carriers (preset, skills, scaffold/reference, templates) name the contract the gates enforce — one card per checkpoint, the panel brief fields, the ASSESSMENT brief region, the basis sections and columns, and the candidate route's advance/gate.
- 同组: BUG-178-panel-brief-template-missing, BUG-179-assessment-brief-markers-impossible, BUG-180-basis-skill-missing-readiness, BUG-181-candidate-route-dead-end
- 不并组: 前三组是 parser/protocol/CLI 代码；本组只改随包发布的文本、模板与 skill，不改 `src/**`。

## 修好判据

- 永久回归: `tests/contracts/doc-contract.spec.mjs` :: `the human checkpoint card contract agrees across carriers`
  同时保持 preset pattern、COMMUNICATION、OPERATIONS 的其它规则。

## 红绿证据

- 先红: `node --test --test-name-pattern="the human checkpoint card contract agrees across carriers" tests/contracts/doc-contract.spec.mjs` -> 载体文本/文件缺失，断言失败
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-177-h1-h2-card-contract-contradiction`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/presets/lead/preset.patch.yml a/packages/bizsim-pack/presets/lead/preset.patch.yml
index a8df28f..da4d06e 100644
--- b/packages/bizsim-pack/presets/lead/preset.patch.yml
+++ a/packages/bizsim-pack/presets/lead/preset.patch.yml
@@ -19,3 +19,3 @@
                 运行目标：首个 human turn 创建 `create_goal`（objective 写清发布完成与 HITL 合同，max_goal_rounds 是 run 预算）；H0/H1/H2 是硬 gate，pending Ask 不推进、不写 state；publish 成功后 `update_goal complete`，硬停才 `blocked`。不要把 goal 当 phase/重试调度器。
-                H0 推荐项置首并可带 `(Recommended)`；每个检查点一张决策卡：没有候选时 H1 记录 `review_route`，H2 另发一张 `candidate_disposition` 卡（不设超时，不加 `(Recommended)` 标签，推荐写在正文）；有候选时 PEV-C 后保留第二张 H2 卡。H 之外不打断，普通缺口写成假设或 backlog。
+                H0 推荐项置首并可带 `(Recommended)`；没有候选时 H1/H2 合成一张决策卡，不设超时，不加 `(Recommended)` 标签，推荐写在正文，回答后由你记录 `review_route` 和 `candidate_disposition`；有候选时 PEV-C 后保留第二张 H2 卡。H 之外不打断，普通缺口写成假设或 backlog。
                 组队：完整 run 用固定的 `analyst`（market/finance/ops 用 lens 任务书）与 `critic` 子代理；panelist 和 validator 用固定的 `panelist`/`validator` 子代理。每个工具已绑定角色 preset，child 不再继承你的组合；派工必须写清“先读哪个方法文件、产出哪个文件、验收是什么”。
diff --git b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
index 5d43210..8989f3b 100644
--- b/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
+++ a/packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md
@@ -41,10 +41,4 @@ For a v9+ case (`run_schema_version >= 9`), before the reviewed advance:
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
@@ -58,4 +52,4 @@ At `reviewed`, record the H1 route:
 If `finalize`, load `deliver`; if `candidates`, load `candidate`; if `stop`, stay
-at `reviewed`. Each checkpoint is one card: for a run without candidates, the H1 answer records
-`review_route`, and `deliver` asks a separate H2 `candidate_disposition` card. Do not record H2, write FINAL, or publish from this
+at `reviewed`. For a run without candidates, H1 and H2 are one human card; the
+answer supplies both rows. Do not record H2, write FINAL, or publish from this
 skill.
diff --git b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
index 3077d2e..a05c0a0 100644
--- b/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
+++ a/packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md
@@ -5,6 +5,7 @@
 Only H0, H1, H2. Use one `ask_user_question` call per checkpoint. H0 puts the
-recommended option first with `(Recommended)`. Each checkpoint is one card: for a
-run without candidates, H1 records `review_route finalize`, then H2 asks
-`candidate_disposition` on its own card (no timeout, no `(Recommended)` tag; the recommendation is
-in the body). A candidate run keeps a second H2 card after PEV-C. Do not ask mid-phase. Ordinary gaps become
+recommended option first with `(Recommended)`. For a run without candidates,
+H1 and H2 are **one** decision card: no timeout, no `(Recommended)` tag (the
+recommendation is in the body), and an optional rationale; record both
+`review_route` and `candidate_disposition` from that answer. A candidate run
+keeps a second H2 card after PEV-C. Do not ask mid-phase. Ordinary gaps become
 assumptions, branches, or backlog.
```

## 修复关联

fixed by `preset-skill-contract`；owner `packages/bizsim-pack/presets/lead/preset.patch.yml` 等载体文件，回归在 `tests/contracts/doc-contract.spec.mjs`。本卡补丁只回退该载体的文本/模板。
