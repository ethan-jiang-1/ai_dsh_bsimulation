# Tasks

## 1. 失败可见化

- [x] 1.1 红测试先行：`tests/contracts/cockpit-ui-failure.spec.ts`（无浏览器、真实客户端运行时；`.spec.ts` 契约车道）覆盖「拒绝点击可见」「纯门禁不报读取失败」「FINAL 不裸路由兜底」
- [x] 1.2 投影分类：`cockpit/projection.ts` 新增 `readErrors`，`errors` 保持并集；`shared/contracts.ts` 增字段
- [x] 1.3 视图判定：`view-model.ts` 的 `degraded` 只认 `readErrors`，新增 `errors.read` / `errors.gate`
- [x] 1.4 界面：`brief.tsx` / `decision-studio.tsx` 按类别出横幅并点名文件；`primitives.tsx` 的 `EvidenceFooter`/`FinalLink` 落失败态；zh/en 字典成对
- [x] 1.5 既有契约对账：`cockpit-client-interactions`（FINAL 兜底）、`cockpit-view-model`（errors 形状）随新契约更新
- [x] 1.6 重建客户端 bundle 并在真实 dev GUI 复测（`runtime/e2e/after-fix.png`、`after-fix-doc.png`）

## 2. Sighting

- [x] 2.1 真实入口：在 `http://127.0.0.1:3132` 的「决策评审」右栏「简报」看到横幅由「部分文件读取失败」变为「有内容门禁错误（human/FEEDBACK.md）」；点「证据依据」仍打开 BASIS 正文
- [x] 2.2 证伪：把 `degraded` 改回 `projErrors.length > 0`，`cockpit-ui-failure.spec.ts` 必红；恢复后绿

## Delivery Record

- 外部行为: 纯门禁投影不再谎称读取失败；点击被拒时按钮下出现拒绝文案；FINAL 不再裸路由兜底。
- 影响面: `packages/bizsim-pack/src/cockpit/projection.ts`、`packages/bizsim-pack/src/lib/brief-readiness.ts`、`packages/bizsim-pack/src/shared/contracts.ts`、`packages/bizsim-pack/src/client/contract/view-model.ts`、`packages/bizsim-pack/src/client/contract/primitives.tsx`、`packages/bizsim-pack/src/client/contract/helpers.tsx`、`packages/bizsim-pack/src/client/cases/cases.tsx`、`packages/bizsim-pack/src/client/decision/brief.tsx`、`packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`、`packages/bizsim-pack/src/client/decision/decision-studio.tsx`、`packages/bizsim-pack/src/client/contract/dictionaries-zh.ts`、`packages/bizsim-pack/src/client/contract/dictionaries-en.ts`、`tests/contracts/cockpit-ui-failure.spec.ts`、`tests/contracts/README.md`、`checks/test/suite-census.json`、`checks/mutants/baseline.json`、`checks/release/artifact-manifest.json`、`_dist/安装手册.md`。
- 验收面: L0
- 证据等级: deterministic test
- 失败类: UI 语义/协议字段新增
- 选层理由: 客户端运行时契约测试能直接观察横幅与点击失败态；更便宜的类型检查看不见"横幅说错话"。
- 台阶: 3
- 实际跑了什么: `pnpm typecheck`；`npx vitest run tests/contracts/cockpit tests/lib/cockpit`（33 文件 467 用例，含独立复核后新增的投影分类与横幅插值用例）；`pnpm build`；`tools/dev/gui.sh --restart` + `probe-click.ts` 截图。
- 证据坐标: `tests/contracts/cockpit-ui-failure.spec.ts`；`runtime/e2e/after-fix.png`、`runtime/e2e/after-fix-doc.png`。
- 先红检查: `pnpm backlog:prove-red BUG-711-evidence-doc-open-silent-failure` -> RED（`AssertionError: a refused open shows the refusal at the click site`）then GREEN。
- 未执行的检查: 未跑 `pnpm test:spec` 全量（只跑 cockpit 相关套件）与 `probe:surface-audit`；`pnpm verify:fast` 已跑。

## Deviation Register

- 独立复核（subagent）PASS-WITH-FINDINGS；1–4 已修（readiness 的 fs/parse 分类、FINAL 与 JSON 推送走同一分类、投影级回归、横幅插值断言）。
- 遗留（finding 5）：`decision-studio.tsx` 的 Scenarios 卡与 `charts.tsx` 的 BASIS 引用 chip 仍丢弃 `openDocument` 的返回值，属同一失败态缺口，不在本卡 AC 内；已记入 BUG-711 的 `## 修复关联` 作为后续同类位置，不扩本变更。
