---
status: 已修
opened: 2026-12-02
severity: P2
fix: dev-gui-launcher-integrity
review: agent
reviewed: 2026-12-03
reviewer: subagent:292ced26-f2ae-4220-a853-51ad820f433a
review_note: C6b dev-gui-launcher-integrity verified on 99da41bc: 28/28 tests PASS, backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-350: permissionEffective reports caller-sandbox when the probe directory is merely read-only

## 症状

`permissionEffective` 的探针 oracle 是"`BSIM_GUI_PROBE_DIR` 这个目录可写"，不是"调用方 reach"：

- **正向（已证明的报告失真）**：探针目录落在调用方可写区时，`--json`/state 报 `permissionEffective: danger-full-access`；但同一个 shell 写 `~/Documents` 得到 `Operation not permitted`（本会话实测），而宿主继承这个断面（`gui.sh` 注释与 BUG-331 都说明宿主只能写到调用方写得到的地方）。即报告的 reach 大于真实 reach。
- **反向（机制缺陷，本环境无法证明为假报）**：把探针目录 `chmod 555` 后，`gui.sh --check` 打印 `permission-effective: caller-sandbox (the host inherits this shell's sandbox …)`。本会话的调用方确实受限，所以这句话恰好为真；但它是从"目录不可写"推出来的，无法区分"目录权限"与"调用方被沙箱"——在一个未受限的 shell 上会得到同样的结论（未实测，只作为同一 oracle 的机制缺陷记录）。

两个方向都是把"一个可写性样本"当成 reach 的结论；文档 `docs/engineering/dev-environment.md` 称 `permissionEffective` 是 reach。

## 根因

- **trigger**：(1) `BSIM_GUI_PROBE_DIR` 指向本身 POSIX 只读（如 `0555`/`0500`）的目录；或 (2) 在外层 macOS seatbelt 沙箱内运行时 `BSIM_GUI_PROBE_DIR` 指向调用方可写的临时目录（如 `/tmp/...`）。
- **mechanism**：`tools/dev/gui.sh::probe_caller_reach` 仅用 `( : >"$file" ) 2>/dev/null` 二元判断成败：把只读目录的 `EACCES` 误判为 `caller-sandbox`，且在可写目录成功时未检查外层 macOS 沙箱（`sandbox-exec` 嵌套返回 71）便将请求模式误报为有效 reach。
- **symptom**：只读探针目录被错报成 `caller-sandbox`，而处于外层沙箱的调用方在可写探针目录下被夸大报告为 `danger-full-access`。
- **boundary**：未受限调用方配合可写探针目录仍报告请求的 `$permission_mode`；历史 `gui.state` 中的 `GUI_PERMISSION_EFFECTIVE` 仍由 `status`/`reuse` 原样读取不重测。

## 复现

```sh
# 反向：只读探针目录被报告成沙箱化
BD=$(mktemp -d); chmod 555 "$BD"
BSIM_GUI_PROBE_DIR="$BD" bash tools/dev/gui.sh --check
#   permission-effective: caller-sandbox (…)
# 正向：可写探针目录 + 实测同一个 shell 的 reach
BSIM_GUI_PROBE_DIR=$(mktemp -d) bash tools/dev/gui.sh start --json   # danger-full-access
touch ~/Documents/.bsim-reach-probe 2>/dev/null || echo 'DENIED (host would inherit this)'
```

证据：`runtime/explore/c4-2026-12-02/evidence/09-*`（`--json`、`--check`、`~/Documents` 的 DENIED 读数）。

## 本该红的检查

- **可观测性**：探针只有一个"目录可写"样本，没有"报告值 ↔ 实测 reach"的双向断言。
- **语义**：`read-only`（目录权限）与 `caller-sandbox`（调用方被沙箱）被同一分支产出，无法区分。

## 修复编组

- 编组: cluster
- 共同契约: `tools/dev/gui.sh` 的 state/log/pid/port/workspace 四元组与 caller reach 探针必须锚定真实进程归属、每会话日志隔离、单宿主切换与 `assertWorkspace` 合法性（Family F8）
- 同组: BUG-348, BUG-338, BUG-340, BUG-349, BUG-350, BUG-404, BUG-405
- 不并组: BUG-397/399/400/401/402/403/406（CLI/host/env.sh 契约，已在 C6a 归档）

## 修好判据

- 永久回归: tests/checks/dev/gui-permission-mode.test.mjs :: probe distinguishes read-only probe directory from caller sandbox

## 红绿证据

- 先红: `node --test --test-name-pattern="probe distinguishes read-only probe directory from caller sandbox" tests/checks/dev/gui-permission-mode.test.mjs` -> FAIL (`expected /permission-effective: unknown/, got caller-sandbox`)
- 后绿: 同一命令 -> pass (1/1); `gui-permission-mode.test.mjs` 10/10 pass
- 变异: `pnpm backlog:prove-red BUG-350-permission-effective-probe-conflates-read-only-dir-with-sandbox`（反向补丁见下）

```diff
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -288,7 +288,7 @@
           const ownerNoWrite = uid === stat.uid && (stat.mode & 0o200) === 0;
           const groupNoWrite = uid !== stat.uid && inGroup && (stat.mode & 0o020) === 0;
           const otherNoWrite = uid !== stat.uid && !inGroup && (stat.mode & 0o002) === 0;
           if (ownerNoWrite || groupNoWrite || otherNoWrite) {
-            process.stdout.write("readonly");
+            process.stdout.write("sandbox");
             process.exit(0);
           }
```

## 修复关联

- 修复 change：`dev-gui-launcher-integrity`
- 落地系统路径：`tools/dev/gui.sh`
- 回归测试：`tests/checks/dev/gui-permission-mode.test.mjs`
- 删掉了哪份事实副本或调用者义务：`probe_caller_reach` 结合 macOS `sandbox-exec` 嵌套探测与 errno/POSIX 权限位分类，将只读探针目录报为 `unknown`、真实沙箱报为 `caller-sandbox`。
