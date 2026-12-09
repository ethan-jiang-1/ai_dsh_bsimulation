# Proposal: gate-ledger-self-proof

## Why

这个仓的门禁已经把"豁免"从行内注释搬进了数据：`checks/quality/coverage-baseline.json` 的逐文件
`maxUncovered`、`checks/test/suite-census.json` 的用例数、`checks/mutants/baseline.json` 的 kill 率、
`checks/quality/complexity-budget.json` 的复杂度债，以及 `checks/quality/*.baseline.json` 里三份闭集。
这比注释型豁免可审计得多，但它同时把风险集中到了一个新的点上：**这些文件由被测方自己写，而"不得放宽"的
判定没有接进默认入口**。

实测（2026-12-09，`e32557dd`）：把 `coverage-baseline.json` 里 `args.ts` 的 `maxUncovered` 从 4 改成 44，
`pnpm verify` 依旧 `PASS baseline-guard`。判定 `baselineRelaxationProblems` 存在、正确、有单测，但注册入口
`checks/gates/index.ts` 传入的是无参的 `checkBaselineGuard(root)`，且没有任何 CI/hook 导出
`BSIM_BASELINE_BASE` —— 唯一能做增量比对的路径在默认流程里不可达。`docs/engineering/testing.md` 却写着
注册门禁与 CLI 一起防这件事。

一句话：**入口（规则、清单、账本）焊死了，但签字的笔在裁判自己手里。** 本 change 补三件事：
把账本的增量比对接进注册入口；把两处同型的"可自签"面（lint 规则集、抑制族）也钉住；给门禁准入装一份红证账。

## 可观察断言

- 入口: `pnpm verify` 与 `pnpm test:checks`（注册门禁 + policy 面），不是某个内部 helper。
- 看到: 在一份放宽了 `maxUncovered` 的树上 `pnpm verify` 变红并指名文件与 `4 -> 44`；把
  `.oxlintrc.json` 里任一规则由 `error` 降为 `warn` 后 `pnpm test:checks` 变红并打印规则名；在产品文件里写一行
  `// oxlint-disable-next-line <rule>` 后 `pnpm verify` 变红；`GATE_LIST` 新增一门而红证账本未登记时
  `pnpm test:checks` 变红并同时提示 census 与红证两处。
- 反例: 把 `checks/quality/baseline-guard.ts` 的 `effectiveBase` 改回 `null`，BUG-709 的永久回归变红；把
  指纹常量改回旧值，规则集测试变红；把 `FORBIDDEN_SUPPRESSION` 里新加的三族删掉，族级 fixture 变红。

## What Changes

- `checks/quality/baseline-guard.ts` + `checks/gates/index.ts`：注册入口默认解析 base（本地 `HEAD` 对应的
  基线快照；CI 用 `GITHUB_BASE_REF` 或 `merge-base`），无 git 上下文时把放松判定降级为 **warning** 而不是
  静默跳过——CI 的 `--strict-warnings` 会把 warning 变红，等于免费补齐；`BSIM_ALLOW_BASELINE_RELAX` 保留，
  但理由写进 verify 报告。
- `checks/verify/verify.ts`：报告落真实 `startedAt`（当前写的是报告生成时刻）与逐门耗时之和，给"成本账"一个
  可消费的字段；不新增通过面。
- `tests/checks/gates/` 新增一条规则集指纹 policy test：按 override 计算"规则名 → 0/1/2、过滤 off、排序"
  的 SHA-256，并断言每个 override 的规则条目数。
- `checks/gates/static-shapes.ts`：`FORBIDDEN_SUPPRESSION` 扩到七族（补 `oxlint-disable` 三形态、
  `v8 ignore`、`jscpd:ignore-start|stop`），每族一条 fixture。
- `checks/quality/` 新增一份"门禁 → 红证"账本（只存 `path :: title` 指针，不复制谓词），由一条 policy test
  从 `GATE_LIST` 自动枚举、双向校验键集、精确匹配 test title。
- 明确不做：不改 `packages/bizsim-pack/**`、不改 `vendor/dsh/`、不动 tier 顺序（R-053 的 `verify:fast` on
  commit / full on push-CI）、不做变异按 digest 跳过、不做 e2e 按 diff 分道、不把 `jscpd` 拉进 `GATE_LIST`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

（本 change 只动仓库治理面：`skip_specs: true`。按 R-048，repo linter/门禁规则不写进 `openspec/specs/`。）

## Impact

- Owner files: `checks/quality/baseline-guard.ts`、`checks/gates/index.ts`、`checks/verify/verify.ts`、
  `checks/gates/static-shapes.ts`、`checks/gates/lib.ts`、`tests/checks/gates/baseline-guard.test.ts`、
  `tests/checks/gates/static-shapes.test.ts`、新增的规则集指纹与红证 policy test、`checks/test/suite-census.json`、
  `docs/engineering/testing.md`（"Baseline anti-relaxation guard" 一行按实际行为改口径）。
- Compatibility: 未放宽的树上 `pnpm verify` 仍 PASS；`pnpm check:baseline-guard -- --base <ref>` 的 CLI 语义不变；
  `BSIM_ALLOW_BASELINE_RELAX` 仍是唯一合法放松通道（warning，CI 下红）；`packages/bizsim-pack/**` 与
  `vendor/dsh/` 零 diff。
- Acceptance: `pnpm typecheck`、`pnpm lint`、`pnpm verify --strict-warnings`、`pnpm test:checks`、
  `pnpm test:census`、`pnpm backlog:prove-red BUG-709-...`，以及三条反向自证。

## Decomposition

- source_issue: `BUG-709-baseline-guard-never-compares-against-base`
- change_count: 1
- this_change: 1/1
- carried_issues: `2026-12-09-lint-rule-set-fingerprint`, `2026-12-09-suppression-family-floor`, `2026-12-09-gate-admission-red-proof`
- why_this_many: 四张卡（1 bug + 3 issue）是同一个契约家族——"门禁依赖的账本与判据，不得由被裁决方单独放宽"——
  共用同一个 owner（`checks/`）与同一个 seam（`gate`），一次落地、一次 review 才不会留下"账本钉住了但注释仍可贴"
  的半截状态。
- not_split_because: 拆成四个 change 会让同一份 `checks/` 面在短期内被审四次，而每一项都只有 5–40 行；按
  R-049，切分只允许发生在独立 capability/landing/approval 边界，这里三条都不成立。
- landing_order: BUG-709 接线 → 规则集指纹 → 抑制族 → 准入红证（红证最后，因为它给前三项提供"以后不再退化"的形状保证）。

## Change Focus

- primary owner: `checks/`（`quality/baseline-guard.ts`、`gates/`、`verify/`）
- seam: gate
- bounded question: 如何让"受门禁保护的账本与规则集"在默认流程里不可被单独放宽，并让"门禁会红"这件事本身成为
  一份可校验的账，且不改变任何 tier 顺序与 pack 行为？
- adjacent contracts: `CHARTER.md` §3、§4；`openspec/rejected/repo.md` R-048 / R-052 / R-053 / R-057；
  `docs/engineering/testing.md`
- evidence seam: `pnpm verify --strict-warnings`、`pnpm test:checks`、`pnpm backlog:prove-red BUG-709-...`
- not in scope: `packages/bizsim-pack/**`、`vendor/dsh/**`、CI 排程与 tier 顺序、变异按 digest 跳过、e2e diff 分道、
  把 `jscpd` 拉进 `GATE_LIST`
- triggered policies: `openspec/policies/evidence-and-claims.md`、`docs/engineering/testing.md`、
  `docs/engineering/code-discipline.md`

## Approval

- none: not a protected surface (guarded `seam: gate` / `checks/gates/` requires independent
  `reviewer: subagent:<id>` or `review: user` at closeout)

## Routing

- class: contract
- single home: `checks/`（门禁与它的账本）
- discovery entry: `pnpm verify --strict-warnings` 与 `pnpm test:checks`
- earliest capture layer: `baseline-guard` 门（账本增量）、`static-shapes` 门（抑制族）、`lint` 门 + 规则集
  指纹测试（规则降级）、红证 policy test（准入）
