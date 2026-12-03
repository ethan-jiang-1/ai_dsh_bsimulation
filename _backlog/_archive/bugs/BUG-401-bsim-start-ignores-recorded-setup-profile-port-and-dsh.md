---
status: 已修
opened: 2026-12-03
severity: P2
fix: home-profile-doctor-and-start-alignment
review: agent
reviewed: 2026-12-03
reviewer: subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46
review_note: PASS by subagent:3afefeca-8e47-41fd-8543-e1dd92e24f46 on 416eb110; backlog:prove-red RED->GREEN PASS
---

# BUG-401: bsim start ignores setup.json sole custom profile, port, and dsh invocation unlike bsim doctor

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C4（`runtime/explore/c4-r2-2026-12-02/`）。

## 症状

在隔离 home 执行 `bsim setup --home H --profile custom-bizsim --workspace W --port 3199 --dsh <bin.js>` 写入唯一登记后：
- `bsim doctor --home H --json`（无参）自动解析全部 4 项：`profile: "custom-bizsim"`, `port: 3199`, `runSet: W/runs`, `dsh: PASS`。
- `bsim start --home H --dry-run`（无参）直接忽略唯一登记，回退 `profile: "bizsim"`, `port: 3132`, `workspace: null`, `file: "dsh"`，stderr 报 `no workspace resolved`。
- 即使显式传 `--profile custom-bizsim`，`bsim start` 仍忽略 `setup.port`（用 `3132`）与 `setup.dsh`/`dshArgs`（用 `dsh`）。

预期行为出处：`openspec/specs/platform/deployment/spec.md:59-66,86-94`、`packages/bizsim-pack/src/lib/setup-record.mjs`（`resolveSetupProfile`）。

## 根因

- **trigger**：在仅登记了非默认自定义 profile（如 `custom-bizsim`）及非默认 `port`/`dsh` 的 home 上运行 `bsim start --home <H>`（无参或仅传 `--profile`）。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/start.mjs` 硬编码 `optionalText(flags, 'profile', DEFAULT_PROFILE)`、`DEFAULT_PORT` 与 `dshInvocation(flags)`，未像 `doctor.mjs` 一样使用 `resolveSetupProfile(home, null)`、`setup?.port` 与 `setup?.dshArgs?.[0] ?? setup?.dsh`。
- **symptom**：`bsim start` 忽略唯一登记的自定义 profile、端口和自定义 `dsh` 可执行路径，与同 home 上 `bsim doctor` 的解析结果分裂。
- **boundary**：显式传入的 `--profile`、`--port`、`--dsh` 必须始终优先于 `setup.json` 中的记录；无 `setup.json` 时仍回退 `DEFAULT_PROFILE`/`DEFAULT_PORT`/`dsh`。

## 复现

```sh
node runtime/explore/c4-r2-2026-12-02/repro/03-bsim-start-workspace-and-setup-drift.mjs
```

证据：`runtime/explore/c4-r2-2026-12-02/evidence/03-bsim-start-drift.json`。

## 本该红的检查

- 缺少自定义 profile + 非默认 port/dsh 场景下 `bsim start` 与 `bsim doctor` 的事实对账测试。

## 修复编组

- 编组: cluster
- 共同契约: CLI (`doctor`/`start`/`list`)、dev 环境 (`tools/dev/env.sh`) 与宿主 (`default-workspace`/`routes`) 必须共享单一 home、profile 与工作区合法性真相源，坏配置与越界输入 fail-closed（Family F2a）
- 同组: BUG-400, BUG-397, BUG-399, BUG-401, BUG-402, BUG-403, BUG-406
- 不并组: BUG-338/340/348/349/350/404/405（`tools/dev/gui.sh` 启动器契约）

## 修好判据

- 永久回归: tests/cli/start.e2e.mjs :: start honors sole custom profile port and dsh invocation recorded in setup.json

## 红绿证据

- 先红: `node --test --test-name-pattern="start honors sole custom profile port and dsh invocation recorded in setup\.json" tests/cli/start.e2e.mjs` -> FAIL (`'bizsim' !== 'custom-bizsim'`)
- 后绿: 同一命令 -> pass (1/1); `tests/cli/start.e2e.mjs` 8/8 pass
- 变异: `pnpm backlog:prove-red BUG-401-bsim-start-ignores-recorded-setup-profile-port-and-dsh`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/start.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/start.mjs
@@ -65,7 +65,7 @@ export const start = {
         throw new Error(`multiple setup records (${recorded.map((entry) => entry.profile).join(', ')}); pass --profile <name>`);
       }
     }
-    const profile = requestedProfile || setup?.profile || resolveSetupProfile(home, null) || DEFAULT_PROFILE;
-    const rawPort = flags.port !== undefined ? flags.port : (setup?.port ?? DEFAULT_PORT);
+    const profile = requestedProfile || DEFAULT_PROFILE;
+    const rawPort = flags.port !== undefined ? flags.port : DEFAULT_PORT;
     const port = typeof rawPort === 'number' ? rawPort : Number(rawPort);
     if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('--port must be a TCP port');
```

## 修复关联

- 修复 change：`home-profile-doctor-and-start-alignment`
- 落地系统路径：`packages/bizsim-pack/scripts/bsim/commands/start.mjs`
- 回归测试：`tests/cli/start.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：`start.mjs` 复用与 `doctor.mjs` 相同的 `setup.json` 唯一 profile/port/dsh 解析规则，不再硬编码 `DEFAULT_PROFILE`/`DEFAULT_PORT`/`'dsh'`。
