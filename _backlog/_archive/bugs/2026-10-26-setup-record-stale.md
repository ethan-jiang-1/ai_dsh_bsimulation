# BUG-005: `dsh plugin add` 升级后 setup.json 静默过期

> 严重级别: P2 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

先用 `bsim setup` 安装 0.1.0，再用手册第五节的 `dsh plugin add` 升级到 0.1.1：

- 实际安装的 pack 是 0.1.1；
- `$DSH_HOME/bizsim/setup.json` 的 `pack` 仍是 0.1.0；
- `bsim doctor` 仍然 PASS，不提示部署记录过期。

## 根因

`doctor` 只比较“已安装版本”和“当前 bsim 版本”，没有比较 `setup.json` 记录的 pack。
`dsh plugin add` 更新 profile，但不会重写 `setup.json`。

## 复现

```sh
bsim setup --home /tmp/h --data /tmp/cases --from-tarball dsh-bizsim-pack-0.1.0.tgz
dsh plugin --profile bizsim add dsh-bizsim-pack-0.1.1.tgz
bsim doctor --home /tmp/h --profile bizsim
# setup.json.pack.version 仍是 0.1.0，doctor PASS
```

## 修好判据

- `bsim doctor` 在 `setup.json.pack` 与已安装版本不一致时输出 `WARN setup-pack`，
  并以“rerun bsim setup”为处理建议；
- 干净 setup 仍是 `PASS setup-pack`；
- 手册升级/故障排查说明该 WARN 与 `bsim setup --from-tarball` 更新方式。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` 增加 setup-pack 检查（WARN）；
  `tests/cli/setup.test.mjs` 覆盖干净 setup 与过期记录；
  安装手册生成器补充升级与故障排查文案。
