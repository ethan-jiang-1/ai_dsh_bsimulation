---
status: 已修
opened: 2026-12-13
severity: P1
fix: migrate-brief-identity
family: migrate-identity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer7
review_note: reviewer7 reviewed the migrate handler inside derived-surfaces-refresh (finding 6: case-insensitive+fence-aware label) which is fixed and regression-tested; pnpm backlog:prove-red BUG-746 RED then GREEN
---

# BUG-746: bsim migrate-case 未同步更新 panel/brief.md 的 - Run 字段，导致迁移后的 reviewed 及以上案件 --gate panel 必红

## 症状

对已通过 `--gate panel`（退出码 0）的 `reviewed` 阶段 `decision_review` 案件（`case-run`）执行 `bsim migrate-case <ws>/runs/case-run <ws>/runs/case-mig-dst` 成功迁移后，在新案件目录执行 `bsim check <ws>/runs/case-mig-dst --gate panel` **必然失败**：
`FAIL panel`
`  - brief.md: - Run is case-run, not this run (case-mig-dst)`

违反 `openspec/specs/run/lifecycle/spec.md`（`bsim migrate-case` 将案件迁移为新目标身份并保持目标案件完整可用，且源案件保持字节不变）与 `openspec/specs/artifacts/expert-panel/spec.md`（`panel/brief.md` 的 `- Run:` 须匹配 `state.run_id`）。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/migrate.ts` 中的 `migrateCase` 通过 `transferCaseIdentity` 为新目录分配 `run_id`（`path.basename(rawTarget)`）并重新生成 `state.json`、`RUN.md`、`RUN_RECORD.md` 与 `CURRENT.md`，但对已存在的 `panel/brief.md` 原封不动从源案件复制，未改写其中的 `- Run: <old-run-id>`。随后 `packages/bizsim-pack/src/lib/gates/panel.ts` 的 `checkPanel` 发现 `panel/brief.md` 声明的 `- Run` 与新案件的 `state.run_id` 不一致而直接红灯（对比：`bsim import` 已正确刷新或通过 `impPanel_status: 0` 验证）。

- 边界（boundary）：源案件目录 `<oldRunDir>` 仍必须保持字节完全一致；尚无 `panel/brief.md` 的早期阶段案件迁移不受影响；若存在合法可识别的 `panel/brief.md`，仅改写新副本里的 `- Run:` 身份指针，不改动源审结论与证据语义。
- 证伪观察：迁移 `reviewed` 及之后阶段的案件到新 slug 后，目标案件运行 `bsim check --gate panel` 应继续返回 `PASS panel` 且源案件未被改动。
- 已查 `openspec/rejected/run.md`（`R-028`）：`migrate-case` 是显式复制升级通道，目标副本的身份字段须自洽。

## 复现

1. 构建一个 `reviewed` 阶段的 `decision_review` 案件 `case-run`，确认 `bsim check <ws>/runs/case-run --gate panel` 返回 exit 0；
2. 运行 `bsim migrate-case <ws>/runs/case-run <ws>/runs/case-mig-dst` -> exit 0；
3. 运行 `bsim check <ws>/runs/case-mig-dst --gate panel` -> **exit 1**：`FAIL panel\n  - brief.md: - Run is case-run, not this run (case-mig-dst)`。

## 本该红的检查

`tests/cli/commands.spec.ts` 中的 `migrate-case` 测试仅在尚未进入 `reviewed`（无完整 `panel/brief.md`）的案件上运行，或仅校验 `structure`/`state.json`，从未对迁移后的 `reviewed` 案件跑过 `--gate panel` 或 `--gate all`。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim migrate-case updates panel/brief.md Run identity so migrated reviewed case passes --gate panel`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node -t "migrate-case updates panel" tests/cli/commands.spec.ts` -> FAIL `the migrated brief names the new run id`（副本沿用源 run_id）
- 后绿: 同一命令 -> 1 passed（副本 `- Run: case-migrated`、`--gate panel` 通过、源案件仍是 `case-run`）
- 变异: `pnpm backlog:prove-red BUG-746-migrate-case-leaves-stale-panel-brief-run-id`（反向补丁见下：不再改写副本简报）

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
index 904754f9..394c69f3 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
+++ b/packages/bizsim-pack/scripts/bsim/commands/migrate.ts
@@ -93,14 +93,6 @@ export const migrateCase = {
               if (pathExists(from)) copyKernelFile(from, path.join(staging, 'bin', name))
             }
             writeStateAtomic(staging, next)
-            // The migrated copy owns its identity: a panel brief that still names
-            // the source run id would fail `--gate panel` on the copy (BUG-746).
-            const panelBrief = path.join(staging, 'panel/brief.md')
-            if (caseFiles(staging).kind(panelBrief) === 'file') {
-              const briefText = caseFiles(staging).read(panelBrief)
-              const rewritten = briefText.replace(/^(\s*-\s*Run:\s*).*$/mu, `$1${next.run_id}`)
-              if (rewritten !== briefText) writeAtomic(staging, panelBrief, rewritten)
-            }
             writeRunMd(staging, next, readQuestion(rawSource))
             writeRunRecord(staging, next)
             writeCurrent(staging, next)
```

## 修复关联

- 代码: `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`
- 测试: `tests/cli/commands.spec.ts`
- 契约: `openspec/specs/run/lifecycle/spec.md`, `openspec/specs/artifacts/expert-panel/spec.md`
