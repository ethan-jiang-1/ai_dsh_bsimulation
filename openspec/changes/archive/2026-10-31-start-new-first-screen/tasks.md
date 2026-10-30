# Tasks

## 1. 渲染测试先红

- [x] 1.1 `tests/contracts/cockpit-client.test.mjs` 的假 React 补 `useState` 等 hook，并加 `expand()` 把函数组件展开成元素树，让 `bizsim-new` 的 tab 组件可直接渲染。
- [x] 1.2 新增用例「新案件首屏陈述任务」：渲染出的文本含定位、需要、交付、拍板、非目标五句；并断言两套字典键一致。
- [x] 1.3 新增用例「被阻断的提交点名缺项」：问题与 BP 都空时文本含两项缺项名、提交按钮 `disabled`；纯函数 `newCaseMissing` 分别覆盖缺两项、只缺 BP、无缺项。
- [x] 1.4 跑 `node --test tests/contracts/cockpit-client.test.mjs` 确认红（两条新用例失败，其余 15 条通过）。

## 2. 文案与渲染

- [x] 2.1 zh/en 字典加 6 个键：`new.task` / `new.taskDetail` / `new.nonGoals` / `new.missing` / `new.needQuestion` / `new.needBp`。
- [x] 2.2 `NewCaseForm` 在字段前渲染任务块；动作区上方按缺项渲染 `new.missing`；`NewCaseTab` 传 `locale`。
- [x] 2.3 `Cases` 空态加同一句定位（`new.taskDetail`）。
- [x] 2.4 跑 `node --test tests/contracts/cockpit-client.test.mjs` 转绿（18/18）。

## 3. 追踪与文档

- [x] 3.1 `docs/decisions.md` 加 D88：首屏四问与非目标由入口陈述，不再靠 H0 对话解释。
- [x] 3.2 `docs/spec-trace.md` 为两条新 requirement 各加一行，proof 指向新测试名（在归档合并 delta 之后添加；见 Deviation Register）。

## 4. 门禁、归档与重拍

- [x] 4.1 `pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿。
- [x] 4.2 `pnpm openspec:archive start-new-first-screen --issue 2026-10-31-start-new-first-screen --close`。
- [x] 4.3 用 `node probes/e2e/cockpit-shot.mjs --workspace runs/case-live-e2e --view new --out runtime/e2e/new-1280-after.png` 重拍首屏，确认四问可见。
- [x] 4.4 代理重跑 5 项走查并把结果写进 research `2026-10-30-live-observations` §6。

## Delivery Record

- 外部行为: 新案件首屏在字段之前显示三行任务陈述（评估什么 / 需要与交付 / 非目标），问题或商业计划为空时在动作区上方点名缺项，cases 空态复用同一句定位；中英字典各新增 6 个键，`newCaseMissing` 作为纯函数导出供契约测试断言。
- 影响面: `packages/bizsim-pack/src/client/client.js`（`NewCaseForm`、`NewCaseTab` 传 locale、`Cases` 空态、zh/en 字典、`newCaseMissing` 导出）、`tests/contracts/cockpit-client.test.mjs`（假 React 加 hook、`expand()`、2 条新用例、导出清单加 `newCaseMissing`）、`docs/spec-trace.md`（归档后两行）、`docs/decisions.md`（D88）。
- 实际跑了什么: 先红——两条新用例在实现前失败（首屏缺四问文案；`newCaseMissing` 不存在），其余 15 条绿。实现后 `node --test tests/contracts/cockpit-client.test.mjs` 18/18；`pnpm test` 752/752（重跑两次确认；首次全量运行出现过一条非本改动的失败，随后连续两轮全绿，按仓库已知的满载 flake 观察记录）；`pnpm verify` 13 门 PASS；`pnpm openspec:check` PASS。归档：`pnpm openspec:archive start-new-first-screen --issue … --close` 成功，`openspec/specs/cockpit/spec.md` 末尾合并两条 requirement，trace 两行随后补齐，归档后 `pnpm verify` 13 门 PASS、`pnpm test` 752/752。重拍：`runtime/e2e/new-1280-after.png` 首屏可见四问与非目标，动作区显示「还不能提交：还缺 决策问题、商业计划」；代理五项走查重跑 5/5（research §6.1）。
- 未执行的检查: 未在非 macOS / 其他 Chrome 上截图；未验证英文首屏在 390 宽下的换行；未做真人走查（代理走查结果见 research §6）。

## Deviation Register

- spec-trace 两行延后到归档之后添加：`tests/contracts/spec-trace.test.mjs` 要求 trace 行与 `openspec/specs/` 的 requirement 一一对应，归档前 spec 还没有这两条 requirement，提前加会让 `extra` 断言变红。依据：该测试的 `missing`/`extra` 断言与 `openspec archive` 的 delta 合并行为。
- `newCaseMissing` 作为公开导出加入 bundle：与 `askOptions` 等既有纯函数同一导出面，供 keyless 契约测试直接断言缺项名单；它不读写状态、不发起请求。
