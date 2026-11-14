---
topic: mutation-audit
intent: 用 8 个手工 mutant 量出现有资产对同族缺陷的杀伤率；回答"上一轮改善为什么没有体感"
---

# 杀伤率审计（2026-11-14）

## 方法

在干净树上逐个注入 8 个**同族**缺陷（每个对应本轮修复波覆盖过的一条构造/身份规则），
每个 mutant 只改一处；先跑 `pnpm test:spec`（快车道，3.2s），活下来的再跑 `pnpm test`
（全车道）。每个 mutant 后 `git checkout --` 还原，结束时 `git status` 为空。

这是一次**抽样**，不是全量变异测试：它只回答"这 8 个具体决策点，现有资产能不能分辨"。

## 结果

| # | mutant | spec 车道 | 全车道 | 谁杀的 |
|---|---|---|---|---|
| M1 | `hasSection` 忽略围栏 | KILLED | — | artifact-gates：fenced heading 用例 |
| M2 | `sectionTable` 忽略围栏 | **SURVIVED** | **SURVIVED** | — |
| M3 | `topHeaderValue` 大小写敏感 | **SURVIVED** | **SURVIVED** | — |
| M4 | FINAL outcome 头任意位置 | KILLED | — | final gate 的 gaps 用例 |
| M5 | `insidePath` 用 `startsWith`（兄弟前缀） | KILLED | — | export/restore round-trip |
| M6 | `assertCaseTarget` 不拒 run-set 根 | SURVIVED | KILLED | `import refuses the run-set root`（e2e） |
| M7 | presented FINAL 接受同名相对路径 | KILLED | — | publish：different case root |
| M8 | brief 写不做事务 | KILLED | — | commands：seeded v9 run |

**spec 车道 5/8；全车道 7/8。**

## 两个幸存者为什么重要

- **M2** 是 M1 的同一条规则（"围栏内的内容不是结构"）在**表格**上的版本。修复波只给
  section 写了规则和用例，表格没有。说明规则没有写下来，只修了事故点。
- **M3** 是 BUG-072（readiness header 大小写）的同一条词法规则在**另一个解析器**上的
  版本。修复改的是 digest 的单元格小写化，没有改 `topHeaderValue` 的匹配。说明同一个
  "header 的键大小写不敏感"没有 owner。

两者都不是"没测到这个功能"，而是**一条文法规则只在一个构件上成立**。这正是判例法与
文法的差别，也是下一台阶的靶心。

## 边界与复算

- 8 个 mutant 是抽样；survivor 只说明"这组测试没分辨它"，不等于产品一定有 bug。
- mutant 清单（文件 + 语义）在正文表里；复跑时逐个改回再 `pnpm test` 即可。
- 还原已核验：审计后 `git status --short` 为空。
- 这套脚本目前只在本地（`runtime/tmp/`）；把它变成可重跑资产，是 `grammar-corpus`
  change 的验收之一。

## 后续（2026-11-14，同一天）

文法与语料落地后，同一组缺陷重新注入了十个（原八个 + symlink/半写），结果 **10/10**：

- M2（围栏内的表格）被 `document.spec` 的 `G9` 用例杀死；
- M3（header 大小写）被 key-case 用例杀死；
- 新发现的资产洞：**M9（兄弟前缀）原本没有任何直接用例**——第一次跑仍是 survivor，
  于是补了 `tests/lib/core/paths.spec.mjs` 的包含矩阵（兄弟前缀、`..`、symlink、
  run-set 根），它才被杀死。

这正是"杀伤率"作为指标的意义：它不只说明产品，也说明**资产本身**。基线现在可重跑：
`pnpm test:mutants`（10/10），拒绝脏树，不进提交路径。
