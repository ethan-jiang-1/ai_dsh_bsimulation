---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: setup-doctor-hygiene
---

# BUG-159: doctor fails the same home reached through a symlink

## 症状

setup 通过 `home-link -> real-home` 运行，记录 `home: ".../home-link"`；
doctor 用 `--home .../real-home`（同一棵树）运行，输出
`FAIL setup-home: setup.json records .../home-link; rerun bsim setup for .../real-home`
并以 1 退出；通过 `home-link` 运行 doctor 则 PASS。同一个 home 的两种等价拼写
得到相反结果。

## 根因

[doctor.mjs](../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs) 的
`const sameHome = path.resolve(setup.home) === path.resolve(home)` 只做字符串
resolve，没有 realpath/canonical；[setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs)
记录 home 时也没有 canonicalize。owner：
`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` + `setup.mjs`。
boundary：真正不同的 home（copied tree）仍 FAIL；通过 symlink 的同一棵树要
PASS；record 的显示拼写可保留。证伪：real-home 的 doctor PASS，这个观察就不
成立。

## 复现

一次性 harness 在 `runtime/tmp/explore/contract-first/install/probe1.mjs` 的
case D：setup `home-link` status 0；doctor `home-link` PASS；doctor
`real-home` status 1 `FAIL setup-home`。日志 `.../install/probe1.log`。

## 本该红的检查

deployment 的 “Copied home: WHEN setup.json.home does not resolve to the selected
home” 与 setup home normalization。现有
[setup-doctor-boundaries.e2e.mjs](../../tests/installation/setup-doctor-boundaries.e2e.mjs)
只测复制到不同路径（应 FAIL），没有测指向同一棵树的 symlink。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-147（the recorded deployment is the truth）
- 同组: BUG-147-doctor-fails-normal-version-upgrade（primary）

## 修好判据

- 永久回归: `tests/installation/setup-doctor-boundaries.e2e.mjs` :: `a symlinked spelling of the same home passes`
  同时保持 copied home FAIL、记录缺 home、profile 不匹配。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` +
`setup.mjs`。同类位置：
[BUG-147](BUG-147-doctor-fails-normal-version-upgrade.md) 的 doctor 误报。
