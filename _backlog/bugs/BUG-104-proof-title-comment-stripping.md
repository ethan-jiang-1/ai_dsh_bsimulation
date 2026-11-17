---
status: 修就绪
opened: 2026-11-17
severity: P2
fix: none
---

# BUG-104: a glob inside a fixture hides later test titles from the proof check

## 症状

`checks/gates/openspec.mjs` 的 `testTitles` 先用 `sourceWithoutComments` 去掉注释，再抽取
`test('...')` 标题；`sourceWithoutComments` 的块注释规则 `/\*[\s\S]*?\*/` 不区分字符串与
注释。于是测试文件里任何字面量 "/*"（一张 glob，例如 installation 目录下的 *.test.mjs）
都会开启一段"注释"，一直吃到文件里下一个 "*/" 为止，中间的 `test(...)` 标题全部消失。

后果有两个方向：一个真实存在的测试被报成 "does not name an exact test title"（假红），
`docs/spec-trace.md` 的证明行被一条无关的 glob 影响（顺序敏感）。

本次实测：给 `tests/checks/gates/repo-gates.test.mjs` 加一条含 checks/probe glob 的
fixture 后，抽取到的标题从 34 个掉到 24 个，`pnpm openspec:check` 立刻报
`docs/spec-trace.md: The pack imports only public DSH packages does not name an exact test
title in tests/checks/gates/repo-gates.test.mjs: host-boundary gate catches a vendor/dsh import`
——那个测试就在文件里（`test('host-boundary gate catches a vendor/dsh import', ...)`）。

违反的契约：[CHARTER](../../CHARTER.md) §4 "a proof names the assertion"：证明存在性检查
必须能看见真实的测试标题；以及 §3 的同一条原则——门禁的结论要基于它真的观察到的文本。

## 根因

Trigger：被测文件里出现字面量 `/*`（通常是 glob fixture），且其后到下一个 `*/` 之间还有
`test(...)`。Mechanism：`checks/gates/openspec.mjs` 的 `sourceWithoutComments` 用两条正则
直接作用在源码文本上（块注释 `/\*[\s\S]*?\*/`、行注释 `(^|[^:])\/\/[^\n]*`），没有词法状态；
`testTitles` 只在这个被截断的文本上抽取标题，`seamProofErrors` 再把"抽不到"当成"证明不存在"。
Owner：`checks/gates/openspec.mjs` 的 `sourceWithoutComments`。

Boundary：真正的注释里的 `test('...')` 仍不能算标题；`//` 出现在 `https://` 或字符串里仍
不能被当成注释；`docs/spec-trace.md` 的现有行全部保持绿。Falsifier：让一个 fixture 里的
glob 不再隐藏后面的标题（抽取数回到 34），这个观察就不成立。

## 复现

```sh
node --input-type=module -e "
import fs from 'node:fs';
const { testTitles } = await import('./checks/gates/openspec.mjs');
const src = fs.readFileSync('tests/checks/gates/repo-gates.test.mjs', 'utf8');
console.log('titles:', testTitles(src).length);
const probe = \"const token = 'checks/probe/*.mjs';\ntest('a visible title', () => {});\n\";
console.log('with a glob fixture:', testTitles(probe));
"
```

Observed：第二个调用返回 `[]`——`/*` 开启了未闭合的块注释；在真实文件里加入同样的
fixture 会让 10 个已有标题消失，并让 `pnpm openspec:check` 对一条已存在的证明行报错。
Expected：`['a visible title']`；标题抽取只看代码，不看字符串内容。

## 本该红的检查

`none: this is a new face`。标题抽取只要"有标题"就能过，没有一条负例覆盖"注释剥离不能吞掉
真实代码"；`docs/spec-trace.md` 的证明行在正常文件里碰巧绿。

## 修复编组

- 编组: solo
- 不并组: BUG-096/097/098/103 是门禁观测（空扫描/目录匹配）；BUG-099/100/102 是门禁范围。本卡是证明抽取的词法错误，owner 与症状都不同。

## 修好判据

- 永久回归: `tests/checks/gates/openspec-flow.test.mjs` :: `a glob inside a fixture does not hide the following test titles`
  同时保持真实注释里的 `test('...')` 不算标题、`docs/spec-trace.md` 现有行全绿。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `checks/gates/openspec.mjs` 的 `sourceWithoutComments`。同类位置：`checks/gates/openspec.mjs`
里所有用同一剥离器的字段（`testTitles`、任务复选框、`Delivery Record`）。本次
`gate-observation-integrity` 的 fixture 绕开了这个字面量（见该 change 的 design「Non-Goals」），
未在本 change 修复。
