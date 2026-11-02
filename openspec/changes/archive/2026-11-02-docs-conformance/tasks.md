# Tasks

## 1. Red checks

- [x] 1.1 `tests/checks/manual-shape.test.mjs`: the generated manual has the ten sections and no `.bin/bsim` (red).
- [x] 1.2 `tests/contracts/doc-contract.test.mjs`: the data card has the ten columns and no retired taxonomy (red).
- [x] 1.3 An archive-citation check: a live page citing `_backlog/_archive` or `openspec/changes/archive` as current authority fails (red).

## 2. Fact and drift sweep

- [x] 2.1 Extend `manual-facts.mjs` with the CLI path, uninstall order and index availability; make `export-dist.mjs` render them and defer the Discover step without an index file.
- [x] 2.2 Sweep the 28 noise items in the issue's noise list; update 10, 50, 61, 62, 65, 66, 67, 68, 00-index, evaluation, README, pack README, CONTEXT-MAP.
- [x] 2.3 Fix the `CHARTER` second-entry owner and the `T-006`/D20 residue in the run scaffold.

## 3. History

- [x] 3.1 Compute the cited set from the live carriers; keep the cited backlog files, the 13 load-bearing changes and the research title pages.
- [x] 3.2 Remove the uncited archive bodies; update `STATUS.md`, `INDEX.md`, the research shelf index and the old FAQ path.
- [x] 3.3 Fix the six archive-as-authority citations (decisions or current specs instead).

## 4. Delivery

- [x] 4.1 Regenerate `_dist/安装手册.md`; run `pnpm verify`, `pnpm test`, `pnpm export-dist` and the doc-shape tests.
- [x] 4.2 Add the decision line (D95), check the tasks, archive.

## Delivery Record

- 外部行为: 手册 12 段（十段安装 + 安全 + 限制）由单一 facts 模块生成，无 `.bin/bsim`、无死索引；数据卡两张表都是 10 列 per-fact；live 页面不再引 archived card 作为当前理由；issue/bug 归档体从 132 个裁剪到 10 个被引用卡。
- 影响面: 手册生成器/facts、14 个 live 文档、`_backlog/_archive` 123 个 issue/bug 文件、research 索引、3 个新检查（manual-shape、data-card、archive-authority）。
- 实际跑了什么: `pnpm export-dist`（生成 0.4.0 手册）；`node --test tests/checks/manual-shape.test.mjs tests/contracts/data-card.test.mjs tests/checks/archive-authority.test.mjs`（9/9）；`pnpm verify`（terms、pack、docs-links、openspec）；`pnpm test` 全量。
- 未执行的检查: 归档 change bodies 未裁剪（STATUS 仍是它们的阅读面）；真模型页面证据未跑。

## Deviation Register

- 归档 issue/bug 体按“被 live 或 archived change 引用”保留，其余删除；研究题保留（证据仍被 live 文档引用），只修索引计数与旧 FAQ 路径。落点：`_backlog/_archive/README.md` 的 pruning note。
- `openspec/changes/archive/**` 未裁剪：STATUS/INDEX 是它的选择器，删除会破坏 STATUS 的解析；噪声由 live 引用检查与 terms gate 约束。
