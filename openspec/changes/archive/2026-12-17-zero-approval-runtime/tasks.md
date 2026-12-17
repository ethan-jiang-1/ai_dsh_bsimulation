# Tasks

## 1. Contract & carriers

- [x] 1.1 `openspec/policies/zero-approval-runtime.md`（边界 / HITL 划界 / 阀门四条款 / dev 豁免 / dev-fullaccess 定位 / 检测 / admission / anti-pattern）
- [x] 1.2 CHARTER §17（invariant 含阀门限定 / owner / detector / anti-pattern）
- [x] 1.3 AGENTS.md 规则改写为路由行；`docs/engineering/dev-environment.md` 挂 §17 与 policy 指针
- [x] 1.4 早识别条款：设计/运行前先问是否会越界或触发授权，是则先改道（owner 反馈 2026-12-17）

## 2. Detector

- [x] 2.1 红测先行：`tests/checks/gates/zero-approval.test.ts`（tests/checks lane：违禁 token 红 / 干净绿 / 空扫拒绝）
- [x] 2.2 `checks/gates/zero-approval.ts` 由 `host-boundary` gate 调用（并入既有 gate，不新增 `GATE_LIST` 条目）；`tests/checks/README.md` 登记 zero-approval suite
- [x] 2.3 动态断言：`session-log.ts` 新增 `counts.approvalAsks`（只数 `approval/asked`）；`probes/e2e/session.ts` summary 增 `approvalAsks`，成功判定前断言 0（CHARTER §17 指称入错误信息）

## 3. Spec & trace

- [x] 3.1 delta spec `specs/platform/host-boundary/spec.md`（ADDED requirement + 两 scenario）
- [x] 3.2 主 spec 合并后补 `docs/reference/spec-trace.md` 行指向 `tests/checks/gates/zero-approval.test.ts`（归档收尾时完成）

## 4. Sighting

- [x] 4.1 Real entry: `pnpm verify:fast` 含 `host-boundary` gate（zero-approval 扫描）绿；`probes/e2e/session.ts --no-overlays` 在 e2e sandbox 真实启动 + 一回合完成，报告 `approvalAsks: 0`（session `<redacted>`，`runtime/e2e/report.json`、`runtime/e2e/zero-approval.png`，dev face）
- [x] 4.2 Falsifier: 在 `packages/bizsim-pack/README.md` 临时写入 `plugin_manager` → zero-approval 扫描红（exit 1，命名字段与 token）→ `git checkout` 还原，文件干净

## Delivery Record

- 外部行为: 用户从启动到运行态不见授权卡片；载体不得含审批依赖指引；违规在 verify（静态）与 e2e probe（动态）变红
- 影响面: `AGENTS.md`；`CHARTER.md`；`_backlog/issues/2026-12-17-zero-approval-runtime.md`；`checks/README.md`；`checks/gates/host-boundary.ts`；`checks/gates/index.ts`；`checks/gates/zero-approval.ts`；`checks/quality/gate-red-proofs.json`；`docs/engineering/dev-environment.md`；`openspec/policies/zero-approval-runtime.md`；`packages/bizsim-pack/src/lib/session-log.ts`；`probes/e2e/session.ts`；`tests/checks/README.md`；`tests/checks/gates/repo-gates.test.ts`；`tests/checks/gates/zero-approval.test.ts`；`tests/lib/evidence/session-log.spec.ts`；`openspec/changes/zero-approval-runtime/proposal.md`；`openspec/changes/zero-approval-runtime/design.md`；`openspec/changes/zero-approval-runtime/tasks.md`；`openspec/changes/zero-approval-runtime/specs/platform/host-boundary/spec.md`
- 验收面: L0
- 证据等级: deterministic test, controlled observation
- 失败类: rule drift（gate 漏登记/漏红证）· 文档漂移（doc-maps/docs-links）· probe 断言误报（sensor 口径）
- 选层理由: 静态违禁在文本层即可判定（tests/checks lane 最低真实缝隙）；动态行为必须在真实 DSH 启动 + 真实会话上观察（in-process 假 runtime 看不到 host 审批事件，故挂 e2e probe）
- 台阶: 2（deterministic gate test）+ dev probe 观察面
- 实际跑了什么: `pnpm verify` 全 PASS、`pnpm test` 曾暴露 6 条仓库守卫（CHARTER/AGENTS 预算、gate 上限 32、测试映射、spec-trace），修复后复跑；`pnpm openspec:check` PASS；`pnpm exec vitest run tests/checks/gates/zero-approval.test.ts` 3 passed；`pnpm exec vitest run tests/lib/evidence/session-log.spec.ts tests/checks/gates/zero-approval.test.ts` 30 passed；真实仓库 `checkZeroApproval(repo)` ok:true；反例注入 `plugin_manager` 后扫描 ok:false 并还原；e2e probe 首跑（带 dev overlay）暴露出 `counts.permissions` 宽口径误报（`permission/preset` 与 `approval/policy` 被当卡片），改为 `approval/asked` 精确计数并补确定性回归测试；`probes/e2e/session.ts --no-overlays`（产品默认 workspace-write/ask）真实启动 + 一回合完成，`approvalAsks: 0`
- 证据坐标: `tests/checks/gates/zero-approval.test.ts`；`tests/lib/evidence/session-log.spec.ts` :: counts an approval card ask separately from permission policy events；`runtime/e2e/report.json`（session `<redacted>`，`approvalAsks: 0`）；`runtime/e2e/zero-approval.png`
- 先红检查: tests/checks/gates/zero-approval.test.ts 三个红例（违禁 token × 2 + 空扫）
- 未执行的检查: none: 仓库侧 verify:fast / openspec:check / 定向 vitest 实跑；动态 e2e probe（Chrome + 模型）已跑（dev face，非 blocking gate）

## Deviation Register

- none: 按卡与 design 落地，无偏离
