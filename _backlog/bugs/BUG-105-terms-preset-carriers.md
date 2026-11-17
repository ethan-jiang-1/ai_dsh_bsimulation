---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: vocabulary-carrier-scope
---

# BUG-105: the terminology gate does not scan the shipped preset skills

## 症状

[checks/terms.mjs](../../checks/terms.mjs) 的自述是 "A live carrier may not reintroduce
these words"：活载体不得重新引入退休词汇。但 `markdownFiles` 只扫描一份手写清单——
`docs`、`openspec/specs`、`openspec/policies`、根部的 README/AGENTS/CHARTER/CONTEXT-MAP/CLAUDE、
pack 的 README/CHANGELOG/scaffold/AGENTS，以及 `_dist/*.md`。pack 实际随包发布的
`presets/**`（每个角色的 skills）、`scaffold/**`、`src/**`、`scripts/**` 都不在其中。

实测：在一次性副本里给 `packages/bizsim-pack/presets/lead/skills/intake/SKILL.md` 追加
一句带退休词「产品型插件」的话，`checkTerms` 仍返回 `{ ok: true, errors: [] }`。
Expected：红，错误命名那个文件与词。

## 根因

Trigger：退休词出现在一个随包发布、但不在清单里的 Markdown。Mechanism：
`checks/terms.mjs` 的 `markdownFiles` 用 `LIVE_FILES` + `LIVE_DIRS` 枚举载体；这份清单在
pack 增加 `presets/` 后没有跟上，于是"清单比它声称的类窄"——和 BUG-099/102 在链接门禁里
是同一机制，只是这里判的是词汇。Owner：`checks/terms.mjs`。

Boundary：`docs`、`openspec/specs|policies`、根部手册、pack README/CHANGELOG/scaffold、
`_dist/安装手册.md` 的判定不变；`_backlog`、`probes`、`tests`、`checks` 仍是工作笔记/历史，
不进入词汇扫描；`docs/decisions.md` 仍是冻结记录。Falsifier：preset skill 里的退休词让门禁红，
这个观察就不成立。

## 复现

一次性副本（`git worktree`，只改副本）：

```sh
probe=$(mktemp -d)
git worktree add --detach "$probe" HEAD
cd "$probe"
printf '\n这条只说一次：产品型插件。\n' >> packages/bizsim-pack/presets/lead/skills/intake/SKILL.md
node --input-type=module -e "import { checkTerms } from './checks/gates/terms.mjs'; console.log(checkTerms(process.cwd()))"
cd - >/dev/null && git worktree remove --force "$probe"
```

Observed: `{ ok: true, errors: [] }`。Expected: 红，错误指向该 SKILL.md 与退休词。

## 本该红的检查

`terms` 自己。漏的是**空间**：载体不在扫描清单里，断言从未执行。与 `docs-links` 的
`_dist`/CHANGELOG 漏项同一机制，但契约是词汇，不是链接。

## 修复编组

- 编组: solo
- 不并组: BUG-099/100/102 已归档，是同一"清单窄于类"规则在链接/交付记录门禁里的实例；本卡是 `terms` 的残余实例，单独 change 因为前一个已 close。

## 修好判据

- 永久回归: `tests/checks/gates/terms.test.mjs` :: `a retired term in a shipped preset skill is red`
  同时保持 docs/openspec/根部手册/pack README 的现有判定、`_dist/安装手册.md` 的扫描、
  `docs/decisions.md` 的冻结豁免，以及 `_backlog`/`probes`/`tests`/`checks` 不进入词表扫描。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/terms.mjs` 的 `markdownFiles`。修法：载体从 pack 的
`package.json#files`（随包发布的树）派生，加上既有的 docs/openspec/根部/_dist 集合；
新增一个随包树自动进入扫描，不用再改清单。
