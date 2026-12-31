# Design

## Context

- Touched plane: repository-side OpenSpec tooling/configuration only; zero product behavior, zero `vendor/dsh/` changes. `skip_specs: true`, no spec delta.
- Checked rejected: R-049, R-047, R-051, R-052
  - R-049: 本 change 是"bypassing `pnpm openspec:new` / `openspec:archive`"禁区的执行机制补齐——lifecycle 守卫不改任何 `.openspec.yaml` 键面（无新 non-`x-*` 键）、不拆 change。
  - R-047: 守卫指令只写在 `openspec/config.yaml` 这个单一住址；`openspec/AGENTS.md` 只留指针注记，不形成平行 ledger。
  - R-051: 不动 `checks/`/`probes/`/`tools/` 的动词归属；新增的是 policy suite（`tests/checks/openspec/`）。
  - R-052: lane 语法合规（`tests/checks/**/*.test.ts`、`executed > 0`、无 skip）。
- 双版本对照实验结论（隔离临时根，未动仓库文件；调查记录见 issue 卡「当前情况」）：
  - 内置 `schemas/spec-driven/schema.yaml` 2.1.1↔2.5.0 逐字节相同；bizsim schema 在 2.5.0 下 `schema validate` 通过，`apply.tracks: tasks.md` 正确投递 `trackingFiles`——**`openspec/schemas/bizsim` 无需任何改动**。
  - `operations.apply/archive.guidance` 在 2.5.0 仍投递（`operationGuidance` 字段实测存在），与 `lifecycle` 字段并存不冲突。
  - 2.1.1 CLI 对 config.yaml 未知顶层键 `lifecycle:` 完全容忍（`list`/`validate --all` 干净）；2.5.0 对 hook 名写错 fail-closed（`validate --all` 报 `config/lifecycle` ERROR，门禁本就跑 `validate --all --strict`，lifecycle 笔误自动进 `pnpm openspec:check`）。
  - `instructions create --json`（无 `--change`/`--schema` 时）返回顶层 `lifecycle.before`；`instructions archive --change <id> --json` 同构。CLI 原生 `openspec new change` 在配置 lifecycle 后行为不变（CLI 从不执行钩子）→ wrapper 路径无双触发。
  - `openspec update --dry-run --force` 唯一要清理的 legacy artifact 是被 git 跟踪的 `openspec/AGENTS.md`；无 `--force` 时 `asks: true` 不动它。
  - 当前树上 2.1.1 与 2.5.0 的 `validate --all --strict` 输出逐行相同（20 passed / 1 failed，失败项为 `repo-harness-audit-closeout` 既有 strict 警告）；`pnpm openspec:check` 现红的 8 个错误全部来自该 change 的未填占位符，与本 change 无关。
- 调查期间已按红先抓取 RED 证据：临时写出的守卫套件在当前树（devDep 2.1.1、无 lifecycle）上 3/3 红——版本断言失败（钉 2.1.1）、`lifecycle actions` 报 unknown command、`instructions create` 不存在。该套件在 apply 时由任务 1.1 正式落盘并重抓红。

## Goals / Non-Goals

- Goals: 门禁/wrapper/fresh-clone 全链路单一 CLI 版本 2.5.0；"走 wrapper"在所有创建/归档路径（含上游技能与裸 CLI）的动作时刻被投递；`openspec update --force` 陷阱成文；守卫有先红后绿的 deterministic 断言。
- Non-Goals: 不迁移/删除 `operations.*.guidance`；不改 `openspec/schemas/bizsim`；不引入 presets/stores/`custom.*` 钩子；不改 `checks/gates/openspec.ts` 校验逻辑（含不给裸创建加 rev>=4 硬门禁——见 Alternatives）；不在本轮归档 `repo-harness-audit-closeout`。

## Decisions

1. **devDep 精确钉 2.5.0（`package.json`）+ `pnpm install` 同步 lockfile/node_modules。** `resolveCli` 已优先 `node_modules/.bin/openspec`，门禁、两个 wrapper、fresh-clone 的 `openspec update` 一起翻转到 2.5.0；`cliVersionWarning` 恢复其漂移检测语义（declared vs resolved 不等即告警）。
2. **`openspec/config.yaml` 增两个 `mode: auto` 守卫。** `route-create-via-wrapper` 挂 `change.create.before`：创建只经 `pnpm openspec:new <id> --issue <card>`（绑定卡片、渲染 bizsim 模板、写 `x-schema-rev: 4`），已裸建的目录停下重建，不手写 `.openspec.yaml`；`route-archive-via-wrapper` 挂 `change.archive.before`：归档只经 `pnpm openspec:archive ... --close --review ...` 或 `pnpm closeout -- --apply ...`（doc-structure + spec-trace 套件、review packet、卡片关闭/ledger），永不裸跑 `openspec archive`、永不在该路径之外同步主 specs。选 `auto` 的理由：守卫是改道指令而非实质裁决，直接执行符合 zero-approval 原则；`suggest` 会引入无谓人工往返。
3. **保留 `operations.*.guidance` 原样。** apply/archive 的实质指导仍在原位投递（2.5.0 实测支持）；lifecycle 只补 operations 结构上做不到的事——create 时刻守卫与 archive 路由拦截。不迁移，避免无收益 churn。
4. **`openspec/AGENTS.md` 增一段注记**：两个 lifecycle 守卫的存在与语义；本仓库跑 `openspec update` 不加 `--force`（2.5.0 把 `openspec/AGENTS.md` 判为 legacy artifact，`--force` 或交互确认会删除它；普通 update `asks: true` 不动）。
5. **守卫套件 `tests/checks/openspec/lifecycle-guards.test.ts`**（vitest policy lane，复用 `openspec-config.test.ts` 的临时根模式：拷贝仓库 `config.yaml` 到 throwaway root 再跑 CLI，断言"守卫随 config 文件本身走"）：① 声明的 devDep 版本 === `node_modules/.bin/openspec --version` === `2.5.0`（双向漂移都红）；② `lifecycle actions --json` 列出两 hook 且每条 action `mode: auto`、instructions 含 wrapper 路由词；③ `instructions create --json` 的 `lifecycle.before` 含 `route-create-via-wrapper`、`instructions archive --json`（搭最小 probe change）含 `route-archive-via-wrapper`，且无 `lifecycleError`。红先：1.1 落盘后在当前树抓红（调查期已预演 3/3 红），1.2/1.3 完成后转绿。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `lifecycle-guards.test.ts` | `lifecycle:` 块缺失/hook 未挂 → 红（无缺省放行；守卫缺失即失败） | hook 名写错/重复 `(on, action)`/未引用 action id → 2.5.0 `validate --all` 的 `config/lifecycle` ERROR（`pnpm openspec:check` 红）+ 测试红 | devDep 2.1.1（无 `lifecycle` 子命令/`instructions create`）→ 版本断言与调用断言双红（bump 是前置） | bump + 两守卫就位 → 三条断言全绿 | 测试只读 CLI JSON 输出，无 session 态；临时根每次重建 | registry 拉包失败 → 重跑 `pnpm install`；测试确定性重放，无缓存 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `lifecycle-guards.test.ts` | 只经 CLI 读 config（root 解析走 `openspec/config.yaml` 固定位），不存在可换位的 slot | config 不可读/坏 YAML → CLI 报错、测试红（fail-closed，不静默放行） |

## Alternatives

- 把 `operations.apply/archive.guidance` 迁入 lifecycle：rejected——2.5.0 仍支持且实测照常投递，迁移是无收益 churn，还稀释"lifecycle 只做 operations 做不到的事"的边界。
- 把路由文案写进 `schemas/bizsim` 的 instructions：rejected——上游把 lifecycle 设计在 config 层；写进 schema instruction 会与守卫形成双源头，违反单一权威（R-047 纪律）。
- 给门禁加"所有 change 必须 `x-schema-rev >= 4`"硬规则：rejected（本轮）——要改 `checks/gates/`（guarded seam，需 user review），而 lifecycle 守卫已在创建时刻拦截裸路径；若 bypass 复发再升级。
- 采用 presets / stores / `custom.*` 钩子：rejected——单仓无多仓需求；`custom.*` 无第二消费者（admission：拒绝投机层）。
- 删除 `openspec/AGENTS.md` 以消除 legacy-artifact 提示：rejected——它是被根 AGENTS.md 与 config.yaml 引用的项目自有生命周期文档，upstream 的 legacy 判定（针对 1.x 注入机制残留）不适用；只加注记防误删。
- Promote to openspec/rejected/: no (R-049 的执行机制补齐，全是本地机制选择，无新持久禁区)

## Risks / Trade-offs

- 2.5.0 在 archive 合并上进入上游 maintenance mode（#2033）：CLI 确定性合并仍受支持，且当前树双版本校验结论一致；若上游未来冻结合并行为，`pnpm openspec:archive` 的兜底是 archive skill 路径，届时另立卡评估。
- lifecycle 是 prompt-time 投递（CLI 从不执行）：deterministic 强制仍由 wrapper + 门禁承担；守卫堵的是"技能/裸路径没有动作时刻提示"这一缺口，policy test 钉住配置存在性。残余风险是 agent 无视投递指令硬闯——那已是门禁既有失败类，非本 change 引入。
- bump 后 fresh clone 首次 `pnpm bootstrap` 需 registry 可达拉取 2.5.0 包：环境依赖，重试即可；CI 已装缓存不受影响。
- 与另一活 change（`repo-harness-audit-closeout`）共存同一工作树时，门禁的 git-derived changed set 是两者的并集：若对方有未落地的 shipped-pack 脏文件（如实测的 `packages/bizsim-pack/src/hitl/egress.ts`、`src/shared/contracts.ts`），本 change 的 `skip_specs` 会报 "cannot modify shipped pack surface"——这是 shipped-surface 守卫防 manifest 自证的设计（AGENTS.md 归属文件语义），非本 change 真实触碰；对方 change 落地后该错误消失。顺序纪律（one active change at a time）本就是 AGENTS.md 规定。
- [Risk] lifecycle 块手写 YAML 出错 → Mitigation: 2.5.0 `validate --all` 对 `lifecycle:` fail-closed，门禁自动覆盖；policy test 同步钉住投递形状。

## Migration Plan

none — 无持久 runs/profiles/main spec 身份迁移。本机 `.agents/skills/` 已是 2.5.0（`update --dry-run` 计划为空）；fresh clone 在 bump 后经 `openspec update` 重建出同形技能。
