# Design

## Context

- 契约：`openspec/specs/cockpit/projection/spec.md` "Single host projection store stays read-only and race-safe" —— "Unbound sessions SHALL read as empty (never an error and never projecting an unrelated single run)"。
- 现状 owner：`src/cockpit/routes.mjs` 的 `projectionRoute`（`if (!run)` 回 404 `no-run`）与 `observeRouteErrors`（一切 ≥400 记 warn）；客户端 `src/client/helpers.mjs` `projectionState`（把 404 no-run failure 反推成 `no-case` 空态）、`src/client/store.mjs`（2s 轮询 + passive 会话缓存）、`src/client/surfaces/brief.mjs`（auto-bind effect）。
- 确定性软件平面（不涉模型可见面）。

## Goals / Non-Goals

- Goals：未绑定会话的投影读按契约回答 200 空投影体；稳态不再写 warn；客户端在两种宿主回答（新 200 空体 / 旧 404）下都渲染"没有案子"空态、passive 缓存保持 miss、auto-bind 每轮可重试。
- Non-Goals：轮询周期、`/bizsim/final` 的 on-demand 404、`not-a-run`/`run-set-as-workspace` 拒绝路径、宿主日志策略本身、任何 spec 改动。

## Decisions

- 空体形状 `{ code: 'no-run', run: null }`：`no-run` 保持为新旧两端共享的语义 token（旧宿主以 404 failure 体携带它，新宿主以 200 空体携带它），客户端只需一处判据识别两种形态；`run:null` 让 `ambient.mjs` 的 `p.run` 检查天然不把它当 BizSim 视图，也不携带任何 case 字段（`readiness` 等缺席）。
- 客户端判据集中在 `projectionState`：在 ready 分支前增加 `data.code==='no-run'` → `no-case`；下游（Brief 渲染分支、ambient 判定）全部经由它分类，不在各面板重复判 failure。
- `store.mjs` passive 缓存：200 空体与 404 miss 走同一条 `{data:null, noCase:true}` 记录，`getCachedProjection` 的消费者看不出两种宿主形态的差异。
- `brief.mjs` auto-bind：触发条件改为 `projectionState(view).kind==='no-case'`；effect 依赖 `[props.sessionId, cwd, noCase, view.failure, view.data]`——404 形态下 failure 对象每轮新建、200 形态下 data 对象每轮新建，两种形态都保住"每轮轮询可重试 bind"（cockpit-first-screen 的结构钉对应的正是这条不变量）。
- 不改 `finalRoute`：它的 no-run 404 是 on-demand 读取（无轮询），不在本卡噪声机制上。

## Alternatives

- 只在日志层豁免 `no-run`（保留 404，observeRouteErrors 不记这条）：拒绝——契约说"never an error"，路由回答本身就违约；日志层开洞会把"稳态"特判埋进观察器，下一条稳态又要再开一个洞。
- 200 + 全形状空投影（`readiness:null, brief:null, …` 全字段置空）：拒绝——多余字段诱导消费者渲染它们；旧客户端遇到还会在读 `readiness.state` 时崩溃，最小体 + code token 更安全。
- 204 无体：拒绝——客户端需要 `no-run` code 区分"没有案子"与其他空读，且 204 语义上"资源无表示"与"会话尚无案子"不符。

## Risks / Trade-offs

- 版本错配：陈旧客户端 bundle（旧 `projectionState`）遇到新宿主的 200 空体会走 ready 分支并在读 `readiness` 时崩——接受：客户端与宿主随同一 pack 版本发布（`client/client.js` 由本 change 一并重建提交），错配窗口仅限同一宿主进程内缓存的旧 bundle；反向错配（新客户端 × 旧宿主）由保留的 404 兜底覆盖。
- 轮询仍为 2s 一次：本卡修的是契约形态与日志噪声，不是轮询节奏（节奏属 `POLL_MS`，明确不做）。
- bind-retry 依赖数组变宽：绑定态下 effect 每轮空跑一次早退——开销可忽略，换来两种形态下重试语义成立（既有结构钉已更新为其表达不变量）。

## Migration Plan

- none: 无既有运行/档案迁移；旧宿主的 404 回答由保留的客户端兜底继续消化。

## Open Questions

- none
