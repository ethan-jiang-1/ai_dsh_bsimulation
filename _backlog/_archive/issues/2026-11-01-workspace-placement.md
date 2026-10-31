# Issue: 把 run bundle 放进用户的 workspace（数据模型 + CLI 解析 + 生命周期）

> 立卡: 2026-11-01 | 状态: 已结 | 类型: Feature

研究：[2026-11-01-workspace-as-product](../research/2026-11-01-workspace-as-product/README.md) · 模型 [workspace-model](../research/2026-11-01-workspace-as-product/workspace-model.md) · **命令面与解析表** [cli-contract](../research/2026-11-01-workspace-as-product/cli-contract.md) · 待拍板 [decision-register](../research/2026-11-01-workspace-as-product/decision-register.md)

## 问题与期望结果

今天 BizSim 是「插件 + 一个旁置的 case root」：`bsim setup` 默认把数据放在 `~/BizSim/cases`，一个 case 目录就是一个 DSH workspace，session 以 case 目录为 cwd。插件内容确实在包里，但**产物不在用户的项目里**。

期望的状态是三层分离：

```text
插件内容   在包里、只读（presets / skills / 模板 / CLI / client）     —— 不变
启动组合   $DSH_HOME/profiles/bizsim/** + setup.json                —— 部署元数据
用户 workspace  /path/to/project/**                                 —— 用户拥有
                └─ runs/case-<slug>/                                —— 产品唯一创建的数据面
```

期望结果（可观察）：

- 用户能指定一个已存在的项目目录作为 workspace；`bsim setup --workspace` 记住它，`bsim init --workspace` 把 run bundle 建在它下面，`bsim list` 在该 workspace 内工作。
- 插件内容一个字节都不写进用户目录；产品在 workspace 根**只创建 `runs/`**。
- 旧 case root 仍可读，旧 case 可 `adopt` 进 workspace；不自动搬、不自动删。
- 目录、解析、创建、归档四条语义由同一套规则拥有，不留「一半 CLI 指向旧根」的中间态。

## 当前情况

- 解析顺序是 `--data` → `BSIM_CASES` → 旧 setup 记录 → `<home>/../BizSim/cases`；`bsim init` 接受一个 run 目录路径，不认 workspace。
- 源码里 case-root 假设 **96 处 / 17 个文件**（3 个 CLI 命令、`env.mjs`、`cockpit/new-case.mjs`、11 个测试、1 个探针、2 个 release check；`paths.mjs#assertCaseRoot` 另计）；`deployment` 13 条 requirement 里 **9 条**直接讲 case root。
- `setup.json` 是 schema-2 的按 profile registry，记录 `casesRoot / workspaceDocuments / pack / port`。
- `docs/design/80-case-data.md` 的数据卡、`README` 的 Layout、`_dist/安装手册.md` 的第三/四节都按 case root 写。
- 术语冲突：`docs/CONTEXT.md`、`CONTEXT-MAP.md`、`10-architecture.md` 把 `runs/` 叫 workspace。

## 未决问题

阻塞在人工产品选择上（详见 [decision-register](../research/2026-11-01-workspace-as-product/decision-register.md)）：

1. **DR-1** run bundle 放 `<ws>/runs/case-<slug>/`（推荐）还是别的形态；
2. **DR-2** 术语让位方式（workspace = 用户项目，`runs/` 改称「推演集」）；
3. **DR-3** 旧根兼容：`BSIM_CASES` 只读兼容期 + `--data` 在 0.2.0 直接报错（语义与 `--workspace` 不同，不能映射）；
4. **DR-6** 包内 `workspace/` 是否改名 `scaffold/`；
5. **DR-7** setup 记录里 workspace 字段的形状（推荐在 schema 2 上新增可选字段，不升 schema）；
6. **DR-9** `adopt` 默认 copy（推荐）还是 move；
7. **DR-10** workspace 缺失时是否代建（推荐不代建）。

外加一个授权：本卡的核心 change 是 **protected**。判定有先例——`2026-10-27-case-data-contract`（改数据落点）是 protected（D67），`2026-10-27-case-root-resolution`（只改解析与保护根）是 contract；`workspace-placement` 同时改落点与解析，按前者定 protected，需要 **D89** 授权行。

## 方案与取舍

- **方案 A（推荐）**：`<workspace>/runs/` 作为推演集，run bundle 在其下；解析链 `--workspace` → `BSIM_WORKSPACE` → setup 记录 → 向上找**合格 `runs/`**（含 `.bizsim.json` 或带 `state.json` 的子目录，最近者优先）→ 报错。产品在 workspace 根只建 `runs/`，标记 `runs/.bizsim.json` 可重建、非权威。分类器、每条命令的拒绝行为、`setup.json` 兼容与 `adopt` 语义已写成可执行规格：[cli-contract](../research/2026-11-01-workspace-as-product/cli-contract.md)。
- **方案 B**：run bundle 直接放 workspace 根。产品会在用户项目根撒文件、`INDEX.md` 无处安放；否掉。
- **方案 C**：`.bizsim/runs/` 隐藏目录。产物不可见，`present` 的可见性打折；否掉。
- **兼容取舍**：不保留双根长期共存。旧根只在 0.2.x 作为 `BSIM_CASES` 的只读兼容 + `adopt` 入口；一次性升级说明写进手册。
- **为什么不动 run 协议**：`run_schema_version` 不变；不往 `state.json` 加 `workspace_id`——归属就是包含关系，多一个字段多一份要同步的权威。

## 验收标准

1. `bsim setup --home H --profile bizsim --workspace W` 记录 W；`bsim doctor` 打印 W 并通过；**不创建任何 case root**。
2. `bsim init --workspace W --bp <file> --type decision_review` 创建 `W/runs/case-<slug>/`（含 `state.json`、`RUN_RECORD.md`、`RUN.md`、`input/BP.md`），`W` 下除 `runs/` 外无新增路径。
3. `bsim list --workspace W` 列出该 run；在 W 的子目录里不带参数也能找到；在无关目录里失败并给出可执行命令（不静默退回 cwd/home）。
4. `bsim init` 拒绝：pack 根、`$DSH_HOME` 及其子树、不存在的 workspace、指向文件的 workspace；错误信息点名原因。
5. `bsim setup --data /x/cases` 直接失败，错误里给出可照抄的 `--workspace <项目目录>` 写法；`BSIM_CASES` 仍可被 `bsim list` 读并打印一次弃用提示。
6. `bsim adopt <legacy-case> --workspace W` 把 case 复制进 `W/runs/` 并写 `migrated_from` 审计；旧目录逐字节不变；`--move` 才搬。
7. `<ws>/runs/.gitignore` 内容为 `*`：在一个已 `git init` 的测试项目里跑完 `bsim init` 后，`git status` 不出现任何 run 产物；删掉该文件后才出现。
8. `bsim doctor --data` 的数据卡列出 workspace / 推演集 / 旧 `casesRoot` 三行，各带 owner 与删除步骤。
9. `bsim archive/restore/purge`、`bsim export/import` 在 workspace 内自洽；`runs/.archive` 与 `_audit.jsonl` 位置正确。
10. `bsim setup --workspace W` 可重复执行，`bsim workspace use W2` 只改记录：都不产生第二份数据、不重装包；相对路径按 cwd 解析；symlink 路径按 realpath 规范化后比较。
11. setup 记录里 workspace 指向的目录被删后，`bsim doctor` 报 `FAIL` 并给出重选/重建命令；`bsim list` 不静默退回其它根。
12. 六个 change 的 requirement 归属与 [研究 §7](../research/2026-11-01-workspace-as-product/workspace-model.md) 完全一致：没有两条 change 改同一条 requirement，也没有 requirement 被改名（`docs/spec-trace.md` 一行一条）。
13. `pnpm verify`、`pnpm test` 绿；`docs/design/80-case-data.md`、`README`、`_dist/安装手册.md` 与实现一致（手册由 `pnpm export-dist` 重新生成）。

## Change map

- change_count: 3
- changes: `workspace-placement`, `workspace-creation`, `workspace-lifecycle`
- why_this_many: 单 change 的硬上限是 2 capability / 4 条 A+M / 6 block。本卡实际要动 7 条 deployment（默认目录、发现、数据边界、setup 建 profile、home/root 校验、create route、归档位置）+ 5 条 run-protocol（可迁移入口、DSH-owned 保护、归档语义、两条 workspace 措辞），合计 12 条；按「落点与发现（4M）」「创建与记录（4M）」「生命周期与措辞（4M）」切成三个都在上限内的 change，各自可独立验收。
- not_split_because: 三段是同一个数据模型的三个面，且不按文件或层切：只改落点不改 discovery，CLI 一半指向旧根；只改创建不改保护根，`init` 会写进 session 状态；lifecycle 留到以后，归档与索引会静默写回旧位置。每条 requirement 只归一个 change，避免两个 change 改同一条。
- landing_order: `workspace-placement`（落点 + 发现 + 术语定义）→ `workspace-creation`（setup 建 profile、home/root 校验、create route、DSH-owned 保护）→ `workspace-lifecycle`（归档位置 + run-protocol 的两条 workspace 措辞）

## 下一步

0. 顺序与门见 [landing-plan](../research/2026-11-01-workspace-as-product/landing-plan.md)：P0 探针 → P1 本卡 change 1/2 → P2 change 3。
1. 回答 DR-1 / DR-2 / DR-3 / DR-6 / DR-7 / DR-9 / DR-10（或授权按推荐值执行）。
2. 批准后写 **D89**（protected 变更授权），把本卡置 `已完备`。
3. `pnpm openspec:new workspace-placement --issue 2026-11-01-workspace-placement --count 3 --this-change 1/3`，先写失败测试。
4. 每个 change 独立跑 `pnpm verify` / `pnpm test` / `pnpm openspec:check`，按顺序归档；`workspace-creation` 落完即可发 0.2.0（DR-8）。
5. 归档最后一个 change 时用 `--close` 关闭本卡。

## 明确不做

- 不自动迁移、不自动删除旧 case；`adopt` 之外不搬用户数据。
- 不在用户项目里创建 `runs/` 以外的任何东西（不 `git init`、不改用户 `AGENTS.md`）。
- 不改 run 协议状态机 / gate / PEV；不改 `run_schema_version`。
- 不做多租户、跨机同步、自建 workspace registry。

## 落地关联

- change: `workspace-placement` (archived 2026-11-01)
- change: `workspace-creation` (archived 2026-11-01)
- change: `workspace-lifecycle` (archived 2026-11-01)
