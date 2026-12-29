---
status: 已结
opened: 2026-12-29
type: Task
review: agent
reviewed: 2026-12-29
reviewer: subagent:6fc15ef9-1390-4261-8925-27f55f89847e
review_note: Dual-axis review approved (Spec subagent:6fc15ef9-1390-4261-8925-27f55f89847e, Standards subagent:d297b9f4-7607-4a65-af54-dd1e02e55f89). AC1: packages/bizsim-pack/src/lib/decode.ts (zero deps, zero ReadResult duplication). AC2: packages/bizsim-pack/src/host/workspace.ts, packages/bizsim-pack/src/cockpit/routes.ts, packages/bizsim-pack/src/cockpit/projection.ts + tests/contracts/module-surface.spec.ts + Session.prototype.id getter fix (tests/lib/host/host-workspace.spec.ts) + test:mutants 5/5 killed (M18,M29,M46,M47,M55). AC3: tests/lib/method/decode.spec.ts (RED 7/7 -> GREEN 7/7) + 12 targeted suites 258/258 + defensive-coverage.spec.ts 6/6. AC4: deleted tests/lib/cockpit/round8-cockpit-truth.spec.ts migrated to cockpit.e2e.ts/cockpit-process.spec.ts/cockpit-cases.e2e.ts/cockpit-charts-whatif.spec.ts/cockpit-surface.spec.ts and removed from checks/gates/hygiene.ts ROUND_TEST_ALLOWLIST. AC5: verify --strict-warnings 32/32, test:spec 197/197, test:e2e 77/77, test:checks 125/125, test:client:whole 7/7 (test:page pre-existing React 19 UMD removal in probes/e2e/dom-replay.ts:429, fixed next).
---

# Issue: Round 4 Track 2：零依赖边界解码原语与非 Shell 前三大失血热点迁移

> 来源研究：[2026-12-29-what-and-eval-round4-bug-engine-remediation](../../research/2026-12-29-what-and-eval-round4-bug-engine-remediation/README.md)

## 问题与期望结果

git fix-churn 取证已证伪「文件越长 bug 越多」（`600–999 LOC` 桶反而拥有最低的 `11.61 fix/KLOC`），真实缺陷磁铁是**缺乏统一边界字段解码原语**：非 shell 前 3 高频失血文件 `packages/bizsim-pack/src/cockpit/routes.ts`（40 fixes，`isRec=20`/`catch=31`）、`packages/bizsim-pack/src/host/workspace.ts`（39 fixes，`typeof=35`/`isRec=66`/`catch=38`）、`packages/bizsim-pack/src/cockpit/projection.ts`（31 fixes，`catch=20`）中散落大量手写类型判断与宽松强转。而 `packages/bizsim-pack/src/lib/value.ts` 仅 115 行，缺少 `Parse, Don't Validate` 字段解码器，持续催生 `loose-value-coercion`（26）、`prototype-key-lookup`（4）与 `error-detail-leak`（5）。

期望：**在 `packages/bizsim-pack/src/lib/` 下新增单一零依赖字段解码模块（与已拥有 `ReadResult` 的 `packages/bizsim-pack/src/lib/read.ts` 严格互补不重复），将上述 Top 3 非 shell 热点迁移到共享原语，并把原 round8-cockpit-truth 套件的独有断言迁回所属主套件后删除。**

## 当前情况

- `packages/bizsim-pack/src/lib/read.ts`（379 行）已拥有 `ReadTextResult` / `ReadJsonResult`（`ok | absent | escaped | corrupt | unreadable`）、`parseJsonObject` 与 `readJsonObject`；禁止另造第二份 `ReadResult`。
- `packages/bizsim-pack/src/lib/value.ts`（115 行）仅提供 `isRecord`、`errorCodeOf`、`codedError`、`errorMessageOf`、`fsFailureCategoryOf`、`fsFailureClauseOf`、`asText`。
- `tests/contracts/module-surface.spec.ts` 守卫 `packages/bizsim-pack/src/lib/` 依赖 DAG 无环。

## 未决问题

- 无。解码边界与复用策略已核实源码并由 Owner 定案。

## 下一步

1. 在 Track 1 两个 change 全部归档后，将本卡作为唯一活跃变更入口执行 `pnpm openspec:new zero-dep-boundary-decode-codec --issue 2026-12-29-round4-boundary-decode-codec --no-spec --conforms-to "cockpit/projection::..."`（开变更时核对 `openspec/specs/cockpit/projection/spec.md` 与 `openspec/specs/platform/host-runtime/spec.md` 精确 Requirement 标题）。
2. 先写公开 Seam 解码红灯测试，再新增模块并迁移 Top 3 热点，同时迁入删除 round8-cockpit-truth 套件并经独立 subagent 审查后归档。

## 方案与取舍

- 已核对 `openspec/rejected/platform.md`（`R-003` 零第三方运行时依赖）、`openspec/rejected/run.md`（`R-024`, `R-025`）、`openspec/rejected/repo.md`（`R-030`, `R-063`）、`openspec/triggers.md` —— 无冲突。
- **严守单事实源**：严格复用 `packages/bizsim-pack/src/lib/read.ts` 与 `packages/bizsim-pack/src/lib/value.ts`，新模块只管内存/线协议/JSON 对象字段解码（`plainObject`, `ownProp`, `strictString`, `nonEmptyString`, `finiteNumber`, `integerInRange`, `enumOf`, `booleanField`, `stringArray`, `DecodeResult<T>`）。
- **不拆分大文件**：保持变更聚焦于边界解码收敛与无环约束，不做顺手行数拆分。

## OpenSpec 落点

- capability: none: 契约等价的零依赖边界解码基础件与 Top 3 热点收敛（skip_specs: true + x-conforms-to 指向 cockpit/projection 与 platform/host-runtime 既有需求）
- 入口: `packages/bizsim-pack/src/host/workspace.ts`、`packages/bizsim-pack/src/cockpit/routes.ts`、`packages/bizsim-pack/src/cockpit/projection.ts` 的输入/配置/投影解码公开边界
- 看到: `packages/bizsim-pack/src/lib/` 新增零依赖 `decode` 模块（不重复 `packages/bizsim-pack/src/lib/read.ts` 的 `ReadResult`）；Top 3 热点中的零散 `typeof`/`isRecord`/原型键查找/宽松强转收敛到共享原语，畸形载荷与非法字段统一 fail-closed 返回稳定结构化错误；原 round8-cockpit-truth 套件独有断言迁回主套件后整文件删除并从 `ROUND_TEST_ALLOWLIST` 移除
- 反例: 传入 `Object.prototype` 继承键（如 `toString`/`constructor`）、`NaN`/`Infinity`、数组/非对象载荷或非法枚举值时，新解码原语与三条迁移边界必须确定性拒绝（先红后绿）；`tests/contracts/module-surface.spec.ts` 无环检测不得回归
- 证据面: `tests/lib/cockpit/`、`tests/lib/host/`、`tests/contracts/module-surface.spec.ts`、`pnpm verify:fast`、`pnpm test:spec`
- 明确不做: 不新增第三方运行时依赖（守死 `R-003`）；不重写或复制 `packages/bizsim-pack/src/lib/read.ts` 的 `ReadResult`；不顺手拆分 >600 LOC 大文件；不改写 `packages/bizsim-pack/src/lib/ingest-pdf.ts` / `packages/bizsim-pack/src/lib/ingest-ooxml.ts` 二进制解析器

## 验收标准

- [x] AC1: 在 `packages/bizsim-pack/src/lib/` 新增零依赖 `decode` 模块，导出 `plainObject`、`ownProp`、`strictString`、`nonEmptyString`、`finiteNumber`、`integerInRange`、`enumOf`、`booleanField`、`stringArray` 与判别联合 `DecodeResult<T>`，严守 `R-003` 且不复制 `packages/bizsim-pack/src/lib/read.ts` 的 `ReadResult`。
- [x] AC2: 迁移 `packages/bizsim-pack/src/host/workspace.ts`、`packages/bizsim-pack/src/cockpit/routes.ts`、`packages/bizsim-pack/src/cockpit/projection.ts` 的主要边界字段解码与 own-property 查找至共享 decode 原语，消除手写宽松强转与原型键隐患；保持 `packages/bizsim-pack/src/lib/` 依赖图无环（`tests/contracts/module-surface.spec.ts` 绿）。
- [x] AC3: 新增 decode 公开 Seam 行为单测（覆盖原型键、`NaN`/`Infinity`、非对象、非法枚举、空串/空白、嵌套错误路径，先红后绿）；既有 cockpit/host/routes 回归全绿。
- [x] AC4: 将原 round8-cockpit-truth 套件的独有断言迁回所属 cockpit 领域测试后整文件删除，并从 `checks/gates/hygiene.ts` 的 `ROUND_TEST_ALLOWLIST` 移除（净减 1 项）。
- [x] AC5: 通过独立 subagent 双轴审查，`pnpm verify:fast`、`pnpm openspec:check`、`pnpm test:spec`、`pnpm test:e2e`（受影响面）全绿。

## Change map

- change_count: 1
- changes: zero-dep-boundary-decode-codec
- why_this_many: 单一共享边界解码原语及其首批 3 个真实消费者必须同变更验证杠杆与无环性，避免出现无消费者的悬空抽象
- not_split_because: 先加模块不迁移会制造未验证的假设性抽象（违背 simple-reliable-control 政策），3 个消费者同属非 shell 边界解码族
- landing_order: Track 1 全部归档后立即落地

## 落地关联

- change: `zero-dep-boundary-decode-codec` (archived 2026-12-29)
