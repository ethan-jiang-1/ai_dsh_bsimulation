---
status: 修就绪
opened: 2026-11-24
severity: P2
fix: sources-ledger-bp-binding
---

# BUG-256: sources-markdown-view-enums-unvalidated

## 症状

`BASIS.md ## Sources` 表里的 `kind` / `readiness` / `sensitivity` / `sha256` 只被检查"非空"，取值从不校验；而同一份 `sources` 门禁对 `basis/sources.json` 里的同一批字段做了完整枚举与格式校验。两种视图各写一个值、谁都不对齐时门禁照样 `PASS`：

1. 把 Markdown 行的 `kind` 改成 `nonsense_kind`（JSON 仍是 `bp`）→ `runGate(runDir, 'sources')` = `{ ok: true, errors: [] }`；
2. 把 Markdown 行的 `sensitivity` 改成 `secret`（JSON 仍是 `public`）→ 仍然 `PASS`。规格明确 `A secret source SHALL fail the gate`，但门禁只读了 JSON 那一份，人类可读的 ledger 声称自己是 `secret` 时门禁不报。

违反 `openspec/specs/simulation-basis/spec.md` 的 Requirement "Source readiness and sensitivity are declared"（`The ledger SHALL use the readiness values evidence_ready, reference_only, missing, stale and the sensitivity values public, internal, restricted, secret. A secret source SHALL fail the gate.`）与 Requirement "Every Basis source has an id and a ledger"（两个视图 SHALL 命名同一批 `SRC-*`、每源 SHALL 有 kind/locator/owner/sha256/readiness/sensitivity）。

## 根因

- **trigger**：`BASIS.md` 的 `## Sources` 行给 `kind`/`readiness`/`sensitivity` 写了枚举外取值（或给 `sha256` 写了非 64-hex 且非 `not_available` 的值），而 `basis/sources.json` 保持合法。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/sources.mjs` 把校验拆成两个函数 —— `checkLedger`（读 JSON）做 `KINDS`/`READINESS`/`SENSITIVITY` 枚举、`sha256` 形状、`secret` 拒绝；`checkSourceTable`（读 Markdown）只跑 `SOURCE_COLUMNS` 的非空循环和 id 集合对齐，完全不校验取值。同文件的 `checkCoverage` 则对 Coverage 表的 `requirement`/`state` 做了枚举校验 —— 说明这是 Sources 视图特有的遗漏，不是有意为之的宽松。
- **owner**：`packages/bizsim-pack/src/lib/gates/sources.mjs`（`checkSourceTable`）。
- **boundary**：`## Sources`/`## Coverage` 的 id 对齐、`basis_refs` 与 D-ID 解析、JSON 侧的枚举与 `secret` 拒绝全部不变；Markdown 与 JSON 取值一致且合法时继续 `PASS`；`## Coverage` 的既有枚举校验不变。
- **falsifier**：让 `checkSourceTable` 复用与 `checkLedger` 相同的枚举/格式判定（`KINDS`/`READINESS`/`SENSITIVITY`/`sha256` 形状），上述两个复现变成 `ok: false` 且错误名 `SRC-1`；合法 ledger 仍 `PASS`。

与 `BUG-253` 的区别：`BUG-253` 是 **JSON 侧**缺少与 `state.bp_sha256` 的交叉校验；本卡是 **Markdown 视图**缺少与枚举的校验。两者同属 `sources` 契约家族，可同一 change 收口。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import { freshRun, writeBasis } from './tests/helpers/run.mjs';
import { runGate } from './packages/bizsim-pack/src/lib/check.mjs';

function mutate(replace) {
  const d = freshRun({ type: 'quick_review' });
  writeBasis(d);
  const md = fs.readFileSync(`${d}/basis/BASIS.md`, 'utf8');
  fs.writeFileSync(`${d}/basis/BASIS.md`, replace(md));
  return runGate(d, 'sources');
}

// 1. kind 枚举外
console.log('markdown kind=nonsense_kind:',
  mutate((md) => md.replace('| SRC-1 | bp | input/BP.md | lead |', '| SRC-1 | nonsense_kind | input/BP.md | lead |')));

// 2. human view 自称 secret
console.log('markdown sensitivity=secret:',
  mutate((md) => md.replace('| internal | fixture BP |', '| secret | fixture BP |')));

// 3. readiness 枚举外
console.log('markdown readiness=bogus:',
  mutate((md) => md.replace('| evidence_ready | internal |', '| bogus_readiness | internal |')));
EOF
```

实际观察：三种情况均 `{ gate: 'sources', name: 'sources', ok: true, errors: [] }`。

## 本该红的检查

`tests/lib/gates/sources.spec.mjs` 的 `secret` 负例只改 `basis/sources.json`，从未改 `BASIS.md` 的 `## Sources` 行；也没有任何用例给 Markdown 侧写枚举外取值。`checkCoverage` 对 Coverage 表做了枚举校验，说明"Markdown 行也要校验枚举"是本门禁既有的做法，Sources 行是漏网的那一处。

## 修复编组

- 编组: cluster
- 共同契约: `sources` 门禁必须校验 source ledger 的每一个声明值（而非只校验 JSON 的字段形状），包括 `SRC-1` 与 `state.bp_sha256` 的 BP 指纹联系，以及 `BASIS.md ## Sources` 视图的枚举与格式。
- 同组: `BUG-253`, `BUG-256`（member；primary = `BUG-253`）
- 不并组: `BUG-254`/`BUG-255`: different gate (`basis` 的 role/materiality/frame_ref 规则)

## 修好判据

- 永久回归: `tests/lib/gates/sources.spec.mjs` :: `the Markdown Sources view rejects an unknown kind, readiness, or sensitivity, including secret`
- boundary: `tests/lib/gates/sources.spec.mjs` 与 `tests/lib/gates/artifact-gates.spec.mjs` 全部保持绿色；`## Coverage` 的枚举校验不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-256-sources-markdown-view-enums-unvalidated`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- `packages/bizsim-pack/src/lib/gates/sources.mjs`（`checkSourceTable`, `checkCoverage` 的对照实现）
- `tests/lib/gates/sources.spec.mjs`
- fix change: 待开（建议 `sources-ledger-provenance`，与 `BUG-253` 同一 change）
