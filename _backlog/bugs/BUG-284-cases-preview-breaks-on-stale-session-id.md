---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-284: Cases 右画布预览按 sessionId 查询导致挂接会话失效后简报空白

## 症状

在 `Cases` 左栏列表点击一个标记为 `会话已挂接`（`Session linked`）的案件预览时，当该案件 `state.json` 记录的 `session_id` 在当前 `$DSH_HOME` 不存在（例如工作区被迁移/共享、或旧 DSH 会话已清理），右侧只读预览画布（`CaseDetailPane`）无法渲染决策简报，仅显示一行问题文本（例如 `Should the plan hold?`），无任何结论标签、关键点、状态点或文档链接；若原会话随后通过 `session/enter` 改绑到另一个案件，甚至会张冠李戴地预览成另一案件的内容。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `CaseDetailPane` 使用 `cwdKey({ sessionId: selected.row.sessionId, cwd: selected.row.path }, selected.row.path)` 构造 `useProjection(key)` 的键。根据 `store.mjs` `projectionUrl(key)`，只要 `sessionId` 非空，`cwdKey` 就返回 `session:<sessionId>` 而丢弃 `selected.row.path`，向服务端发起 `/bizsim/projection?session=<sessionId>`；当该 `sessionId` 未注册在当前宿主 `sessions` 存储中或已被改绑到其它 `run` 时，服务端找不到对应 `run` 或返回其它案件数据，`CaseDetailPane` 则回落到 `!p ? StateBox(question)` 空白兜底。
- **Adjacent boundaries**: 正在进行中的**会话**（顶栏胶囊、进度条、右栏 `BizSim`、全屏「决策」）必须继续按 `session:<sessionId>` 追踪会话当前挂接的案件；而 `Cases` 页面本身代表文件系统工作区上的明确 `selected.row.path` 案件目录，预览始终应按该目录自身路径读取，不该经过历史 `sessionId` 间接解析。
- **Falsifiable observation**: 让一个 `state.json` 含未知/过期 `session_id`（或指向另一案件的 `session_id`）的真实案件点击预览时，若 `CaseDetailPane` 按 `selected.row.path` 请求 `/bizsim/projection?run=...` 并完整显示该案的简报，则本根因成立。

## 复现

1. 在任一可用案件 `state.json` 中写入一个当前 `$DSH_HOME/sessions` 中不存在的 `session_id`（或把其他 `$DSH_HOME` 的工作区导入当前 DSH 并点击「案件」列表中的 `case-rich` / `case-blocked`）。
2. 在左侧栏选中该案件，观察右侧 `CaseDetailPane`。
3. 实际结果：仅见标题按钮与一句 `Should the plan hold?` 空状态框（实机截图：`runtime/e2e/audit/wave3d/01-en-cases-light.png`、`runtime/e2e/audit/wave3d/02-en-cases-blocked.png`）。

## 本该红的检查

- `tests/contracts/cockpit-cases-client.spec.mjs` 中对 `Cases` 预览的夹具未覆盖「`row.sessionId` 非空但不可在当前宿主解析为该 `run.path`」的场景。

## 修复编组

- 编组: solo
- 不并组: 仅 `CaseDetailPane` 对明确已知 `selected.row.path` 误用了 `cwdKey(sessionId, ...)`；其余会话槽位仍按会话投影工作。

## 修好判据

- `CaseDetailPane` 预览已知 `selected.row.path` 时始终以规范 `run` 路径加载投影，不再受失效、迁移或改绑的 `session_id` 干扰；`view.error` 时给出可读错误态而非静默吞成单行问题文本。
- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`CaseDetailPane`）
- `packages/bizsim-pack/src/client/store.mjs`（`cwdKey`、`projectionUrl`）
