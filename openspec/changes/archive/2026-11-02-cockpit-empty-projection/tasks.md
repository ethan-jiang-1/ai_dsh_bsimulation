# Tasks

## 1. Distinguishable refusals

- [x] 1.1 Red: `tests/lib/cockpit/cockpit-cases.test.mjs` asserts different codes for a session with no run and a path that is not a run
- [x] 1.2 `routes.mjs`: `projection` and `final` answer `no-run` / `not-a-run` / `no-final` with the prose kept
- [x] 1.3 The bound-run projection stays byte-compatible (test asserts the 200 body)

## 2. Empty state, not a status line

- [x] 2.1 Red: `tests/contracts/cockpit-client.test.mjs` pins `projectionState` and forbids `projection HTTP` and raw-error concatenation
- [x] 2.2 `client.js`: `load()` keeps the code, `projectionState()` classifies, the three panels branch on it
- [x] 2.3 zh/en copy: `brief.noCase`, `brief.noCaseHint`; `brief.error` becomes a retry sentence with no status

## 3. Closeout

- [x] 3.1 `docs/spec-trace.md` row for the new `cockpit` requirement
- [x] 3.2 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: 没有绑定案件的会话里，决策/Brief/过程 tab 显示中性空状态（"这个会话还没有打开案件" + 下一步指引），不再出现红色错误与 `HTTP <code>`；真正的失败显示一句人话"暂时读不到这个案件，请稍后重试"，状态码只留在诊断对象里。宿主读路由的 404 现在带可判别的 `code`（`no-run` / `not-a-run` / `no-final`），原有 `error` 文本保留。
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`、`packages/bizsim-pack/src/client/client.js`（`load()`、新纯函数 `projectionState`、三个面板分支、zh/en 文案）、`tests/lib/cockpit/cockpit-cases.test.mjs`、`tests/contracts/cockpit-client.test.mjs`、`docs/spec-trace.md`。
- 实际跑了什么: `node --test tests/lib/cockpit/cockpit-cases.test.mjs` 7 pass（含新的两条）；`node --test tests/contracts/cockpit-client.test.mjs` 22 pass（含 `projectionState` 分类、禁用 `projection HTTP` 文本、三面板接线）；`pnpm test` 832 pass；`pnpm verify` 14 gates PASS。
- 未执行的检查: 多 vendor/dsh 的 UI 版本变化未回归。
- 页面证据（2026-11-02 补采，headless Chrome + CDP，本地 3132 真机）：修复前 `暂时读不到这个案件: projection HTTP 404`（红框）；第一版修复后仍是红框（`snapshot()` 丢掉 `failure`）；补 `snapshot()` 后为中性空状态「这个会话还没有打开案件 / 从 Cases 打开一个，或新建推演」。截图 `runtime/e2e/decision-empty-after2.png`（gitignored）。追修不改变本 change 的契约，只让契约生效；回归测试 `the store snapshot carries the classified failure`。
- Active triggers: 与本 change 无关，无一触发。

## Deviation Register

- 原计划的"页面证据：无案件会话切到决策 tab 出现空状态"未能采集：本环境没有可驱动的浏览器。替代：宿主 404 的 `code`（网络层）+ 纯函数分类测试 + 三面板接线测试；UI 断言留给下一次有人肉走查（T-023）。
- `final` 路由一并加了 `no-final` code：本不在最小修复范围，但它是同一类"客户端拿不到空状态"的缺口，且改动只有一行。
