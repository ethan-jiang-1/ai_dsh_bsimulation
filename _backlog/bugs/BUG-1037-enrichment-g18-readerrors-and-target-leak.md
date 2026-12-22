---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-projection-truth
---

# BUG-1037: `projection-enrichment.ts` puts `G18` escaping-symlink `GrammarError` in `readErrors` and leaks external target paths across `projection`, `process`, and `studio`

## 症状

1. 在 `buildProjection(runDir)` 中，`candidates/c1/PLAN.md` 若为指向 case 外部的符号链接（触发 `G18` `GrammarError`），错误被放进 `readErrors[]` 而非内容/门禁错误类，导致 UI 误报“部分文件读取失败”。对比：`decisions/DECISIONS.md` 的同一 `G18` 违规正确地保留 `readErrors: []`。
2. 该 `G18` 错误消息在 `buildProjection`、`buildProcessDetail` 与 `buildStudioDetail` 中都直接携带**外部符号链接目标的宿主绝对路径**（`/var/folders/.../secret.txt`）。

违反 `openspec/specs/cockpit/projection/spec.md` 中 "Projection separates unreadable artifacts from content-gate errors" 及可移植诊断合同（CHARTER §3）。

## 根因

`recordReadFailure`（`packages/bizsim-pack/src/cockpit/projection-enrichment.ts`）把 `isArtifactReadError(error)` 捕获的所有异常（包含 `GrammarError`）直接 `errors.push(...)`，绕过了 `projection.ts` 的 `noteArtifact()`（后者区分 `GrammarError` → `gateErrors` 与 fs 读取失败 → `readErrors`）。同时 `assertContainedPath` 在 `G18` 消息中拼入外部 resolved target，`portableProjectionText` 仅剥离 `runDir`，`process.ts` 和 `studio.ts` 也未对外部 target 做脱敏。

Boundary: 真正的 fs 读失败（`EACCES`、`EISDIR`、`ENOENT` 等）仍须进入 `readErrors[]`；`G18` 仍须拒绝读取/遍历外部符号链接且出现在 `errors[]` 中。

## 复现

动态复现脚本（`pnpm exec tsx`）：

1. 创建 `<tmp>/secret.txt`，在 case 内创建 `candidates/c1/PLAN.md -> <tmp>/secret.txt` 符号链接，调用 `buildProjection(runDir)`。
2. 将 `basis/basis.json` 替换为指向 `<tmp>/secret.txt` 的符号链接，分别调用 `buildStudioDetail(runDir)` 与 `buildProcessDetail(runDir, readState(runDir))`。
3. 对照：将 `decisions/DECISIONS.md` 替换为指向 `<tmp>/secret.txt` 的符号链接并调用 `buildProjection(runDir)`。

**Observed**:
- (1) `buildProjection`：`readErrors: ["candidates/c1/PLAN.md: G18: symlink candidates/c1/PLAN.md -> /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE2-fWrjsj/secret.txt leaves the case root; refusing to write through it"]`
- (2) `buildStudioDetail` / `buildProcessDetail`：`errors: ["basis/basis.json: G18: symlink basis/basis.json -> /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE2-fWrjsj/secret.txt leaves the case root; refusing to write through it"]`
- (3) 对照 `DECISIONS.md`：`readErrors: []`，仅在 `errors[]` 中出现 `G18`。

**Expected**:
- (1) `G18` 归入 `errors[]`（门禁类），`readErrors: []`（与 `DECISIONS.md` 一致）。
- (1)(2)(3) 错误文本不得泄露 case 外部的宿主绝对目标路径。

## 本该红的检查

**缺失检查面：断言**。`BUG-873` 回归仅测了 `logs/checks.md` 为目录（无外部 symlink target），`readErrors` 回归仅测了 `refusal()` 路径上的 `FEEDBACK.md` G12，未覆盖 `projection-enrichment.ts` 内的 `GrammarError` 分流与外部目标脱敏。

## 修复编组

- 编组: cluster
- 共同契约: cockpit 投影、过程与工作室读模型必须忠实区分缺失/不可读/门禁错误/未发布/失败校验，不得静默吞错、伪造状态或泄露外部宿主路径。
- 同组: BUG-1037, BUG-1041, BUG-1042, BUG-1043, BUG-1044, BUG-1048
- 不并组: BUG-873（仅覆盖 `process` 中 `runDir` 自身路径泄露，已归档）；BUG-959（仅覆盖 H2 后过期 brief 漏报 gate 错误，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/round2-projection-truth.spec.ts` :: `G18 escaping symlinks stay out of readErrors and redact external targets`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts` (`recordReadFailure`, `summarizeCandidate`)
- `packages/bizsim-pack/src/cockpit/projection.ts` (`noteArtifact`, `portableProjectionText`)
- `packages/bizsim-pack/src/cockpit/studio.ts`
- `packages/bizsim-pack/src/cockpit/process.ts`
- `openspec/specs/cockpit/projection/spec.md`
