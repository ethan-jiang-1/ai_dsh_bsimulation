---
topic: governance-ratchet
intent: 记录对 HEAD（c003ac6）与历史归档区的实测探针、全量清点数字与一键复算命令，供 Issue 与后续 OpenSpec change 直接核对
---

# 证据账本：穿透实测与治理审计（2026-11-14，基线 `c003ac6`）

## 1. 四个非破坏性实测探针（证明当前 `HEAD` 仍被穿透）

在干净工作树（`c003ac6`）上直接调用产品模块实测：

| 探针 | 输入构造 | 规范期望（`85-artifact-grammar.md`） | `HEAD` 实测输出 | 结论 |
|---|---|---|---|---|
| P1 · `panel` 全围栏穿透 | `panel/brief.md` 与 `panel/PANEL.md` 100% 内容包在 ```` ```md ... ``` ```` 代码块内 | 违反 `G9`（围栏内不算结构），`checkPanel` 必须失败 | `{ ok: true, errors: [] }` | **完全穿透**（`gates/panel.mjs` 在 `2a0ac00` 中 0 行改动） |
| P2 · `registerRows` 静默吞错 | 同一份寄存器同时含重复 `## Decisions`（`G8`）、单列短行（`G11`）、双表（`G13`）、未闭合围栏（`G4`） | 违反 `G4`/`G8`/`G11`/`G13`，读取必须抛 `GrammarError` | 不抛错，直接返回 `[['D-001',...], ['D-002'], ['D-003',...]]` | **完全吞错**（6 处 `registerRows(parseDocument(...))` 裸奔） |
| P3 · `headerValue` 吞 `G15` 且越界 `G16` | 文档头写 `- source_iteration: 1` 与 `- SOURCE_ITERATION: 999`，正文 `## Body` 内写 `- body_only_key: leaked` | `G15` 重复键报错；`G16` 文档头读取停在首节前 | `headerValue` 静默返回 `"1"`，且读出 `"leaked"`（仅 `topHeaderValue` 抛 `G15`） | **半截子收口**（仅 `final.mjs` 调 `topHeaderValue`，其余全调 `headerValue`） |
| P4 · `document-only` 门禁漏检 | 把当前 `gates/panel.mjs` 与 `gates/final.mjs` 传给 `violationsIn()` | 检出 `panel.mjs` 的标题/键值手写正则与 `final.mjs` 的表格行正则 | `panel: []`, `final: []` | **守门失明**（`#{1,6}` 量词误写 + `\s\*` 转义错位） |

### 复算命令

```sh
node --input-type=module -e '
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkPanel } from "./packages/bizsim-pack/src/lib/gates/panel.mjs";
import { parseDocument, registerRows } from "./packages/bizsim-pack/src/lib/document.mjs";
import { headerValue, topHeaderValue } from "./packages/bizsim-pack/src/lib/md.mjs";
import { violationsIn } from "./checks/gates/document-only.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bsim-probe-"));
fs.mkdirSync(path.join(tmp, "panel/verdicts"), { recursive: true });
fs.writeFileSync(path.join(tmp, "panel/RUBRIC.md"), "# Rubric\n");
fs.writeFileSync(path.join(tmp, "panel/brief.md"), "```md\n- question: fake\nB-001 base\n```\n");
fs.writeFileSync(path.join(tmp, "panel/PANEL.md"), "```md\n## consensus\nok\n## dissent\nok\n## conditions\nok\n## unanswered\nok\n```\n");
for (const i of [1, 2, 3]) {
  fs.writeFileSync(path.join(tmp, `panel/verdicts/v${i}.json`), JSON.stringify({
    verdict: "go", confidence: 0.7, top_strengths: ["s"], top_risks: ["r"], must_answer: ["m"], kill_criteria: [], basis_refs: ["B-001"]
  }));
}
const p1 = checkPanel(tmp);
fs.rmSync(tmp, { recursive: true, force: true });

const bad = "## Decisions\n\n| id | claim |\n|---|---|\n| D-001 | a |\n| D-002 |\n\n## Decisions\n\n| id | claim |\n|---|---|\n| D-003 | b |\n\n```\nunclosed";
const p2 = registerRows(parseDocument(bad), /^D-\d+$/);

const dup = "- source_iteration: 1\n- SOURCE_ITERATION: 999\n\n## Body\n\n- body_only_key: leaked\n";
let topRule = null;
try { topHeaderValue(dup, "source_iteration"); } catch (e) { topRule = e.rule; }

console.log({
  p1,
  p2_rows: p2.length,
  p3_hv: [headerValue(dup, "source_iteration"), headerValue(dup, "body_only_key"), topRule],
  p4_lint: [
    violationsIn(fs.readFileSync("packages/bizsim-pack/src/lib/gates/panel.mjs", "utf8"), "gates/panel.mjs"),
    violationsIn(fs.readFileSync("packages/bizsim-pack/src/lib/gates/final.mjs", "utf8"), "gates/final.mjs")
  ]
});
'
```

---

## 2. 源码通道收口清点（`packages/bizsim-pack/src/lib/`）

| 指标 | 当前数值 | 具体位置 / 说明 | 复算命令 |
|---|---:|---|---|
| 裸调 `registerRows(parseDocument(...))` / `tableRows(parseDocument(...))`（不抛错） | 6 文件 | `decisions.mjs`, `ledger.mjs`, `gates/{assessment,basis,final,sources}.mjs` | `grep -rn "Rows(parseDocument(" packages/bizsim-pack/src/lib` |
| `src/lib/` 中残留 `.split('\|')` 手撕表格 | 4 文件 | `brief-readiness.mjs:20`, `decisions.mjs:92`, `digest.mjs:47`, `research.mjs:125` | `grep -rn "\.split(['\"]|['\"])" packages/bizsim-pack/src/lib` |
| `gates/` 中残留裸结构正则 | 3 文件 | `panel.mjs`（标题/键值）、`final.mjs:41`（`\| DEC-* \|`）、`pev.mjs:95,295`（`validation_verdict:`） | `grep -rn "new RegExp\|validation_verdict:" packages/bizsim-pack/src/lib/gates` |
| `G17`–`G20` 在产品代码中的实现命中 | 0 处 | 仅 `document.mjs:4` 注释提及；`paths.mjs` / `present-receipt.mjs` / `brief-render.mjs` 均未产出规则 ID | `grep -rn "G1[789]\|G20" packages/bizsim-pack/` |
| `md.mjs` 中 `export function has()` 的外部引用 | 0 处 | 前轮统计的“43 处 `has(`”实为 `Set/Map.prototype.has()`；`md.has` 已无消费者却未退役 | `grep -rn "import.*has\b.*md\.mjs" packages/bizsim-pack/ tests/` |
| `src/lib/` 直接调用 `writeFileSync` / `appendFileSync` | 12 / 3 文件 | 仅 `brief-render.mjs` 有临时文件 + `rename` 事务写；无共享写原语 | `grep -rn "writeFileSync\|appendFileSync" packages/bizsim-pack/src/lib` |

---

## 3. 语料、契约追溯与流程治理审计

| 审计项 | 承诺 / 制度原则 | 实测数值 | 证据定位 |
|---|---|---|---|
| 非法文档语料规模 | ≥3 个 artifact × 每个 ≥6 份（≥18 份） | **6 份**（`assessment` 1、`basis` 3、`frame` 2） | `find tests/fixtures/grammar -path "*/invalid/*.md" \| wc -l` |
| 语料调用的入口层级 | 验收真实 gate 拒绝并报规则 ID | **0 次调用 `runGate`**（只调 `sectionTable` / `parseDocument`） | `tests/lib/core/grammar-corpus.spec.mjs:53-61` |
| 被语料吸收后删除的旧判例测试 | 删除并列出清单 | **0 个测试被删** | `git diff 1b15f47..c003ac6 -- tests/` |
| 变异基线（10 个 mutant）的目标套件 | 测真实测试资产能否分辨同族缺陷 | **7/10 指向 `tests/lib/method/document.spec.mjs` 内部单测** | `checks/mutants/run.mjs:23-85` |
| `spec-trace.md` 指向 `tests/lib/core/*` 单测的契约数 | `CHARTER §4`：证明应命中所主张的行为入口 | **10 条**（含 `run-gates :: The artifact grammar is one contract`） | `grep "tests/lib/core/" docs/spec-trace.md` |
| 归档 change 中 `skip_specs: true` 却声明拥有 `packages/bizsim-pack/src/` | `openspec/AGENTS.md`：`skip_specs` 仅限 docs/tooling，绝不用于产品行为 | **3 / 189**（含 `2026-11-14-document-ast`） | 扫描 `openspec/changes/archive/*/{.openspec.yaml,proposal.md}` |
| `2026-11-14-document-ast` 声明修改但实际未碰的文件 | `Owner files` 与 `[x] 2.2` 均点名 `gates/panel.mjs` | `git show --stat 2a0ac00` 中 **`gates/panel.mjs` 缺席** | `git show --stat 2a0ac00 \| grep panel`（空输出） |
| 归档新版 Issue 卡的 `review` 分布 | 重要底座/跨切面契约应有独立语义复核 | `agent`: **45**，`user`: **4**，`skipped`: **1**（旧无头卡 10） | 扫描 `_backlog/_archive/issues/*.md` 的 `review:` 字段 |
