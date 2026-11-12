---
status: 已修
opened: 2026-11-12
severity: P2
fix: direct
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Regression of the archived coverage-floor acceptance: posture.mjs was treated as a new product file and its 63.41% branch coverage failed the 85% floor. Added direct parsePosture/readPosture/postureSummary tests; coverage: PASS (87 files), posture 100/91.67/100. The full verify run on this shared tree was blocked by another session's active changes (not this fix).
---

# Bug: pnpm test:coverage 在 posture.mjs 上红：新文件分支覆盖低于地板

> 回归来源：[`2026-11-03-coverage-floor-counts-test-code`](../_archive/bugs/2026-11-03-coverage-floor-counts-test-code.md)
> 的验收「`pnpm test:coverage` 守住 package.json 的地板」在当前树不成立。

## 症状

`pnpm test:coverage` 跑到 `posttest:coverage` 时失败：

```text
packages/bizsim-pack/src/lib/posture.mjs: new file branches coverage 63.41% is below 85%
coverage: FAIL (1 error(s))
```

整次 `test:coverage` 的测试本身全绿（`all files` 97.13 / 85.63 / 98.25），
但 L0 的覆盖率门禁红。`docs/evaluation.md` 把 `pnpm test:coverage` 列为 L0
最小检查，所以这条命令今天是不可用的验收项。

## 根因

- `posture.mjs` 随 2026-11-12 的 `run-posture-contract` 落地，但
  `checks/quality/coverage-baseline.json` 没有收录它（baseline 最后更新是
  2026-11-03），于是 `coverageProblems` 把它当作**新文件**，要求达到
  `newFileFloor`（lines 90 / branches 85 / functions 90）。
- `posture.mjs` 的分支覆盖只有 63.41%：`parsePosture` 的错误分支（无 field 行、
  未知 field、非法 source、缺三个必需行、缺列）只由 `frame-binding` 的少量
  端到端用例间接命中，没有直接的单测。
- `run-settings.mjs` / `basis-counts.mjs` / `read-state.mjs` 同样未进 baseline，
  但它们自身达标；baseline 不是必须刷新，缺的是 posture 的分支测试。

## 复现

```sh
pnpm test:coverage 2>&1 | tail -5
# packages/bizsim-pack/src/lib/posture.mjs: new file branches coverage 63.41% is below 85%
# coverage: FAIL (1 error(s))
```

定向复现（不跑全量）：

```sh
node --input-type=module -e "
import { productFiles } from './checks/gates/product-files.mjs';
import { repoRoot } from './checks/gates/lib.mjs';
import { readBaseline } from './checks/quality/coverage-gate.mjs';
const f=productFiles(repoRoot()); const b=readBaseline('checks/quality/coverage-baseline.json');
console.log(f.filter(x=>!b.files.includes(x)));
"
# [ '.../cockpit/basis-counts.mjs', '.../lib/gates/read-state.mjs',
#   '.../lib/posture.mjs', '.../lib/run-settings.mjs' ]
```

## 修好判据

- 新增 `posture.mjs` 的直接单测，覆盖 `parsePosture` 的每个错误分支与
  `postureSummary` 的 valid/none 两条路径，使其分支覆盖 ≥85%（对齐新文件地板）。
- `pnpm test:coverage` 退出 0，`coverage: PASS`；不需要把 `posture.mjs` 加进
  baseline 来豁免（那会削弱新文件地板）。
- 其它 3 个未入 baseline 的产品文件保持达标，不因本修复改变口径。
- `pnpm test`、`pnpm verify`、`pnpm openspec:check` 绿。
- `fix: direct`（测试补齐，不改产品行为/契约）。

## 修复关联

`fix: direct` — 新增 [`posture.test.mjs`](../../tests/lib/gates/posture.test.mjs)，
直接覆盖 `parsePosture` 的缺列/空行/无 field/重复/未知 field/占位值/非法枚举/
非法 source/derived 无 note/缺必需行，以及 `readPosture`/`postureSummary` 的
absent 与 invalid → `none`；不刷新 baseline、不改产品代码。

证据（2026-11-13）：

```text
posture.mjs | 100.00 | 91.67 | 100.00   # 新文件地板 90/85/90
all files   |  97.18 | 85.87 | 98.25    # 总分支地板 85.5
coverage: PASS (87 product file(s))
```

回归来源：[`2026-11-03-coverage-floor-counts-test-code`](../_archive/bugs/2026-11-03-coverage-floor-counts-test-code.md)。
