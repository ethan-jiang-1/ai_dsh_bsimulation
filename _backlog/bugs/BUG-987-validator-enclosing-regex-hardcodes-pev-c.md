---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-role-guard-scope
---

# BUG-987: `VALIDATOR_ENCLOSING_DIRS_RE` hardcodes `/pev/c`, letting validator read `EXECUTE.md` via `grep`/`glob`

## 症状

违反 validator 盲评隔离契约（validator 不得读取 `EXECUTE.md` 推理过程）。当 candidate 的 PEV lane 名称不是 `c`（例如 `candidates/cand-1/pev/pricing/iter-1/EXECUTE.md`）时，validator 会话通过 `grep` 或 `glob` 扫描该目录（即使 `pattern` 为 `'**/EXECUTE.md'`）均被放行；而对照的 `candidates/cand-1/pev/c` 会被正确拒绝。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/role-guard.ts` 中 `VALIDATOR_ENCLOSING_DIRS_RE` 将路径片段硬编码为 `pev(?:\/c(?:\/iter-\d+)?)?`，而同文件的 `PEV_EXECUTE_RE` 使用的是通配段 `[^/]+`。因此对任意非 `c` 的 lane 目录，`isBlindSearchBlocked` 返回 `false`，且搜索目录本身又不匹配文件级 `PEV_EXECUTE_RE`，导致盲读拦截完全失效。

boundary：validator 仍应允许读取自己可访问的 `VALIDATE.md` 与 `basis/`/`work/` 等非盲评路径；`pev/c` 的拒绝行为保持不变。

## 复现

在包含 `candidates/cand-1/pev/pricing/iter-1/EXECUTE.md` 的临时 case 中，以 `preset: 'validator'`, `origin: 'subagent'` 调用 `evaluateHostToolGuard`：

- `grep { path: 'candidates/cand-1/pev/pricing', pattern: 'secret' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- `glob { path: 'candidates/cand-1/pev/pricing', pattern: '*' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- `glob { path: 'candidates/cand-1/pev/pricing', pattern: '**/EXECUTE.md' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- `grep { path: 'candidates/cand-1/pev/pricing/iter-1', pattern: 'secret' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- Control `grep { path: 'candidates/cand-1/pev/c', pattern: 'secret' }` → Observed: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`

## 本该红的检查

validator 盲读测试夹具仅使用了固定 lane 名 `c`，未覆盖任意 lane 名。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/host/host-role-guards.spec.ts` :: `validator blind-read guard blocks grep and glob on non-c candidate pev lanes`

## 红绿证据

- 待 `修就绪` / `已落修` 阶段补充先红/后绿及反向补丁。

## 修复关联

- `packages/bizsim-pack/src/hitl/role-guard.ts`（`VALIDATOR_ENCLOSING_DIRS_RE`, `isBlindSearchBlocked`, `evaluateValidatorRead`）
- `tests/lib/host/host-role-guards.spec.ts`
