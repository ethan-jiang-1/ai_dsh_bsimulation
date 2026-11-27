# Design

## Context

`packages/bizsim-pack` 作为 DSH bundle 插件通过 `dsh.bundle.patch` 挂载宿主插件行并通过 `dsh.client.inject` 注入 Web 客户端服务。此前 `peerDependencies` 与根仓库 `devDependencies` 由人工维护，`checks/gates/pack.mjs` 仅抽查 3 个包名，导致补丁切换至固定 `subagent` 工具（D115）与中文默认 `locale`（D117）后出现漏列与死依赖残留。同时，`presets/lead/preset.patch.yml` 的常驻 `persona.prefix` 混入了案件内 `scaffold/AGENTS.md` 与按需技能已完整定义的细则，且缺少硬字节预算门禁。

## Goals / Non-Goals

- **Goals**：
  1. `checks/gates/pack.mjs` 从 `dsh.bundle.patch` 真实 YAML 补丁自动提取全部 `@deepseek-ai/*` 根包名，要求与 `packages/bizsim-pack/package.json#peerDependencies` 集合 1:1 相等，且每个版本范围包含固定宿主版本；同时要求根 `package.json#devDependencies` 完整镜像 `peerDependencies` 与 `dsh.client.inject`（`workspace:*`），并拒绝已退役 `experimental-*agent-team*` 包。
  2. 去重 `presets/lead/preset.patch.yml` 中与案件手册/技能正文重复的语句，在 `presets.spec.mjs` 与 `profile-smoke.mjs` 增设常驻上下文体积硬上限（`lead.patchBytes <= 6200`、`totals.patchBytes <= 16500`、`totals.skillCatalogBytes <= 2200`）。
  3. 直接导入 `@deepseek-ai/dsh-client-locale` 真实导出的 `Config` Schema，守卫 `cordis.patch.yml` 中 `- id: locale` 的整行替换不会遮蔽上游新增配置项。
- **Non-Goals**：
  - 不改变任何预设的角色划分、工具列表、技能目录或运行期协议。
  - 不手抄上游 `locale` Schema 的影子拷贝。

## Decisions

1. **包名归一化规则**：
   - 补丁行 `name` 形如 `'@deepseek-ai/dsh-tool-subagent-control/list-agents'` 时，按 `@scope/pkg` 提取前两段 `'@deepseek-ai/dsh-tool-subagent-control'` 作为 npm 包根名；自引用 `'dsh-bizsim-pack'` 与内置 `'cordis:group'` 不计入宿主 `@deepseek-ai/*` 外部依赖。
2. **常驻提示词分层边界**：
   - `presets/lead/preset.patch.yml` 仅保留每轮对话常驻必需契约：角色定位与人类最终决策权、workspace 启动路由（有 `CURRENT.md` 读它加载 entry skill，无则加载 `start` 技能先过 H0 再建案、`state.json` 仅 `bsim` 写、禁扫树猜文件）、`create_goal`/`update_goal` 生命周期、H0/H1/H2 一检查点一卡规则、固定四角色子代理（`analyst`/`critic`/`panelist`/`validator`）调度与独立 `validator` 铁律、v9+ 简报与 `present` 交付红线、交付语言与 `reference/COMMUNICATION.md` 指针。具体命令参数与阶段细则由按需技能与 `scaffold/` 承载。
3. **真实 Schema 复用**：
   - 根 `package.json#devDependencies` 挂载 `@deepseek-ai/dsh-client-locale: "workspace:*"` 后，测试在 Node + `tsx`/workspace 解析或包导出入口直接读取 `Config.dict` 键集合断言等于 `['preference']`。

## Alternatives

- **用正则匹配 `vendor/dsh/packages/client/locale/src/index.ts` 源码文本**：失败原因——违反“优先复用上游导出的真实 Schema，不留影子契约”原则，源码排版重构即可导致假红或漏检；直接导入包导出的 `Config` Schemastery 对象才是真实契约。
- **把 `lead` 提示词砍到只剩两句话**：失败原因——入案前（workspace 尚无 `runs/case-*` 与 `scaffold/AGENTS.md`）首轮对话只看得到 `lead` 常驻 `persona.prefix` 与技能目录描述；过度删减会破坏 H0 立项、`create_goal` 与一检查点一卡约束。

## Risks / Trade-offs

- **[Risk] `@deepseek-ai/dsh-client-locale` 导出入口为 `.ts` 源码需确认 Node 测试可直接导入或经 `tsx` 解析** → Mitigation：先核对 `vendor/dsh/packages/client/locale/package.json` 的 `exports` 字段，若指向 `dist/`（已由 `vendor-build` 构建）可直接原生 `import`；实测确认无阻断。
- **[Risk] 修改 `presets/lead/preset.patch.yml` 改变组装表面快照与包 `behaviorDigest`** → Mitigation：运行 `node checks/release/profile-smoke.mjs --record-surface` 刷新 `snapshots/surface/assembled.json`，并在最终发布收口波次统一执行 `pnpm export-dist`。

## Migration Plan

无需数据迁移；存量案件按既有 `accept-pack` 机制处理新版本 `behaviorDigest`。
