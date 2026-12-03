---
status: 已结
opened: 2026-12-03
type: Feature
review: agent
reviewed: 2026-12-03
reviewer: subagent:91799935-25f2-4b6b-a397-cf8240cb69b6
review_note: RED pre-impl (cockpit-client 2 fails, cockpit-surface 1 fail, dsh-whole-client 1 fail); GREEN post-impl (121/121 client+doc specs, whole-client 1/1, test:page, test:page:dsh, live Chrome CDP 1280x820+390x844, coverage:gate, verify:fast 21/21); APPROVE by subagent:91799935
---

# Issue: Customize the conversation hero headline and preview badge for BizSim without editing vendor/dsh

## 问题与期望结果

启动 BizSim 插件后的 Web 首屏（空白新会话 / Hero 阶段）左侧边栏已经替换为 `BizSimMark` 与 `BizSim`，Hero 图标也已通过 `conversation.hero.brand.mark` 替换为 `BizSimMark`，但图标右侧的主标题与角标仍直接显示 DSH 原生文案：**`探索未至之境` `预览版`**（英文为 `Into the Unknown` `Preview`）。

期望结果：在不修改 `vendor/dsh` 只读源码（[CHARTER §1](../../CHARTER.md#1-the-host-is-the-skeleton)）的前提下，将空白会话 Hero 标题与角标调整为与商业推演（BizSim / Business Simulation Harness）产品定位一致的双语（`zh` / `en`）标题与标识，并在插件卸载/停用时干净回退回宿主原样。

## 当前情况

逐层核查 `vendor/dsh` 真实源码与 BizSim 客户端实现后的结论如下：

1. **当前 BizSim 已占用的品牌槽位**（[registration.mjs](../../packages/bizsim-pack/src/client/registration.mjs#L82-L96)、[helpers.mjs](../../packages/bizsim-pack/src/client/helpers.mjs#L114-L135)、[D41](../../docs/reference/decisions.md#d41)）：
   - `sidebar.brand.mark`（`priority: -1`）→ `BizSimMark`
   - `sidebar.brand.name`（`priority: -1`）→ `BizSimName`（`BizSim`）
   - `conversation.hero.brand.mark`（`priority: -1`）→ `BizSimMark`
2. **Hero 文案在 DSH 宿主的真实渲染路径**（[EmptyHero.tsx](../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/EmptyHero.tsx#L137-L157)）：
   - `HeroShell` 仅对图标声明了 `conversation.hero.brand.mark` 单槽位；
   - 紧随图标容器（`span.fishHitbox`）之后的兄弟节点 `span.titleGroup` 直接硬编码渲染两个 `<span>`：`t('hero.headline')` 与 `t('hero.preview')`，字面来自 `ui-conversation` 的 `conversation` 字典（[locales.ts](../../vendor/dsh/packages/client/ui-conversation/src/client/locales.ts#L77-L78)、[locales.ts#L458-L459](../../vendor/dsh/packages/client/ui-conversation/src/client/locales.ts#L458-L459)）。
3. **宿主原生扩展口核查结果（四条常见路径均不可用，构成宿主槽位缺口）**：
   - **Slot 机制**：`conversation.content` Factory（[apply.ts](../../vendor/dsh/packages/client/ui-conversation/src/client/apply.ts#L342-L355)）仅声明 `conversation.hero.brand.mark` / `workspace` / `agentPreset` / `options`，**无** `hero.headline` / `hero.title` / `hero.brand.name` / `hero.badge` 槽位；`ui-brand-official` 文档也明确记录官方当前仅提供 sidebar 槽位与 hero mark 槽位（[ui-brand-official README](../../vendor/dsh/packages/client/ui-brand-official/README.md#L32-L36)）。
   - **Factory / Chain / Main 接管**：`SlotCore.registerFactory` 禁止重复注册 `conversation.content`（[ui-slots/src/index.ts](../../vendor/dsh/packages/client/ui-slots/src/index.ts#L1032-L1035)）；`conversation.composer` 链在冷启动无会话时被 `fallbackOnly: sessionId === undefined` 跳过（[ConversationContent.tsx](../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationContent.tsx#L173-L177)）；`main.conversation` 下的 `conversation.header` 子槽由 `ConversationRoot` 独占声明，无法直接重声明。
   - **Locale 覆盖**：`LocaleRuntime.register` 显式禁止同一 `(ns, locale)` 二次注册，重注册 `'conversation'` 会抛 `locale namespace "conversation" already has locale "zh"`（[locale/src/client/index.ts](../../vendor/dsh/packages/client/locale/src/client/index.ts#L415-L418)）。
   - **配置 / 环境变量**：`ui-conversation` 配置项仅有 `busyEnter`（[ui-conversation/src/index.ts](../../vendor/dsh/packages/client/ui-conversation/src/index.ts#L17-L25)）；`DSH_CLIENT_TITLE` 仅在 Web 构建期作用于 `<title>` 与侧栏 `productTitle`（[AppFrame.tsx](../../vendor/dsh/packages/client/ui-layout/src/client/AppFrame.tsx#L233)），不作用于 Hero 标题。

## 未决问题

- none（2026-12-03 Owner 定稿）：
  1. **目标文案**：遵循 [cockpit-copy](../../docs/architecture/cockpit-copy.md)（`BizSim` 产品标识符保持英文，经验/产品描述中英双语），主标题为 `商业推演工作台`（`zh`）/ `Business Simulation`（`en`），右侧标识角标为 `BizSim`（`zh` / `en` 统一）。
  2. **技术路径**：严格不改 `vendor/dsh`，采用 **方案 B2**（以 `conversation.hero.brand.mark` 为锚点，通过 `[data-slot]` Anchor Contract + `SURFACE_CSS` 隐藏宿主 `.titleGroup`，在槽位内用 `display: contents` 同层渲染 `BizSimMark` 与双语标题组，零新增 `react-dom` 依赖）；同时在设计中记录「若上游 DSH 未来开放 `conversation.hero.title` 类单槽位，则退场 CSS 隐藏层并切回公开槽位」的退场条件。

## 下一步

1. `pnpm backlog:move 2026-12-03-hero-brand-headline --status 待落地`
2. `pnpm openspec:new cockpit-hero-brand-headline --issue 2026-12-03-hero-brand-headline`
3. 编写 `proposal.md` / `design.md` / `specs/cockpit/ui/spec.md` / `tasks.md`，先红后绿实现并完成单元/whole-client/真实浏览器端到端验证，独立审查后 `pnpm openspec:archive cockpit-hero-brand-headline --issue 2026-12-03-hero-brand-headline --close --review agent ...`。

## 方案与取舍

在**严格不改 `vendor/dsh`** 的约束下，排查到的绕弯路径与取舍如下：

| 方案 | 做法 | 优点 | 缺点与风险 | 结论 |
|---|---|---|---|---|
| **方案 B（推荐绕弯）：锚定 `conversation.hero.brand.mark` 槽位 + `[data-slot]` CSS 隐藏** | 利用 `ui-renderer` 明文契约的 `[data-slot="conversation.hero.brand.mark"]`（`display: contents`，[scoped-slots.tsx](../../vendor/dsh/packages/client/ui-renderer/src/client/scoped-slots.tsx#L1089-L1098)）：1）左侧栏 `sidebar.brand.mark` 继续用 `BizSimMark`，Hero 改挂专用 `BizSimHeroMark`；2）`SURFACE_CSS` 以 `span:has([data-slot="conversation.hero.brand.mark"] [data-bizsim-hero-mark]) + span { display: none }` 隐藏宿主 `.titleGroup`（同步移出视觉与无障碍树，不猜 CSS Module 哈希，不改 React 托管文本节点）；3）渲染自定双语标题+角标，有两种实现子路径：<br>- **B1（`createPortal` 到 `.headline`）**：借助 DSH Web Loader 已内置暴露的 `'react-dom'`（[seed.ts](../../vendor/dsh/packages/client/web/src/seed.ts#L33)）将标题组直接 portal 到 `.headline` 末尾，完美保留原 flex 折行与 hover 隔离；<br>- **B2（零新增 loader 依赖）**：在 `BizSimHeroMark` 内直接返回图标 + 标题组，配合 CSS 将外层 `fishHitbox` 设为 `display: contents` 并省略 `css.fish` 动画类，连 `react-dom` 都无需引入 | **零改动 `vendor/dsh`**；挂载/卸载与 DSH 槽位和 `ctx.effect` 严格同生命周期（`dispose()` 自动还原宿主原文）；双语切换走 `bizsim` 字典（[CHARTER §10](../../CHARTER.md#10-every-interface-string-is-bilingual-from-the-first-commit)）；`HeroShell` 悬停重渲染不会冲掉标题；真 DOM 可选中、无障碍干净 | 依赖 [EmptyHero.tsx](../../vendor/dsh/packages/client/ui-conversation/src/client/skeleton/EmptyHero.tsx#L137-L157) 当前相邻结构（`fishHitbox + titleGroup`）；需 E2E DOM 契约测试守护，并在上游开放正式 Hero 标题槽位后退场 | **当前最优绕弯方案**（优先 B1 或 B2） |
| **方案 C：CSS 变量 + 伪元素 `::after`** | 隐藏原 `.titleGroup` 两个子 `span`，通过 `ctx.locale` 订阅把 `--bsim-hero-headline` / `--bsim-hero-preview` 写到 `:root`，用伪元素 `content: var(...)` 展示 | 不需额外 DOM 或 `react-dom` | 伪元素文本不可选中，无障碍树支持差，窄屏折行与角标样式不如真 DOM 可控 | 次选，不如方案 B |
| **方案 A（长期终局）：向上游提需求等宿主加槽** | 在 `EmptyHero` / `conversation.content` 增设 `conversation.hero.title` 单槽位，待后续 vendor bump 后接入 | 100% 原生契合 [D41](../../docs/reference/decisions.md#d41)，无内部 DOM 结构假设 | 当前 pinned `dsh-v0.2.1-rc.5` 不改 `vendor/dsh` 无法落地 | 长期退场目标，可与方案 B 衔接 |
| **否决项 D：直接 `ctx.locale.register('conversation', ...)`** | 覆写 `conversation` 字典 | — | `LocaleRuntime.register` 对同 `(ns, locale)` 显式抛错，不可行 | 否决 |
| **否决项 E：运行时 Monkey-patch `LocaleRuntime.dicts`** | 在客户端强改 `ctx.locale.dicts.get('conversation')` 私有 `Map` | — | 依赖 TS `private` 编译后私有属性，一旦上游改为 `#dicts` 或压缩即崩溃，且与测试假上下文不兼容 | 否决 |
| **否决项 F：全局 `MutationObserver` 改写 `textContent`** | 扫描 `document.body` 替换 `"探索未至之境"` | — | 与 React 重渲染（如 `HeroShell` 悬停切 state）打架闪烁，性能与卸载清理差 | 否决 |
| **否决项 G：`conversation.composer` 链或 `main.conversation` 整块接管** | 替换整条输入区或主面板 | — | 冷启动 `sessionId === undefined` 时 `conversation.composer` 被 `fallbackOnly` 跳过；接管 `main.conversation` 会丢失或被迫复制宿主骨架与 `conversation.header` | 否决 |

## 验收标准

- AC1（若采用方案 B；采用方案 A 则待 vendor bump 后对应验证）：Web 端未发送首条消息的空白会话 Hero 阶段，不再可见或向无障碍树暴露 DSH 默认的 `探索未至之境` / `预览版`（及英文 `Into the Unknown` / `Preview`），而是展示经确认的 BizSim 中英文标题与标识。
- AC2：所有新增用户可见文案全部收敛到 `packages/bizsim-pack` 的 `bizsim` 双语字典（`dictionaries-zh.mjs` 与 `dictionaries-en.mjs` 键集一致），随语言切换实时更新；客户端组件不出现硬编码 CJK 字面量。
- AC3：`vendor/dsh` 保持完全只读零改动（`pnpm verify` 的 `vendor` 与 `host-boundary` 门禁全绿）；且在左侧栏 `sidebar.brand.mark` / `sidebar.brand.name` 与插件卸载（`dispose()`）场景下不产生串台或残留。

## Change map
- change_count: 1
- changes: cockpit-hero-brand-headline
- why_this_many: one contract — extending BizSim brand identity in `cockpit/ui` from the sidebar into the blank-session Hero headline without touching `vendor/dsh`
- not_split_because: Hero component, `SURFACE_CSS` hiding/layout rules, bilingual dictionary keys, and contract/E2E tests form one atomic `cockpit/ui` behavior delta
- landing_order: 1/1

## 落地关联

- change: `cockpit-hero-brand-headline` (archived 2026-12-03)
- AC1: `tests/contracts/dsh-whole-client.vitest.ts` + `tests/contracts/cockpit-surface.spec.mjs` + `runtime/e2e/hero-brand-check/{hero-zh.png,hero-390.png}` + `pnpm test:page:dsh`（真实 `EmptyHero` DOM 与无头 Chrome `1280x820`/`390x844` 验证 `商业推演工作台` / `Business Simulation` + `BizSim` 可见且宿主 `.titleGroup` 为 `display: none`、`offsetParent === null`）
- AC2: `tests/contracts/cockpit-client.spec.mjs :: locale JSON is display metadata while the client dictionaries hold the UI copy` + `every static dictionary key resolves and no CJK literal lives outside the zh dictionary` + `conversation.hero.brand.mark renders BizSimMark and localized hero title/badge while sidebar.brand.mark stays mark-only`
- AC3: `pnpm verify:fast`（含 `vendor`、`host-boundary`、`docs-links`）+ `tests/contracts/dsh-plugin-lifecycle.spec.mjs`（单纤维 `dispose()` 卸载 `<style id="bizsim-surface">` 并清理全部槽位）+ `tests/contracts/dsh-whole-client.vitest.ts`（侧栏 `sidebar.brand.mark` / `sidebar.brand.name` 隔离与 `EmptyHero` 宿主槽位渲染），归档提交后跑通 `pnpm export-dist && pnpm test:mutants --record-baseline && pnpm verify --strict-warnings`
