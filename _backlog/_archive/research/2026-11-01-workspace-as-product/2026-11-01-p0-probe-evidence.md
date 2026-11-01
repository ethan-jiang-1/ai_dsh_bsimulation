---
topic: P0 composition probe result for the workspace binding
intent: Record the first real run that proves the session-to-run binding in this pinned host, what it does and does not establish, and how to reproduce it, before any contract is written.
---

# P0 探针结果（2026-11-01）

- 结论：**A 路径成立**。`header.cwd = workspace`、有效工作目录 = run bundle、指令链落在 run 上、工具进程的 cwd 也在 run 上。
- 止损未触发（[landing-plan](landing-plan.md) §6）。
- 环境事实：本机 macOS 的 Seatbelt 沙箱后端不可用（`sandbox-exec: Operation not permitted`），仓库早已用 `dev/overlays/dev-fullaccess.yml` 绕开——所以**写边界那一条在本机不可测**，不是设计问题。

## 1. 怎么跑（可复现）

```sh
# 临时 workspace + 一个真 run bundle（用当时的 positional init）
node packages/bizsim-pack/scripts/bsim/cli.mjs init "$PWD/runtime/p0/ws/runs/case-p0" \
  --bp README.md --type quick_review --question "p0 probe"

# 可脚本化的 mock LLM（无需 API key）：第一请求回 bash 工具调用，第二请求回文本
node --import tsx vendor/dsh/packages/test-support/llm-mock-server/src/bin.ts \
  --port 8126 --api-key mock-key --sequence tool_call_success,success --repeat-last \
  --tool-name bash \
  --tool-arguments '{"command":"pwd; echo a > inside.txt; echo b > ../../note.txt; echo c > ../../../outside.txt","description":"p0 probe writes"}' \
  --success-text "probe done"

# 组合探针：cwd = workspace，overlay 挂一个 30 行 binder（agent/created → workingDirectory.set）
P0_CWD=$PWD/runtime/p0/ws BSIM_P0_RUN=$PWD/runtime/p0/ws/runs/case-p0 \
DSH_HOME=$PWD/runtime/harness-home \
DEEPSEEK_BASE_URL=http://127.0.0.1:8126/v1 DEEPSEEK_API_KEY=mock-key \
node --import tsx runtime/p0/run.mjs \
  --patch $PWD/dev/overlays/dev-fullaccess.yml \
  --patch $PWD/runtime/p0/overlay.yml \
  --profile headless --json "run the probe"
```

探针件（`runtime/p0/`，gitignored，不进 pack）：`index.mjs`（binder）、`overlay.yml`（插入 row）、`run.mjs`（chdir + 调 `runCli`，因为 `bin.ts` 只在 `import.meta.main` 时自跑）。

## 2. 断言结果

| # | 断言 | 结果 | 证据 |
|---|---|---|---|
| 1 | `workingDirectory.set` 生效 | **PASS** | session log 有 `working-directory/change`，`cwd=<ws>/runs/case-p0` |
| 2 | 指令链落在 run 上 | **PASS** | 注入的 workspace instructions 含 run 的 `AGENTS.md`（`BizSim case manual`） |
| 3 | 工具进程的 cwd = run | **PASS** | bash 结果第一行 `pwd` = `<ws>/runs/case-p0`；`inside.txt` 落在 run 内 |
| 4 | 写根是整个 workspace | **PARTIAL → 机制层已证** | `<ws>/note.txt` 写入成功（`wsroot=0`）；**围栏本身不可测**：本机无可用沙箱后端，探针用 `danger-full-access`，所以 `../../../outside.txt` 也成功 |
| 5 | 用户/项目手册与 run 手册共存 | **PASS** | 同一 baseline 同时含仓库根 `AGENTS.md` 与 run 的 `AGENTS.md`，broad→specific |

补充观察（比预期更好）：`set` 会**自动**入队一条上下文消息，模型能看到
`The working directory changed from "<ws>" to "<ws>/runs/case-p0".` —— 产品不需要伪造指路消息。

## 3. 这份证据不证明什么

- **`CURRENT.md` 的注入**：headless 不挂载 pack 的 preset，只有 base 的候选（`AGENTS.md`/`CLAUDE.md`）。`CURRENT.md` 是 Lead preset 的 `instructionFileCandidates` 配置，已由 preset 测试覆盖；组合层的再证留到 P3 的探针复跑（走 Web surface）。
- **沙箱围栏（组合层）**：本机不可测。重跑条件：有 bubblewrap/Landlock（Linux）或可用 Seatbelt 的 macOS。
- **但围栏的机制层已有运行证据**：`vendor/dsh` 的 `sandbox-local` 测试实跑 **41 passed**，断言 `workspace-write` 在 bwrap/Landlock/Seatbelt 三种后端下都会把 **workspace root**（并临时区）加入允许集合。所以"写根 = session 的 `header.cwd`"这一层是 T，缺的只是本机 OS 后端的执行。
- **真实模型行为**：mock 只回脚本化的工具调用与文本，用来证明机械链路，不证明模型会按手册行动。
- **用户项目（非 git）的链形态**：本次 workspace 在仓库内，项目根是仓库；真实用户目录没有 `.git` 时链的起点会更高，行为由 `projectRootMarkers` 决定，P3 复跑时用一个裸目录再证。

## 4. 对契约的影响

- `workspace-session` 的绑定主路径按 A 写，不需要降级条款；
- `workspace-session` 验收第 1 条的三项（change 事件、baseline 含 run `AGENTS.md`、两份手册共存）已有实际输出，可直接进 Delivery Record；
- 写边界一条改为「在具备沙箱后端的宿主上复跑」，并在 change 的未执行项里点名。
