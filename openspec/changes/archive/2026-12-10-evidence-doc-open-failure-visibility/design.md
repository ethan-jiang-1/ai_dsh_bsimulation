# Design

## Context

`BUG-711` 的三个面共享一条契约：**页面不得把"打不开"表现成"空"，也不得把内容错误说成读取失败。**

- 确定性软件面：投影 `/bizsim/projection` 的 `errors` 同时收读取失败与内容门禁；
- 模型可见面：无（不改 preset/skill）；
- 浏览面：右栏文档标签页由 DSH 渲染，BizSim 只在点击处与横幅处表态。

- Checked rejected: `R-042`（假 DOM 点击/裸色值——本改动用真实按钮状态与字典键，不冲突）、
  `R-037`、`R-044`、`R-045`（读写、containment、workspace 扫描——不触碰）。无 Supersedes。

## Goals / Non-Goals

- Goal: 失败类别真实、失败在点击处可见、FINAL 不再裸路由兜底；健康路径零变化。
- Non-Goal: 改 DSH 文档查看器的错误渲染；改 `/bizsim/final` 路由；改 `process.steps` 的 `ran` 语义。

## Decisions

1. **`readErrors` 作为新增字段，`errors` 保持并集。** 旧宿主/旧客户端互不误解：缺 `readErrors`
   时客户端只显示门禁文案，不会误报读取失败。
2. **`degraded` 收窄为"存在读取失败"。** 它是横幅判据，不是通用错误计数；门禁错误改由
   `errors.gate` 驱动另一句文案并点名文件。
3. **链接失败态在组件内落地。** `EvidenceFooter` 记 `failedKey`、`FinalLink` 记 `failed`，
   拒绝时渲染 `doc.openFailed`；`FinalLink` 在有查看器时**总是** `preventDefault`，避免
   裸 `/bizsim/final?...` 新标签页。
4. **文案进字典。** `brief.gateErrors`、`doc.openFailed` 中文/英成对出现，不在组件里写字面量。

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake | — | — | — | — | 不变 |
| ready（健康） | 不变 | 五个入口照旧就地打开 | 不变 | 不变 | — |
| ready + 仅门禁错误 | 不变 | 「有内容门禁错误（文件），显示的是降级视图」 | 同左 | 不变 | — |
| ready + 读取失败 | 不变 | 「部分文件读取失败，显示的是降级视图」 | 同左 | 不变 | — |
| 打开被拒 | — | 按钮下出现 `doc.openFailed` | 同左 | — | — |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `sidebarRight.openResource` 返回值/抛错 | `@deepseek-ai/dsh-client-ui-sidebar-right` 服务文档与 `BUG-548`/`BUG-636` 记录 | 拒绝时抛 `no session surface is mounted` 或返回 `false`，由 pack 捕获 |
| `dsh-resource://file/session/<sid>/<path>` 语法 | `@deepseek-ai/dsh-util-workspace-path` `file-address.ts` | 绝对路径在 session 作用域内可读 |

- [x] Failure & degraded error paths verified: 离线 CDP 模拟 + 真实 dev GUI 截图（`runtime/e2e/`）
- [x] Rapid double-click / race concurrency guarded: `openDocument` 同步返回，失败态为幂等 `setState`
- [x] 390x820 + 1280x800: 失败文案复用一个错误块，无新布局；1440 实测无溢出
- [x] Keyboard Enter / Escape: 未新增可聚焦元素（按钮/链接沿用）

## Alternatives

- **只改文案（把「读取失败」改成更模糊的「部分内容不可用」）**：失败原因仍不可见，且用户仍分不清
  内容错误与读取错误——放弃。
- **客户端按错误字符串前缀猜类别**：脆弱，且新增读取路径会静默错分——放弃，改为宿主显式分类。
- **删掉 FINAL 的 href 兜底**：会让"没有查看器"的场景失去唯一出口——保留 href，只在有查看器时接管点击。

- Promote to openspec/rejected/: no (local implementation choice, no reusable rejected route)

## Risks / Trade-offs

- `degraded` 语义收窄：其他调用方若依赖"有错即降级"，需要改用 `errors.gate`；本仓只有 brief/decision-studio 两处，已改。
- `readErrors` 依赖宿主分类正确；错分会让横幅说错话。永久回归锁定"纯门禁不报读取失败"。

## Migration Plan

none：新增字段，无状态/路径迁移。

## Open Questions

none。
