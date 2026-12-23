---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-gates-cli-and-unit-truth
family: round7-profile-patch-yaml
---

# BUG-1076: blockTopFields drops keys on multi-space dash rows and blockDocumentsDirectory hijacks nested keys

## 症状

Valid YAML `-   id: workspace-controller\n    disabled: true` loses `disabled: true`, and a nested `other.documentsDirectory: /decoy/nested` is extracted as top-level `documentsDirectory`.

## 根因

`packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`blockTopFields`, `blockDocumentsDirectory`, `findBlockRow`) hardcodes inline indent to `2` instead of measuring spaces after `-`, and scans all lines without indentation/parent ownership checks. Boundary: standard `- id:` two-space rows and real `config.documentsDirectory` continue matching.

## 复现

`findBlockRow("-   id: workspace-controller\n    disabled: true\n    other:\n      documentsDirectory: /decoy/nested\n", "workspace-controller")` → `{"found":true,"id":"workspace-controller","documentsDirectory":"/decoy/nested","disabled":false,"unsupported":null}`.

## 本该红的检查

缺少与真实 YAML 解析器对拍的多空格 `-   id:` 与嵌套诱饵键测试。

## 修复编组

- 编组: cluster
- 共同契约: `scripts/bsim/profile-patch.ts` must parse and serialize `cordis.patch.yml` consistently with upstream `vendor/dsh` YAML array overlay contracts.
- 同组: BUG-1075, BUG-1076, BUG-1077

## 修好判据

- 永久回归: tests/cli/profile-patch.spec.ts（待修时落测） :: `respects inline dash indent and ignores nested decoy documentsDirectory`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/scripts/bsim/profile-patch.ts` (`blockTopFields`, `blockDocumentsDirectory`, `findBlockRow`)
- 来源：Round 7 Hunter #2（RE-31 `ParseGap` 差分审计）。
