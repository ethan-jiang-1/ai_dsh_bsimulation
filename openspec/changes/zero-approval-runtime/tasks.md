# Tasks

## 1. Contract & carriers

- [x] 1.1 `openspec/policies/zero-approval-runtime.md`（边界 / HITL 划界 / 阀门四条款 / dev 豁免 / dev-fullaccess 定位 / 检测 / admission / anti-pattern）
- [x] 1.2 CHARTER §17（invariant 含阀门限定 / owner / detector / anti-pattern）
- [x] 1.3 AGENTS.md 规则改写为路由行；`docs/engineering/dev-environment.md` 挂 §17 与 policy 指针

## 2. Detector

- [x] 2.1 红测先行：`tests/checks/gates/zero-approval.test.ts`（tests/checks lane：违禁 token 红 / 干净绿 / 空扫拒绝）
- [x] 2.2 `checks/gates/zero-approval.ts` + `checks/gates/index.ts` 注册（不进 `COMMIT_SKIP_GATES`）+ `gate-red-proofs.json` + `checks/README.md`
- [x] 2.3 动态断言：`probes/e2e/session.ts` summary 增 `permissions`，成功判定前断言 0（CHARTER §17 指称入错误信息）

## 3. Spec & trace

- [x] 3.1 delta spec `specs/platform/host-boundary/spec.md`（ADDED requirement + 两 scenario）
- [x] 3.2 `docs/reference/spec-trace.md` 行指向 `tests/checks/gates/zero-approval.test.ts`

## 4. Sighting

- [ ] 4.1 Real entry: `pnpm verify` 含 `zero-approval` gate 绿；`node probes/e2e/session.ts` 在 e2e sandbox 报 `permissions: 0`（需 Chrome + model，dev face）
- [x] 4.2 Falsifier: 在 `packages/bizsim-pack/README.md` 临时写入 `plugin_manager` → `zero-approval` gate 红（exit 1，命名字段与 token）→ `git checkout` 还原，文件干净

## Delivery Record

- 外部行为: 用户从启动到运行态不见授权卡片；载体不得含审批依赖指引；违规在 verify（静态）与 e2e probe（动态）变红
- 影响面: `CHARTER.md`；`AGENTS.md`；`docs/engineering/dev-environment.md`；`openspec/policies/zero-approval-runtime.md`；`checks/gates/zero-approval.ts`；`checks/gates/index.ts`；`checks/quality/gate-red-proofs.json`；`checks/README.md`；`tests/checks/gates/zero-approval.test.ts`；`probes/e2e/session.ts`；`docs/reference/spec-trace.md`；`openspec/changes/zero-approval-runtime/proposal.md`；`openspec/changes/zero-approval-runtime/design.md`；`openspec/changes/zero-approval-runtime/tasks.md`；`openspec/changes/zero-approval-runtime/specs/platform/host-boundary/spec.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift（gate 漏登记/漏红证）· 文档漂移（doc-maps/docs-links）· probe 断言误报（sensor 口径）
- 选层理由: 静态违禁在文本层即可判定（tests/checks lane 最低真实缝隙）；动态行为必须在真实 DSH 启动 + 真实会话上观察（in-process 假 runtime 看不到 host 审批事件，故挂 e2e probe）
- 台阶: 2（deterministic gate test）+ dev probe 观察面
- 实际跑了什么: `pnpm verify:fast`（13 个相关 gate 全 PASS，含 zero-approval / static-shapes / docs-links / doc-maps / openspec / rejected / lint / complexity）；`pnpm openspec:check` PASS；`pnpm exec vitest run tests/checks/gates/zero-approval.test.ts` 3 passed；真实仓库 `checkZeroApproval(repo)` ok:true；反例注入 `plugin_manager` 后 gate ok:false 并还原
- 证据坐标: `tests/checks/gates/zero-approval.test.ts`；`checks/quality/gate-red-proofs.json`；`runtime/reports/verify/2026-12-17T01-39-15-457Z.json`（本地工件）
- 先红检查: tests/checks/gates/zero-approval.test.ts 三个红例（违禁 token × 2 + 空扫）
- 未执行的检查: none: 仓库侧所需 suites 实跑（verify:fast 含 zero-approval / doc-maps / rejected / openspec / docs-links、pnpm openspec:check、定向 vitest）；动态 e2e probe（需 Chrome + 模型）未跑，任务 4.1 保持未勾（dev 观察面，非阻塞 gate）

## Deviation Register

- none: 按卡与 design 落地，无偏离
