---
topic: evidence-doc-link-empty
intent: 回答「决策评审面板底部 5 个链接点开为空」是内容被删、链路回归，还是页面/会话状态造成的假象；并给出可复现的判据，供是否开卡取舍
---

# 证据文档链接的空面板

观察日期 2026-12-10，dev home（`runtime/harness-home`）+ 隔离 dev GUI `http://127.0.0.1:3132`。
真实页面证据在 `runtime/e2e/`（gitignored，本地留存）：`sidebar-basis.png`、`side-情景测算.png`、
`side-综合评估.png`、`side-专家评审录.png`、`side-完整决策简报.png`、`offline-click2.png`、`cases-footer.png`。

## 1. 用户报告

「决策评审」右侧栏底部的 5 个入口 —— `完整决策简报`、`证据依据`、`情景测算`、`综合评估`、`专家评审录`
—— 点过去都是空的。用户推测是「原来设计里有内容，经过一轮轮更新被弄没了」。
同一句话里还提到另外两组入口（「3 次测试」「3 个例子」）也为空；那两组本轮未定位到具体组件，见 §7。

## 2. 复现矩阵

| 场景 | 操作 | 观察 | 结论 |
|---|---|---|---|
| 健康页面 | 进会话 → 右栏「简报」→ 点 4 个证据按钮 | 文档标签页打开，正文完整；无 console 警告 | **链路正常** |
| 健康页面 | 同上 → 点 `完整决策简报` | `FINAL` 标签页打开，正文完整 | **链路正常** |
| Cases 面板 | 案件 → FDE 案预览 → 点 `证据依据` | 先进入该案会话，再打开 `BASIS.md`，正文完整 | **链路正常**（BUG-548 的修复仍有效） |
| 宿主断连 | 页面加载后切断网络（CDP offline）再点 `证据依据` | 标签页打开，正文区显示 `读取失败: client api: workspaceFiles/read failed: Failed to fetch` + `重试`；左下角出「连接异常，刷新重试」 | **空面板 = 宿主不可达** |

A 与用户的时序吻合：宿主 22:38 重启过一次；用户报告时若用的是重启前打开、从未刷新的页面，
5 个入口会稳定地全部读失败，而缓存的简报正文仍能照常显示。

复现命令（dev GUI 已启动）：

```sh
URL=$(grep '^GUI_URL=' runtime/gui.state | cut -d= -f2- | sed 's/\\//g')
# 正常路径：进会话 → 右栏简报 → 证据依据
npx tsx runtime/e2e/probe-click.ts --url "$URL" --out runtime/e2e/sidebar-basis.png \
  --wait-ms 6000 --clicks "华东咖啡店扩张推演||证据依据"
# 断连路径：同一次点击，宿主不可达
npx tsx runtime/e2e/probe-click.ts --url "$URL" --out runtime/e2e/offline-click2.png \
  --wait-ms 6000 --offline-before "证据依据" --clicks "华东咖啡店扩张推演||证据依据"
```

## 3. 链路与两条空面板的成因

点击 → `openDocument(sessionId, runPath, rel)`（`client/registration.tsx:42`）→
`openCaseDocument`（`client/contract/dsh-primitives.tsx:558`）→
`sidebarRight.openResource('dsh-resource://file/session/<sessionId>/<绝对路径>')`（同文件 `:552`）。

文档是按 **会话** 寻址的，所以只有两种情况会点开空：

- **A. 宿主够不着（陈旧页面）。** 页面缓存的投影/简报仍能渲染，但 `workspaceFiles/read` 已经打不到宿主，
  面板只剩一行 `读取失败 … Failed to fetch`。dev GUI 每次 `--restart` 换 token、换进程，重启前打开的
  页面正好落在这个状态。本轮宿主在 2026-12-09T22:38:58+08:00 被重启（`runtime/gui.state` 的
  `GUI_STARTED`），用户 1h41m 后（00:20）报告；若页面是重启前打开的且没刷新，就会长期停在这个状态。
  注意相对时间（「46 分钟前」）不能证明页面还活着——它只在本地重渲染时按 `Date.now()` 重算，
  用户每次点击都会触发一次重渲染。
- **B. 会话已失效。** 地址里写的是案件 `state.json.session_id`；该会话在 dev home 里不存在时，
  文档解析不到工作区。`case-h2`、`case-rich`、`case-reviewed`、`case-blocked` 等 fixture 案即属此类，
  Cases 列表把它们标成「会话已失效」。本轮三张活跃案（咖啡、OPC、FDE）的会话都在盘上，
  所以 B 解释不了用户的截图，只解释了列表里那批旧案。

两条之外未发现第三种：链接文案、`rel` 路径、`sessionFileAddress` 语法都与 vendor
`vendor/dsh/packages/util/workspace-path/src/file-address.ts` 一致，且健康页面下实测可读。

## 4. 被误读的红色横幅

简报顶部那句「**部分文件读取失败，显示的是降级视图**」不是文件读取失败。它的触发是
`degraded = projErrors.length > 0`（`client/contract/view-model.ts:239`），而本案唯一的 error 是一条
**内容门禁**：`human/FEEDBACK.md` 的表格缺分隔行（G12）。也就是说，「文档写得不合规」被 UI 说成了
「文件读不到」。

这句文案会直接制造「文件被弄没了」的错觉，与本次报告高度相关；它是文案/语义缺陷，不是数据缺失。

## 5. 历史：这一族出过四张卡

| 卡 | 症状 | 结局 |
|---|---|---|
| `BUG-548` | Cases 预览面板里 4 个证据按钮静默失效（`sidebarRight: no session surface is mounted`） | 2026-12-05 已修：未挂载时先打开案件会话 |
| `BUG-547` | 专家工具卡按错误 cwd 打开产物 | 已修 |
| `BUG-297` | 过程页子智能体对话链接指向不存在的 server contract | 已修 |
| `BUG-645` | `/bizsim/final` 在 `deliverables/` 不可读时返回空 400 | 2026-12-09 已修 |

结论：**「点了没反应/点开空白」是反复出现的一族**，但历次都是**寻址与连接**问题，没有一次是
「把文档内容删掉」。当前包版本 0.6.1。

## 6. 目标文件现在都在，而且不空

`runtime/default-bsim-workspace/runs/case-coffee-pilot-c2c3/`：

| 文件 | 字节 |
|---|---|
| `basis/BASIS.md` | 11,779 |
| `scenarios/SCENARIOS.md` | 15,732 |
| `assessment/ASSESSMENT.md` | 24,476 |
| `panel/PANEL.md` | 6,276 |
| `deliverables/FINAL.md` | 20,560 |

投影里 `run.path` 是绝对路径，四个步骤 `basis/scenario/assessment/panel` 均为 `ran`，
`final.exists = true` —— 证据按钮因此出现；它们指向的文件也确实有正文。

## 7. 代码级机制：为什么"失败"会显示成"空"

三个客户端缺陷叠在一起，任何一次失败都表现为"点了没反应/打开是空的"，且都不告诉用户为什么：

1. **失败被吞掉。** `openCaseDocument` 在右栏会话面未挂载时直接 `return false`
   （`dsh-primitives.tsx:571`），`openResource` 抛错时也只 `console.warn`（同文件 `:578-585`）。
   `EvidenceFooter` 的 `onClick` 丢弃返回值（`primitives.tsx:141-150`），于是死按钮完全没有可见反馈。
2. **门禁错误被说成读取失败。** `degraded = normalizeErrors(proj?.errors).length > 0`
   （`view-model.ts:239`），而 `proj.errors` 同时装读取失败与内容门禁（本案是 `human/FEEDBACK.md` 的 G12）。
   于是简报顶部打出「部分文件读取失败，显示的是降级视图」，指向的却是内容问题。
3. **目标存在性没有单独建模。** 4 个证据按钮由 `process.steps` 的 `ran` 推出
   （`primitives.tsx:124-128`），步骤状态取自文件存在性（`projection.ts:411-440`），所以按钮本身不会
   指向缺失文件；但一旦读取失败（宿主不可达、会话已失效），面板只剩一行错误，与"空文档"难以区分。

修法（不改变"证据链接就地打开"的既有约定）：

- **点击处必须说话**：`openDocument` 返回 `false` 或抛错时，在按钮旁给出可见状态（不是 `console.warn`）。
- **失败要分类**：投影把「读取失败」与「门禁错误」分开；简报横幅只在真的读不到文件时出现「文件读取失败」，
  门禁错误用另一句。此改动触及投影契约（seam: protocol），需用户或独立复核。
- **不要导航到裸路由兜底**：`FinalLink` 默认 `href` 指向 `/bizsim/final?...`，`openDocument` 失败时
  会落成新标签页里的 Markdown/JSON；应改为显式失败态。

## 8. 未定项

- **「3 次测试、3 个例子」已澄清（2026-12-10）。** 它不是另外两组入口：用户指同一排 5 个链接在
  **3 个示例案件**上试了 **3 次**，两张截图内容相同。这反而加强 A 类判定——若是单案会话失效，
  不会三案同时全空；整页连不上宿主才会一次性全失败。
- **A 的确认。** 若用户在**硬刷新**后仍能复现空面板，则 A 不成立，需在客户端加一条「文档打开失败」
  的可见错误（现在失败路径只在 `console.warn`，见 `dsh-primitives.tsx:581`）。
- **红色横幅的修法未定。** 候选是文案降级（区分「门禁错误」与「读取失败」）或 `degraded` 只认读取类错误；
  这属于行为改动，研究不授权，需另开卡。

## 9. 材料

- 本文（观察、复现矩阵、成因、历史、代码级机制）
- 产出的卡：[BUG-711](../../bugs/BUG-711-evidence-doc-open-silent-failure.md)
- 本地截图：`runtime/e2e/`（不入库）
