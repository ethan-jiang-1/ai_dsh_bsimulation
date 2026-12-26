---
status: 待落地
opened: 2026-12-26
type: Feature
---

# Issue: UX v9：左上角中英品牌锁标、首屏反魔术可信机制与 3 秒原生成品标本

> 研究来源：[2026-12-26-first-run-trust-and-brand-ux](../research/2026-12-26-first-run-trust-and-brand-ux/README.md)（含完整源码/像素审计与 [`ux/index.html`](../research/2026-12-26-first-run-trust-and-brand-ux/ux/index.html) 交互对照原型）

## 问题与期望结果

首次打开 BizSim 的中国中小企业主（小老板）在 60 秒内遇到两处核心体验断点：
1. **左上角品牌纯英文疏离**：`sidebar.brand.name` 当前硬编码输出英文 `BizSim`，在中文界面缺少一眼可见的中文业务归属感。
2. **首屏「黑盒魔术感」与信任赤字**：Hero 副文案写「自动算清账」，且第三张卡「1 分钟看完整示例」点击后会直接 `submit()` 发起一轮 5–15 分钟的真实 LLM 推演；新用户在交出真实商业计划书前，既看不懂系统背后凭什么靠谱（与普通聊天 AI 的区别），也无法零等待先看一眼最终成品长什么样。

**期望结果**：
- 在不改 `vendor/dsh` 且遵守全部 `R-NNN` 护栏的前提下，中文界面左上角 `sidebar.brand.name` 升级为单行双语锁标 `商业推演 · BizSim`（英文界面保持 `BizSim`、56px 折叠态保持图标）。
- **主对话 Tab 保持极净不堆砌**：不往主对话 Hero 塞入多行胶囊或折叠大卡；只精炼 1 句去魔术副标题 + 写实化接待台微卡，把「**推演原理与示例**」独立到一个宽敞的 `main` 主页面（`key: 'bizsim-guide'`）。
- **入口结构采用推荐 `IA-1`**（若用户原型实测偏好 `IA-2`，仅切换左侧挂载槽位）：在左下角原生 `sidebar.footer.action`（设置正上方，天然不抢顶部高频区且支持 56px 折叠图标）放安静入口 `ⓘ 推演原理与示例`（首次 0 案件带极淡提示点，点过即消），同时在主 Tab `conversation.hero.options` 留一条极轻文字链 `怎么推演？↗` 双路直达独立页面。
- 新增一份随包固化、通过 `bsim check` 全门禁校验的只读黄金标本推演包，并通过 Host 只读端点与原生 `DecisionView` 渲染，把第 3 张示例卡诚实化升级为「**3 秒看真实推演成品**」（零等待、零 Token、零工作区写入、支持真实滑块试算），标本顶栏提供「用我的计划书开始」与「亲手跑一遍此示例」双出口。

## 当前情况

- `packages/bizsim-pack/src/client/contract/brand.tsx` 的 `BizSimName()` 硬编码 `BizSim`，未走双语字典；`docs/architecture/cockpit-copy.md` 第 6 条将产品名整体设为不翻译。
- `packages/bizsim-pack/src/client/contract/helpers.tsx` 与 `packages/bizsim-pack/src/client/intake/quickstart.tsx` 的首屏仅呈现流程口号与 3 张行动卡，且 `runSampleDemo()` 直接调用 `inputActions.submit()` 发起真推演。
- 研究题 `2026-12-26-first-run-trust-and-brand-ux` 已完成 `SidebarRoot.module.css` 精确宽度测算（展开可用宽 ~151–171px、单行高 `24px`）、PAIR/NN/g/Glass-Box 范式调研、3 方案对比、Owner 定案及可交互 HTML 对照原型。

## 未决问题

- 无未决架构问题；交互细节已通过 [`ux/index.html`](../research/2026-12-26-first-run-trust-and-brand-ux/ux/index.html) 固化，待进入 OpenSpec 变更逐片实现。

## 下一步

1. 按 `Change map` 依次开启两个串行 `contract` 变更：`brand-bilingual-and-anti-magic-hero` → `native-readonly-specimen-case`。
2. 每个变更各自补齐契约测试与前端构建验证后归档；全部归档后同步收口本卡与研究题。

## 方案与取舍

已排查 `openspec/rejected/cockpit.md` 与 `openspec/triggers.md`：
- **命中并严格遵守 `R-037` / `R-038` / `R-044` / `R-045`**：拒绝在前端包内手写静态影子 What-If 弹窗（`R-038`）或让浏览器扫描 `runs/`（`R-037`），改由随包内置一份经 `bsim check` 校验的真实只读标本包（`packages/bizsim-pack/scaffold/specimen/case-coffee-pilot/`），利用 `R-044` 已允许的受控只读 `isRunDir` 投影通道（`/bizsim/projection?run=...` + `detail=studio`）加极薄只读元信息端点 `GET /bizsim/specimen`，直接复用原生 `DecisionView` 渲染，零工作区污染（`R-045`）。
- **遵守 `R-039` / `R-040` / `R-041` / `R-042`**：不新增独立新建表单（`R-039`）；品牌仅走原生 `sidebar.brand.name` 且不碰 `document.title`（`R-040`）；不替换 `sidebar.right.tab.guide`（`R-041`，也因此淘汰方案 C）；所有双语文案全走 `dictionaries-{zh,en}*.ts` 与 `--dsw-*` token（`R-042`）。
- **淘汰方案说明**：
  - 淘汰左上角 `商演 · BizSim`（中文易误读为「商业演出」）与 `商业推演工作台 · BizSim`（~150px 贴近 240px 侧栏裁切线）；选定 `商业推演 · BizSim`（~108px，24px 单行无裁切）。
  - 淘汰方案 IA-4（把 4 胶囊与展开卡全挤在主对话 Tab，造成首屏视觉过载让老板不知所措）与 IA-3（混进「案件」空态，违背用户直觉）；推荐 **IA-1（极净主 Tab + 左下角 `sidebar.footer.action` 入口 + 独立 `main` 页面「推演原理与示例」+ `hero.options` 轻文字链）**，保留 **IA-2（左上角 `sidebar.panellist` 独立导航 Tab）** 作为同构备选（两者底层 `main` 页面 100% 相同）。
- **触发器核验**：不触发 `T-007`/`T-009`/`T-028` 等挂起项。

## OpenSpec 落点

- capability: `openspec/specs/cockpit/ui/spec.md`, `openspec/specs/cockpit/projection/spec.md`
- 入口: DSH Web 左栏与空白 Lead 会话（`sidebar.brand.name`、`sidebar.footer.action` 或 `sidebar.panellist`、独立 `main` 面板 `bizsim-guide`、`conversation.hero.brand.mark`、`conversation.hero.options`、`conversation.input.dock`）、原生只读 `DecisionView` 及 Host HTTP `GET /bizsim/specimen`
- 看到:
  1. `zh` 模式下左上角显示单行 `商业推演 · BizSim`（`en` 显示 `BizSim`），56px 折叠态仅显示图标不溢出；
  2. 主对话 Tab 保持极净无原理堆砌（仅 1 句去魔术副文案 + `hero.options` 轻链 + 写实化 3 张微卡），点击左下角 `sidebar.footer.action`「推演原理与示例」（或 `hero.options` 轻链）切入独立的宽敞 `main` 主页面，清晰呈现 4 道硬机制（对比普通聊天 AI）与 5 步走法，且支持一键返回新对话；
  3. 点击「3 秒看真实推演成品」零等待在原生只读 `DecisionView` 打开社区咖啡 10 店扩张黄金标本（可拖动试算滑块、不写工作区、顶部带「用我的计划书开始」与「亲手跑一遍此示例」双出口）。
- 反例:
  1. `zh`/`en` 字典缺键或组件内出现硬编码 CJK；
  2. `BizSimName` 出现两行换行导致在 `height: 24px` 侧栏行裁切，或在 `en` 下泄漏中文；
  3. 主对话 Tab 重新堆叠大量说明卡片造成拥挤，或 56px 折叠态左下角入口文字溢出；
  4. 点击示例成品触发 `inputActions.submit()` 烧 Token，或向用户工作区 `runs/` 写入任何文件，或绕过原生 `DecisionView` 另建影子弹窗；
  5. 随包标本未能通过 `bsim check` 或 `buildProjection`/`buildStudioDetail`。
- 证据面: `tests/contracts/cockpit-client.spec.ts`、`tests/contracts/dsh-whole-client-assembly.vitest.ts`、新增只读标本 `bsim check` + `/bizsim/specimen` 投影契约测试、`pnpm verify`、`pnpm test:client:whole`、`pnpm test:page:dsh`
- 明确不做: 不修改 `vendor/dsh`；不接管 `document.title`；不替换 `sidebar.right.tab.guide`；不在前端包内手写影子 What-If 弹窗；不在用户工作区自动生成或写入示例 `runs/` 目录。

## 验收标准

- **AC1**：`zh` 界面 `sidebar.brand.name` 渲染单行双语锁标 `商业推演 · BizSim`，`en` 界面渲染 `BizSim`；不引入组件内硬编码中文；`docs/architecture/cockpit-copy.md` 第 6 条同步修订且 `cockpit-client.spec.ts` 字典对等测试全绿。
- **AC2**：主对话 Tab 保持极净（零原位原理卡片堆砌，仅优化 1 句去魔术副文案、接待台写实副文案及 `conversation.hero.options` 极轻跳转链 `怎么推演的？↗`）；左下角原生 `sidebar.footer.action` 提供「推演原理与示例」入口，首次 0 案件未读态带温和轻高亮与提示点，点击一次或已有历史案件后自动静默为次级行，56px 折叠态自动收敛为图标 + Tooltip 不溢出。
- **AC3**：点击入口通过 `ctx.layout.selectPanel('bizsim-guide')` 打开独立的 `main` 主页面，包含：① 可点选 4 步的「计划书透明解剖」三栏对照（直观展示缺数标红、程序重算抓出 14 个月 vs 19.0 个月算账漏洞、CFO 反对与红队止损线、老板 3 处拍板节点）；② 4 条硬约束速览；③ 三列本地资料安全、机密禁联网与 5–15 分钟耗时诚实边界条；④「3 秒体验成品试算台」与「开始我的推演」双出口，且在 390px 窄屏与明暗主题下无溢出。
- **AC4**：`packages/bizsim-pack/scaffold/specimen/case-coffee-pilot/` 为合法受控只读推演包，在自动化测试中通过 `bsim check`、`buildProjection` 与 `buildStudioDetail` 校验，且打包产物包含该标本目录。
- **AC5**：Host 暴露只读 `GET /bizsim/specimen`，客户端点击接待台第 3 卡「3 秒看真实推演成品」或原理卡内 CTA 后，零等待、零 LLM 调用、零工作区写入地通过原生只读 `DecisionView` 呈现该标本（含可交互 What-If 滑块与顶部双出口）。
- **AC6**：在隔离开发环境通过 `bash tools/dev/gui.sh --restart --verify` 启动实测，并跑通 `pnpm build:pack`、`pnpm test:client:whole` 与 `pnpm verify:fast`。

## Change map

- change_count: 2
- changes: brand-bilingual-and-anti-magic-hero, native-readonly-specimen-case
- why_this_many: 变更 1 纯属前端品牌/首屏渐进披露与词表契约（零 Host/脚手架改动，可独立验证与交付）；变更 2 涉及随包黄金标本脚手架、Host 只读 `/bizsim/specimen` 路由及原生 `DecisionView` 只读接入（跨越 `cockpit/projection` + `cockpit/ui` + 打包资产），拆为两片能保持每片验收边界清晰、回归面最小。
- not_split_because: 变更 1 内的左上角双语锁标、去魔术副文案与可折叠机制条同属首屏认知统一改动且共用同一套字典与 `cockpit/ui` 契约；变更 2 内的随包标本、只读端点与原生视图入口构成单一可验证闭环，拆开会导致半成品死链。
- landing_order: brand-bilingual-and-anti-magic-hero → native-readonly-specimen-case
