---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-role-guard-scope
---

# BUG-993: `evaluatePanelistWrite` mutates `ownedVerdicts` pre-commit, poisoning ownership on failed writes

## 症状

违反守卫无副作用原则（被后续守卫拒绝或执行失败的调用不得永久改变授权状态）。当一个 panelist 会话首次尝试写入 `panel/verdicts/typo.json` 通过了 `role-guard` 但随后被其他 guard 拒绝或执行失败（文件未创建）时，它再重试写入 `panel/verdicts/real.json` 会被永久拒绝。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/role-guard.ts` 的 `evaluatePanelistWrite` 在同步 pre-execute guard 阶段直接执行 `ownedVerdicts.set(ownerKey, hits[0].canonTarget)`，早于工具真正执行与落盘。一旦首写未成功（如拼写错误被其他校验拒绝、磁盘错误或 `apply_patch` preflight 失败），内存映射中仍锁定了那个从未落盘的路径。

boundary：panelist 成功写入自己拥有的 verdict 文件后，仍须禁止其再去写第二个不同 verdict 文件或他人拥有的 verdict 文件。

## 复现

1. 用空 `owned = new Map()` 调用 `evaluateHostToolGuard` 模拟 panelist `pan-1` 写入 `panel/verdicts/typo.json`（假设随后执行失败，文件未写入磁盘）。
2. 再次调用 `evaluateHostToolGuard` 模拟 `pan-1` 写入 `panel/verdicts/real.json`。

- Observed: 第一次返回 `ALLOW` 且 `owned.get('pan-1')` 已被设为 `.../panel/verdicts/typo.json`；第二次返回 `DENY (BIZSIM_ROLE_WRITE_SCOPE: role write denied: panelist session already owns a different verdict file)`。
- Expected: 第一次未落盘时不应永久锁定 `ownedVerdicts`，第二次应被允许（待真正写入成功后再锁定）。

## 本该红的检查

现有 panelist 单 verdict 归属测试仅覆盖“成功写入第一个后再写第二个”场景，未覆盖首写失败/未提交场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/host/host-role-guards.spec.ts` :: failed or rejected panelist write does not permanently poison ownedVerdicts

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/role-guard.ts`（`evaluatePanelistWrite`, `installHostToolGuards`）
- `tests/lib/host/host-role-guards.spec.ts`
