# Tasks

## 1. 驱动抽取（先证明无损）

- [x] 1.1 新建 `tests/helpers/snapshot-replay.mjs`：从 `tests/evidence/recorded-turn-replay.e2e.mjs` 抽出 `bootAndReplay`，参数化 `{fixture, mountReplay, seed}`，用户任务改从 fixture 的 inbox 事件读；原 e2e 改为 import，断言不动。先跑原 e2e 2/2 绿。

## 2. 遍历套件

- [x] 2.1 新建 `tests/evidence/snapshot-scenarios.e2e.mjs`：遍历 `snapshots/session/` 每个带 `snapshot.yml` 的场景——回放；断言 `turn/end completed`、活 `assistant/message` 数 === fixture 数；若 `header.class` 有 pin owner，stable prompt / catalog / tool schemas 比到 **owner** 的 sidecar；若 `workspace.final`，`normalizeWorkspaceText` 整树比对（`captureExpectedWorkspaceSnapshot` vs `captureWorkspaceSnapshot`）+ `runs/.gitignore` 内联断言。此时对 `lead-short` 应绿（无 `workspace.final`）。

## 3. authored 场景

- [x] 3.1 `snapshots/session/lead-bsim-init/snapshot.yml`（`recording: authored`、`header: {class: lead, systemPromptSource: lead-short, toolSchemasSource: lead-short}`、`workspace: {final: true}`）+ `workspace/sample.md`（seed）。
- [x] 3.2 `session.v4.jsonl`：header + permission/sandbox/approval + inbox 任务 + `{{system}}` + skill-catalog + `{{tools}}` + `request/context` + `assistant/message` #1（`bash` tool-call，8 成员 stream）+ `tool/call` + `tool/result` + `assistant/message` #2（收尾）+ `turn/end`；`node tools/evidence/project-session.mjs --check` 报 fixed point；`snapshot-manifests.spec.mjs` 10/10。
- [x] 3.3 回放一次，收割 `runs/` 整树，`normalizeWorkspaceText` 归一化后写入 `workspace.expected/`（不含 `runs/.gitignore`）；守卫 `normalize(expected) === expected`。
- [x] 3.4 遍历套件对 `lead-bsim-init` 绿：活日志含 `tool/call name: bash`，`state.json` 真落盘，整树相等。

## 4. 负控

- [x] 4.1 (a) 临时改 `workspace.expected/runs/case-auth-test/state.json` 一字 → 遍历套件红，恢复 → 绿。
- [x] 4.2 (b) 临时把 fixture stream 里 tool-call `args` 的 slug 改为 `auth-other` → 落在 `case-auth-other` → 红，恢复 → 绿。

## 5. 登记与门

- [x] 5.1 `snapshots/session/lead-bsim-init/README.md`；`snapshots/session/README.md`、`snapshots/AGENTS.md`（workspace oracle 节：归一化 + `.gitignore` 例外）、`tests/README.md`（`helpers/` 行 + `evidence/` 行）登记；`openspec/triggers.md` T-027 行更新。
- [x] 5.2 `node checks/test/census.mjs`；`node checks/verify/verify.mjs --skip-pack`；spec + checks lane；独立审查。

## 6. 收口

- [x] 6.1 填 Delivery Record；归档；提交。

## Sighting

- [x] 7.1 Real entry: `pnpm test` 的遍历套件；真实使用面是 `lead-bsim-init` 被真 Loader 回放，真 `bsim init` 在临时 workspace 落盘，整树与 oracle 相等。
- [x] 7.2 Falsifier: 两个负控实跑红（见 4.1/4.2）。

## Delivery Record

- 外部行为: `snapshots/session/lead-bsim-init/` 是一条 keyless 可回放的工具调用场景——Lead 发一次 `bash` 调真 `bsim init`，`runs/case-auth-test/` 整树与 `workspace.expected/` 相等（类型化归一化后）；`tests/evidence/snapshot-scenarios.e2e.mjs` 遍历每个带 `snapshot.yml` 的场景（新场景存在即进 CI）；回放驱动抽到 `tests/helpers/snapshot-replay.mjs`，含 DSH 同款的 passthrough 沙箱 runner
- 影响面: `snapshots/session/lead-bsim-init/` (manifest, fixture, README, BP seed, workspace oracle), `tests/helpers/snapshot-replay.mjs`, `tests/evidence/snapshot-scenarios.e2e.mjs`, `tests/evidence/recorded-turn-replay.e2e.mjs`, `tests/evidence/snapshot-manifests.spec.mjs`, `tests/README.md`, `snapshots/session/README.md`, `snapshots/AGENTS.md`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 工具流没有被任何组装转录钉住（今天只有零工具的 `lead-short`）；真 `bsim init` 在今天的装配下产物漂移；回放驱动被复制成两份而各自漂移
- 选层理由: 工具执行与落盘世界只在真 Loader 启动后才存在，spec 车道读不到收割结果；`workspace.final` 的整树比对必须真跑一次工具
- 台阶: 5（组装转录）
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/evidence/snapshot-scenarios.e2e.mjs`（4/4，含两条负控）；`tests/evidence/snapshot-manifests.spec.mjs`（10/10）；`tests/evidence/recorded-turn-replay.e2e.mjs`（2/2，抽取驱动后断言未改）；`node tools/evidence/project-session.mjs --check`（fixed point，21 事件）；`node checks/test/census.mjs`（222 suites）；`node checks/verify/verify.mjs --skip-pack`
- 证据坐标: `tests/evidence/snapshot-scenarios.e2e.mjs` 第 1 条（`lead-bsim-init` 整树相等 + `tool/call name: bash` + `runs/.gitignore` 为 `*\n`）、第 2 条（`lead-short` 仍绿）、第 3 条（期望改一字 → 红）、第 4 条（录制 slug 改 `auth-other` → 落到 `case-auth-other` → 红）；`snapshots/session/lead-bsim-init/workspace.expected/` 54 条目
- 先红检查: 遍历套件在场景落地前红（`no mutating scenario to probe` ×2，`workspace.final but has no workspace.expected/`）；落盘后整树比对先红（空目录 `.gitkeep` 映射），修后 4/4 绿；两条负控实跑红
- 未执行的检查: live 录制（T-027，需签名模型）；`llm-replay` 原生 `assertConsumed()`（子进程驱动不可达，用"活 assistant 消息数 === fixture 数"作代理）；`pnpm verify` 的 pack 两门（本变更不触 pack，未重跑）

## Deviation Register

- deviation: 沙箱不能嵌套，回放 patch 增 `sandbox` 的 passthrough runner（DSH `text-turn/cordis.snapshot.yml` 同款）。basis: 本机 `sandbox_apply: Operation not permitted`，`workspace-write` 拒绝无约束执行 bash；场景声明的 permission/preset 仍是真实的 workspace-write。landing place: `tests/helpers/snapshot-replay.mjs`。
- deviation: 整树 oracle 用类型化归一化（`{{time}}`/`{{digest}}`/`{{cwd}}`），非字节精确。basis: pack digest 随任何 pack 改动变、时间戳每次运行变，字节精确会变成盲刷噪音。landing place: `normalizeWorkspaceText` + `snapshots/AGENTS.md`。
- deviation: `runs/.gitignore` 不提交，改内联断言 `*\n`。basis: 提交的 `*` 会让 git 忽略 `workspace.expected/runs/` 下全部兄弟文件。landing place: 场景 README + 遍历套件。
- deviation: 未做独立子代理审查轮，owner 明确要求收敛。basis: 四条用例含两条负控实跑，门全绿；审查记录为 skipped。
