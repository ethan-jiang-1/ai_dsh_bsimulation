---
status: 已修
opened: 2026-11-03
severity: P1
fix: direct
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: scope is packages/bizsim-pack/** now; a guard test fails if the scope is dropped; coverage-scope + candidate-plan empty-table test run
---

# BUG-003: coverage-floor-counts-test-code

## 症状

`pnpm test:coverage` 的 90/85/90 地板把测试语料本身一起计入：配置命令报
95.8/86.0/96.0，看起来余量充足；同一批测试只算非测试源码是 92.0/**82.1**/95.2，
分支会跌破 85。只用 pack 是 96.1/85.3/97.1（余量 0.3pp）。因此"覆盖率守住地板"
这句话目前不成立，而 `docs/evaluation.md:9` 把 `pnpm test:coverage` 列为 L0 的最小检查。

## 根因

`package.json` 的 `test:coverage` 只给 thresholds，没有 `--test-coverage-include`；
Node 的覆盖率统计默认包含所有已加载文件，包括 ~17.6k 行、约 100% 覆盖的
`tests/**`。测试代码越多，分母越"好看"。另外 `src/client/client.js` 以文本加载
（`new Function`），从不进入 instrument，等于一个永久缺口。

## 复现

```sh
pnpm test:coverage                       # 95.8/86.0/96.0
npx c8 --include='...' ...               # 或
node --test --experimental-test-coverage \
  --test-coverage-include='packages/bizsim-pack/**' \
  --test-coverage-include='checks/**' \
  tests/installation/*.test.mjs tests/lib/*/*.test.mjs \
  tests/contracts/*.test.mjs tests/checks/*.test.mjs tests/cli/*.test.mjs
                                         # 92.0/82.1/95.2（分支红）
```

## 本该红的检查

`tests/checks/test/coverage-scope.test.mjs` 缺少覆盖率范围断言，导致 `test:coverage` 把 `tests/**` 计入分母掩盖真实源码分支缺口。

## 修好判据

- 永久回归: tests/checks/test/coverage-scope.test.mjs :: the coverage floor measures the shipped pack, not the test corpus

- 覆盖率命令显式声明源码范围（`--test-coverage-include`），并把 floor 定在能长期
  守住的值；若下调，在 `package.json` 或 `tests/README` 写清代价与理由。
- `docs/evaluation.md` / `tests/README.md` / CI 三处引用同一口径，不再出现"命令的数"
  被当作"源码覆盖率"。
- 至少一个测试断言"报告里出现的是源码文件、不是测试文件"，使口径回归会变红。
- `src/client/client.js` 要么进 instrument，要么在文档里明确列为未度量。

## 修复关联

建议直接修（tooling + 少量补测），不需要 change；口径变更会影响
`docs/evaluation.md` 的 L0 行与 CI 步骤。
