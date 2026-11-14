---
status: 已修
opened: 2026-11-03
severity: P2
fix: doctor-skill-root
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: negative test in tests/cli/setup.test.mjs; verify+test green after archive
---

# BUG-005: doctor-skill-root-unchecked

## 症状

五个 preset 的 `skill-filesystem` 行都用同一条表达式指向技能目录：

```yaml
bundledSkillDir: !!js "…new URL('node_modules/dsh-bizsim-pack/presets/lead/skills/', baseUrl)"
```

`baseUrl` 是 profile 根。装法一旦不是"pack 直接躺在 profile 的 node_modules 下"
（`link:`、alias、in-box 布局、升级中途），这条路径就指向空目录；vendor 的
`skill-filesystem` 对空目录**只 warning 不报错**，于是 preset 正常挂载、正常开会话，
但 Lead 手上没有 intake/basis/candidate/... 任何流程文件。用户看到的是"能聊，但不按
规程走"，`bsim doctor` 全绿。

## 根因

`bsim doctor` 只验证 `pack-cli`（`<profile>/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs`）
存在，从不验证这条 skill 路径解析出的目录里**有 SKILL.md**。判据被写在 YAML 表达式里
而不是代码里，所以没有任何 detector。

## 复现

```sh
# 一个装法让 skill 路径落空（这里用最小模拟：删掉已安装 pack 的 presets）
rm -rf "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/presets/lead/skills"
node packages/bizsim-pack/scripts/bsim/cli.mjs doctor --home "$DSH_HOME" --profile bizsim --workspace ~/proj --no-port
# 仍然 PASS：没有任何 skill-root 行
```

## 修好判据

- `bsim doctor` 增加一条 `skill-root` 检查：对已安装 pack 的每个
  `presets/<role>/skills/`，要求至少有一个 `<skill>/SKILL.md`；缺失时报错并点名 role 与路径。
- 负例测试：删掉 fake pack 里的 skills 目录后 doctor 非零并出现 `FAIL skill-root`。
- `pnpm verify` + `pnpm test` + `pnpm openspec:check` 绿；规范 `deployment` 增加一条
  requirement，`docs/spec-trace.md` 一行。

## 修复关联

fix change `doctor-skill-root`（一条 ADDED requirement，`class: contract`）。
