---
status: 已结
opened: 2026-12-29
type: Feature
review: agent
reviewed: 2026-12-30
reviewer: subagent:042c1bd7-28df-4813-8b86-010de7ad6cd3
review_note: AC1: GET /bizsim/methods & /bizsim/specimens + generalized 5-engine studio projection & conditional_refs + isomorphic hasStudioModelData in packages/bizsim-pack/src/{shared/methods/registry.ts,cockpit/routes.ts,cockpit/studio.ts,cockpit/specimen.ts,client/contract/specimen-store.ts} verified via tests/lib/cockpit/specimen.spec.ts & tests/contracts/cockpit-studio.spec.ts; AC2: 4 new 14-gate v14 SMB specimens (chain-expansion-cashflow, douyin-apparel-funnel, seasonal-goods-inventory, meituan-promo-mix) under packages/bizsim-pack/specimens/ + cafe-payback all pass SPECIMEN_GATES & zero repo-path backticks verified via tests/lib/cockpit/specimen.spec.ts & pack gate; AC3: _run-settings.json v1 simulation_method (auto + 5 engines, rejects custom) in packages/bizsim-pack/src/lib/run-settings.ts wired to scripts/bsim/commands/lifecycle.ts & src/cockpit/new-case.ts + bilingual engine selectors in SettingsTab/SettingsEntry/root settings.section verified via tests/lib/run/run-settings.spec.ts & tests/contracts/cockpit-settings-client.spec.ts; AC4: unique root SlotFactory bizsim.studio.lab.host declaring keyed bizsim.studio.lab in packages/bizsim-pack/src/client/registration.tsx + UX v10 5-engine GuidePage showcase retiring single-engine disclaimer in src/client/intake/guide.tsx verified zero-SessionProvider via tests/contracts/dsh-whole-client-assembly.vitest.ts & tests/contracts/dsh-plugin-lifecycle.spec.ts; AC5: rebuilt pack/client/catalog with 100% bilingual parity, BSIM_TEST_WORKERS=2 pnpm test:client:whole (7/7 files, 59/59 tests PASS), pnpm verify --strict-warnings (32/32 gates PASS), and 382/382 full test suite files green
---

# Issue: 03 — UX v10 宿主投影、五大真样例、沙盘体验台与推演设置显性化（Change 3/4）

> **全局推进顺序（4 Issue ↔ 4 Change 严格 1:1，减负 56%）**：[01 引擎骨架与五引擎内核](2026-12-29-01-engine-spine-and-five-engines-core.md) → [02 Lead 发现与口袋账单问数](2026-12-29-02-lead-discovery-and-pocket-elicitation.md) → **`[03 本卡]`** → [04 UX v10 五套互动沙盘与验算回执](../../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md)
> 来源研究：[2026-12-29-simulation-engine-architecture](../../research/2026-12-29-simulation-engine-architecture/README.md)（[UX v10 亲民沙盘与路线图](../../research/2026-12-29-simulation-engine-architecture/smb-sandbox-ux-and-roadmap.md) · [三路独立对抗审计台账](../../research/2026-12-29-simulation-engine-architecture/adversarial-audit-and-hardening.md) · [离线五页 UX v10 原型](../../research/2026-12-29-simulation-engine-architecture/ux/index.html)）

## 问题与期望结果

主干停留在 **UX v9**，用户首屏仍面临「推演设置看不到引擎」与「推演原理与示例只有静态咖啡店单样例」两大断层；服务端 `packages/bizsim-pack/src/cockpit/specimen.ts:146`（`derived.length === 0` 报 400）与客户端 `packages/bizsim-pack/src/client/contract/specimen-store.ts:38`（`extractWhatIfDrivers`）双端堵死非 `what-if` 样例，且 `packages/bizsim-pack/src/cockpit/studio.ts` 仅透传 `extra?.cashflow` 并丢失新引擎 `conditional_refs`。

**期望结果（本卡独占 `cockpit/projection` + `cockpit/workspace-ui`，1 个 Change 一次打通全部 5 引擎投影、5 份真样例、SlotFactory 与首屏设置/体验台壳层）**：
1. **宿主只读投影、泛化 Studio 与 5 份 14 门禁真样例（`cockpit/projection`）**：
   - 新增只读 `GET /bizsim/methods` 与 `GET /bizsim/specimens` 路由（同步更新 `tests/lib/cockpit/specimen.spec.ts` 路由计数契约）；
   - 用共享同构 `hasStudioModelData(studio)`（经 Layer-0 `packages/bizsim-pack/src/client/contract/` 暴露，保持 `verify-client-domain-graph` 零债务）同步替换 `specimen.ts:146` 与 `specimen-store.ts:38`；泛化 `studio.ts` 的 `MethodStudioModel` 载荷与全引擎 `conditional_refs` 透传；
   - `_run-settings.json`（保持 `v: 1`）新增独立于 `SETTINGS_FIELDS`/`POSTURE_FIELDS` 的 `simulation_method`（仅允许 `'auto'` 与 5 个注册引擎 ID，拒绝 `"custom"`），双向接入 `scripts/bsim/commands/lifecycle.ts` 与 `packages/bizsim-pack/src/cockpit/new-case.ts`；
   - **一次性内置全部 4 份新 14 门禁真样例**（连同既有 `cafe-payback` 集齐 5 大 SMB 真实生意，严格零仓内路径反引号）：`chain-expansion-cashflow`（`multi-period-cashflow`）、`douyin-apparel-funnel`（`funnel-cohort`）、`seasonal-goods-inventory`（`inventory-working-capital`）、`meituan-promo-mix`（`pricing-channel-mix`）——全量依赖 Change 1 已就绪的 5 引擎门禁！
2. **UX v10 首屏体验台、推演设置显性化与 DSH `SlotFactory`（`cockpit/workspace-ui`）**：
   - 在 `packages/bizsim-pack/src/client/registration.tsx` 注册唯一 root 作用域 `SlotFactory` `'bizsim.studio.lab.host'`（唯一声明 `children: { 'bizsim.studio.lab': { kind: 'keyed', scope: 'root' } }`，彻底杜绝 `SlotCore` 双声明报错与无 `SessionProvider` 时的 `SlotAssemblyError`）；
   - 保留 UX v9 IA-1 极净主台与左下角独立页位置，将 `packages/bizsim-pack/src/client/intake/guide.tsx` 升级为 **UX v10 五大生意沙盘体验台**（5 引擎标签切换、4 步老板白话流程图、退役“不包含多期现金流”旧文案；通过 `renderFactorySlot('bizsim.studio.lab.host', ...)` 渲染已挂载 Lab，并对尚未迁移至 `bizsim.studio.lab` 的 Lab 诚实呈现只读 KPI 摘要卡，直至 Change 4/4 全 5 套互动 Lab 入驻）；
   - 在 `packages/bizsim-pack/src/client/settings/settings.tsx` 新增「测算引擎」卡片组（首选「智能自动匹配（推荐）」+ 5 张引擎卡片及「试玩真账 ↗」），在 `conversation.input.left` 升级为 `稳健 · 智能引擎 ▾` 轻切换，并在 DSH `settings.section`（`scope: 'root'`）注册独立的 root 态引擎目录与工作区选择视图。

## 当前情况

- 本卡为全局 4-Change 1:1 路线图的 **第 3 棒（Change 3/4）**，依赖 [Issue 01](2026-12-29-01-engine-spine-and-five-engines-core.md)（5 引擎内核与 `manifests.generated.ts`）与 [Issue 02](2026-12-29-02-lead-discovery-and-pocket-elicitation.md)（`ctx.bizsim` 引擎清单接口）归档完成。
- 因为 5 套引擎的 Node 计算与门禁在 Change 1/4 已全部落地，本卡可一次性签发全部 5 份 14 门禁真样例并通过 `SPECIMEN_GATES`，避免分 3 个 Change 反复折腾 `specimen.spec.ts` 与 `pack` 门禁。

## 未决问题

无阻塞性未决问题。所有 DSH 槽位约束（`A-01`、`A-02`、`A-05`、`A-07`、`P-06`）已在对抗审计台账中完成源码级验证。

## 下一步

### OpenSpec Change 推进指南（Change 3/4）

- **前置依赖**：[Issue 02](2026-12-29-02-lead-discovery-and-pocket-elicitation.md)（`lead-engine-discovery-and-pocket-elicitation`）已归档。
- **建单命令**：
  `pnpm openspec:new ux-v10-engine-projection-and-showcase --issue 2026-12-29-03-ux-v10-projection-and-showcase --domain cockpit --count 1`
- **规格预算（严格过门禁）**：
  - `cockpit/projection`：3 `MODIFIED`（① `GET /bizsim/{methods,specimens}` + 5 样例 + `hasStudioModelData`；② `_run-settings.json` v1 `simulation_method` 接入 `init`/`new-case`；③ `studio.ts` 泛化 `MethodStudioModel` + `conditional_refs`）
  - `cockpit/workspace-ui`：1 `MODIFIED`（`SlotFactory` `'bizsim.studio.lab.host'` + UX v10 `GuidePage` 五引擎体验台 + `SettingsTab` / `conversation.input.left` / root `settings.section`）
  - 合计：**2 capabilities (`<= 2`)、4 requirements (`<= 4`)、4 blocks (`<= 6`)**，`class: contract`，`seam: ui`。
- **收口命令（原子归档 Change + 关闭本卡）**：
  重建 client/pack 后跑 `pnpm test:client:whole` + `pnpm verify:closeout` → `pnpm closeout -- --review-packet ux-v10-engine-projection-and-showcase` + 独立子代理双轴审查 → `pnpm closeout -- --apply ux-v10-engine-projection-and-showcase --issue 2026-12-29-03-ux-v10-projection-and-showcase --review agent --reviewer subagent:<id> --note "AC1: ...; ...; AC5: ..."`。
- **下一棒**：[Issue 04（Change 4/4 收官）](../../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md)。

## 方案与取舍

核查 `openspec/rejected/cockpit.md` 与 `openspec/rejected/platform.md`：
- **严守 `R-001` / `R-003` / `R-037` / `R-038` / `R-042`**：零改 `vendor/dsh/`、零运行时 npm 依赖、驾驶舱只读不写案、不动原生 composer、零 `#hex`、双语词典键 100% 对称。
- **采用官方 `SlotFactory`（同 `ui-settings-general`）**：由唯一 root 工厂 `'bizsim.studio.lab.host'` 唯一声明 `bizsim.studio.lab`，彻底消灭 `DecisionView` 与 `GuidePage` 双声明崩溃及无 `SessionProvider` 崩溃。
- **在 Change 3 一次备齐 5 份真样例**：5 套引擎后端已在 Change 1 落地，因此 Change 3 一次过完 5 份 `SPECIMEN_GATES` 并打通 `/bizsim/specimens`，Change 4 只需专注纯前端 5 套互动 Lab 与回执卡即可一次收官。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/projection`, `openspec/specs/cockpit/workspace-ui`
- 入口: `GET /bizsim/methods`、`GET /bizsim/specimens`、`GET/POST /bizsim/run-settings`、BizSim Web 驾驶舱（Guide 五引擎体验台 / Settings 推演设置 / DSH `settings.section` / `conversation.input.left`）
- 看到: `/bizsim/methods` 与 `/bizsim/specimens` 返回全部 5 套引擎与 5 份过 14 门禁真样例；`_run-settings.json` 持久保存 `simulation_method` 并驱动 `bsim init` 与 Web 新建案；`GuidePage` 通过唯一 `SlotFactory` 无错呈现 5 大生意体验台与 4 步老板流程图并退役旧文案；`SettingsTab`、`conversation.input.left` 与 root `settings.section` 完整呈现双语引擎选择
- 反例: 任一非 `what-if` 样例 `detail=studio` 报 HTTP 400；`GuidePage` 报 `SlotAssemblyError` 或启动报 `already declared`；L0 导入 L1 触发 `verify-client-domain-graph` 红灯；`_run-settings.json` 接受 `"custom"` 或污染 `POSTURE_FIELDS`；样例 `.md` 泄漏仓内路径反引号；双语字典缺键
- 证据面: `tests/lib/cockpit/specimen.spec.ts`、`tests/lib/run/run-settings.spec.ts`、`tests/contracts/cockpit-studio.spec.ts`、`tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-settings-client.spec.ts`、`tests/contracts/dsh-plugin-lifecycle.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、`tests/contracts/dsh-whole-client-settings-locale.vitest.ts`、`pnpm test:client:whole`、`pnpm verify:closeout`
- 明确不做: 不修改 `vendor/dsh/`；不在本卡实现 3 套新前端 Lab 与 `tool.call.toolview` 验算回执卡（归 Issue 04）；不引入第三方图表库；不在驾驶舱写案件文件

## Change map

- change_count: 1
- changes: ux-v10-engine-projection-and-showcase
- why_this_many: 本卡严格独占 `cockpit/projection` + `cockpit/workspace-ui` 两个 capability（4 `MODIFIED` requirements，严守 `MAX_DELTA_CAPABILITIES = 2` 与 `MAX_DELTA_REQUIREMENTS = 4`），一次闭环 5 引擎投影路由、5 份真样例、设置持久化与 UX v10 首屏壳层。
- not_split_because: 宿主投影路由、真样例与消费它们的 Guide/Settings 壳层强耦合，合为 1 个 Change 零孤立 API、零重复回归。
- landing_order: 3/4（承接 [Issue 02](2026-12-29-02-lead-discovery-and-pocket-elicitation.md)；归档后解锁收官棒 [Issue 04](../../issues/2026-12-29-04-ux-v10-five-labs-and-calc-receipts.md)）

## 验收标准

- AC1: 新增只读 `GET /bizsim/methods` 与 `GET /bizsim/specimens` 路由，泛化 `studio.ts` `MethodStudioModel` 与全引擎 `conditional_refs` 透传，以共享同构 `hasStudioModelData(studio)` 替换 `specimen.ts:146` 与 `specimen-store.ts:38`（保持 `verify-client-domain-graph` 零债务），同步更新 `specimen.spec.ts` 路由计数契约。
- AC2: 交付全部 4 份新真样例（`chain-expansion-cashflow`、`douyin-apparel-funnel`、`seasonal-goods-inventory`、`meituan-promo-mix`），连同 `cafe-payback` 共 5 份全量通过 14 道 `SPECIMEN_GATES` 且零仓内路径反引号。
- AC3: `_run-settings.json` 保持 `v: 1` 新增独立 `simulation_method`（仅 `'auto'` + 5 个注册引擎 ID，拒绝 `"custom"`，独立于 `SETTINGS_FIELDS`/`POSTURE_FIELDS`），双向接入 `lifecycle.ts` 与 `cockpit/new-case.ts`；在 `SettingsTab`、`conversation.input.left` 与 root 态 `settings.section` 上线双语引擎选择与目录视图。
- AC4: 在 `registration.tsx` 注册唯一 root 作用域 `SlotFactory` `'bizsim.studio.lab.host'`（声明 keyed `bizsim.studio.lab`）；`GuidePage` 升级为 UX v10 五引擎体验台（含 4 步老板白话流程、退役“不包含多期现金流”旧文案），在无 `SessionProvider` 场景零 `SlotAssemblyError`。
- AC5: 重建 client/pack 后全量通过双语键对齐校验、`pnpm test:client:whole` 与 `pnpm verify:closeout`。

## 落地关联

- change: `ux-v10-engine-projection-and-showcase` (archived 2026-12-30)
