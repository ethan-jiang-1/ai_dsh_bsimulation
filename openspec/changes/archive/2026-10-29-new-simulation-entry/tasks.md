# Tasks

## 1. Host 契约测试（red first）

- [x] 1.1 `tests/lib/cockpit/new-case.test.mjs`：有效创建生成 `state.json` / `RUN_RECORD.md` / `input/BP.md`
- [x] 1.2 拒绝：根目录未配置、slug 非法、slug 已存在、BP 空/超限；不覆盖旧目录
- [x] 1.3 已有目录拒绝且不覆盖；`initRun` 失败清理未单独测试
- [x] 1.4 跑测试确认 red

## 2. Host 实现

- [x] 2.1 新增 `src/cockpit/new-case.mjs`：解析根目录、校验、写临时 BP、`initRun`、清理
- [x] 2.2 `src/cockpit/routes.mjs` 注册 `POST /bizsim/cases/new`
- [x] 2.3 跑 1.x 转绿

## 3. 客户端

- [x] 3.1 新增 `NewCase` modal：问题、slug、BP 文本/文件、类型；提交后 `workspaces.create` + `sessions.create` + `openSession`
- [x] 3.2 Start 页 guide 与案件页各加“新建推演”入口
- [x] 3.3 旧 case 新会话的“已有记录”提示本 change 不做，另立 issue；本 change 只保证新 case 的空态
- [x] 3.4 中英字典同步

## 4. 文档与决策

- [x] 4.1 `docs/design/40-cockpit.md` 记录入口、路由、根目录与失败语义
- [x] 4.2 `docs/decisions.md` 加 D80：新问题 = 新 case = 新 workspace，host 建目录并 init
- [x] 4.3 将 3 条已实现 requirement 同步到 `cockpit`/`deployment` 主 spec，并更新 `docs/spec-trace.md`

## 5. 验证

- [x] 5.1 跑 `pnpm test`、`pnpm verify`、`pnpm openspec:check`
- [x] 5.2 live E2E：新建 → 右侧栏是新 case 的 `not_ready` → 旧 case 未变
- [x] 5.3 更新 Delivery Record（只写实际跑过的）

## Delivery Record

- 外部行为: Start/案件页“新建推演”创建新 case、注册 workspace、打开 Lead 会话；新 case 显示 `not_ready`，旧 case 不被覆盖
- 影响面: 新增 `POST /bizsim/cases/new`、`src/cockpit/new-case.mjs`、客户端表单与第四个右侧栏 tab；不改 `bsim` 状态写入口、不改 schema/gate
- 实际跑了什么: `node --test tests/lib/cockpit/new-case.test.mjs`（3 pass）；`pnpm test`（692 pass）；`pnpm verify`（13 gates PASS，pack-artifact 在 git add 后）；live E2E 创建 `case-e2e-dach` 并打开，Brief 显示 `未就绪 / 简报还没准备好: 还缺 brief`；归档前追加 requirement trace 后 `node --test tests/contracts/spec-trace.test.mjs`（3 pass）、`pnpm openspec:check`（PASS）
- 未执行的检查: 旧 case 新会话的“已有记录”提示（已拆出）；390 窄屏与暗色

## Deviation Register

- none: 尚无偏差
