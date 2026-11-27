---
status: 已结
opened: 2026-11-28
type: Task
review: agent
reviewed: 2026-11-28
reviewer: subagent:b394763e-a279-4792-8ec3-1eff0e896d74
review_note: Reviewed Wave 2 exact patch-to-peerDependencies and root devDependencies mirroring, CHARTER s3 type guards, resident context byte ceilings, and upstream locale Config schema guard
---

# Issue: 收敛宿主 peerDependencies/devDependencies 精确镜像、常驻上下文预算与 locale Schema 守卫

## 问题与期望结果

十三维接手评估在维度 2（宿主依赖契约）、维度 6（模型体验与常驻上下文预算）与维度 12（上游破坏性升级防御）中识别出 4 处缺口：

1. **`packages/bizsim-pack/package.json#peerDependencies` 与补丁实际引用漂移（维度 2 & 12 黄）**：`presets/lead/preset.patch.yml` 挂载了 `@deepseek-ai/dsh-tool-subagent-control`（及其 `/list-agents` 子入口），`cordis.patch.yml` 挂载了 `@deepseek-ai/dsh-client-locale`，但二者均未列入 `peerDependencies`；反之 `@deepseek-ai/dsh-agent-preset-registry` 已不再由本包补丁挂载却仍留在 `peerDependencies`。`checks/gates/pack.mjs` 仅硬编码检查 3 个包名，漏检其余 11+ 个引用。
2. **根 `package.json#devDependencies` 残留已退役实验性 Agent Teams 包且缺客户端注入包镜像（维度 2 黄）**：根 `devDependencies` 仍保留 `@deepseek-ai/dsh-experimental-agent-team` 与 `@deepseek-ai/dsh-experimental-tool-agent-team`（与 D115 冲突），同时未镜像 `dsh.client.inject` 的客户端宿主包。
3. **常驻提示词跨载体重复与缺少硬体积上限门禁（维度 6 黄）**：`presets/lead/preset.patch.yml` 的 `persona.prefix` 重复阐述了案件内已有 `scaffold/AGENTS.md` 与按需技能（`simulate`/`candidate`/`deliver`）承载的细则，且 `profile-smoke.mjs` / `presets.spec.mjs` 仅做文本相等快照比对，没有常驻字节预算硬上限；`packages/bizsim-pack/README.md` 亦缺少 Model Experience 常驻预算说明且残留 `dsh-v0.2.1-rc.3` 过期基线描述。
4. **`cordis.patch.yml` 整行覆盖 `- id: locale` 缺少上游 `Config` 字段守卫（维度 12 黄）**：`cordis.patch.yml` 通过 `- id: locale` 整行替换设置 `preference: zh`；若未来上游 `@deepseek-ai/dsh-client-locale` 的 `Config` 新增第二个字段，整行替换会静默抹掉上游默认配置而无测试报警。

期望结果：实现补丁引用 ↔ `peerDependencies` ↔ 根 `devDependencies` 精确双向校验，去重 `lead` 常驻 `persona.prefix` 并建立字节硬上限，复用真实 `@deepseek-ai/dsh-client-locale` 导出 `Config` 守卫字段集合，同步更新组装表面快照与包文档。

## 当前情况

- `packages/bizsim-pack/package.json`：`peerDependencies` 缺 `@deepseek-ai/dsh-tool-subagent-control` 与 `@deepseek-ai/dsh-client-locale`，多出 `@deepseek-ai/dsh-agent-preset-registry`。
- `package.json`：`devDependencies` 含两个已退役 `experimental-*agent-team*` 包，缺 `dsh.client.inject` 7 个包与 `@deepseek-ai/dsh-tool-subagent-control`。
- `snapshots/surface/assembled.json`：`sizes.presets.lead.patchBytes = 6899`、`sizes.totals.patchBytes = 17002`，无上限断言。
- `packages/bizsim-pack/README.md:304`：仍写 `The FAQ baseline is dsh-v0.2.1-rc.3`。

## 未决问题

- 无。所有引用包均已在固定子模块 `vendor/dsh/packages/*` 中核实存在。

## 下一步

通过单次契约变更 `pack-peers-and-context-budget` 落地门禁、清单、提示词精简与组装快照更新。

## 方案与取舍

1. **动态补丁解析双向门禁**：在 `checks/gates/pack.mjs` 中直接扫描 `dsh.bundle.patch` 全部 YAML 文件中的 `@deepseek-ai/*` 包名（将 `@deepseek-ai/pkg/subpath` 归一化为根包 `@deepseek-ai/pkg`），要求与 `peerDependencies` 集合 1:1 相等且版本范围包含当前宿主基线；同时要求根 `package.json#devDependencies` 以 `workspace:*` 完整镜像全部 `peerDependencies` 与 `dsh.client.inject` 包，并禁止出现 `experimental-agent-team` / `experimental-tool-agent-team`。
2. **按职责边界精简 `lead` 常驻 `persona.prefix` 并设硬上限**：保留入案前 `start`/H0 立项、`create_goal`/`update_goal`、每个检查点一张决策卡、固定四角色子代理调度、独立 `validator` 与交付语言规则（确保入案前首轮和既有契约测试 100% 满足），压缩与 `scaffold/AGENTS.md` / `deliver` / `candidate` 技能正文重复的冗余叙述，使 `lead.patchBytes <= 6200`、`totals.patchBytes <= 16500`、`totals.skillCatalogBytes <= 2200`，并在 `presets.spec.mjs` 与 `profile-smoke.mjs` 双重校验。
3. **复用真实上游 `Config` Schema**：在 `tests/contracts/locale-default.spec.mjs` 直接导入 `@deepseek-ai/dsh-client-locale` 的 `Config`，断言 `Object.keys(Config.dict)` 精确等于 `['preference']`，杜绝手抄影子 Schema。

## 验收标准

- **AC1（`peerDependencies` 与根 `devDependencies` 双向精确镜像）**：`checks/gates/pack.mjs` 动态校验 `dsh.bundle.patch` 引用集合与 `packages/bizsim-pack/package.json#peerDependencies` 精确一致，根 `package.json#devDependencies` 完整镜像 `peerDependencies` + `dsh.client.inject` 且不含 `experimental-*agent-team*`；`tests/checks/gates/framework.test.mjs` 覆盖缺包/多包/残留包负例。
- **AC2（常驻提示词去重与字节预算硬上限）**：`presets/lead/preset.patch.yml` 去重后保留全部入案前与检查点契约，`tests/contracts/presets.spec.mjs` 与 `checks/release/profile-smoke.mjs` 强制校验 `lead.patchBytes <= 6200`、`totals.patchBytes <= 16500`、`totals.skillCatalogBytes <= 2200`，且 `snapshots/surface/assembled.json` 经 `pnpm surface:record` 同步无漂移。
- **AC3（上游 `locale` `Config` 真实 Schema 守卫与包文档对齐）**：`tests/contracts/locale-default.spec.mjs` 直接校验 `@deepseek-ai/dsh-client-locale` 导出的 `Config.dict` 键集合精确为 `['preference']`；`packages/bizsim-pack/README.md` 补充常驻提示词与按需技能分层说明并对齐 `rc.5` 基线，且不含仓库内部路径。

## Change map

- change_count: 1
- changes: pack-peers-and-context-budget
- why_this_many: 宿主包声明镜像、`locale` 上游配置守卫与预设常驻表面预算同属 `packages/bizsim-pack` 清单与补丁表面契约（跨 `distribution` 与 `host-boundary` 两个 capability，共 3 个 requirement），合并为 1 个 change 同步刷新 `assembled.json` 与锁文件。
- not_split_because: 根 `devDependencies` 补齐 `@deepseek-ai/dsh-client-locale` 是 `locale-default.spec.mjs` 直接导入真实 `Config` 的前置，预设补丁改动与 `pack.mjs` 扫描共享同一组补丁文件。
- landing_order: 1/1 (`pack-peers-and-context-budget`)

## 落地关联

- change: `pack-peers-and-context-budget` (archived 2026-11-28)
- AC1: `tests/checks/gates/framework.test.mjs` :: `checkPack enforces exact peerDependencies and root devDependencies mirroring against patches and client.inject`
- AC2: `tests/contracts/presets.spec.mjs` :: `assembled resident prompt surface stays within lead, total patch, and skill catalog byte ceilings`
- AC3: `tests/contracts/locale-default.spec.mjs` :: `upstream @deepseek-ai/dsh-client-locale Config schema exposes only preference so wholesale row override is safe`
