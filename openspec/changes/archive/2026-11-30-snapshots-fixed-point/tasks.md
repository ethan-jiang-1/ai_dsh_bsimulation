# Tasks

## 1. 不动点守卫先红（spec 车道）

- [x] 1.1 `tests/evidence/snapshot-manifests.spec.mjs` 新增用例"every committed fixture is a normalization fixed point"：对每个场景每个 `session[.vN].jsonl`，`scrubSessionSnapshot(raw) === raw` 且 `redactSessionSnapshotIds([raw])[0] === raw`。先红（实跑：`lead-short/session.v4.jsonl: scrubSessionSnapshot is not idempotent`）。负控用例"the fixed-point guard goes red on an inline prompt"：在内存里把 `"{{system}}"` 换成真 prompt → 红；提交的 fixture 本身 → 绿。
- [x] 1.2 `tools/evidence/project-session.mjs`：投影工具（DSH 链 `scrubSessionSnapshot → tokenizeSessionFixtureCwd → redactSessionSnapshotIds`，`--drop` 去 telemetry，`--check` 只读）；写回前断言每个 `assistant/message` 的 `data` 去掉 `message.id` 后字节相同（覆盖 `llm-replay` 实际读取的 `data.stream` 与 `message.source.replayState`），否则拒绝写。负控实跑：往 `data.stream` 注入一个 UUID → `projection would rewrite an assistant/message replay script; refusing to write`，exit 1，无文件落盘。`tools/README.md` 登记。

## 2. fixture 投影（不动回放脚本）

- [x] 2.1 `node tools/evidence/project-session.mjs --in snapshots/session/lead-short/session.v4.jsonl --drop session/title-llm-request,session-log-deepseek/delivery-accepted`：23 → 20 事件，47442 → 19474 字节；`{{system}}`/`{{tools}}`/`{{cwd}}` 到位，身份 → `{{session:1}}`/`{{rpc:1}}`/`{{message:1..6}}`；`--check` 报 fixed point。`assistant/message` 的 `data` 去掉 `message.id` 后字节相同（独立审查逐叶确认：唯一差异叶是 `data.message.id` UUID → `{{message:6}}`；`data.stream` 与 `message.source.replayState` 字节相同）。
- [x] 2.2 `tests/evidence/recorded-turn-replay.e2e.mjs` 两条用例仍绿（真 Loader 启动、keyless、负控拆 mount）；`tests/evidence/recorded-turn.spec.mjs` 从"在 fixture 里找 persona/工具数组"改为"fixture 只带 token，正文在 sidecar"（先红：`.map is not a function`；后绿 3/3）。
- [x] 2.3 `snapshots/session/lead-short/README.md` "Fixture shape" 节改写为真实投影规则。

## 3. `lead-l1` 归位

- [x] 3.1 `git mv` 到 `tests/fixtures/session/lead-l1.v4.jsonl`（文件名对齐 header version 4）；改 `tests/lib/evidence/replay.spec.mjs`、`tests/contracts/session-trace.spec.mjs` 路径；`git status` 显示 `R`。
- [x] 3.2 `docs/engineering/repo-hygiene.md` 四类表：读取器夹具改指新路径，`snapshots/visual/` 下图片移到 "Research figures" 行；`tests/checks/gates/repo-gates.test.mjs` hygiene 正例改为新路径 + 假设的页面冻结文件名；`docs/engineering/surfaces.md` "Never move" 加合成夹具例外半句。
- [x] 3.3 `snapshots/session/README.md` 删 `lead-l1` 段，改为一句指向 `tests/fixtures/session/`，并登记 `project-session.mjs` 用法。

## 4. `visual/` 清退

- [x] 4.1 `git rm` 两张 2026-10-22 过期截图；README 改为"页面契约冻结处"+ 三条入门门槛 + "Why this is empty"；`repo-gates.test.mjs` PNG 正例改为一个假设的页面冻结文件名（纯分类器测试，文件不必存在）。

## 5. 规则文档如实

- [x] 5.1 `snapshots/AGENTS.md`：新增 "The fixture is a fixed point" 一节；开头改为如实说明 `surface/` 与 `visual/` 是本仓有意的伞形偏离 DSH owner-local 原则。`snapshots/README.md` "Three buckets" 同步并写明 surface 是廉价预警、session sidecar 是权威。
- [x] 5.2 `node checks/test/census.mjs`（221 suites；manifest 守卫 8 → 10）；`node checks/verify/verify.mjs --skip-pack` 与完整 `node checks/verify/verify.mjs`（含 `pack-artifact`、`pack-install`）；受影响套件全部实跑。

## 6. 收口

- [x] 6.1 填 Delivery Record 并核销任务；`node checks/verify/openspec.mjs` 绿。
- [x] 6.2 另开 `推敲中` 卡 `2026-11-30-authored-tool-call-scenario`；`openspec/triggers.md` T-027 行注明它是无钥下台阶。

## Sighting

- [x] 7.1 Real entry: `pnpm test` 的守卫与回放套件；真实使用面是 `snapshots/session/lead-short/` 被 DSH 解析、回放，且 fixture 本身过了 DSH 的 `scrubSessionSnapshot` 幂等。
- [x] 7.2 Falsifier: 守卫负控用例在内存里往 fixture `system/message` 塞回 prompt → 红（实跑）；投影前 `--check` 报 NOT a fixed point（实跑）；`recorded-turn.spec.mjs` 在 fixture 改为 token 后、测试未改前红（实跑）；拆掉 replay mount → 回放负控红（实跑）。

## Delivery Record

- 外部行为: `snapshots/session/lead-short/session.v4.jsonl` 成为归一化不动点（`{{system}}`/`{{tools}}`/`{{cwd}}`、typed identities、无 telemetry），回放脚本字节不变且真 Loader 回放仍出录制答案；`tests/evidence/snapshot-manifests.spec.mjs` 对每个提交 fixture 断言幂等并有内联 prompt 负控；`tools/evidence/project-session.mjs` 让"投影到不动点"成为可重跑命令而非手改；读取器合成夹具归 `tests/fixtures/session/lead-l1.v4.jsonl`；`snapshots/visual/` 只剩 README 且写明入门门槛；`snapshots/AGENTS.md` 如实声明伞形偏离与不动点规则
- 影响面: `snapshots/session/lead-short/session.v4.jsonl`, `snapshots/session/lead-short/README.md`, `snapshots/session/README.md`, `snapshots/AGENTS.md`, `snapshots/README.md`, `snapshots/visual/` (README rewritten; two 2026-10-22 PNGs deleted), `tests/evidence/snapshot-manifests.spec.mjs`, `tests/evidence/recorded-turn.spec.mjs`, `tests/lib/evidence/replay.spec.mjs`, `tests/contracts/session-trace.spec.mjs`, `tests/fixtures/session/lead-l1.v4.jsonl`, `tests/checks/gates/repo-gates.test.mjs`, `tests/README.md`, `checks/test/suite-census.json`, `tools/evidence/project-session.mjs`, `tools/README.md`, `docs/engineering/repo-hygiene.md`, `docs/engineering/surfaces.md`, `openspec/triggers.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 场景资产不是 DSH 可接受的不动点（prompt/schema 内联会随 DSH 工具 schema 格式变化而无关地坏）；守卫盲区（只查 manifest 不查 fixture）；合成夹具混进证据树（规则漂移）；规则文档与资产不符（rule drift）
- 选层理由: 不动点是文件内容谓词，spec 车道毫秒级可见且失败定位到具体规则；真回放（e2e）只在"证明投影没动脚本"这一步必要，其余断言放 e2e 会多付秒级且不增加信息
- 台阶: 5（组装转录）的资产守卫；本变更不改台阶五的断言本身，只让它钉住的 fixture 合法
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/evidence/snapshot-manifests.spec.mjs`（先红 2 条 → 10/10）；`tests/evidence/recorded-turn.spec.mjs`（先红 `.map is not a function` → 3/3）；`tests/evidence/recorded-turn-replay.e2e.mjs`（2/2，0 skip，真 Loader 启动）；`tests/lib/evidence/replay.spec.mjs` + `tests/contracts/session-trace.spec.mjs`（5/5）；`tests/checks/gates/repo-gates.test.mjs`（46/46）；`node tools/evidence/project-session.mjs --check`（投影前 NOT a fixed point → 投影后 fixed point）；工具守卫负控（往 `data.stream` 注入 UUID → 拒绝写，exit 1）；幂等重投影（20→20 事件，字节相同）；`node checks/test/census.mjs`（221）；`node checks/test/run.mjs --lane spec`（101 文件 / 891 例，exit 0；中途抓到 `tests/README.md` 未登记 `fixtures/session/` 已补）；`--lane checks`（64 文件 / 529 例，exit 0）；`node checks/verify/verify.mjs --skip-pack`（21 门 PASS）；`node checks/verify/verify.mjs` 完整跑（`pack-artifact` true、`pack-install` true）；`node checks/verify/openspec.mjs` PASS；独立审查（subagent `fe029114`）首轮 REJECT：五项声明全 PASS，BLOCKER 为工具守卫比较了不存在的 `data.message.replayState` 路径——已修为"去掉 `message.id` 的整个 `data`"并加负控
- 证据坐标: `tests/evidence/snapshot-manifests.spec.mjs` 第 2 条（fixed point）与第 3 条（inline-prompt 负控）；`tests/evidence/recorded-turn.spec.mjs` 第 2 条（token 在 fixture、正文在 sidecar）与第 3 条（内联 prompt/tools 篡改 → 红）；`tests/evidence/recorded-turn-replay.e2e.mjs` 第 1 条（回放答案 + 三个 sidecar 逐字）与第 2 条（拆 mount → 红）；`tools/evidence/project-session.mjs` 的 `replayScript()` 守卫（`data` 去掉 `message.id`）及其负控；`git status` 的 `R` rename
- 先红检查: 守卫先红——投影前实跑 `lead-short/session.v4.jsonl: scrubSessionSnapshot is not idempotent`，负控 `carries the {{system}} token: false`；投影后两条转绿。`recorded-turn.spec.mjs` 在 fixture 变 token 后、测试未改前红（`.map is not a function`）；改为 token 断言后绿
- 未执行的检查: `pnpm test` 全量（本变更只动 tests/assets/docs，受影响套件已逐一实跑；全量留给归档前 owner 自跑）；`workspace.expected` 整树比对（本场景不写工作区）

## Deviation Register

- deviation: 卡片 AC1 写"`assistant/message` 与改前字节相同"，实际 `assistant/message.data.message.id` 从原始 UUID 变为 `{{message:6}}`；`data` 去掉 `message.id` 后（含 `llm-replay` 读取的 `data.stream` 与 `message.source.replayState`）字节相同。basis: DSH 的身份归一化按定义改写 message id（`vendor/dsh/snapshots/session/skill-load/session.v4.jsonl` 的 `assistant/message` 同样是 `"id": "{{message:5}}"`），不改它就不是不动点。landing place: 卡片 AC1 核销时注明。
- deviation: 卡片方案第 2 条写守卫"且无原始 UUID、无绝对路径"，实际守卫只断言两个幂等判据。basis: 投影后残留的唯一 UUID 是 `replayState.blocks[0].signature`（DeepSeek reasoning 签名，回放脚本的一部分），DSH 规则原文 "Never redact arbitrary user or tool text merely because it resembles an identifier"，UUID 正则会误报；绝对路径正则在 T-027 的 `bsim init` 工具结果上也会误报。幂等判据是 DSH 自己守卫的定义，升级归一化时自动跟上。landing place: design.md D3。
