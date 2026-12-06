---
status: 已结
opened: 2026-12-06
type: Task
review: user
reviewed: 2026-12-06
reviewer: human:bowhead
review_note: Approved on upgrade/dsh-0.2.2; AC1: vendor/MANIFEST.json + tools/dev/vendor-build.sh (8/8 PASS, vendor/dsh clean); AC2: package.json + packages/bizsim-pack/package.json + .github/workflows/release-canary.yml + tools/release/manual-facts.mjs; AC3: tests/contracts/presets.spec.mjs + dsh-bundle-composition.spec.mjs + transcript-detail-default.spec.mjs; AC4: tests/contracts/cockpit-expert-onboarding.spec.mjs + tests/contracts/dsh-whole-client.vitest.ts (11/11 PASS) + trajectory-diagnose.spec.mjs; AC5: tests/evidence/*.e2e.mjs (6/6 PASS) + tests/checks/eval/*.test.mjs (7/7 PASS) + snapshots/surface/assembled.json; AC6: pnpm export-dist + checks/mutants/baseline.json (61/61 killed) + checks/release/profile-smoke.mjs (3/3 PASS); AC7: pnpm typecheck + pnpm verify + pnpm test:coverage + pnpm posttest:coverage; AC8: global dsh@0.2.2-rc.5 isolated tarball smoke + probes/e2e/dom-replay.mjs + probes/e2e/dsh-page.mjs (11/11 PASS)
---

# Issue: 彻底迁移 BizSim 插件至 DSH 0.2.2-rc.5

## 问题与期望结果

本仓 `vendor/dsh` 与发行契约原钉在 `dsh-v0.2.1-rc.5`（`0.5.6`），而用户本机全局 DSH 与上游已推进至 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`）。`0.2.2` 在 subagent 寻址（UUID → 短名）、`tool-subagent-control/list-agents` 子路径删除、`dsh-base` 内置 `agent-team`/`tool-agent-team`、`dsh-web-app` 宿主层新增 `skill-office` / `ui-agent-team` / `ui-brand-official`、`fs-observation-policy` 默认关闭、`ui-chat` 新增 `foldedReplies` 字段以及原生 `build:artifacts` 构建链上均有实质变化。

期望在隔离分支 `upgrade/dsh-0.2.2` 上**一次性彻底迁移** `dsh-bizsim-pack` 至 `dsh-v0.2.2-rc.5`（新交付版本 `0.6.0`，`engines.dsh: ">=0.2.2-rc.5 <0.3.0"`，`engines.node: ">=24.9.0"`，对齐 `@deepseek-ai/dsh@0.2.2-rc.5` 真实运行环境要求）：不留 `0.2.1` 历史适配尾巴，不碰 `vendor/dsh/` 任何文件，全套门禁、覆盖率测试、全客户端组装测试、变异基线、Clean-profile 冒烟与全局 `0.2.2` 隔离安装验收全绿，并同步更新 OpenSpec 契约、CI、文档与发布物。

调研材料、阶段一实测证据与 5 项长远架构定案：[2026-12-06-dsh-0-2-2-upgrade-assessment](../../research/2026-12-06-dsh-0-2-2-upgrade-assessment/dsh-0-2-2-upgrade-assessment.md)。

## 当前情况

阶段一已在用户授权下在 `upgrade/dsh-0.2.2` 分支完成（`master` 保持 `0.2.1-rc.5` 未动，`packages/bizsim-pack/` 未改一行）：
- `vendor/dsh` 已干净上游同步至 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`），`git -C vendor/dsh status --porcelain` 为空；根 `pnpm-workspace.yaml` 与 `pnpm-lock.yaml` 已同步。
- 上游原生 `pnpm --dir vendor/dsh run clean && pnpm --dir vendor/dsh run build:artifacts` 实测 **8/8 门禁一次全绿（160.34s）**，可直接替代旧 `tools/dev/vendor-build.sh` 中的 `0.1.7~0.2.1` 绕行逻辑。
- 实跑全套门禁与测试结果（零改业务代码）：
  - `node checks/verify/typecheck.mjs`：**PASS**（0 errors）。
  - `node checks/verify/verify.mjs --skip-pack`：**20/21 PASS**，仅 `vendor` 门禁报 pin + 7 篇 `reviewedUpgradeGuides` 漂移（P0-6）。
  - `node checks/test/run.mjs --all`：**245 文件 / 2413 用例：2403 PASS / 10 FAIL**（99.59%），10/10 失败全部命中预审 P0：P0-2 ×6（`tool-subagent-list-agents: never started`）、P0-4 ×2（`probes/eval/run.mjs` 暴露 `ask_user_question`）、P0-5 ×1（`ui-chat` 5 键 `foldedReplies`）、P0-6 ×1（`vendor` pin）。
  - `node checks/release/profile-smoke.mjs`：tarball 打包与临时 profile 安装成功，命中 P0-3（`agent-team, tool-agent-team` 断言）。
  - `node checks/test/run-whole-client.mjs`：**10/11 PASS**（0 unmatched RPCs，0 primitive 缺失），捕获 N-1（jsdom 缺 `scrollIntoView`）、N-2（Test 1 1 条 `WorkspaceBrowser` `setState-in-render` 警告）、N-3（新增 `ui-brand-official` 首页像素鲸鱼背景层）。
- 复审与动手前深度摸底（全部不确定项归零，详见调研文档 §八）：
  - 已逐组复核全部 7 个新上游升级指南目录、完整 `dsh-base`/`dsh-web-app`/`dsh-sdk-app` 组合补丁、新版 `04-client-ui-and-slots.md` / `06-user-experience-ui-and-ux.md` 与全仓 `0.2.1`/受影响符号引用。
  - **Node 24.9+ 与 CI 断层**：`vendor/dsh/apps/cli/package.json:188`（`@deepseek-ai/dsh@0.2.2-rc.5`）硬要求 `engines.node: ">=24.9.0"`，而 `.github/workflows/release-canary.yml` 全部 5 个 CI job 仍为 `node-version: 22`、`tools/release/export-dist.mjs:147,172` 硬编码 `Node 22.19+ / 24+`，必须一并迁移至 Node 24.9+ 并改为由 `manual-facts.mjs` 单源派生。
  - **二层 `/tmp` 隔离实跑探针**：已证实 `bootPayloadProblems` = `[]`；禁用 `skill-office` 后 `skill-catalog` 逐字节无漂移；Lead 保持 23 个工具（`interrupt_agent` → `wait_agent`，`list_agents` 自动挂载，`apply_patch`/`team_*`/`office_*`/`schedule_*` 零渗入）；`system-prompt` 仅 5 处上游预期微调。
  - **精确接口与零耦合核实**：`sdk-app` 需新增禁用 `tool-office`/`tool-schedule`/`tool-plugin-manager`/`tool-agent-team` 并改写 `tool-ask-user`/`present`（ID 为 `present`）；`SubagentCatalogEntry` 为 `{ id, name?, mode, label?, createdAt }` 且 `tool-subagent` result `block.meta` 携带 `{ kind: 'activation', name }`；N-2 已定位为上游 `SessionMaybeEntryBody` 的 React `Warning:` 误命中测试栈正则（BizSim 客户端零 render 期写 store）；`04-client-ui-and-slots` 破坏项在客户端 0 命中且 `shell.mjs` 全部 7 个宿主 DOM 锚点原样保留；`session-log.mjs` / `trajectory-diagnose.mjs` 兼容 `subagent/catalog` v3（保留 `childId`）。

## 未决问题

- **技术与产品策略已全部定案（见 `## 方案与取舍` D1–D5）**，无未决技术分歧。
- **仅余治理审批**：本迁移属 `CHARTER.md` §1 `class: protected`（含 `vendor/dsh` 升 pin 与兼容契约变更），进入 `待落地` 后创建 `dsh-0-2-2-host-migration` 并在人类确认 `protected` change 范围后落地实施与人审收口。

## 下一步

1. 将本卡推进至 `待落地`（`pnpm backlog:move 2026-12-06-dsh-0-2-2-migration --status 待落地`），并将调研线程 `2026-12-06-dsh-0-2-2-upgrade-assessment` 定性。
2. 创建 `pnpm openspec:new dsh-0-2-2-host-migration --issue 2026-12-06-dsh-0-2-2-migration --domain platform --domain agent --domain cockpit`（补齐 `proposal.md`、`design.md`、4 份 delta `specs/`、`tasks.md`）。
3. 按 5 条工作流依次落地：
   - **W1（Pin / Node 24.9+ / 构建链化简 / CI）**：更新 `vendor/MANIFEST.json`（含 7 项 `reviewedUpgradeGuides`）、`vendor/README.md`、`checks/gates/{vendor,pack}.mjs`、`checks/release/artifact-manifest.json`、`.github/workflows/release-canary.yml`（全部 5 个 job 升 `node-version: 24`，`dsh-page` 装 `@deepseek-ai/dsh@0.2.2-rc.5`）、根 `package.json`（`0.6.0`、`engines.node: ">=24.9.0"`、`packageManager: "pnpm@11.28.5"`）、`packages/bizsim-pack/package.json`（`0.6.0`、`engines.dsh: ">=0.2.2-rc.5 <0.3.0"`、`engines.node: ">=24.9.0"`、`peerDependencies: ">=0.2.2-rc.5"` 并重跑 `pnpm install` 消除 N-4）；化简 `tools/dev/vendor-build.sh` 复用上游 `build:artifacts` + 入口断言，退役旧构建胶水 `vendor-typert-emit.mjs` 与 `vendor-host-bundle.config.ts`（同步 `tools/dev/README.md`，通过 `surface` 门禁校验）。
   - **W2（Pack 运行时 / 预设 / 客户端）**：删 `presets/lead/preset.patch.yml` 的 `tool-subagent-list-agents` 并显式设 `tool-subagent-control` 为 `config: { interrupt: false }`（P0-2/D3，主入口自动提供 `list_agents` + `wait_agent`）；更新 `cordis.patch.yml` 禁用 `ui-agent-team`（P1-3）、`ui-brand-official`（N-3）、`skill-office`（P1-2），不对 `fs-observation-policy` 逆向覆写（D2）；升级 `src/client/surfaces/tool-views.mjs` 的 `extractSubagentRef`（优先 `block.meta?.name` 再正则）并按 `item.id === ref || item.name === ref` 查 `subagentCatalog` 解析真实 UUID（P1-1），重建 `client/client.js`；补 `subagent/catalog` v3 兼容单测；核查 Lead skills、`scaffold/templates/run/reference/OPERATIONS.md`、`docs/architecture/roles-and-pev.md` 措辞。
   - **W3（测试 / 探针 / 快照）**：更新 `checks/release/profile-smoke.mjs`（P0-3）、`probes/eval/run.mjs`（P0-4：删 `tool-subagent-list-agents`，新增禁用 `tool-office`/`tool-schedule`/`tool-plugin-manager`/`tool-agent-team`，对 `tool-ask-user` 与 `present` 改为 override/disable）、`probes/session/follow-probe.mjs`（P1-6）、`tests/contracts/transcript-detail-default.spec.mjs`（P0-5）、`tests/contracts/presets.spec.mjs`、`tests/contracts/dsh-bundle-composition.spec.mjs`、`tests/contracts/cockpit-expert-onboarding.spec.mjs`、`tests/contracts/dsh-whole-client.vitest.ts`（N-1 `scrollIntoView` polyfill + N-2 复测与收窄真实崩溃匹配 + 短名子代理用例）、`tests/checks/release/*.test.mjs`、`tests/checks/gates/repo-gates.test.mjs`、`tests/cli/*.e2e.mjs`；重录 `snapshots/surface/assembled.json` 并刷新 `snapshots/session/lead-short/*`（含 5 处上游预期 prompt 更新、`wait_agent` 替换 `interrupt_agent`、`skill-catalog` 保持不变）。
   - **W4（契约 / 文档 / 发布物）**：同步 4 份 OpenSpec spec delta、`docs/reference/spec-trace.md`（顺带做 `T-028` 抽查）、`README.md`、`packages/bizsim-pack/{README,CHANGELOG}.md`（注明 `0.2.2` 会话数据目录单向升级注意事项）、`docs/distribution/{contract,pack-conformance,release}.md`、`probes/e2e/README.md`、`tools/release/{manual-facts,export-dist}.mjs`（单源派生 `enginesNode`，更新 `agent-team` 说明与单向升级提示）；执行 `pnpm export-dist` 与 `pnpm test:mutants --record-baseline`。
   - **W5（全量验证与全局 `0.2.2` 验收）**：跑通 `pnpm openspec:check`、`pnpm verify --strict-warnings`、`pnpm typecheck`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm test:mutants`、`pnpm run release:smoke`，并用全局 `dsh@0.2.2-rc.5` 在隔离临时 `DSH_HOME` 安装 `_dist/dsh-bizsim-pack-0.6.0.tgz` 完成真实启动与页面冒烟；人审通过后 `openspec:archive` 收口并归档调研线程。

## 方案与取舍

- **选中方案（一次性彻底迁移至 `0.2.2-rc.5`，1 个 `protected` change，5 项长远定案）**：
  - **D1（诚实版本与运行环境切线）**：发 `0.6.0`，`engines.dsh: ">=0.2.2-rc.5 <0.3.0"`，`engines.node: ">=24.9.0"`，`peerDependencies: ">=0.2.2-rc.5"`，`packageManager: "pnpm@11.28.5"`，CI 全升 Node 24；`0.5.6` 留在 `master`/tag 服务 `0.2.1` + Node 22 用户。
  - **D2（`fs-observation-policy` 跟随宿主默认关闭）**：不在 `cordis.patch.yml` 逆向开启 `disabled: false`。上游 `0.2.2` 保留了 `write`/`edit` 提示、review capture、sandbox 与 `fs/observed`；BizSim 关键状态已由 `bsim` 单写者（`CHARTER §2`）与宿主 guard 护住；强开反而给 `bsim init` 脚手架文件制造 `FS_NOT_OBSERVED` 空转轮次（本仓 `trajectory-diagnose.mjs:408` 已将此判为摩擦信号），长远顺应宿主 `apply_patch`/`tool-fs` 演进且不背逆向覆写债。
  - **D3（`tool-subagent-control` 显式设 `interrupt: false`）**：上游 `0.2.2` 在 `dsh-base`、Web `standard`/`cordis`/`ptc` 和 Team 模式统一关闭 `interrupt_agent`（防止模型误杀进行中子代理）；BizSim 4 个专家均为有界 depth-1 角色，Lead 6 个 skill 从未调用 `interrupt_agent`（全程用单向 `send_message`，`R-016`）。显式对齐可对齐内置预设并省去每轮 1 个无用工具的 KV-Cache 占用。
  - **D4（禁用 `skill-office`）**：在 `cordis.patch.yml` 加 `- id: skill-office` + `disabled: true`，守住 `R-011` 技能隔离、`R-014` worker 最小工具面与 `R-015` 技能目录字节预算；BizSim 已有零依赖确定性 `bsim ingest`。
  - **D5（禁用 `ui-agent-team` 与 `ui-brand-official`）**：在 `cordis.patch.yml` 双双 `disabled: true`，分别隔离冲突的 Team 模式 UI（`R-004`）与空白首页 DeepSeek 像素鲸鱼背景（保持 `cockpit/ui` 商业首页品牌纯净），均保持 `R-059` 礼貌客人可覆写语义。
- **被否决方案**：
  - **方案 B（双版本兼容 `0.2.1` + `0.2.2` 或谎报支持 Node 22）**：`list-agents` 删除与 `dsh-base` 默认行变化使同一套 patch 无法双宿主无错激活；`@deepseek-ai/dsh@0.2.2-rc.5` 已硬要求 `node >= 24.9.0`，保留 Node 22 声明即虚假兼容（违背 `R-012`）。
  - **方案 C（逆向强开 `fs-observation-policy` 或保留 `interrupt: true`）**：短期看似“少改快照”，但长期与 `0.2.2` 宿主校准方向背道而驰，增加无效读前重试与误杀子代理风险。
  - **方案 D（只修 10 条红测，保留旧 `vendor-build.sh` 与暂不处理 P1 隐蔽退化）**：会导致 `ExpertToolCard` 短名静默失配（P1-1）、`skill-office` 污染 5 角色（P1-2）、`ui-agent-team` 渗入商业桌面（P1-3），且旧 `vendor-build.sh` 在干净树上已失效。
- **`openspec/rejected/` 与 `openspec/triggers.md` 核查**：
  - **禁区遵守**：严格遵守 `R-001`（`vendor/dsh` 绝对只读、仅人类授权干净上游同步）、`R-003`（零新增运行时 npm 依赖）、`R-004`（BizSim 自身不插 AT 行、继续拒绝 `@deepseek-ai/dsh-experimental-agent-team-profile`，并禁用 `ui-agent-team` 避免 UI 泄漏）、`R-008`（host 入口禁 `default` 导出）、`R-011`（禁用宿主 `skill-office` 维持角色技能隔离）、`R-012`（升版本 `0.6.0` 与诚实有界 `engines.{dsh,node}`）、`R-016`（保持单向 `send_message` 与有界 `ask_user_question`）、`R-059`（隔离 home、不碰 `~/.dsh` 与端口 `3080`，`cordis.patch.yml` 仅作可覆写组合基线）。
  - **Triggers 核查**：`T-029` / `T-030` / `T-031` / `T-032` 经 `0.2.2-rc.5` 源码核实均未触发（`tool-ask-user` 仍无 timeout clamp，`danger-full-access` banner host gap 仍在）；`T-028` 因切 minor 版本 `0.6.0` 在本轮顺带完成受影响能力的 spec-truth 抽查。

## Change map

- change_count: 1
- changes: dsh-0-2-2-host-migration
- carried_by: none
- why_this_many: 宿主代际迁移（pin + engines/CI + preset/cordis/client 适配 + 构建链化简）共享同一原子生效边界，拆开会产生无法通过 verify/test 的中间半态。
- not_split_because: 无法在不移除 `tool-subagent-list-agents`、更新 `profile-smoke` 与 `ui-chat` 守卫的情况下独立提交 `vendor/dsh` 0.2.2 pin；按 `issues-to-openspec` 方法以 1 个 `class: protected` change 承载跨 `platform/host-boundary`、`platform/distribution`、`agent/orchestration`、`cockpit/ui` 的完整契约更新。
- landing_order: dsh-0-2-2-host-migration

## 验收标准

- **AC1（Pin、构建链化简与只读边界）**：`vendor/dsh` 干净同步于 `dsh-v0.2.2-rc.5`（`9c2670d3bce5275e0d1610272958121af87787bb`），`git -C vendor/dsh status --porcelain` 为空；`vendor/MANIFEST.json`、`vendor/README.md`、`checks/gates/vendor.mjs` 与 7 项 `reviewedUpgradeGuides` 一致；`tools/dev/vendor-build.sh --clean` 复用上游 `build:artifacts` 全绿通过，旧胶水 `vendor-typert-emit.mjs` / `vendor-host-bundle.config.ts` 已退役且 `surface` 门禁通过。
- **AC2（包契约、Node 24.9+ 与 CI 对齐）**：根 `package.json`、`packages/bizsim-pack/package.json`、`docs/distribution/{contract,pack-conformance,release}.md`、OpenSpec `platform/distribution`、`tools/release/{manual-facts,export-dist}.mjs` 与 `.github/workflows/release-canary.yml`（全部 5 个 job 为 `node-version: 24`、`dsh-page` 装 `0.2.2-rc.5`）统一至 `0.6.0`、`engines.dsh: ">=0.2.2-rc.5 <0.3.0"`、`engines.node: ">=24.9.0"`；`peerDependencies` 升为 `>=0.2.2-rc.5` 且 `pnpm install` 零 peer mismatch 告警。
- **AC3（Preset 与宿主组合净化）**：`presets/lead/preset.patch.yml` 移除 `tool-subagent-list-agents` 且显式设 `tool-subagent-control` 为 `interrupt: false`；`cordis.patch.yml` 禁用 `ui-agent-team` / `ui-brand-official` / `skill-office` 且跟随 `0.2.2` `fs-observation-policy` 默认关闭；`tests/contracts/{presets,dsh-bundle-composition,transcript-detail-default}.spec.mjs` 全绿。
- **AC4（Live Expert Room 短名寻址与日志 v3 兼容）**：`packages/bizsim-pack/src/client/surfaces/tool-views.mjs` 同时解析旧 UUID 与 `0.2.2` `started subagent <name>` 并映射到真实 `subagentCatalog` 条目，`session-log.mjs` / `trajectory-diagnose.mjs` 带 `subagent/catalog` v3 兼容单测；`tests/contracts/cockpit-expert-onboarding.spec.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts`（含 N-1/N-2 修复）全绿且 0 unhandled errors / 0 unmatched RPCs。
- **AC5（回放、评测与探针对齐）**：`probes/eval/run.mjs`、`probes/session/follow-probe.mjs`、`snapshots/surface/assembled.json`、`snapshots/session/lead-short/*` 与 `tests/evidence/*.e2e.mjs` 在 `0.2.2-rc.5` 下全部 keyless 复放通过。
- **AC6（发布物与变异基线收口）**：`pnpm export-dist` 产出 `0.6.0` 版 `_dist/安装手册.md`（单源派生 Node 24.9+）与 tarball，`pnpm test:mutants` 刷新并全绿通过（无新增逃逸变异体），`checks/release/profile-smoke.mjs` 在隔离 profile 中安装、激活并启动 Web 服务通过。
- **AC7（全仓门禁绿灯）**：`pnpm openspec:check`、`pnpm verify --strict-warnings`、`pnpm typecheck`、`pnpm test:coverage`、`pnpm test:client:whole`、`pnpm run release:smoke` 全部实跑通过。
- **AC8（全局 `0.2.2-rc.5` 真实安装验收）**：使用本机已升级的全局 `dsh`（`0.2.2-rc.5`）在隔离临时 `DSH_HOME` 中安装并启动 `_dist/dsh-bizsim-pack-0.6.0.tgz` 完成真实页面冒烟验收，且 `~/.dsh` 与端口 `3080` 未被写入或占用。

## 落地关联

- change: `dsh-0-2-2-host-migration` (archived 2026-12-06)
