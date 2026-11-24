---
status: 修就绪
opened: 2026-11-24
severity: P1
fix: brief-pipeline-closure
---

# BUG-251: brief-render-inline-code-region-and-pipe-break

## 症状

`brief-render.mjs` 对 `ASSESSMENT.md` / `FINAL.md` 的 decision-brief 标记区定位与 Markdown 表格渲染存在两处破坏文档与门禁一致性的漏洞，且 `checkBrief` / `checkFinal` 会直接上抛未捕获 `GrammarError`（违反 `CHARTER.md` §3 "a gate returns data, never a raw fs exception"）：
1. **行内代码 / HTML 注释里的标记抢占 `readRegion` 并写坏文档**：`readRegion` 仅调用 `scanFences`，不排除行内反引号跨度（如 `` `<!-- bizsim:brief:start -->` ``）或未闭合外层 HTML 注释；若正文前置说明里用行内代码引用了起始标记，`readRegion` 会命中反引号内位置，导致 `writeBrief`（`replaceRegion`）从行内反引号处覆盖整段正文并留下未闭合反引号。
2. **`renderChange` 不转义单元格竖线，导致 `writeBrief` 亲手写出 `G11` 坏表并在 `checkBrief` 抛异常**：当合法的 `DECISION.json` 的 `change[0].variable` 含 `"A | B"`（或其他表格列含 `|`）时，`writeBrief` 返回 `{ ok: true }`，但写出 `| A | B | ... |`，紧接着执行 `checkBrief(runDir)` 直接抛出未捕获的 `GrammarError: G11: table under "What would change the answer" row 1 has 8 cells, header has 7`（`gates/brief.mjs` 与 `gates/final.mjs` 调用 `regionDigest` / `readRegion` 均未在 gate 内捕获 `GrammarError`）。

实测输出：
- `ASSESSMENT.md` 含行内代码 ``Explain marker format: `<!-- bizsim:brief:start -->`` 后再放真 region：`readRegion` 返回 `{ start: 38, end: 144, body: '`\n\n## Decision brief\n...' }`，`writeBrief` 覆盖后首行变成未闭合反引号 ``Explain marker format: `<!-- bizsim:brief:start -->``。
- `DECISION.json` `change[0].variable = 'A | B'` 时：`writeBrief` 返回 `{ ok: true, ... }`，随后 `checkBrief(runDir)` 抛出 `GrammarError: G11: table under "What would change the answer" row 1 has 8 cells, header has 7`。

## 根因

`trigger → mechanism → owner → boundary → falsifier`：
- **trigger**: (a) `ASSESSMENT.md` / `FINAL.md` 在真 brief 区域前出现行内代码/外层注释形式的 `REGION_START` 字样；或 (b) `DECISION.json` `change[]` 任意表格字段含 `|` 或换行，经 `writeBrief` 渲染后再跑 `checkBrief` / `checkFinal`。
- **mechanism**: `packages/bizsim-pack/src/lib/brief-render.mjs` 中的 `readRegion` 只跳过 fenced 块而未尊重行内代码（`inlineCodeEnd`）和 G21 注释边界；`renderChange` 直接拼接未转义的 `${item.*}` 字符串进入 Markdown 表格单元（虽然 `document.mjs` `G10` 明确支持 `\|` 转义）；同时 `packages/bizsim-pack/src/lib/gates/brief.mjs`（`regionErrors`）与 `packages/bizsim-pack/src/lib/gates/final.mjs`（第 179/187 行）直接调用 `readRegion`/`regionDigest` 而未捕获 `GrammarError` 转为 `{ ok: false, errors }`。
- **owner**: `packages/bizsim-pack/src/lib/brief-render.mjs`（`readRegion`, `renderChange`）、`packages/bizsim-pack/src/lib/gates/brief.mjs` 与 `packages/bizsim-pack/src/lib/gates/final.mjs`。
- **boundary**: 正常孤立行上的 `<!-- bizsim:brief:start -->` / `<!-- bizsim:brief:end -->` 区域识别、fenced 代码块内标记忽略（`brief.e2e.mjs#L515`）、无特殊字符 `change[]` 渲染以及 `brief_digest` 哈希稳定性均保持完全不变。
- **falsifier**: 在 `readRegion` 借助 `document.mjs` 注释/行内代码扫描排除非独立标记（仅接受非注释外层嵌套、非行内代码且非围栏内的真实标记），在 `renderChange` 转义单元格内的 `|` 为 `\|` 并折叠换行，并在 `checkBrief`/`checkFinal` 捕获 `GrammarError` 写入 `errors[]`；重跑两个复现，正文不被破坏、`writeBrief` 产物可通过 `checkBrief`，直接调用 gate 不再裸抛 `GrammarError`。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { initRun } from './packages/bizsim-pack/src/lib/init.mjs';
import { readRegion, writeBrief } from './packages/bizsim-pack/src/lib/brief-render.mjs';
import { checkBrief } from './packages/bizsim-pack/src/lib/gates/brief.mjs';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bug251-'));
try {
  const validBrief = JSON.parse(fs.readFileSync('tests/fixtures/brief/valid.json', 'utf8'));
  const bp = path.join(tmp, 'bp.md');
  fs.writeFileSync(bp, '# BP\n');

  const doc = '# Assessment\n\nExplain: `<!-- bizsim:brief:start -->`\n\n## Decision brief\n\n<!-- bizsim:brief:start -->\nold\n<!-- bizsim:brief:end -->\n';
  console.log('readRegion inline:', readRegion(doc));

  const runDir = path.join(tmp, 'ws', 'runs', 'case-1');
  initRun({ runDir, bpPath: bp, runType: 'quick_review' });
  const pipeBrief = structuredClone(validBrief);
  pipeBrief.change[0].variable = 'A | B';
  fs.writeFileSync(path.join(runDir, 'assessment/DECISION.json'), JSON.stringify(pipeBrief));
  fs.writeFileSync(path.join(runDir, 'assessment/ASSESSMENT.md'), '# A\n\n## Core conclusion\nok\n\n## Human decisions needed\nnone\n\n<!-- bizsim:brief:start -->\n<!-- bizsim:brief:end -->\n');
  console.log('writeBrief:', writeBrief(runDir));
  checkBrief(runDir);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
EOF
```

实际观察：`readRegion inline` 选中了第 3 行反引号内标记；`writeBrief` 返回 `{ ok: true, ... }`，随后 `checkBrief(runDir)` 抛出 `GrammarError: G11`。

## 本该红的检查

- **断言 / 语法交互面**：`tests/lib/gates/brief.e2e.mjs#L515` 只测试了 fenced block 内的 marker，没有测试行内反引号与 HTML 注释内的 marker，也未对 `writeBrief` 产物中 `change` 字段含 `|` 做 `writeBrief -> checkBrief` 闭环往返测试。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-250 — one closed pipeline (validate → render → grammar → gate)
- 同组: BUG-250-brief-validate-against-allows-null-elements
- 不并组: none: no other open card shares the validate → render → grammar → gate path

## 修好判据

- 永久回归: `tests/lib/gates/brief.e2e.mjs` :: `writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief`
- boundary: `tests/lib/gates/brief.e2e.mjs`、`tests/lib/gates/artifact-gates.spec.mjs` 与 `tests/lib/method/document.spec.mjs` 原有测试全部保持绿色。

## 红绿证据

- 先红: 补丁合入前执行上述回归测试
- 后绿: 修复后同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-251`

```diff
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-render.mjs` (`readRegion`, `renderChange`, `writeBrief`)
- `packages/bizsim-pack/src/lib/gates/brief.mjs` (`regionErrors`, `checkBrief`)
- `packages/bizsim-pack/src/lib/gates/final.mjs` (`checkFinal`)
- `tests/lib/gates/brief.e2e.mjs`
