---
status: 已修
opened: 2026-12-03
severity: P2
fix: client-lifecycle-and-case-scoping
review: agent
reviewed: 2026-12-03
reviewer: subagent:33c1bce9-3ab2-4889-860e-2110fd0f2c06
review_note: C7a client-lifecycle-and-case-scoping verified on ab6f9b33: 165/165 client tests PASS, 5/5 backlog:prove-red RED->GREEN PASS, verify:fast 21/21 PASS, independent read-only review PASS
---

# BUG-407: Unbound session with Brief tab open triggers full-workspace POST /bizsim/cases on every 2s projection poll

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C8（`runtime/explore/c8-r2-2026-12-02/`）。

## 症状

在未绑定案件的会话上打开右侧 Brief 面板（`/bizsim/projection` 每 2 秒返回 `200 { code: 'no-run' }`）：
- `store.mjs::load` 每次 200 响应分配新的 `view.data` 引用，`surfaces/brief.mjs` 自动绑定 `useEffect` 依赖 `view.data` / `view.failure`，导致**每 2 秒触发一次全工作区磁盘扫描 `POST /bizsim/cases`**。
- 实测进程内 React 18：`projCount: 4 -> casesPostCount: 4`；真实 Chrome + 60 案件工作区 12.5s 内 `projectionPolls: 6 -> casesPostsTriggeredByPolls: 6`（单次扫描 p50=48ms / max=89ms；对照已绑定会话 `casesPollCount: 0`）。

预期行为出处：`openspec/specs/cockpit/projection/spec.md`、`packages/bizsim-pack/src/client/store.mjs`（仅单路 projection 轮询）。

## 根因

- **trigger**：未绑定案件的会话打开右侧 `Brief` 面板，`/bizsim/projection` 每 2 秒轮询返回 `200 { code: 'no-run', run: null }` 或 `404 { code: 'no-run' }`。
- **mechanism**：`packages/bizsim-pack/src/client/surfaces/brief.mjs` 的自动绑定 `useEffect` 将每轮新建引用的 `view.failure` 与 `view.data` 放入依赖数组，导致每次 2s 轮询都重跑 `POST /bizsim/cases` 全工作区磁盘扫描。
- **symptom**：未绑定会话持续每 2 秒发起一次 `POST /bizsim/cases`（`projCount: 4 -> casesPostCount: 4`）。
- **boundary**：当 `POST /bizsim/cases` 命中该会话的 run 但 `POST /bizsim/session/enter` 被拒绝或失败时，仍需清理 `bindRef.current` 并通过受控重试定时器重试绑定。

## 复现

```sh
node runtime/explore/c8-r2-2026-12-02/repro/wave1-lifecycle-races.mjs
node runtime/explore/c8-r2-2026-12-02/repro/wave3-polling-longhistory.mjs
```

证据：`runtime/explore/c8-r2-2026-12-02/evidence/wave1-lifecycle-races.json`、`wave3-polling-longhistory.json`。

## 本该红的检查

- `BUG-329` 未检查未绑定会话持续轮询 2s 时 `POST /bizsim/cases` 的调用次数。

## 修复编组

- 编组: cluster
- 共同契约: 客户端异步生命周期、dispose 隔离、generation 守卫与按 runRoot 严格隔离的缓存回退（Family F9a）
- 同组: BUG-407, BUG-408, BUG-409, BUG-410, BUG-412
- 不并组: BUG-352/372/411/413/414（C7b：UI 状态路由、双语词典完整度与错误文案本地化）

## 修好判据

- 永久回归: tests/contracts/cockpit-async-interleaving.spec.mjs :: Brief unbound session does not repoll POST /bizsim/cases on repeated 2s projection polls

## 红绿证据

- 先红: `node --test --test-name-pattern="Brief unbound session does not repoll POST /bizsim/cases on repeated 2s projection polls" tests/contracts/cockpit-async-interleaving.spec.mjs` -> FAIL (`repeated no-run projection polls must not trigger repeated POST /bizsim/cases scans: 4 !== 1`)
- 后绿: 同一命令 -> pass (1/1); 全部客户端契约测试 165/165 pass
- 变异: `pnpm backlog:prove-red BUG-407-brief-unbound-session-polls-cases-every-2s`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/brief.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/brief.mjs
@@ -161,3 +161,3 @@
         };
-      }, [props.sessionId, cwd, noCase, bindRetry]);
+      }, [props.sessionId, cwd, noCase, view.failure, view.data]);
       var p = view.data;
```

## 修复关联

- 修复 change：`client-lifecycle-and-case-scoping`
- 落地系统路径：`packages/bizsim-pack/src/client/surfaces/brief.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/contracts/cockpit-async-interleaving.spec.mjs`、`tests/contracts/cockpit-first-screen.spec.mjs`
- 删掉了哪份事实副本或调用者义务：移除 `Brief` 自动绑定 `useEffect` 对 `view.failure`/`view.data` 每轮新引用的依赖，改为仅在 `noCase` 跃迁或受控 `bindRetry` 定时重试失败绑定时触发 `POST /bizsim/cases`。
