---
status: 已结
opened: 2026-11-14
type: Task
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: grammar written once, executed by one parser, sampled by a corpus; ten canonical defects all killed, and the one that survived exposed a missing containment matrix
---

# Issue: 产物协议缺一份文法：把判例法换成"文法 + AST + 语料"

> 立卡：2026-11-14 ｜ 类型：Task ｜ 来源：
> [research/artifact-grammar](../research/2026-11-14-artifact-grammar/README.md)
>
> **结论/去向**：不做"每个 bug 再补一条用例"。这个产品的产物是一组文档，而它们的
> 文法（section / table / header / 路径身份 / 写入事务）**从没被写一次**，是以 14 条
> 判例散在 7 个 capability 里的。下一台阶：文法 → 一个 AST → 一份非法文档语料。
> 3 个 change。

## 问题与期望结果

**问题。** 本轮 7 张卡（BUG-068..074）修完之后，它们共同的成因仍在：**同一份文档被
每个 gate 用自己的方言解释**。证据：

- gate 里有 **35 个解析入口**，底层 `md.mjs` 只有 130 行；`has()` 仍是全文子串；
- 结构/格式类 requirement **14 条，散在 7 个 capability**，只有 1 条是"文档结构"，
  还是事故后补的判例；
- 夹具 **9 个**，全是合法文档；非法文档语料 **0**；测试里 "duplicate heading"/"casefold"
  覆盖 0 个文件。

**为什么补充用例追不上。** 判例测试采样的是"已经发生的事故"；探索测试采样的是"文法
空间"（围栏、重复标题、大小写、CRLF、转义、兄弟前缀、symlink、跨 workspace）。只要
文法没有写成可执行的东西，测试就不可能先于探索到达。

**这不是感觉，是量出来的。** 在当前树上注入 8 个同族缺陷，快车道杀 5/8，全车道杀
7/8。两个幸存者：

- `sectionTable` 忽略围栏 —— 和 BUG-068 同一条规则（"围栏内不是结构"）在**表格**上的
  版本；
- `topHeaderValue` 大小写敏感 —— 和 BUG-072 同一条词法规则在**另一个解析器**上的版本。

即：**规则只在事故点成立，没有写成文法。** 审计方法与清单见
[mutation audit](../research/2026-11-14-artifact-grammar/2026-11-14-mutation-audit.md)。

**期望结果（可证伪）。**

1. 有一份**规范文法**：文档 = 块序列；section 只在围栏外；表格按表头列；header 的键与
   大小写；路径与身份（case / run-set / workspace / receipt）；写入事务边界。
2. gate **只读 AST**，不再各自解析；绕过（`split('\n')` 做结构判断）会被 lint 点名。
3. 一份**非法文档语料**，每个文件带期望的规则 id；一个 spec 车道用例遍历它。
4. **语法类 bug 的修复只加文档**，不加新测试；被语料吸收的判例测试删除。
5. **改善可度量**：一条可重跑的杀伤率基线（10 个规范 mutant），当前 7/8 口径下给出
   基线值，目标 10/10；这是"改善有没有体感"的唯一诚实答案。

## 当前情况

- 修复波做对了三格：`fenceFlags` + `hasSection`/`hasLine` 是真 seam；`assertCaseTarget`
  7 处全量采用；`writeBrief` 有可注入 `rename` 的事务写。但它们各自为政，没有一份文法
  规定"下一格长什么样"。
- adoption 未收口：`has()` 43→43、`insidePath()` 12→12、直接 `path.relative` 7→7、
  `src/lib` 还有 25 处 `writeFileSync`。
- 判例仍在生长：`run-gates` 的 "A gate reads document structure, not fenced text" 是
  BUG-068 的产物，而不是从文法导出的规则。
- 杀伤率实测（2026-11-14，干净树，逐个注入后 `git checkout --` 还原）：spec 5/8、
  全车道 7/8。幸存：围栏内的表格、header 大小写。同一份审计也说明上一轮 client 异步
  的改善**是有效的**（本轮 7 张卡里 0 张 client），只是总数被探索强度淹没了。
- 数字与复算命令：[evidence](../research/2026-11-14-artifact-grammar/2026-11-14-grammar-evidence.md)。

## 未决问题

- **文法写进 spec 还是 docs/design？** 默认进 `openspec/specs/run-gates/` 的新
  requirement（"artifact grammar"）+ `docs/design/` 下的 85-artifact-grammar 设计文档 承载细节。
  规范在 spec，解释在 design。
- **已有 14 条判例怎么处理？** 不删、不重写；在文法里逐条标注"由哪条规则导出"，
  稀缺的无法导出的保留为 case law。
- **共享 writer 是否并入本卡？** 默认**不并入**：事务写先作为 `brief-write-integrity`
  的现有实现保留，另卡评估（本卡只把"写入事务边界"写进文法）。
- **语料的规模**：默认每个 artifact 6–10 个非法文档，覆盖文法里的每条拒绝规则；不追求
  组合爆炸。
- **杀伤率基线放在哪条车道**：默认 `tests/checks/`（它测的是"资产能不能红"，不是产品
  行为），并提供一个 `pnpm test:mutants` 入口；不放进每次 commit，放进 pre-push 与
  release 检查。

## 下一步

```sh
pnpm openspec:new artifact-grammar-spec --issue 2026-11-14-artifact-grammar
# 然后 document-ast、grammar-corpus
```

## 方案与取舍

**S1（采用）· 文法 → AST → 语料。**

- `artifact-grammar-spec`：一份规范文法（spec requirement + design 细节），把 14 条判例
  标注为"导出 / 例外"。
- `document-ast`：`md.mjs` → `document.mjs`，块树 + sections/tables/headers 查询；
  gate 的 35 个入口收成一个；lint 禁止 gate 自行 `split('\n')` 判断结构。
- `grammar-corpus`：`tests/fixtures/grammar/<artifact>/{valid,invalid}/`，带期望规则 id；
  spec 车道遍历；本轮 7 张卡的症状各是一份文档；附带可重跑的杀伤率基线。

**S0 · 继续每卡补一条回归。** 否决：round 28 已证明追不上；判例测试的范围=过去。

**S1' · 只写文法不写 AST。** 否决：文法不可执行就会再次退化成散文；`has()` 与
`hasSection()` 并存的现状就是证据。

**S2 · 只写语料不写文法。** 否决：语料没有规则 id 就只是更多夹具；事故仍然只能靠探索
先发现。

**S3 · 引入完整 Markdown 解析器（marked/commonmark）。** 否决（本阶段）：产品只用子集；
新依赖 + 行为差异成本大于收益，且 AST 需要携带"规则 id"这种产品语义。

**关键取舍**：**规范写在 spec，解释写在 design，执行写在 AST，采样写在语料。** 四者
各有一个 owner；任何一层缺失，判例法就会回来。

## 验收标准

1. 文法文档在 `openspec/specs/run-gates/spec.md` 有 requirement、在
   `docs/design/` 下的 85-artifact-grammar 设计文档 有细则；14 条判例逐条标注"导出/例外"。
2. `document.mjs` 提供块树与 sections/tables/headers 查询；gate 里 `split('\n')`
   做结构判断的调用点为 0（lint 白名单为空或逐条具名）。
3. 语料 `tests/fixtures/grammar/` 至少有 3 个 artifact、每个 ≥6 个非法文档，每个带规则
   id；一个 spec 用例遍历并断言规则 id。
4. 本轮 7 张卡的症状各有一份对应文档；其中"围栏标题""重复标题""大小写 header"
   "兄弟前缀""symlink""run-set 根""跨 workspace 同名"全部在列。
5. 被语料吸收的判例测试已删除（列出清单）。
6. **杀伤率**：一份可重跑的基线（10 个规范 mutant，含本轮 8 个 + symlink/半写），
   落地后 10/10；基线值与前后对比记进 change 的 Delivery Record。
7. `pnpm test` / `pnpm verify:fast` / `pnpm openspec:check` 绿。

## Change map

- change_count: 3
- changes: `artifact-grammar-spec`, `document-ast`, `grammar-corpus`
- why_this_many: 规范、执行、采样三个 owner，缺一层判例法就会回来；三者可分别 review
  与回滚。
- not_split_because: `document-ast` 的查询面由文法决定，`grammar-corpus` 的规则 id 由
  文法定；文法先行、后两者并行，但一份 issue 才能保证口径一致。
- landing_order: `artifact-grammar-spec` → `document-ast` → `grammar-corpus`

## 落地关联

- change: `artifact-grammar-spec` (archived 2026-11-14)
- change: `document-ast` (archived 2026-11-14)
- change: `grammar-corpus` (archived 2026-11-14)
