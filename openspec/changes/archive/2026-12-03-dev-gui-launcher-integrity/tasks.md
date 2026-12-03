# Tasks: dev-gui-launcher-integrity

## 1. RED Regressions & Implementation

- [x] 1.1 Add 7 RED regression tests across `tests/checks/dev/fresh-start.test.mjs` (`BUG-338`, `BUG-340`, `BUG-348`, `BUG-349`, `BUG-404`, `BUG-405`) and `tests/checks/dev/gui-permission-mode.test.mjs` (`BUG-350`) and observe 7/7 RED before implementation.
- [x] 1.2 Implement per-state `LOG`, exact port URL match, workspace-checking `verify_gui`, `pid_owns_port` / `url_port_matches`, prior-host teardown on switch, `assertWorkspace` + empty-workspace guard, `read_state()` initialization + canonical reuse comparison, and read-only vs sandbox reach probe in `tools/dev/gui.sh`.

## 2. Sighting & Closeout

- [x] 2.1 Refresh `checks/test/suite-census.json`, verify 28/28 tests pass across `fresh-start.test.mjs` and `gui-permission-mode.test.mjs`, and pass `pnpm verify:fast`.
- [x] 2.2 Record RED/GREEN evidence and reverse patches on all 7 cards, move to `已落修`, verify 7/7 `pnpm backlog:prove-red`, and complete independent review.

## Delivery Record

- 外部行为: `tools/dev/gui.sh` 校验 `GUI_PID` 对 `GUI_PORT` 的真实进程/进程组归属并拒绝误杀无关进程；切换 `--workspace` 时先停旧宿主；为自定义 `BSIM_GUI_STATE` 隔离日志、按所选端口精确匹配 URL 并由 `--verify` 核验 `/bizsim/workspace` 与目标工作区一致；拒绝空 `--workspace` 并经由 `assertWorkspace` 拒绝 run set/run bundle/受保护根；安全读取缺 `GUI_WORKSPACE` 的部分 state 且规范化路径实现尾斜杠/符号链接复用；区分只读探针目录（`unknown`）与调用方沙箱（`caller-sandbox`）。
- 影响面: `tools/dev/gui.sh`, `tests/checks/dev/fresh-start.test.mjs`, `tests/checks/dev/gui-permission-mode.test.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: distribution / dev GUI launcher state, process ownership, workspace guard, and reach probe integrity (F8)
- 选层理由: 通过 `fresh-start.test.mjs` 与 `gui-permission-mode.test.mjs` 驱动真实 `bash tools/dev/gui.sh` 与隔离临时 `fake-dsh` HTTP 进程端到端验证进程归属、切换停服、日志隔离、工作区拦截与权限探针。
- 台阶: 2
- 实际跑了什么: `node checks/test/census.mjs --write` (229 suites); `node --test tests/checks/dev/fresh-start.test.mjs tests/checks/dev/gui-permission-mode.test.mjs` (28/28 pass); `pnpm verify:fast`; `pnpm backlog:prove-red` 7/7 RED -> GREEN
- 证据坐标: `tests/checks/dev/fresh-start.test.mjs` (`BUG-338`, `BUG-340`, `BUG-348`, `BUG-349`, `BUG-404`, `BUG-405`); `tests/checks/dev/gui-permission-mode.test.mjs` (`BUG-350`)
- 先红检查: 7/7 FAIL before implementation (`status exit 0`, `previous host still alive`, `guiA.log missing`, `run-set exit 0`, `empty workspace exit 0`, `GUI_WORKSPACE: unbound variable`, `read-only dir reported caller-sandbox`)
- 未执行的检查: Cluster C6 full `pnpm test:spec` (run immediately after C6b archives)

## Deviation Register

- none: landed strictly in `tools/dev/gui.sh` and its two dev-launcher test suites with `vendor/dsh` untouched.
