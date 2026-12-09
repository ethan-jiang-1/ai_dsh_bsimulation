# Design

## Context

三处"可自签"共享同一个机制：判定逻辑写对了、单测也覆盖了，但**注册入口**拿到的是空参数，于是判定在默认流程里
不可达。BUG-709 是已证的一处（`checkBaselineGuard(root)` 无 `baseRef`，且无人导出 `BSIM_BASELINE_BASE`）；
另两处是尚未发生但随时可发生的同型面（`.oxlintrc.json` 无规则集指纹、`FORBIDDEN_SUPPRESSION` 只覆盖四族）。
第四项（门禁准入红证）是给前三项兜底的形状：让"这会红"本身成为账，而不是靠人记得。

- Checked rejected: R-048, R-052, R-053, R-057
- 触碰的 DSH 插件面：deterministic software plane（`checks/`，不进 pack 运行时），与 model-visible agent plane 无关。

## Goals / Non-Goals

**Goals**

1. 默认入口就能拒绝"账本被放宽"，且缺 base 时降级为 warning（CI `--strict-warnings` 下仍红）。
2. 规则集的严重度分布成为棘轮：降级/增删必须伴随常量变更与一次明确 review。
3. 三族抑制标记（`oxlint-disable` / `v8 ignore` / `jscpd:ignore`）与已禁四族同待遇。
4. 门禁准入带红证：`GATE_LIST` 每一项都有一条落在 public seam 的精确 test title，缺失或失配即红。
5. 成本可见：verify 报告落真实起止时间与逐门耗时之和（只呈现，不改 tier，不跳过任何 tier）。

**Non-Goals**

- 不改 tier 顺序（`verify:fast` on commit / full on push-CI，R-053 的 Instead）。
- 不做变异按 digest 短路、不做 e2e 按 diff 分道（同上，均属 R-053 禁区）。
- 不把 `jscpd` 拉进 `GATE_LIST`（会改变 verify 的通过面与耗时，另案）。
- 不动 `packages/bizsim-pack/**` 与 `vendor/dsh/**`；不新增 capability、不写 delta spec（R-048）。

## Decisions

1. **base 的解析放在门禁入口，不放在纯谓词里。** `checkBaselineGuard(root, { baseRef })` 签名不变；
   `GATE_LIST` 那一项改为调用一个解析函数：优先显式 `BSIM_BASELINE_BASE`，其次 CI 的 `GITHUB_BASE_REF`
   （配合 `git merge-base`），再次本地 `HEAD`；`git` 不可用时返回 `null` → 放松判定降级为 warning。
   理由：判定本身（`baselineRelaxationProblems`）已被单测钉住，改它等于动已验证的部分；缺的是入口的选择逻辑。
2. **warning 而不是静默跳过。** 与 `--strict-warnings` 组合后，CI 仍然红、本地仍可快跑。这样"没有 base"不会变成
   新的免检条。
3. **账本取最小面，且逐规则可读。** 不存哈希：`checks/quality/lint-ruleset.baseline.json` 按 override 记录
   "规则名 → error/warn/off"，比对时打印出"哪一条 override 的哪一条规则、从什么变成什么"。另断言每个 override
   的规则条目数（69/6/6/2/8/10），规则增删同样红。不对整份 JSON 做哈希：注释、键序、`$schema` 的变化不应变红；
   也不存不透明摘要——review 时需要看见具体规则，而不是一个 64 位串。
4. **红证账本是数据，不是注册表签名。** `GATE_LIST` 保持二元组；证据放在 `checks/quality/` 的一份 JSON 里，
   由 policy test 读 `GATE_LIST` **自动枚举**并双向校验（缺一项红、孤儿红），指针按 `path :: title` 精确匹配。
   理由：R-018/R-057 都指向"不要手写第二份门禁清单"；双向校验让它成为账而不是影子清单。
5. **抑制族用禁绝，不用审计。** DSH 的 diff 级抑制审计解决的是"上千处抑制只能先管增量"；我们三族 0 处，
   补正则比写审计器便宜一个数量级，且没有"理由够长就放行"的后门。
6. **成本账只加字段，不加判定。** `verify.ts` 报告落 `startedAt`（真实开始时刻）与 `durationMs` 之和；
   阈值先只作为报告里的一行呈现，等基线数据够了再决定要不要设软预算。

## Alternatives

- **给 `GATE_LIST` 加第三字段 `redProof`**：侵入注册表签名，31 处改动 + 类型变更，且未来每个消费
  `GATE_LIST` 的地方都要处理第三个元素。放弃。
- **只加大门（一个"总财政"门扫全部账本）**：会绕开既有 `baseline-guard` 的单测与 CLI，还要重写八个账本的解析。放弃。
- **把 `v8 ignore` 也一并禁绝**（不给任何合法出口）：真需要行级覆盖豁免时会逼人关掉整条覆盖率门。
  改为"必须带 reason 并登记进 `coverage-baseline.json` 的 `files[].ignore`"，本 change 先禁行内形态，
  数据形态的解析器随第一例真实需求再加。
- **用变异测试证明每条红证**：把 61 个缺陷的基线扩到 31 门，push 成本翻倍以上；80% 的收益已被"指针必须落在
  public seam 的精确 title"拿到。放弃，剩余部分留给季度抽查（T-028 节奏）。
- Promote to openspec/rejected/: no (这是对既有 R-053 的兑现，不新增被拒路线；`Forma` 类决策留在本文件)

## Risks / Trade-offs

- **误伤**：默认比对 base 会让"故意放宽"的合法场景（经 review 的债账上调）在本地就红。缓解：
  `BSIM_ALLOW_BASELINE_RELAX"<reason>"` 仍在，且理由进 verify 报告；代价是每次合法放宽都要写一句话。
- **CI 的 base 解析**：PR 事件的 `GITHUB_BASE_REF` 在 merge 队列/分叉场景可能不准。缓解：解析失败即降级 warning
  （不静默通过），并在报告里写出用了哪个 ref。
- **红证账本退化成影子清单**：缓解手段是双向校验 + 只存指针；若将来出现"改指针不改测试"的绕法，再考虑加抽样变异。
- **规则集指纹的升级摩擦**：每次合法调规则都要改常量。缓解：测试失败信息直接打印差异键与新旧等级，改常量是 5 秒的事。
- **耗时**：新增四处读取与一次 SHA-256，预期 `verify` 增量 < 200ms。

## Migration Plan

- 无 schema 迁移、无既有 run 迁移。
- `checks/quality/` 新增的红证账本是一次性补齐 31 门（不留空位）；`checks/test/suite-census.json` 随新增的
  policy 套件更新（`pnpm test:census`）。
- `docs/engineering/testing.md` 的 "Baseline anti-relaxation guard" 一行改口径：从"注册门禁与 CLI 一起防"
  改为写明默认 base 解析规则与降级语义。

## Open Questions

- 规则集指纹是否要连 `ignorePatterns` 一起钉？本 change 先只钉 rules，`ignorePatterns` 的漂移由 `lint` 门的
  实际通过面兜底；若出现"靠扩 ignorePatterns 消警"的实例，再开新卡。
