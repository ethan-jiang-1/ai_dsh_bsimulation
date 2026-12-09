# Tasks

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| [BUG-709](../../../_backlog/bugs/BUG-709-baseline-guard-never-compares-against-base.md) | 改动任一受保护账本 | `pnpm verify` 在 `maxUncovered 4 → 44` 上仍 PASS | `tests/checks/gates/baseline-guard.test.ts` :: `the registered baseline-guard gate fails a relaxed baseline without an explicit --base` |
| [lint-rule-set-fingerprint](../../../_backlog/issues/2026-12-09-lint-rule-set-fingerprint.md) | 规则集 severity 降级 | `error → warn` 后 `lint` 门只会更绿 | 待建：规则集指纹 policy test |
| [suppression-family-floor](../../../_backlog/issues/2026-12-09-suppression-family-floor.md) | 贴 `oxlint-disable` / `v8 ignore` / `jscpd:ignore` | 注释即可静默告警，`verify` 全绿 | `tests/checks/gates/static-shapes.test.ts` 新增三族 fixture |
| [gate-admission-red-proof](../../../_backlog/issues/2026-12-09-gate-admission-red-proof.md) | 注册新门禁不带红证 | 只需在 `checks/README.md` 加一个词即可入树 | 待建：门禁红证 policy test |

## 1. 账本接线（BUG-709，地基）

- [x] 1.1 先红：在 `tests/checks/gates/baseline-guard.test.ts` 写 `the registered baseline-guard gate fails a relaxed baseline without an explicit --base`——用放宽了 `maxUncovered` 的临时基线树走**注册入口**（无 `baseRef`、无环境变量），断言 `ok === false` 且错误含 `4 -> 44`；此时红。
- [x] 1.2 实现：`checks/gates/index.ts` 注册项改为走 base 解析（显式 env → CI `GITHUB_BASE_REF` + `merge-base` → `HEAD`）；无 git 上下文时放松判定降级为 warning；`checks/quality/baseline-guard.ts` 只暴露解析结果，不改纯谓词。
- [x] 1.3 文档：`docs/engineering/testing.md` 的 "Baseline anti-relaxation guard" 按实际行为改口径（默认 base 规则 + 降级语义）。

## 2. 规则集指纹（lint-rule-set-fingerprint）

- [x] 2.1 先红：新增 policy test，读 `checks/quality/lint-ruleset.baseline.json` 并与 `.oxlintrc.json` 逐 override、逐规则比等级（增/删/降级都红，打印 override、规则、新旧等级），同时断言每个 override 的条目数 69/6/6/2/8/10。
- [x] 2.2 常量与失败信息：失败时打印 override 名、规则键、新旧等级。
- [x] 2.3 `pnpm test:census` 更新 `checks/test/suite-census.json`。

## 3. 抑制族补齐（suppression-family-floor）

- [x] 3.1 先红：在 `tests/checks/gates/static-shapes.test.ts` 为三族七形态各写一条 fixture，断言 `ok === false` 且错误带文件名与行号；此时红。
- [x] 3.2 实现：`checks/gates/static-shapes.ts` 的 `FORBIDDEN_SUPPRESSION` 扩到七形态；报错文案只给行为契约（"豁免请登记进账本"），不给可复制的消警模板。
- [x] 3.3 确认六个扫描根仍 0 处，且 `pnpm lint` 不受影响。

## 4. 门禁准入红证（gate-admission-red-proof）

- [x] 4.1 先红：新增 policy test——从 `GATE_LIST` 自动枚举门禁名，读 `checks/quality/` 的红证账本，双向校验键集（缺一项红、孤儿红），并按 `path :: title` 精确匹配 test title；账本为空时必红。
- [x] 4.2 实现：一次性补齐 31 门的红证条目（只存指针，不复制谓词），失败信息同时提示 `pnpm test:census` 与红证登记两处。
- [x] 4.3 `pnpm test:census` 更新；`checks/README.md` 补一句"新门禁需登记红证"。

## 5. 成本账（随附，仅呈现）

- [x] 5.1 `checks/verify/verify.ts` 报告落真实 `startedAt` 与逐门耗时之和；不改任何 tier、不跳过任何门。
- [x] 5.2 在 `docs/engineering/testing.md` 记一行读数口径（当前只呈现，不设阈值）。

## 6. Sighting

- [x] 6.1 Real entry: 维护者在真实树上执行 `pnpm verify`（放宽一份账本、贴一行 `oxlint-disable`、降级一条规则各一次），记录变红的门名与消息。
- [x] 6.2 Falsifier: 逐条破坏——把 `effectiveBase` 改回 `null`、把指纹常量改回旧值、把三族正则删掉、把红证账本删一条——对应检查必须变红；恢复后全绿。

## Delivery Record

- 外部行为: 放宽任一受保护账本 → `pnpm verify` 红（默认与 `HEAD` 比对，CI 与 PR base 比对）；降级规则集 severity → `pnpm test:checks` 红并指名 override/规则/新旧等级；贴 `oxlint-disable` / `v8 ignore` / `jscpd:ignore` → `pnpm verify` 红；注册门禁缺红证或红证指向不存在的 title → `pnpm test:checks` 红。
- 影响面: `.github/workflows/release-canary.yml`、`checks/README.md`、`checks/gates/static-shapes.ts`、`checks/quality/baseline-guard.ts`、`checks/quality/gate-red-proofs.json`、`checks/quality/gate-red-proofs.ts`、`checks/quality/lint-ruleset.baseline.json`、`checks/quality/lint-ruleset.ts`、`checks/test/suite-census.json`、`checks/verify/verify.ts`、`docs/engineering/testing.md`、`tests/checks/gates/baseline-guard.test.ts`、`tests/checks/gates/gate-red-proofs.test.ts`、`tests/checks/gates/lint-ruleset.test.ts`、`tests/checks/gates/repo-gates.test.ts`、`tests/checks/gates/static-shapes.test.ts`；记录面（不进 reconcile）：`openspec/changes/gate-ledger-self-proof/`、`_backlog/bugs/BUG-709-baseline-guard-never-compares-against-base.md`、`_backlog/bugs/README.md`（BUG 计数器）、`_backlog/issues/2026-12-09-lint-rule-set-fingerprint.md`、`_backlog/issues/2026-12-09-suppression-family-floor.md`、`_backlog/issues/2026-12-09-gate-admission-red-proof.md`、`_backlog/research/2026-12-09-gate-network-effectiveness-and-economics/`（3 份材料）
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift（门禁判定被静默放宽）；CLI exit（`pnpm verify` / `pnpm check:baseline-guard` 的退出码）；false-positive（合法账本更新未带 reason 时变红，属预期摩擦）
- 选层理由: 这是"门禁自己"的判据，最低能看到它的是 `tests/checks/**/*.test.ts` 的 policy 面（进程内跑真实门禁函数）与 `pnpm verify` 的注册入口；更便宜的 `pnpm lint` / typecheck 看不见"判定未接线"，更贵的 e2e 也不比 policy 面多看见什么。
- 台阶: n/a（repo 治理面，不进 pack evidence ladder）
- 实际跑了什么: `pnpm verify:fast`（29 门全绿）、`pnpm test:checks`（85 文件 / 700 用例全绿）、`pnpm test:census`（279 套件）、`pnpm backlog:prove-red BUG-709-...`（先红后绿）
- 证据坐标: `runtime/reports/verify/2026-12-09T07-16-49-883Z.json`（29 门 PASS）；`runtime/reports/test/junit-checks.xml`（700 用例）
- 先红检查: `tests/checks/gates/baseline-guard.test.ts` :: `the registered baseline-guard gate fails a relaxed baseline without an explicit --base`（实现前 `true !== false`）；`gate-red-proofs.test.ts` 与 `lint-ruleset.test.ts` 在账本缺失时红；`static-shapes.test.ts` 三族 fixture 在扩展前红。端到端复核（人工跑、已回滚）：把 `no-unsafe-assignment` 加入 override[0] 并降为 `warn` → 规则集测试红；在 `packages/bizsim-pack/src/lib/manual.ts` 临时写一行 `// oxlint-disable-next-line sonarjs/no-identical-functions` → `static-shapes` 红并指名 `manual.ts:91`
- 未执行的检查: `pnpm test:spec`、`pnpm test:e2e`、`pnpm test:coverage`、`pnpm test:mutants`（本 change 未触达产品运行时与 pack 源码；pre-push 会全量跑）

## Deviation Register

- 偏离 1（lint 卡 AC1）：验收写的是"SHA-256 指纹常量"，实现改为逐规则等级账本 `checks/quality/lint-ruleset.baseline.json`。理由：review 时要看见"哪条规则从 error 变成 off"，一个 64 位串给不出这个信息；约束力相同（比对仍是精确相等），另按 AC2 补了逐 override 条目数断言。design Decision 3 已按实现改写。
- 偏离 2（抑制族 AC4）：验收写的"六根 0 处"实际只有产品与客户端两根被扫描。理由：其余四根的 fixture 有意内嵌这些指令（本门禁自己的测试即一例），扫进去是误报机器。`checks/README.md` 已写明范围，issue 的未决问题 3 已答。
- 未偏离：tier 顺序、`packages/bizsim-pack/**`、`vendor/dsh/**` 零改动
