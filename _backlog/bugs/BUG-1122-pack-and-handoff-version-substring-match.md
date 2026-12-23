---
status: 修就绪
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: round7-unanchored-substring-match
---

# BUG-1122: pack.ts and handoff.ts check engines.dsh and peerDependencies via unanchored .includes(hostVersion)

## 症状

Version ranges that exclude `0.3.0-rc.4` such as `">=0.3.0-rc.40 <1.0.0"` pass both `checkPack` and `handoffReport` cleanly because `"0.3.0-rc.4"` is a substring of `"0.3.0-rc.40"`.

## 根因

`checks/gates/pack.ts` and `checks/release/handoff.ts` use `.includes(hostVersion)` instead of semver/boundary comparison. Boundary: ranges that genuinely include `hostVersion` remain valid.

## 复现

- `handoffReport` with `engines.dsh: ">=0.3.0-rc.40 <1.0.0"` vs `vendorTag: "dsh-v0.3.0-rc.4"` → zero `engines.dsh` errors.
- `checkPack` with same range in `engines.dsh` and `peerDependencies` → zero version errors.

## 本该红的检查

`pack.test.ts` 和 `handoff.test.ts` 缺少前缀重叠版本号（`rc.4` vs `rc.40`）反例（RE-51 Gate 03 子串误匹配）。

## 修复编组

- 编组: cluster
- 共同契约: Version range and immutable upstream URL checks must parse and compare exact boundaries instead of using unanchored `.includes()`.
- 同组: BUG-1122, BUG-1123

## 修好判据

- 永久回归: `tests/checks/gates/repo-gates.test.ts` :: `rejects non-matching prefix-overlapping engines.dsh ranges in checkPack`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/gates/pack.ts`
- `checks/release/handoff.ts`
- 来源：Round 7 Hunter #5。
