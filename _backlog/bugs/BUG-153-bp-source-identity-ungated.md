---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: run-record-integrity
---

# BUG-153: BP.source.json identity can disagree with state and leak an absolute path

## 症状

`input/BP.source.json` 的 note 被改成
`sha256: aaaa…`、`name: /srv/private/bp.md`、
`captured_at: 2000-01-01…`，而 `state.bp_sha256` 是真实的 BP 哈希；
`bsim check --gate structure` 仍然 `PASS structure`。契约要求 note 的 sha256
等于 `state.bp_sha256`、name 是 basename、不能含绝对路径；一个被篡改/搬迁的
note 可以带着机器路径通过。

## 根因

[structure.mjs](../../packages/bizsim-pack/src/lib/gates/structure.mjs) 只把
`input/BP.md` 的 sha256 与 `state.bp_sha256` 比较；没有任何 gate 读
`input/BP.source.json`。owner：
`packages/bizsim-pack/src/lib/gates/structure.mjs`。boundary：note 缺失仍可
（legacy/手工 case）；note 存在时 sha256/name/绝对路径必须对；`state.bp_sha256`
与 BP.md 的现有检查不变。证伪：改 note 后 structure 红，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first/identity/probe1.mjs` 的 P3；真 CLI：
`node packages/bizsim-pack/scripts/bsim/cli.mjs check <p3> --gate structure` →
`PASS structure`。

## 本该红的检查

run-protocol 的 BP source note（`openspec/specs/run-protocol/spec.md`）：
sha256 SHALL equal state、name SHALL be basename、SHALL NOT contain an absolute
path；只有 note **缺失** 可以 pass。现有
[bp-source.spec.mjs](../../tests/lib/run/bp-source.spec.mjs) 只测 init 写入和删除
note 仍有效，没有改 note 或跑 gate。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-142（the run's records are cross-checked with state）
- 同组: BUG-142-current-md-partial-derived-check（primary）

## 修好判据

- 永久回归: `tests/lib/run/bp-source.spec.mjs` :: `a present BP.source.json note must match state and stay relative`
  同时保持缺失 note 的 legacy 路径、BP.md 哈希、相对 name。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/gates/structure.mjs`。同类位置：
[BUG-142](BUG-142-current-md-partial-derived-check.md) 的派生文件只查一部分。
