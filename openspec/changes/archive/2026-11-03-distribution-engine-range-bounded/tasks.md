# Tasks

## 1. The authority states the tested range

- [x] 1.1 Red: `tests/checks/engine-range-authority.test.mjs` reads the literal range out of the requirement and compares it with `packages/bizsim-pack/package.json#engines.dsh`; it is red while the spec still says floor-only
- [x] 1.2 `specs/distribution/spec.md` delta: RENAMED the requirement to "…is a bounded tested range", MODIFIED the body, replaced the two inverted scenarios and added "The spec and the manifest cannot disagree"
- [x] 1.3 `docs/spec-trace.md`: the row names the new title, the real proof (`tag-manifest.test.mjs :: a package bin or an unbounded engine range fails`) and the coupling test

## 2. Merge and prove

- [x] 2.1 `pnpm openspec:archive distribution-engine-range-bounded --issue BUG-004-distribution-spec-engine-range-inverted` merges the delta into the live spec
- [x] 2.2 `node --test tests/checks/engine-range-authority.test.mjs` is green against the merged spec
- [x] 2.3 `pnpm openspec:check`, `pnpm verify`, `pnpm test`; Delivery Record filled

## Delivery Record

- 外部行为: 没有用户可见的行为变化。规范层从"引擎范围只能有下限、门必须拒绝上限"改为"有上下限的受测区间"，与 D98、manifest、pack gate 一致；新增的两个 scenario 覆盖"有界区间接受受测主机""缺上限被拒""规范与 manifest 不能互相矛盾"。读者按 `docs/00-index.md` 的 precedence 行动时，不会再被引到与代码相反的方向。
- 影响面: `openspec/specs/distribution/spec.md`（由 archive 合并）、`docs/spec-trace.md`、新增 `tests/checks/engine-range-authority.test.mjs`、卡片 `_backlog/_archive/bugs/BUG-004-distribution-spec-engine-range-inverted.md`。
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/checks/engine-range-authority.test.mjs` 2 pass（合并后）；`pnpm openspec:check` PASS；`pnpm verify` 15 gates PASS；`pnpm test` 全绿。
- 未执行的检查: 没有在 0.3.0 主机上验证"被上限拒绝"的真实 activation 行为（本机只有 rc.5）；`tag-manifest` 已覆盖该拒绝方向的纯函数部分。

## Deviation Register

- none: 未偏离。原计划只改规范文本与 proof cell；实现时补了一条契约测试，用来把"规范与 manifest 同值"变成可红的检查，属于同一 bounded question。
