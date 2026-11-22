---
status: 修就绪
opened: 2026-11-22
severity: P1
fix: doctor-mode-confinement
---

# BUG-208: doctor-mode-confinement

## 症状

`docs/guides/66-standalone.md:99-102` 说 `bsim doctor` 检查“……home/profile identity, **mode**,
pack version/digest, …, **workspace confinement**, workspace/run-set type and boundary, and port”，
并且“a shared profile without confinement is a WARN”。

实际 `bsim doctor` 在一个 `profileMode: "shared"`、`workspaceConfined: false` 的 setup 上
**没有任何 mode 行，也没有任何 confinement WARN**（本轮已复现：输出只有
home/dsh/setup-home/setup-profile/profile/pack-selected/pack-dependency/one-of-two/
pack-installed/pack-cli/workspace/run-set/port）。这两个字段只被 `lib/setup-record.mjs` 校验类型，
没有任何消费者。

## 根因

`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 的检查表没有实现 mode 与 confinement 两项；
docs 是对用户的承诺，产品从未兑现。`setup.json` 已有 `profileMode`/`workspaceConfined` 数据，
只是没有检查读取它们。boundary：既有的 13 项检查与退出码不变；新增两项不改变其它输出；
`--json` 的 checks 数组多两项。

## 复现

1. 构造一个 `setup.json`：`profileMode: "shared"`、`workspaceConfined: false`、合法 port/pack；
2. `DSH_HOME=<home> bsim doctor --workspace <ws>`；
3. 期望（按 docs）：有 mode 行，且 shared+unconfined 出 WARN；实际：两者都没有。

## 本该红的检查

`tests/` 里没有 doctor 的检查表断言（只有 e2e 断言整体退出码）；docs 的这句话没有任何测试对照。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-207/209（目标解析）

## 修好判据

- 永久回归: `tests/cli/doctor-checks.e2e.mjs` :: `doctor names the profile mode and warns when a shared profile is unconfined`
- boundary: 既有 13 项检查与退出码不变；dedicated 记录出 PASS；缺省字段不误报 WARN。

## 红绿证据

（待修；本卡只登记。）

## 修复关联

- owner: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`
- 数据源: `packages/bizsim-pack/src/lib/setup-record.mjs`（`profileMode` / `workspaceConfined`）
- 契约: `docs/guides/66-standalone.md`（doctor 检查表）
- 回归: `tests/cli/doctor-checks.e2e.mjs`
- change: 待编组（solo）
