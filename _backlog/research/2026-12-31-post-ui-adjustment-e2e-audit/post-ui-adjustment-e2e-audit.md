---
topic: post-ui-adjustment-e2e-audit
intent: 把 2026-12-30/31 界面调整后的真实 E2E 走查发现按机制归并，先弄清情况，不直接开单修 bug
---

# E2E 走查活文档（2026-12-31）

## 口径

- 对象：`packages/bizsim-pack` 当前工作树；2026-12-30/31 的 GuidePage、入口三卡、中文文案、5-engine 展示等调整之后。
- 环境：隔离 E2E sandbox（`runtime/workspaces/e2e-sandbox`），`bash tools/dev/gui.sh --e2e --restart --json --verify` 后的 3133 端口；不碰 3080、不写全局 home。
- 数据：sandbox 内已有 14 个案件；既有 fixture 的 session 链接多数是 unlinked/stale。为观察真实 Decision Desk，只在本轮 disposable sandbox 里用 `POST /bizsim/session/enter` 把一个已有非空测试会话绑定到 `case-story-decision-reviewed`，并在 runtime 下复制案件做漂移/接受测试。
- 方法：真实浏览器（Playwright + 系统 Chrome）逐页打开；同时看 DOM、网络、截图、console、`ariaSnapshot`、投影数据；截图在 `runtime/reports/ui-sweep/e2e-audit-20261231/`，不进库。
- 本轮只改 runtime sandbox：新增 `case-audit-drift-1..4` 四个 disposable 副本、在 `case-story-decision-reviewed` / `case-story-quick-reviewed` 上接受过 pack、绑定过一个非空测试会话、切过中英文 locale。没有改产品源码；未来复跑前可按需要清掉这些 sandbox 变化。
- 这里只记录“看到什么、如何复现、像什么机制”，不把发现直接当 bug 修；结论成熟后再决定归并和卡。

## 本轮逐页覆盖

| 面 | 入口/状态 | 结论 |
|---|---|---|
| 空白首屏 | 新 browser context、无 workspace 选择 | 能打开，但先要求选工作区；见“未归类摩擦” |
| 首屏三卡 / idea / 草稿 | `开始新推演` → 从商业设想起步 → 输入 → 清空草稿 → 打开 Guide 再返回 | idea 切换 placeholder 与 focus、草稿清空、草稿跨 Guide 往返保留均正常 |
| Guide 1–5 | 三个 specimen、Gate 2 三个子 tab、Gate 3 压力代入、Gate 5 证据链/拍板/完整简报 | 量纲 A1/A1b、干净链接 A3；其余门禁/交互能加载 |
| Cases hub | 全部/待你决定/进行中/已关闭、搜索、预览、Esc、刷新 | 正常；过滤口径和 malformed 归属见“未归类摩擦” |
| 案件只读简报 | decision/quick/closed/draft/blocked/malformed | A2、A4、B4；正常案件能看 Brief/Process/设置 |
| Process | 阶段、席位、技术明细展开 | 结构正常；`check:all` 失败记录可见 |
| Decision Desk | 非空会话绑定到 decision-reviewed 后进入 | 能显示全量依据/评审/候选/拍板；与右侧 Brief 同步 |
| Settings | pace/evidence/output、自定义留空、locale 中英切换 | 自定义留空不落盘；locale 切换生效，Guide 英文 UI 无残留 UI 中文（specimen 数据仍中文） |
| 文档面 | BASIS.md、FINAL.md、完整/洁净简报、操作菜单“复制一页纸” | 能打开；“已复制”状态可见；Guide 干净链接另见 A3 |
| DSH 页面 | 通用设置、模型、远程连接、账号菜单 | 能打开；远程连接因本轮多次 browser context 出现多条离线 session（测试痕迹，不是产品发现） |
| 390px | 首屏、Guide 1–5 | 无水平溢出；移动端 Guide 首屏主要是门禁导航，内容需下滚（观察） |
| 网络/console | 首屏→Cases→预览→案件→Guide→返回 | 当前 host 无 4xx/console error |
| 自动基线 | `pnpm test:client:whole`、`pnpm test:page` | 通过（详见“本轮验证基线”），未覆盖本轮实页语义问题 |

## 发现（按机制族，不按单页）

### A1 · Causal What-If 敏感度排行把“主指标差额”用成了“输入变量单位”

**页面**：GuidePage → 第 2 关 → What-If 因果引擎 → “哪个假设最影响成败（单因素影响排行）”。

**复现**（三个 specimen 都在）：

| specimen | 排行项 | 页面显示 | 同页第 3 关/账本的真实 KPI 单位 |
|---|---|---|---|
| `bp-hardtech-mfg` | 产线良品率（ratio） | `波动影响 130052000.0%` | `130.1 万 CNY` |
| `bp-hardtech-mfg` | 稳态月订单需求量（unit/month） | `波动影响 1,483,600 unit/month` | `148.4 万 CNY` |
| `bp-ai-saas-launch` | 月客户流失率（ratio） | `波动影响 32996343.1%` | 现金 KPI，CNY |
| `bp-ai-saas-launch` | 上线后月新增付费客户（customer/month） | `波动影响 3,343,425.32 customer/month` | 现金 KPI，CNY |
| `bp-chain-expansion` | 门店综合毛利率（ratio） | `波动影响 76320000.0%` | 现金 KPI，CNY |

**像什么机制**：`runCausalTornado` 的 `swing = abs(kpiHigh - kpiLow)` 是 summary KPI 的差额，但该行 `unit` 写成输入节点 `node.unit`；渲染器 `formatCausalAmount(row.swing, row.unit)` 再按输入单位格式化。于是 ratio 输入把现金差额乘 100 再加 `%`，count 输入把现金差额标成 `unit/month`/`customer/month`。这不是一处文案错，而是 **量纲语义在数据产生处就带错了**；同数据在第 3 关的敏感性排行里显示为 CNY，能互相对照。

**源码线索**：`packages/bizsim-pack/src/shared/methods/what-if-causal.ts:1131`（`unit: node.unit`）与 `:1138`（`swing`）；`packages/bizsim-pack/src/client/decision/what-if-causal-lab.tsx:284`（渲染）。`WhatIfCausalLab` 也挂在真实案件的 studio lab 上（`decision/studio-labs.tsx:228`），不只 GuidePage。

**初判**：先作为量纲契约族研究；需要确认所有 `studio`/case 入口是否同样受影响，以及是否应把 tornado 行明确拆成 `kpi_unit` 与输入单位。

### A1b · 同一量纲族：复合单位被截成货币基单位，Gate 1 与 Gate 2 的数值格式也不一致

**观察**：

- 第 2 关 `formatCausalAmount` 对 CNY 一律取 `unit.split('/')[0]`（`what-if-causal-lab.tsx:53`）。例如 SaaS specimen 的 headline `第24个月MRR`，payload 单位是 `CNY/month`，页面显示 `69.4 万 CNY`；`单客户月订阅客单价` 的实际单位是 `CNY/(customer*month)`，滑块显示 `3,600 CNY`。`bp-chain-expansion` 的 `成熟单店月营收` 实际是 `CNY/(store*month)`，显示 `20.0 万 CNY`。标签里常含“月/单店”，所以中文读者能猜；但作为“单位与口径硬校验”的展示面，单位本身不完整，而且英文界面也会丢周期。
- 第 1 关依据表直接打印 `item.value` + `item.unit`：`8000000 CNY`、`0.86 ratio`、`6200 unit/month`。同一份数据的第 2 关显示 `800.0 万 CNY`、`86.0%`、`6,200 unit/month`。这不是致命错误，但同一页里同一数有三套可读性/单位表达，给“到底以哪套口径为准”留下疑问。

**初判**：与 A1 同族；可能应有一个共享的 `formatQuantity(value, unit, locale)`，同时决定是否缩写成“万”、是否加千分位、复合单位是否完整显示。先记录，不直接改。

### A2 · 内容门禁错误列表的“文件名”抽取失败后留下空括号

**页面**：Cases → `case-story-blocked` 只读简报，顶部降级提示。

**复现**：页面显示 `有内容门禁错误（），显示的是降级视图`。同一 run 的 projection `errors[0]` 是：

```
provenance.decisions_recorded is missing confirmed ledger decisions: DEC-003
```

**像什么机制**：`gateFileNames()` 只接受 `path/to/file` 形状的前缀（`packages/bizsim-pack/src/client/decision/dossier-sections.tsx:86`）；该错误没有文件路径前缀，抽到的“文件名”不匹配正则，于是返回空串，`brief.gateErrors` 模板照填得到 `（）`。这不是这个案件独有，任何无路径前缀的 gate error 都会这样。

**初判**：属于“错误文本到 UI 的降级信息”族；应给无文件名的错误提供可读回退，而不是空列表。与此前“把 readable failure 说成 read failure”的语义清理相关。

### A3 · GuidePage 第 5 关的“打开一页纸干净简报”实际打开的是 raw FINAL，不是 `format=clean`

**页面**：GuidePage → 第 5 关 → `打开一页纸干净简报 ↗`。

**复现**：

- 页面链接的 `href` 是 `bizsim/final?specimen=bp-hardtech-mfg`，没有 `&format=clean`。
- 新标签页显示 raw Markdown：含 `<!-- bizsim:brief:start -->`、`brief_digest: 9311...`、`recommendation: no_go`、`outcome_kind: revised` 等审计原文。
- 同一 specimen 的 `bizsim/final?specimen=bp-hardtech-mfg&format=clean` 才显示“决策一页纸”（无 HTML comment、无 64-hex digest、无 raw English enum）。
- 同页展开的完整只读简报里另有“洁净版简报 ↗”，它用了 `&format=clean`；所以这是第 5 关这个新链接漏了参数，不是 clean 导出本身坏。

**源码线索**：`packages/bizsim-pack/src/client/intake/guide-gates.tsx:370` 的 href 没有 `format=clean`。与 `openspec/specs/artifacts/decision-brief/spec.md` 的 clean export 契约（strip comments / 64-hex / raw enums）对不上。

**初判**：链接目标族；需要确认所有新 GuidePage 的 final 链接，是否还有其它把 raw 当 clean 的入口。

### A4 · “部分材料无法读取，但仍可打开其余只读内容”与实际动作相反

**页面**：Cases → `case-malformed` 卡片与预览。

**复现**：

- 卡片显示 `这个案件的部分材料文件无法读取，但仍可打开查看其余只读内容`，下方 `案件无法读取`，但“打开”按钮是 **disabled**。卡片本身仍可点击，点击后只弹出预览。
- 预览里只有 `assessment/DECISION.json: unreadable or invalid JSON`，没有“其余只读内容”。
- `row.error` 来自 `assessment/DECISION.json`；`unreadableRowHint()` 对 `assessment/` 前缀返回“仍可打开”的提示（`contract/cases.ts:125`），但 `CaseCard` 对所有 `row.error` 一律禁用 Open（`cases/case-card.tsx:48-74`），预览也只回显错误。

**初判**：这是“错误提示承诺了不存在的动作/内容”的 UX 不一致；需要先决定产品契约到底是“任何不可读文件都不可打开”还是“部分不可读仍可进入只读视图”。在决定前不建议改一句文案了事。

### A5 · 旧案 `EUR/seat/year` 触发新量纲校验失败，界面直接透出英文技术错误

**页面**：`case-pev-live`（路径 `case-blocked`）、`case-c2-e2e`（路径 `case-reviewed`）、`case-rich`、`case-symlink` 等旧案的 Brief 顶部。

**复现**：

- 页面出现：`部分工作台数据校验失败：scenarios/model.json M1: calc.runway.v1 input cash unit "EUR/seat/year" has multiple slash-separated qualifiers`。
- 该错误来自 `studio` detail 的 `errors`；`dossier-sections.tsx:354` 把 `vm.errors.studio.join('; ')` 原样拼接在中文提示后。`unitVocabularyError` 会拒绝多于一个 `/` 的单位（`shared/what-if.ts:345`）。
- 扫描全部 state：`case-blocked`、`case-reviewed`、`case-rich`、`case-symlink`、`case-malformed` 五条都带同一条错误；它们的 schema 是 v11、`legacy:false`（不是明确标记的 legacy 案件），说明这不是“打开旧案才知道的边界”，而是当前受支持 schema 内的实际数据。

**初判**：与 A1/A1b 同属量纲契约族，但更偏 **向后兼容 + 错误呈现**：要么把 `EUR/seat/year` 这种旧语法纳入读取迁移，要么给出面向用户的“此旧模型需迁移/不支持三维单位”的解释。现在直接给决策者一句英文 parser 错误，既不可行动也不像产品文案。非本周新引入（校验逻辑 12/23 已有），但本轮实页可见，不能漏。

### B1 · 新 GuidePage 在旧 host 进程上表现为“预置示范暂不可用”，同时 `/bizsim/methods`、`/bizsim/specimens` 404

**复现**：E2E host 启动于 12/25，12/31 的 client bundle 已更新但 host 进程还是旧的；`bash tools/dev/gui.sh --e2e --json --verify` 只做 page 200 和 `/bizsim/workspace` 的 health，复用了它。打开 GuidePage 后：

- 网络：`GET /bizsim/methods` 404、`GET /bizsim/specimens` 404；projection 仍 200。
- 页面：第 1 关显示 `预置示范暂不可用或未通过校验，当前展示静态 5 关原理讲解（未加载可调滑块）`。
- 执行 `bash tools/dev/gui.sh --e2e --restart --json --verify` 后两个端点 200，GuidePage 正常加载 3 个 specimen；无需改代码。

**像什么机制**：dev 启动器的健康判断没有“host build 是否与当前 client/source 同代”的维度；旧 host 会把新客户端的部分能力表现为产品级失败（404 + fallback 文案）。这不是一个 UI 文案 bug，而是 **开发/验证环境的代际一致性** 问题。也说明本轮开始看到的“预置示范不可用”不能算产品缺陷，必须在重启后的 host 上复测。

**初判**：建议单列“launcher 复用与构建代际”研究；记录为环境发现，暂不当作产品回归。

### B2 · “包版本适配（0.7.3 → 0.7.3）”把同版本、不同 behavior digest 说成版本适配

**页面**：任何带 `compatible_drift` 的旧案件，例如 `case-story-decision-reviewed` / `case-story-quick-reviewed` 的 Brief、Decision Desk 与 Dock。

**复现**：案件记录的 pack version 是 `0.7.3`，当前也是 `0.7.3`；behavior digest 变了（fixture 的 `9084...` → 当前 `2182...`）。UI 仍只显示 `包版本适配（0.7.3 → 0.7.3）` 与 `版本需适配确认`，没有说明“同版本但内容/行为指纹不同”。点击“接受当前版本继续”后会写入 `pack_accept` 并消除提示（需要等待；见下）。

**初判**：copy / 可解释性族，和 B1 的“代际”有关。先不把它当 P1；需要看正式发布是否永远 bump version、以及 digest-only drift 在开发态是否本来就常见。

### B3 · 只读复盘中能看到“版本需适配确认”，但写入动作只在“在新建对话中继续回答”后出现

**页面**：`case-story-decision-reviewed` 的只读 viewer。

**观察**：只读简报显示 `版本需适配确认` + `包版本适配`，但没有“接受当前版本继续”按钮；点击“在新建对话中继续回答”后，新的可编辑会话才显示该按钮。只读态拒绝写本身是设计，不算 bug；问题是用户在只读页先看到一个“需要确认”的状态却看不到动作，只能推断要去继续对话。

**初判**：待与设计确认是否故意；如果是，至少文案/动作引导应把“继续对话后可接受”说清楚。先放观察区。

### B4 · `blocked` 且没有待决 HITL 的案件，只读复盘没有任何可见恢复动作

**页面**：Cases → `case-story-blocked` 的只读复盘（`case-pev-live` 也有同类状态）。

**复现**：

- 卡片/简报显示 `流程已阻塞 · 待处理`、`当前流程已暂停，等待人工确认恢复或处理`，但顶部只有 `打开简报` 与 `开启全新商业推演`，没有“接受当前版本继续”、没有继续对话、没有处置选项。
- projection 的 `ask.hitl` 其实是 `{ type: 'blocked', reason: 'run is blocked: record block_disposition resume to continue' }`；UI 在 blocked 时隐藏 `<AskOptions>`（spec 有这一条），但也没有把 `block_disposition` 或 CLI 恢复路径显式展示出来。
- 该案件同时有 `compatible_drift`，只读态也看不到接受 pack 的动作；于是“已阻塞”和“版本需适配”两条恢复路径都只剩 CLI/外部知识。

**初判**：可能是“blocked 不能通过 AskOptions 处理”的契约下的有意行为，但从用户视角是死路；需要产品明确“GUI 只负责展示 blocked，恢复交给 CLI”还是补一个可见的处置入口。先记观察，不擅自开修。

### T1 · `probe:ui-sweep --live` 在 E2E 审计时会静默读到默认 dev GUI，不能指向 E2E

**观察**：`probes/e2e/ui-sweep.ts` 的 `readLiveGuiUrl()` 固定读取 `<repo>/runtime/gui.state`，没有 `--url` / `--gui-state` 参数。本轮 E2E 服务在 `runtime/workspaces/e2e-sandbox/gui.state`（3133），但第一次 `pnpm probe:ui-sweep -- --live` 实际跑到 3132 的默认 dev home，报告里的 `targetOrigin` 也显示 3132。若不看这个字段，会误以为 E2E 通过。

**像什么机制**：审计工具的入口没有跟随 `dev:gui --e2e` 的隔离世界；和 B1 的“旧 host / 错世界”同属“验证环境和被验证对象不是一个代/一个世界”。本轮后来用 `e2e-*` 命名的截图和自定义脚本重做了 E2E 走查；`runtime/reports/ui-sweep/e2e-audit-20261231/live-*` 属于默认 dev，`e2e-*` 才是 E2E，证据不要混用。

**初判**：工具/证据链问题，非产品 UI；先记研究，不直接改探针。建议下一轮把“目标 URL / GUI state”作为显式参数，并让报告打印工作区路径。

## 本轮已排除的假警报（避免误报）

- **“接受当前版本继续后 UI 不刷新”**：第一次在 1.2s/3s 看时仍显示“版本需适配确认”和/或“正在更新适配记录…”。继续按 500ms 轮询后，约 10.4s 时按钮从 busy 回到普通，随后约 13.8s 漂移提示消失；直接 `POST /bizsim/case/accept-pack` 本轮测得 2.4s，页面同时有 projection 轮询。状态确实写入、刷新最终成功。**目前只能记录“接受动作慢且反馈时间长”，不能报成状态不刷新 bug**。还需要在有/无轮询、不同案件大小下测量，判断是服务端锁等待还是浏览器/宿主负载。
- **“工作区选择在刷新后丢失”**：第一次从 Cases→开始新推演后刷新曾看到“选择一个工作区开始”；但在 composer 的工作区选择器里选择 e2e 后，reload 能保持，后来新浏览器上下文也能直接落到 e2e。这里至少有两种选择路径（Cases 入口 vs composer 选择器）可能持久化行为不同；本轮还不能定性，先放待复现，不下结论。
- **GuidePage 的 specimen 缺失 fallback**：旧 host 的 404 已解释，重启后消失；不是当前构建的产品缺陷。

## 已看到但还未归类的摩擦

- **首屏/重启后的工作区**：host 重启后，新建浏览器上下文先看到“选择工作区 / 选择一个工作区开始”，即使 workspace 记录里已有 `defaultWorkspaceId`；在 composer 的工作区选择器里选过一次后，本 host 生命周期内的新上下文就能直接落到 e2e。看起来更像 DSH 的“当前工作区”是进程内选择而非持久化的默认选择，而不是 BizSim 的 default-workspace bootstrap 失效。与 2026-12-30 的首次启动研究相关，需要再看 DSH 宿主契约后归类。
- **Cases 过滤口径**：18 个案件中“全部”18、“待你决定”12、“进行中”0、“已关闭”5；无法读取的 `case-malformed` 只出现在“全部”里，没有自己的过滤入口；“待你决定”里同时含“已阻塞”的 `case-story-blocked` / `case-pev-live`。这些可能是“按经理动作分组”的有意设计，也可能是筛选文案没说清，先放观察。
- **慢动作/慢首屏**：GuidePage 首次从打开到 specimen 校验完成，本轮实测 3.1s 与 5.1s 两次（`/bizsim/methods`、`/bizsim/specimens` 各自约 1.8s）；`accept-pack` 直接 POST 约 2.4s，在页面轮询下从点击到状态稳定曾看到约 10.4s。界面有 loading/busy 文案，最终正确，不像功能错误；先记录为性能观察，后续需要把“等待来自哪里”拆开。
- **只读态的版本适配**：只读 viewer 显示“版本需适配确认”，但没有“接受当前版本继续”，必须点“在新建对话中继续回答”进入可编辑会话后才出现。只读不写是设计，问题是只读页没有解释“接受动作在继续对话后”；这与 B2/B3 同族。
- **Cases 计数与 Cases 预览**：搜索无结果时有“没有匹配的案件”，Esc 可关预览；这部分本轮未发现错误。

## 本轮验证基线

- `pnpm test:client:whole`：7 个文件、59 个测试全部通过（2026-12-31）。
- `pnpm test:page`：完成，报告写到 `runtime/e2e/dom/report.json`（本轮没有看到非零退出）。
- `pnpm probe:ui-sweep -- --matrix`：7 张 shot；overflow / crushed / contrast / page error / console error / `/bizsim` HTTP failure 全 0；matrix API 6 个状态均 200（含 v15-future、v6-retired）。这覆盖了旧/未来 schema 的视觉态，但没覆盖 A1/A2/A3 的语义值。
- 这几条基线通过不等于上面 A1/A2/A3/A4/A5 的实页问题被覆盖；它们恰好说明现有确定性套件没有抓到这些“数据进入 UI 后语义/链接/动作不一致”的路径。

## 初步系统性假设（不是修 bug 清单）

1. **“值/单位/错误/链接语义”没有在 UI 边界上形成单一契约**。A1、A1b、A2、A3、A4 都能解释成：domain 产出了一种数据形状，UI 在不同位置各写一遍解释/格式化/拼接（tornado 自己算单位、`formatCausalAmount` 截 CNY 复合单位、`gateFileNames` 假设错误有路径、Guide 自己拼 `bizsim/final` URL）。先找一条“展示语义契约”（quantity formatter、gate error 的展示结构、brief 链接 builder）并盘点所有消费者，比逐页补文案更稳。
2. **“能不能做这个动作”由多个条件各自推导**。A4 的“仍可打开”文案 vs disabled Open，B3 的只读态“需要确认” vs 没有接受按钮，都在暗示：能力判断与解释文案可能没有同一个 owner。下一轮应把“状态 → 可执行动作 → 理由”做成统一表，让提示、按钮和链接读同一个事实。
3. **验证世界与产品世界有多个分叉**。B1（旧 host 与新 client）、T1（dev 3132 vs E2E 3133）、首屏工作区选择（server 进程内选择 vs 默认 workspace）说明“看到的页面”取决于启动/上下文代际，不只是代码。若不先把这些世界钉死，修出来的 UI 可能只在某个 context 绿。
4. **覆盖缺口是结构性的**：`test:client:whole`、`test:page` 全绿，但 GuidePage 第 2/5 关、Cases 错误态、readonly→resume 的跨页动作没有把上面的值/动作契约钉住。下一步应补“走真实 E2E GUI 的页面路由清单 + 截图/值断言”的探针能力，而不是为每个 bug 加一个局部快照。

## 待继续挖

- 真实 release 入口（非 E2E sandbox）与 fresh-home 第一屏：目前只在 E2E sandbox 与已存在的 case 数据上走查；`defaultWorkspaceId` 与“选择工作区”的关系还需要对照 DSH 宿主契约。
- 空工作区（0 case）与空 workspace 的 Cases/Guide 空态：本轮没有创建新 workspace，只覆盖了“有旧案”的路径。
- expert tool views / deliverable turn card / 工具调用卡片：本轮测试会话没有工具调用；需要一条真实或录制的工具调用会话。
- 旧单位 `EUR/seat/year` 的兼容策略：确认是应支持、迁移，还是明确拒绝并在 UI 里给出可行动说明；以及为什么 `legacy:false` 的 v11 案件会落入这个错误。
- 其余 DSH native 页面（Plugins/Workspace 设置）与 release 安装后的页面：本轮只看了通用设置、模型、远程连接。
