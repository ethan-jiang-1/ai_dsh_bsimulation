---
status: 已结
opened: 2026-12-26
type: Feature
review: agent
reviewed: 2026-12-26
reviewer: subagent:0cf5971f-c383-4bdb-aa67-aa095910ccdb
review_note: AC1: packages/bizsim-pack/src/client/contract/trust-proof.ts + src/client/decision/dossier-sections.tsx + tests/contracts/cockpit-documents.spec.ts; AC2: packages/bizsim-pack/src/client/decision/charts.tsx + tests/contracts/cockpit-charts-whatif.spec.ts + probes/e2e/dom-replay.ts; AC3: packages/bizsim-pack/src/cockpit/projection.ts + src/client/expert/tool-views.tsx + src/client/process/process.tsx + src/client/decision/brief.tsx + tests/lib/cockpit/projection-v9.spec.ts; AC4: packages/bizsim-pack/src/shared/executive-brief-export.ts + src/lib/pack.ts + src/cockpit/routes.ts + src/client/contract/clean-export.ts + src/client/doc-actions/doc-actions.tsx + tests/lib/delivery/executive-brief-export.spec.ts + pnpm test:client:whole + pnpm test:page + pnpm test:page:dsh + pnpm verify --strict-warnings (32/32).
---

# Issue: 决策台四项验真凭证、视觉诚实、进行中自愈透明与干净一页纸外发（#6/#7/#8/#14）

> 研究来源：[live-run-reliability-and-trust-ux](../../research/2026-12-26-live-run-reliability-and-trust-ux/README.md) · [定稿底稿](../../research/2026-12-26-live-run-reliability-and-trust-ux/live-run-reliability-and-trust-ux.md)

## 问题与期望结果

把后台扎实的门禁、算账、盲评与回执防线兑现成经营者在界面上看得见、点得开、带得走的信任资产，解决四类感知落差：
1. **决策台缺少可核验凭证与残留工程串（`#6`）**：首屏仅一行拥挤小字，`EvidenceCoverageBar` 不能页内展开 `B-*` 明细，拍板区直出 `frame_run · confirm · confirmed` 等英文枚举；
2. **削弱信任的视觉失真与风险后置（`#7`）**：`SensitivityTornado` 在跨量纲或单行时把未达标指标也画成 100% 满格绿条；专家卡小写 `cfo`/`cmo`/`ops` 且缺正面依据、`basis_refs` 芯片与盲评直达；`not_done` 与 `criticalOpenBlocksAdopt` 远离拍板区；
3. **进行中工具卡与过程页干瘪（`#8`）**：`BizSimToolCard` / `ExpertToolCard` 只显计数或状态，“先拦下错误再修正通过”的自愈记录全藏在折叠技术明细里；
4. **「复制一页纸」暴露机器语法（`#14`）**：原样复制含 `<!-- bizsim:brief:start -->`、`brief_digest`、`conditional_go` 与 `(protocol: revise)` 的审计稿，不适合直接发合伙人或董事会。

期望结果：用真实门禁驱动的四项验真凭证、诚实图表与贴身红线、零闪烁自愈透明进度、以及共享 `pack.ts` 纯核心的干净一页纸外发，全面提振经营者信心。

## 当前情况

- 决策台区块与图表位于 [dossier-sections.tsx](../../../packages/bizsim-pack/src/client/decision/dossier-sections.tsx)、[charts.tsx](../../../packages/bizsim-pack/src/client/decision/charts.tsx)、[brief.tsx](../../../packages/bizsim-pack/src/client/decision/brief.tsx)。
- 进行中工具卡与过程页位于 [tool-views.tsx](../../../packages/bizsim-pack/src/client/expert/tool-views.tsx) 与 [process.tsx](../../../packages/bizsim-pack/src/client/process/process.tsx)。
- 既有双语人读渲染器已位于 [pack.ts](../../../packages/bizsim-pack/src/lib/pack.ts)（`bsim pack`）；客户端复制入口位于 [doc-actions.tsx](../../../packages/bizsim-pack/src/client/doc-actions/doc-actions.tsx)。
- 对应调研结论 `#6`、`#7`、`#8`、`#14` 已定稿并通过定性前对抗自审（取消重复的 `bsim brief --export-clean` 动词，统一复用 `pack.ts`），本卡停在 `推敲中` 供用户 Review。

## 未决问题

- 请确认首屏「四项验真凭证」采用「**单行紧凑摘要条 + 按需展开抽屉**」，保持决策台克制不堆成工程后台。
- 请确认「复制一页纸」强制保留四项诚实核验页脚（算账性质、盲评与分歧数、缺失证据数、`not_done` 推演边界），次级菜单保留「复制原始审计稿」。

## 下一步

用户审阅确认且依赖投影字段就绪后，执行 `pnpm backlog:move 2026-12-26-06-cockpit-trust-proof-and-clean-export --status 待落地`，按顺序开启 `live-projection-and-tool-cards` → `decision-trust-proof-and-clean-export`。

## 方案与取舍

- **`#6` + `#7` 四项验真凭证、人话拍板与视觉诚实**：
  - 在 `packages/bizsim-pack/src/client/contract/` 下沉淀单一纯函数 `deriveTrustProof(projection, studio)`（100% 由真实门禁与回执派生；显式识别 `specimen.readonly === true && session_id === null` 时第 3/4 项呈现「静态内置示例 · 结构与公式离线验真」中性态，绝不误亮告警）；
  - 首屏单行紧凑「四项验真凭证」条 + 按需展开抽屉；`EvidenceCoverageBar` 页内按「已核实 / 含条件假设 / 显式缺失」三组直看 `B-*`；数字统一带「程序重算 / 含条件假设 / 计划书自报 / 定性估算」徽标；`DossierDecisionSection` 全双语人话化（`DEC-001` / `call_id` 收作角标/悬停）；
  - `SensitivityTornado` 仅在同量纲组存在 `>= 2` 条可比 `delta` 变动时画对比条；跨量纲或单行（覆盖全部 5 类 `EFFECT_KINDS` 含 `ending_cash`）退化为「关键变量与阈值卡」（未达硬约束时色+文双标）；
  - `PanelSpectrumMatrix` 双语规范席位名，补 `top_strengths` / `top_risks` / `kill_criteria` / `basis_refs` 芯片，在线态直达独立盲评会话（示例态隐藏死按钮并注明）；`instrument.not_done` 与 `criticalOpenBlocksAdopt` 紧贴拍板区与 `adopt` 选项旁。
- **`#8` 进行中现场透明度与自愈摘要**：
  - 主投影 `RunProjection.reliability.validation` 补 `hooks_passed` / `hooks_total` / `findings_by_severity`，并透出 breaker `kind` / `gate`（零二次请求）；
  - `BizSimToolCard` 直读工具返回值展示前 2 项重算值及 `hints[]` 人话问题分类；`ExpertToolCard` 结合被动投影缓存补齐 `critic` 与 `validator` 摘要（流式阶段保持稳定骨架零闪烁）；
  - `process.tsx` 折叠 `<details className="bsim-tech">` 上方增加一行「本轮门禁拦截并自动修正 N 次」与实时重试/熔断提示（门禁码留折叠明细，严守 `R-042`）；`BriefPulse` 清晰三段脉冲。
- **`#14` 干净一页纸共享外发（零第二真源）**：
  - 落盘 `deliverables/FINAL.md` 严守 `R-018` 审计结构不动；将 `pack.ts` 纯渲染核心抽离至 `packages/bizsim-pack/src/shared/` 下的 `executive-brief-export.ts`（支持 `one_pager | board_memo | full_pack`，联动 `posture.output`），同时驱动 `bsim pack`、`GET /bizsim/final?run=<abs>&format=clean` 与 Layer-0 `packages/bizsim-pack/src/client/contract/` 复制辅助；
  - 剔除 HTML 注释、64 位哈希与英文枚举，强制保留四项诚实核验页脚；保障冷缓存及 `schema < 9` / `not_ready` 优雅回退原始 `FINAL.md`；主按钮「复制一页纸」，更多菜单保留「复制原始审计稿」。
- **禁区与触发器核对**：守住 [R-018](../../../openspec/rejected/agent.md#r-018)、[R-034](../../../openspec/rejected/artifacts.md#r-034)、[R-035](../../../openspec/rejected/artifacts.md#r-035)、[R-037](../../../openspec/rejected/cockpit.md#r-037)、[R-042](../../../openspec/rejected/cockpit.md#r-042)（双语词典、宿主主题变量、主流程不倾倒原始门禁码）、[R-049](../../../openspec/rejected/repo.md#r-049) 与 `verify-client-domain-graph`。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/projection/spec.md`, `openspec/specs/cockpit/decision-ui/spec.md`, `openspec/specs/cockpit/live-ui/spec.md`, `openspec/specs/artifacts/decision-brief/spec.md`
- 入口: 决策台首屏凭证条/敏感性区/专家席/拍板区、过程页与工具卡、`/bizsim/final?format=clean`、「复制一页纸」按钮与 `bsim pack`
- 看到: 首屏可展开核验四项真实凭证且无英文工程枚举泄露；跨量纲或单行不再画虚假 100% 绿条；拍板旁直见边界与红线锁定；进行中工具卡与过程页说人话显自愈；「复制一页纸」贴出无注释/无哈希/带诚实页脚的商务双语简报
- 反例: `cafe-payback` 只读示例误亮红黄验真告警；跨量纲指标画出满格绿条；`process.tsx` 主视图倾倒原始门禁码；复制一页纸含 `<!-- bizsim:brief:start -->` 或 `conditional_go`；冷缓存打开旧案点复制报空或报错；客户端同层跨模块违规导入触发 `verify-client-domain-graph` 变红
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/cockpit-charts-whatif.spec.ts`、`tests/contracts/cockpit-state-honesty.spec.ts`、`tests/contracts/cockpit-documents.spec.ts`、`tests/contracts/dsh-whole-client-decision.vitest.ts`、`tests/contracts/dsh-whole-client-intake-expert.vitest.ts`、`tests/contracts/locale-copy-truth.spec.ts`、`tests/lib/delivery/pack.e2e.ts`、`pnpm test:client:whole`、`pnpm test:page:dsh`、`pnpm verify`
- 明确不做: 不改 `vendor/dsh/`、不改落盘 `deliverables/FINAL.md` 的 `R-018` 结构头、不另造第二套外发渲染器或重复 CLI 命令、不放装饰性无门禁背书绿勾、优先 `MODIFIED` `cockpit/decision-ui` 与 `cockpit/live-ui` 既有需求

## 验收标准

- **AC1**：`deriveTrustProof` 统一派生四项真实凭证（对 `cafe-payback` 只读示例输出诚实中性态）；首屏单行紧凑凭证条支持展开抽屉；`EvidenceCoverageBar` 支持页内查看三组 `B-*` 明细；拍板区彻底双语人话化（`DEC-001` / `call_id` 收作角标/悬停）。
- **AC2**：`SensitivityTornado` 仅对同量纲 `>= 2` 条可比 `delta` 画对比柱，其余（覆盖全部 5 类 `EFFECT_KINDS` 含 `ending_cash`）退化为诚实阈值卡（色+文双标）；`PanelSpectrumMatrix` 展示双语席位名与双面依据/芯片及在线会话直达（示例隐藏死按钮）；`not_done` 与 `criticalOpenBlocksAdopt` 紧贴拍板区/选项旁。
- **AC3**：主投影补 `validation` 计数与 breaker `kind`/`gate`；`BizSimToolCard`、`ExpertToolCard`、`BriefPulse` 与 `process.tsx` 自愈一行摘要均零二次请求、无流式闪烁、严格遵守 `R-042`。
- **AC4**：抽离 `pack.ts` 纯渲染核心驱动 `bsim pack`、`GET /bizsim/final?format=clean` 与 Layer-0 复制辅助（无注释/无哈希/无英文枚举、含四项诚实页脚、冷缓存与旧案优雅回退、次级保留「复制原始审计稿」）；`pnpm test:client:whole`、`pnpm test:page:dsh`、`pnpm verify` 全绿。

## Change map

- change_count: 2
- changes: live-projection-and-tool-cards, decision-trust-proof-and-clean-export
- why_this_many: 按观察面与 `R-049` 增量上限收紧为 2 个 `standard` 变更（100% 保留 AC1–AC4）：① 进行中投影计数、工具卡与自愈摘要（`cockpit/projection` + `cockpit/live-ui`）；② 决策台四项验真、视觉诚实与干净一页纸共享外发（`cockpit/decision-ui` + `artifacts/decision-brief`）。
- not_split_because: 共同交付面向经营者的信服感表达与交付外发体验，共享双语词典与客户端 Layer-0 契约，各片 `<= 2` 个 capability。
- landing_order: live-projection-and-tool-cards → decision-trust-proof-and-clean-export

## 落地关联

- change: `live-projection-and-tool-cards` (archived 2026-12-26)
- change: `decision-trust-proof-and-clean-export` (archived 2026-12-26)
