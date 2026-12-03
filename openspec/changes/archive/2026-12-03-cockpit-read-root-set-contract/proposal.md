# Proposal: cockpit-read-root-set-contract

## Why

`docs/architecture/cockpit.md` describes the format of `?run=` (`state.json` + `RUN_RECORD.md`) and `openspec/specs/cockpit/projection/spec.md` leaves read routes as `"the documented local-dev behaviour"`, without explicitly specifying the accepted root set or localhost single-user threat model for `/bizsim/*` read routes (`projection`, `final`, `cases`, `run-settings GET`).

## 可观察断言

- 入口: `GET /bizsim/projection?run=<abs>`, `GET /bizsim/final?run=<abs>`, 与 `docs/architecture/cockpit.md#limits`
- 看到: 读路由明确接受本机单用户环境下任意满足 `isRunDir`（绝对路径 + 合法 `state.json` + `RUN_RECORD.md`）的 run bundle（即使未登记进 DSH workspace registry），同时拒绝相对路径或缺少 `state.json`/`RUN_RECORD.md` 的普通本机目录（404 `not-a-run`），所有内部读取保持 `G17`/`G18` containment；写侧继续执行鉴权 + `assertWorkspace` + `enterSession`。
- 反例: 若任意本机非 run 目录或相对 `?run=` 路径被读路由放行，或 registry 外合法单 run 会话被误拒，`tests/lib/cockpit/routes-adversarial.spec.mjs` 立即失败。

## What Changes

- `docs/architecture/cockpit.md`: 在 `## Limits` 写明 `/bizsim/*` 读路由接受的根集合（任意满足 `isRunDir` 的本机绝对目录，含注册表外/跨 home 单 run 会话）与 localhost 单用户非多租户威胁模型，并与已落地的写侧边界对照。
- `openspec/specs/cockpit/projection/spec.md`: 在 `Single host projection store stays read-only and race-safe` 补全读路由允许根集合、单用户 localhost 威胁模型与非 run / 相对路径拒读条款。
- `tests/lib/cockpit/routes-adversarial.spec.mjs`: 补全注册表外本地 run 可读（200）与非 run/相对路径拒读（404 `not-a-run`）断言。
- 明确不做：不把读路由强行限定到 DSH workspace registry（避免破坏单 run 会话与本地书签），不改变已收紧的写路由鉴权与 `assertWorkspace` 约束。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: codify accepted read-route run root set, localhost single-user threat model, and non-run/relative path refusal in `Single host projection store stays read-only and race-safe`.

## Impact

- Owner files: `docs/architecture/cockpit.md`, `openspec/specs/cockpit/projection/spec.md`, `tests/lib/cockpit/routes-adversarial.spec.mjs`
- Compatibility: zero breaking change to existing single-run sessions or registry-bound workspaces
- Acceptance: `tests/lib/cockpit/routes-adversarial.spec.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `pnpm verify:fast`

## Decomposition

- source_issue: `2026-12-02-cockpit-route-run-root-set-contract`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: 单一能力 `cockpit/projection` 内的读路由根集合契约与威胁模型成文化。
- not_split_because: 规格条款、架构文档 Limits 与对抗负例同属同一契约表述。
- landing_order: cockpit-read-root-set-contract

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: ui
- bounded question: `/bizsim/*` 读路由接受哪些 run 根目录，威胁模型是什么？
- adjacent contracts: `cockpit/projection::Write routes require the host's authenticated caller`
- evidence seam: `tests/lib/cockpit/routes-adversarial.spec.mjs`
- not in scope: `vendor/dsh`, modifying `routes.mjs` runtime behavior
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/architecture/cockpit.md`
- discovery entry: `GET /bizsim/projection?run=<path>`, `GET /bizsim/final?run=<path>`
- earliest capture layer: `tests/lib/cockpit/routes-adversarial.spec.mjs`
