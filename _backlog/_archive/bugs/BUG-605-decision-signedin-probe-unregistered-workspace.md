---
status: 已修
opened: 2026-12-06
severity: P2
fix: test-and-probe-determinism
family: harness-probe-determinism
review: agent
reviewed: 2026-12-07
reviewer: subagent:ebec4b1d-c3ed-418e-bb1a-153317c1d970
review_note: backlog:prove-red BUG-605-decision-signedin-probe-unregistered-workspace RED then GREEN; pnpm test:page:decision 11/11 PASS; subagent:ebec4b1d PASS on a4ddcb51
---

# BUG-605: probes/e2e/decision-signedin.mjs fails on dev home when default workspace is unregistered in workspace.json

## 症状

- **契约要求**：`probes/e2e/decision-signedin.mjs`（`pnpm test:page:decision`）文档声明其针对操作者已登录的隔离 dev home（`runtime/harness-home`）运行有控观察，渲染当前格式 `case-fixture` 的 Decision 文档并输出 `ok: true`。
- **实际表现**：在已就绪的隔离 dev home（含 `.credentials.yaml` 与 `bizsim` profile，已注册工作区 `runtime/default-bsim-workspace`）执行 `pnpm test:page:decision` 必败：
  `error: "Decision tab not found"`，且 `report.json` 记录全部 4 次 `/bizsim/session/enter` 绑定均返回 `400`：
  `run .../runtime/workspaces/page-decision/project/runs/case-fixture is outside .../runtime/default-bsim-workspace/runs`。

## 根因

- **Trigger**：操作者的 `runtime/harness-home/storages/workspace.json` 注册的是默认开发工作区（`runtime/default-bsim-workspace`），而非 `runtime/workspaces/page-decision/project`。
- **Mechanism**：`probes/e2e/decision-signedin.mjs` 默认把 `case-fixture` 写入硬编码的 `runtime/workspaces/page-decision/project`，却没有将其注册到目标 `dsh-home` 的工作区列表，也未优先读取该 home 的 `defaultWorkspaceId` 对应路径；下游 `page-replay.mjs --new-session` 只能在页面已记住的工作区（`default-bsim-workspace`）建新会话，随后的 `--bind-recent` 因跨工作区被 `/bizsim/session/enter` 的安全护栏（400）拒绝，导致 Decision tab 永远无案件可渲染。
- **Boundary**：不得弱化 `/bizsim/session/enter` 的跨工作区拒绝护栏，也不得污染操作者 `runtime/harness-home` 的真实工作区或覆盖其已有案件（fixture 清理逻辑必须只删除自建的 `case-fixture`）。
- **Falsifier**：在标准 fresh `setup` + dev GUI 后的 `runtime/harness-home` 上无额外参数运行 `pnpm test:page:decision`，断言 `ok: true` 且 `runtime/harness-home` 原有工作区与案件完好无损。

## 复现

1. 使用 `tools/dev/gui.sh` 初始化过的 `runtime/harness-home`（含 `.credentials.yaml` 与 `bizsim` profile，`storages/workspace.json` 含 `default-bsim-workspace`）；
2. 运行 `pnpm test:page:decision`；
3. 观察命令以 exit 1 退出，输出 `Decision tab not found`，并在 `runtime/e2e/decision/report.json` 的 `bind` 数组中看到 4 条 `400: is outside .../runtime/default-bsim-workspace/runs`。

## 本该红的检查

- **执行缺口**：`probes/e2e/decision-signedin.mjs` 是需凭据的有控观察探针（不进 keyless CI），在 `default-bsim-workspace` 成为 dev home 默认注册工作区后未被重新回归执行。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-604-concurrency-e2e-fixed-sleep-lock-flake
- 同组: BUG-604-concurrency-e2e-fixed-sleep-lock-flake

## 修好判据

- 永久回归: `tests/checks/e2e/e2e-preflight.test.mjs` :: `decision-signedin resolves target workspace cleanly without cross-workspace bind refusal`
- Boundary：在隔离 `runtime/harness-home` 实跑 `pnpm test:page:decision` 返回 `ok: true`，不破坏已有工作区与案件。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="decision-signedin resolves target workspace cleanly without cross-workspace bind refusal" tests/checks/e2e/e2e-preflight.test.mjs` -> FAIL（且实跑 `pnpm test:page:decision` 报 `Decision tab not found` / 4 次 400 跨工作区拒绝）
- 后绿: 同一命令 -> PASS（且实跑 `pnpm test:page:decision` 返回 `ok: true`, 11/11 checks PASS）
- 变异: `pnpm backlog:prove-red BUG-605-decision-signedin-probe-unregistered-workspace`（反向补丁见下）

```diff
diff --git a/probes/e2e/decision-signedin.mjs b/probes/e2e/decision-signedin.mjs
--- a/probes/e2e/decision-signedin.mjs
+++ b/probes/e2e/decision-signedin.mjs
@@ -45,22 +45,5 @@ export function resolveSignedInWorkspace(home, explicitWorkspace, root = ROOT) {
     return path.resolve(explicitWorkspace);
   }
   const fallback = path.join(root, 'runtime/workspaces/page-decision/project');
-  const storageFile = path.join(home, 'storages/workspace.json');
-  try {
-    const raw = JSON.parse(fs.readFileSync(storageFile, 'utf8'));
-    const workspaces = raw?.tables?.workspaces;
-    if (workspaces && typeof workspaces === 'object') {
-      const preferredId = raw?.global?.defaultWorkspaceId;
-      if (typeof preferredId === 'string' && isExistingDir(workspaces[preferredId]?.path)) {
-        return path.resolve(workspaces[preferredId].path);
-      }
-      const orderedIds = Array.isArray(raw?.global?.workspaceIds) ? raw.global.workspaceIds : [];
-      for (const id of [...orderedIds, ...Object.keys(workspaces)]) {
-        if (isExistingDir(workspaces[id]?.path)) return path.resolve(workspaces[id].path);
-      }
-    }
-  } catch {
-    // Missing or unreadable workspace.json falls back cleanly to the dedicated probe directory.
-  }
   return fallback;
 }
```

## 修复关联

- change: `test-and-probe-determinism`
- 落地路径：`probes/e2e/decision-signedin.mjs`、`tests/checks/e2e/e2e-preflight.test.mjs`
- 同类扫描：`probes/e2e/dsh-page.mjs` 的无凭据模式自建独立 temp home 并自写 `storages/workspace.json`，不受影响。
