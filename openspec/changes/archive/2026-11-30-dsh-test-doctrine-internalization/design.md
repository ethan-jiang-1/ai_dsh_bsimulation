# Design

## Context

DSH 的测试规则按职责分家（消化专题 06 "规则所有权"）：政策说明需要什么证据（`vendor/dsh/docs/testing.md`），代码与配置决定实际执行（`vendor/dsh/vitest.config.ts`、`vendor/dsh/scripts/run-gates.ts`），树内指令约束场景资产（`vendor/dsh/snapshots/AGENTS.md`），包 README 自白限制（`vendor/dsh/scripts/verify-package-readme-limitations.ts` 门），评审判断需求与结果是否相符。本仓已用同一模式守车道文法：`testing.md` 表 ↔ `schema.yaml` ↔ `tasks.md` ↔ `lanes.mjs`，由 `tests/checks/test/lane-ssot.test.mjs` 做投影守卫。缺的是把 DSH 的**五级台阶**与**失败类决策流**也放进这条投影链，以及场景树与 pack README 两个"规则的家"。

## Goals / Non-Goals

**Goals.**
- `docs/engineering/testing.md` 成为五级证据台阶的 SSOT；每级要么指向本仓资产，要么显式 `缺口:`（空缺可见，不许静默）。
- 每个 OpenSpec 变更的 Delivery Record 必填 `失败类` / `选层理由` / `台阶`，门禁校验存在与非占位。
- `snapshots/` 根的 AGENTS.md 与 pack README Known Limitations 把规矩写在资产旁，各有负控。
- 分布自检有载体：`run.mjs` 打印 lane test time 占比；e2e 套件头注释 `unit-blind-spot:`（新套件要求，存量不追溯）。

**Non-Goals.** 不改产品代码；不新增录制场景；不引入 vitest；不改覆盖率策略与 pre-push 范围；不迁移 lifecycle bench 到 `SlotTestRuntime`。

## Decisions

**D1. 台阶表放 `testing.md`，不放 CHARTER。** CHARTER §11 已把车道文法的 owner 指向 `testing.md`；台阶是"选哪一层"的上游概念，同一家。`lane-ssot.test.mjs` 从"后缀守卫"扩为"台阶守卫"，一个文件守两张表。

**D2. 三字段进 Delivery Record，`x-schema-rev` 2→3 门控。** 与 `PROOF_FIELDS` 的先例一致（rev 2 加 `证据坐标`/`先红检查`）：新字段只在 rev ≥ 3 要求，归档变更不受影响；`tools/openspec/new-change.mjs` 写 rev 3。字段语义：`失败类`（这次改动可能破坏什么：schema / prompt / loader / persistence / browser / CLI exit / …）、`选层理由`（为什么不是更低一层）、`台阶`（1–5 或 `n/a`，对应 `testing.md` 台阶表）。

**D3. Known Limitations gate 是结构门，不是语义门，独立成 `checks/gates/` 下的 readme-limitations.mjs。** 与 DSH `vendor/dsh/scripts/verify-package-readme-limitations.ts` 同款同源命名；仓内惯例是一 gate 一文件（`terms.mjs`、`complexity.mjs`），注册进 `checks/gates/index.mjs`。规则：标题逐字 `## Known Limitations and Deferred Work` + ≥1 顶层 bullet。内容是否具体由评审负责；门禁只拒绝"没有自白"。

**D4. `snapshots/` 根的 AGENTS.md 只约束 session-driven 场景。** `snapshots/surface/` 与 `snapshots/visual/` 不是 session 驱动，留在各自 README；`AGENTS.md` 明说这一边界，避免把 `assembled.json` 误当回放资产。

**D5. 分布只打印不设门。** lane test time 占比进 `run.mjs` 结尾摘要；`unit-blind-spot:` 头注释作为新增 e2e 的评审要求写进 `testing.md`，不加机械门（DSH 的分布自检也是人工五问）。

## Alternatives

- **把台阶表写进 CHARTER §11。** 否决：CHARTER 是不变量索引，每条要 owner + detector；台阶表有 5 行 × 4 列，放 CHARTER 会撑破"索引不是 spec"的定位。
- **三字段不加 rev 门控，直接进 `DELIVERY_FIELDS`。** 否决：会让所有旧 rev 的 live 变更瞬间红；虽然当前 live 只有本卡三变更，但先例是 rev 门控，保持一致。
- **塞进现有 docs 门（`checks/gates/docs-links.mjs`）作为一叶。** 否决：docs-links 的职责是链接与内联路径解析，README 结构是另一类事实；仓内一 gate 一文件，独立文件 + 独立负控更清楚。
- **分布设门（e2e test time 占比上限）。** 否决：仓的 CLI 本质决定 e2e 占比高；先量化、后决定，避免为凑绿拆测试。

## Risks / Trade-offs

- **台阶表的"资产路径"会随测试重命名漂移。** `lane-ssot.test.mjs` 只要求路径存在（`fs.existsSync`），不要求用例数；改名时红一次、改一行。
- **三字段可能被写成占位。** 门禁沿用 `isPlaceholderValue`；语义靠评审（DSH 同样如此："账本里每条证据的负控记录在哪？说'应该会红'不算"）。
- **rev 3 对并行开发的影响。** 若有人在 A 落地前 `openspec:new`，会拿到 rev 2 模板；归档时 `openspec:archive` 会按文件内 rev 判定，不要求新字段。可接受。

## Migration Plan

1. 先改 `lane-ssot.test.mjs` 与 `docs.test.mjs`（红）→ 再改 `testing.md` / `README.md`（绿）。
2. 先改 `openspec.mjs` + 模板（本变更自身 `tasks.md` 红）→ 再补本变更 Delivery Record（绿）。
3. 单一 landing commit；`pnpm openspec:archive --skip-specs`。

## Open Questions

none.
