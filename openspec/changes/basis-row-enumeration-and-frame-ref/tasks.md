# Tasks

## 1. Regression tests and fixes

- [x] 1.1 Add the two red regressions (`tests/lib/gates/artifact-gates.spec.mjs :: basis gate names an unknown role, materiality, and use_mode instead of silently disabling its critical rules`; `tests/lib/gates/frame-binding.spec.mjs :: a non-frame role with a resolvable frame_ref fails the basis gate`) and observe RED (2 failed)
- [x] 1.2 Add `ROLES`/`MATERIALITIES`/`USE_MODES` + `checkEnums` to `packages/bizsim-pack/src/lib/gates/basis.mjs`, call it from both views, and reject a non-frame role's non-empty `frame_ref`
- [x] 1.3 Re-run the basis/frame/grammar suites and record the new test counts in `checks/test/suite-census.json`

## 2. Sighting

- [x] 2.1 Real entry: `runGate(runDir, 'basis')` on a `quick_review` run whose Basis row carries `Decision_Critical` / `Constraint` / `Base`, and a `bp_number` row carrying `frame_ref: FC-1`
- [x] 2.2 Falsifier: revert `checkEnums` or the `checkFrameRef` role branch; the named regression goes red

## Delivery Record

- 外部行为: `bsim check <run> --gate basis` 现在对 `role`/`materiality`/`use_mode` 的枚举外取值逐个命名报错（Markdown 行与 `basis.json` 两视图一致），因此 `Decision_Critical` 之类的拼写不再静默关掉 decision-critical 路由规则；非 frame role 携带可解析 `frame_ref` 也会被拒绝；全部合法枚举值与 constraint/preference 绑定行为不变。
- 影响面: `packages/bizsim-pack/src/lib/gates/basis.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L3
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/frame-binding.spec.mjs tests/lib/gates/grammar-corpus.spec.mjs` (64/64), `node checks/test/census.mjs`, `node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/frame-binding.spec.mjs`
- 先红检查: 两个新回归在修复前失败（`B-002 has unknown materiality` 与 `B-002 has a frame_ref ...` 均未出现），修复后 64/64 通过
- 未执行的检查: `node checks/test/run.mjs --all` 与 `node checks/mutants/run.mjs`（本轮 Wave 5 收尾统一执行）
- 审查修正: 独立审查（subagent `558b9f65`，APPROVE）指出 `checkEnums` 去空白而 `checkRoute` 比较原文，padded ` decision_critical` 仍可绕过路由规则；已在同一 change 内 trim 后匹配，并把 `frame_ref` requirement 明确限定为 v3+ run

## Deviation Register

- none: scoped to `BUG-254` and `BUG-255` within the basis-row enumeration contract
