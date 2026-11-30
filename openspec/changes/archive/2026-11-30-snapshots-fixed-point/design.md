# Design

## Context

DSH 的场景树规则（`vendor/dsh/snapshots/AGENTS.md`）有四条支柱：fixture 是归一化不动点（prompt/schema 用 token，正文只在 sidecar 一份）；每个 header class 恰一个 pin owner；`workspace.expected/` 是 record/refresh 永不重写的独立 oracle；replay 组合禁 `session-title-llm`。2026-11-30 的 `recorded-tool-call-scenario` 变更把后三条的资产落地（manifest、三个 sidecar、title-race 守卫），并把四条规则原样移植进 `snapshots/AGENTS.md`。但第一条只落了规则没落资产：录制是 2026-11-13 手工投影的，只去了 `seq`/`time` 包络，没跑 DSH 的 scrub/redact；而当时的守卫只看 manifest、世代、pin、sidecar 存在，从不问"fixture 是不是不动点"。同一轮里，`lead-l1.v1.jsonl`（读取器合成夹具）和 `visual/`（两张过期截图）也在树里，前者违反"非回放输入归 `tests/`"，后者违反"非 session 期望留 owner"。

## Goals / Non-Goals

**Goals.** `snapshots/session/` 下每个 fixture 都是不动点且被守卫逼着保持；`snapshots/session/` 只含带 `snapshot.yml` 的场景目录；`visual/` 名实相符；规则文档如实描述伞形结构是有意偏离。

**Non-Goals.** 不重录模型流；不改 sidecar；不改回放驱动（`runLoaderSmoke` 迁移另议）；不搬 `surface/`；不删 `visual/` 目录；不做 authored 工具调用场景。

## Decisions

**D1. 用 DSH 自己的纯函数做投影，不手写归一化。** 链路是 DSH refresh 路径的最小子集：`scrubSessionSnapshot`（`scrubModelRequestBulk` 把 prompt/schema 换成 `{{system}}`/`{{tools}}`，并去掉 body `seq`/`time` 包络）→ `tokenizeSessionFixtureCwd`（`{{cwd}}`）→ `redactSessionSnapshotIds`（first-seen typed token：`{{rpc:1}}`/`{{message:6}}`）。干跑已证：47442 → 19474 字节。手写会引入第二套归一化语义，与 DSH 守卫将来对不上。顺序：先 scrub 再 redact，因为 redact 要扫 `{{system}}` 之外的 id。

**D3. 不动点守卫用幂等判据：`scrubSessionSnapshot(raw) === raw` 且 `redactSessionSnapshotIds([raw])[0] === raw`。** 不动点的定义就是"再归一化一次不变"。这两条就是全部规则——**不**另外断言"无原始 UUID / 无绝对路径"：投影后残留的唯一 UUID 是 `replayState.blocks[0].signature`（DeepSeek reasoning 签名，是回放脚本的一部分，必须原样送回模型），DSH 规则原文 "Never redact arbitrary user or tool text merely because it resembles an identifier"；绝对路径正则在 T-027 的 `bsim init` 工具结果上也会误报。幂等判据是 DSH 自己守卫（`session-snapshot` suite：`redactSessionSnapshotIds(fixtures) toEqual(fixtures)`）的定义，DSH 升级归一化时守卫自动跟上。

**D2. 删 3 个 telemetry 事件是投影的一部分，不是"改录制"。** `session/title-llm-request` 与 `session-log-deepseek/delivery-accepted` 是录制当天 title-LLM 与 deepseek-delivery 两个插件的副作用；回放组合本就禁 title-llm，`llm-replay` 只读 Assistant settlements，删它们对回放零影响。DSH 自己的 `tool-call-turn`/`skill-load` 一个 telemetry 事件都没有。`snapshots/AGENTS.md` 禁的是"手改录制让测试过"；这里是把投影补完到声明的形状，`assistant/message` 一字不动。

**D4. `lead-l1` 改名为 `lead-l1.v4.jsonl`，不只搬家。** 文件名与 header 一致是 DSH 世代规则，也是本仓 `snapshots/AGENTS.md` 的规则；搬出 `snapshots/` 后它不再受 `sessionFixtureFiles` 扫描，但读者仍会按同一规则看它。`surfaces.md` 的 "Never move: `snapshots/` 是历史" 保护的是录制证据不被改写；`lead-l1` 是合成夹具，`git mv` 保历史。加一句例外，免得下一个人被那条规则拦住。

**D5. `visual/` 删内容、留目录、写门槛。** `docs/architecture/traces-and-feedback.md` 已声明它是未来页面契约证据的家。两张现存 PNG 的端口、探针、构建方式全废，README 自认"not a regression gate"，无文档引用。门槛与 `session/` 同源：页面契约变了 + diff 人审 + 只在显式决定时冻结。不设门禁——图片是否该在那里是审阅判断，不是机械判断。

**D6. `surface/` 不搬，但如实命名它是另一级台阶。** DSH 分类里 `assembled.json` 是 `test:expected`（owner-local expected output），应住 owner 旁。本仓有意把 `snapshots/` 做成"evidence, not prose"的伞，`surface/README.md` 已诚实。搬动会牵动 `pack-install` 门与 `profile-smoke`，收益低于成本；在 `snapshots/AGENTS.md` 把"伞形是有意偏离"写明即可。

## Alternatives

- **重录 `lead-short`（`record` 模式）。** 否决：需密钥；录制流仍有效；DSH `refresh` 语义允许流有效时重写非流部分。
- **手写归一化正则（去 UUID、替换 prompt）。** 否决：第二套语义；DSH 的 `redactSessionSnapshotIds` 是 first-seen typed token（`{{rpc:1}}`/`{{message:7}}`），手写很难一致。
- **把 `lead-l1` 留在 `snapshots/session/` 并加 README 说明。** 否决：规则说"非回放输入归 `tests/`"；例外一开，下一个人就有先例往证据树放夹具。
- **删 `visual/` 目录。** 否决：`traces-and-feedback.md` 已给它未来职责；删了要把那条也改，牵动面大于收益。
- **给 `visual/` 加门禁（PNG 必须被某文档引用）。** 否决：图片该不该在是审阅判断；门禁会逼人写假引用。
- **把 `surface/` 搬到 `checks/release/`。** 否决：见 D6。

## Risks / Trade-offs

- **投影后的 fixture 与录制当天不再字节相同。** 有意：fixture 的职责是回放输入 + 形状，不是录像带；`assistant/message` 不变保证回放语义不变。
- **幂等守卫依赖 DSH 的 `scrubSessionSnapshot`。** vendor 升级若改归一化，守卫会红——失败方向安全（红比静默漂移好）；红时重跑投影即可。
- **删 telemetry 事件后，fixture 事件数从 23 降到 20。** `recorded-turn.spec.mjs` 若断言事件数需同步；实现时核。
- **`lead-l1` 改名后 `git diff -M` 必须显示 rename。** 内容不变、路径变，`-M` 默认阈值下应识别；若不识别，`git mv` 的暂存会保住。

## Migration Plan

1. 先加不动点守卫（红：现 fixture 不是不动点）。
2. 跑投影写回 fixture；删 3 个 telemetry 事件；跑回放两条用例（绿）。
3. `git mv lead-l1` 并改四处引用；跑两个读取器测试（绿）。
4. 删 PNG、改 README/hygiene 测试/repo-hygiene.md。
5. 改 `snapshots/AGENTS.md`、`snapshots/README.md`、`surfaces.md`。
6. `pnpm test:census`、`pnpm verify`、受影响 lane 绿；填 Delivery Record；归档。

## Open Questions

none.
