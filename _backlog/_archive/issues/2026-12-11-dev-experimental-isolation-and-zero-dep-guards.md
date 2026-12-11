---
status: 已结
opened: 2026-12-11
type: Task
review: agent
reviewed: 2026-12-12
reviewer: subagent:e9aedb71-5884-46b7-a4db-288fba71e40c
review_note: AC1: checks/gates/lib.ts + framework.test.ts; AC2: checks/gates/pack.ts + framework.test.ts; AC3: checks/gates/host-boundary.ts + repo-gates.test.ts; AC4: tools/dev/gui.sh + gui-permission-mode.test.ts + fresh-start.test.ts; AC5: docs/engineering/dev-environment.md + tools/dev/README.md; verify --strict-warnings 31/31 PASS; pnpm test 285/285 (2683 cases) PASS
---

# Issue: 开发态实验插件隔离防串用与发行包全量实验包零依赖门禁加固

> 研究来源：[2026-12-11-dev-experimental-isolation-hardening](../research/2026-12-11-dev-experimental-isolation-hardening/README.md)（完整对照分析：[dev-experimental-isolation-hardening.md](../research/2026-12-11-dev-experimental-isolation-hardening/dev-experimental-isolation-hardening.md)）

## 问题与期望结果

对照兄弟仓 `ai_dsh_assitant` 的开发态实验插件隔离加固实践并实测本仓现行代码，确认存在三类需要收口的真实缺口：

1. **发行包对上游实验包的零依赖封堵存在 5 条门禁盲区**：本仓钉住的 `vendor/dsh/packages/experimental/`（`dsh-v0.2.2-rc.5`）包含 **63 个**实验包，其中 **21 个包名不含 `experimental`**（如 `@deepseek-ai/dsh-cua`、`@deepseek-ai/dsh-tool-ralph`、`@deepseek-ai/dsh-action-cards`、`@deepseek-ai/dsh-terminal-panel`、`@deepseek-ai/dsh-webhook` 等）。现行 `checks/gates/pack.ts` 仅拦截 `dsh-experimental-.*agent-team`，未扫 `optionalDependencies`，也不阻断 `dsh.bundle.patch`（`cordis.patch.yml` + 5 份 `presets/*/preset.patch.yml`）、`dsh.client.inject`/`external` 与根 `package.json` 混入其余 62 个实验包；`checks/gates/host-boundary.ts` 仅用正则拦截 `vendor/dsh` 相对路径，未用 AST 阻断 `packages/bizsim-pack/{src,scripts}/**` 导入实验包名或子路径。
2. **`tools/dev/gui.sh` 存在实锤 dev 实例账本串用 Bug**：
   - **反向串用 `--inspector`**：`tools/dev/gui.sh` 仅单向拦截「旧实例无 `--inspector` → 新请求要 `--inspector`」，未拦截反向「旧实例带 `--inspector` → 普通 `pnpm dev:gui`」。由于 `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml` 默认开启 `captureFetch: true` 且 `vendor/dsh/packages/experimental/inspector/src/host/inspection/network.ts` 全明文零脱敏导出请求头，普通 dev 会话会静默复用带实验插件与明文抓包的实例，违背 `tools/dev/README.md` P6 证据口径；
   - **双向串用 `--overlays`**：`runtime/gui.state` 未记录 `GUI_OVERLAYS`，普通启动与 `--overlays` 启动互相静默复用；
   - **状态复位与参数对齐遗漏**：`read_state()` 漏清 `GUI_INSPECTOR`，且显式传入与旧实例不同的 `--permission-mode` 或 `--dsh-bin` 时仍复用旧实例。
3. **排障文档与 P6 口径漂移**：`docs/engineering/dev-environment.md` 排障表仍指导用户在 Web 输入 `/export` 下载 ZIP，但 `packages/bizsim-pack/cordis.patch.yml` 已默认禁用注册 `/export` 的 `session-log-download` 插件；`tools/dev/README.md` 的 P6 表格也漏列 `--inspector` 及其明文抓包边界。

**期望结果**：在不触碰 `vendor/dsh/`、不改动发包运行态代码（`packages/bizsim-pack/**` 零变更）的前提下：
- 以动态扫描 `vendor/dsh/packages/experimental/*/package.json`（含空集 fail-closed 守卫）为唯一事实源，在 `checks/gates/pack.ts` 与 `checks/gates/host-boundary.ts` 机械封堵全部发行泄漏口；
- 修复 `tools/dev/gui.sh` 双向对称复用判定与 `runtime/gui.state` 字段，消除 `--inspector` / `--overlays` / 显式参数串用，同时保持普通启动之间的热复用快路径；
- 对齐 `docs/engineering/dev-environment.md` 与 `tools/dev/README.md` 口径，并补齐先红后绿的门禁与脚本回归测试。

## 当前情况

- `packages/bizsim-pack/src/host/trace-log.ts` 仅通过 `hostService(ctx, 'inspector')` 做运行时可选鸭子类型镜像（零模块导入）；`packages/bizsim-pack/scripts/bsim/env.ts` 的 `AGENT_TEAM_PROFILE_BUNDLE` 仅为用于 `R-004` 拒绝共存的字符串常量（非 `import`）。
- 现行 `packages/bizsim-pack/` 与根 `package.json` 实际上已处于零实验包依赖状态，但缺少机械守卫防止未来回退；`tools/dev/gui.sh` 串用 Bug 已在源码行级核实。
- `checks/gates/pack.ts` 属于 `pnpm verify:fast`，必须在未跑 `pnpm vendor:build` 的 fresh clone 上运行；`vendor/dsh/packages/experimental/*/package.json` 为子模块源码文件，初始化子模块后即存在。

## 未决问题

- 无未决设计分歧；范围仅触及 `checks/gates/`、`tools/dev/gui.sh`、`tests/checks/`、`docs/` 与 `openspec/specs/platform/{distribution,host-boundary}/spec.md`（不改发包产物，无需重打 tarball 或重录 mutant baseline）。
- 结案审查约束：本卡变更触及 `checks/gates/`（guarded seam），按 `_backlog/AGENTS.md` 结案须由人类或独立子代理复核（`review: user` 或 `reviewer: subagent:<id>`）。

## 下一步

1. 人类确认后，执行 `pnpm openspec:new dev-experimental-isolation-hardening --issue 2026-12-11-dev-experimental-isolation-and-zero-dep-guards --domain platform` 创建单件变更；
2. 先补红测、再落地门禁加固、`gui.sh` 对称复用修复与文档对齐，跑通 `pnpm verify`、`pnpm test` 与 `gui.sh` 互补态测试；
3. 完成独立复核后，通过 `pnpm openspec:archive dev-experimental-isolation-hardening --issue 2026-12-11-dev-experimental-isolation-and-zero-dep-guards --close --review ...` 同轮归档变更、本卡与研究题。

## 方案与取舍

已排查 `openspec/rejected/platform.md`、`openspec/rejected/repo.md`（`pnpm openspec:rejected --domain platform` / `--domain repo`）与 `openspec/triggers.md`：

- **`R-001`（vendor 只读铁律）**：零修改 `vendor/dsh/`；仅只读扫描 `vendor/dsh/packages/experimental/*/package.json` 收集官方实验包清单。
- **`R-003` / `R-004` / `R-059`（发行包零第三方/实验依赖与礼貌客体）**：把既有对 `experimental-*agent-team*` 的单点禁用推广为对全量 `vendor/dsh/packages/experimental/` 的动态零依赖守卫，同时保留 `tools/dev/gui.sh --inspector` 作为纯本地开发 opt-in 叠加层（永不进发行包）。
- **`R-055`（不搬移稳定 `runtime/` 根槽）**：保持 `runtime/gui.state` 原路径与轻量 shell key-value 形态，**不照搬** `ai_dsh_assitant` 的 JSON 实例账本重写；仅补 `GUI_OVERLAYS`、修正 `read_state()` 重置并改成双向对称复用校验，同时向后兼容缺字段旧 `gui.state`。
- **`R-057`（不写死影子黑名单）**：动态从上游实验目录收集包名并加空集 fail-closed 守卫，不维护手工黑名单，也不把 `inspector-profile` 拆写进自建 `debug.overlay.yml`（继续直接引用上游 `vendor/dsh/packages/experimental/inspector-profile/cordis.patch.yml`）。
- **`openspec/triggers.md`**：未触发任何挂起项（不涉及 `T-019`、`T-023`、`T-027` 等）。
- **门禁落位与防误杀取舍**：不新增独立门禁文件，直接增强现有 `checks/gates/pack.ts` 与 `checks/gates/host-boundary.ts`；在 `host-boundary.ts` 复用现成 `checks/gates/ts-ast.ts`（`parseTsSourceFile`）仅检查 `ImportDeclaration` / `ExportDeclaration` / `import()` / `require()` 模块说明符（含 `${pkg}/...` 子路径），确保对 `trace-log.ts` 鸭子类型 `hostService(ctx, 'inspector')` 与 `scripts/bsim/env.ts` 的 `AGENT_TEAM_PROFILE_BUNDLE` 常量零误报；在 `pack.ts` 对 `dsh.bundle.patch` 跳过注释与 YAML 多行文本块后再校验行 `name`（不强依赖未构建的 `vendor/dsh/vendor/include/lib/index.js`，保证 fresh clone `verify:fast` 通过）。

## 验收标准

- **AC1（动态实验包唯一事实源与空集守卫）**：新增共享收集函数从 `vendor/dsh/packages/experimental/*/package.json` 动态收集全部实验包名（覆盖含与不含 `experimental` 前缀的 63 个包），当目录缺失或结果为空时 fail closed；单测证明正例能识别 `@deepseek-ai/dsh-cua`、`@deepseek-ai/dsh-tool-ralph`、`@deepseek-ai/dsh-experimental-inspector` 且空目录变红。
- **AC2（`pack` 门禁全量封堵发行清单与 patch）**：`checks/gates/pack.ts` 禁止任何动态实验包出现在 `packages/bizsim-pack/package.json` 的 `dependencies` / `optionalDependencies` / `peerDependencies` / `devDependencies`、`dsh.client.inject` / `dsh.client.external`、`dsh.bundle.patch` 全部 6 份 patch（含 `cordis.patch.yml` 与 `presets/*/preset.patch.yml`、flow mapping 与带引号键，注释与提示词散文零误报）、以及根 `package.json` 依赖段；每条泄漏口均有先红后绿的负例单测覆盖，并同步更新 `openspec/specs/platform/distribution/spec.md`（保持 `docs/reference/spec-trace.md` 1:1 证明映射）。
- **AC3（`host-boundary` 门禁 AST 阻断源码/脚本导入）**：`checks/gates/host-boundary.ts` 基于 `checks/gates/ts-ast.ts` 阻断 `packages/bizsim-pack/**`（含 `.ts`/`.tsx`/`.mts`/`.cts`/`.js`/`.mjs`/`.cjs`/`.jsx`）静态 `import` / `export ... from`、`import = require()`、动态 `import()`、`require()`、`require.resolve()`、`import.meta.resolve()` 与 `type import()` 导入任意实验包及其子路径（`${pkg}/...`），对字符串常量（如 `AGENT_TEAM_PROFILE_BUNDLE`）与运行时 `hostService(ctx, 'inspector')` 零误报；配套负例单测覆盖并同步更新 `openspec/specs/platform/host-boundary/spec.md`（保持 `docs/reference/spec-trace.md` 1:1 证明映射）。
- **AC4（`tools/dev/gui.sh` 双向防串用修复与互补态回归）**：`tools/dev/gui.sh` 在 `read_state()` 重置 `GUI_INSPECTOR`/`GUI_OVERLAYS`/`GUI_DSH_BIN`，落盘记录 `GUI_OVERLAYS` 与 `GUI_DSH_BIN`（`--json` 仅按已记录状态透出，绝不泄露 CLI 标志），复用判定对 `--inspector`、`--overlays` 双向对称校验，对显式传入的 `--permission-mode` / `--dsh-bin` 不一致时停止旧实例重建；向后兼容缺字段旧 `gui.state`，且普通启动之间保持热复用快路径；`tests/checks/dev/gui-permission-mode.test.ts` 与 `tests/checks/dev/fresh-start.test.ts` 补齐双向负例、显式参数切换与热复用正例回归。
- **AC5（排障文档对齐与全仓验证地板）**：`docs/engineering/dev-environment.md` 明确标注 `/export` 依赖默认禁用的 `session-log-download` 需经 profile patch 显式开启，并明示 `--inspector` 开启 `captureFetch: true` 明文抓包边界；`tools/dev/README.md` P6 表纳入 `--inspector`；全量 `pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿且 `git -C vendor/dsh status --porcelain` 为空。

## Change map

- change_count: 1
- changes: dev-experimental-isolation-hardening
- why_this_many: 发行包实验包零依赖门禁（`platform/distribution` + `platform/host-boundary` delta）与 `tools/dev/gui.sh` 开发态实验插件防串用修复及排障文档对齐共同守卫同一核心不变量（实验包严格仅限开发态按需挂载、零泄漏进发行包与普通 dev 会话），改动规模紧凑（零触碰发包运行态代码），单件变更即可完整评审、验证与归档。
- not_split_because: 不按文件/目录机械拆分门禁与 dev 脚本（避免变更工厂），且两者共享同一独立复核边界（因触及 `checks/gates/` 整体走独立复核）。
- landing_order: 1) dev-experimental-isolation-hardening

## 落地关联

- change: `dev-experimental-isolation-hardening` (archived 2026-12-12)
