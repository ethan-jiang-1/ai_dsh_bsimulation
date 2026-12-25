# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-1201` | 点「在新建对话中继续回答」→ 新 blank session bind 到 run | deriveSessionMode 判 readonly_viewer → composer 锁 → 循环 | `tests/contracts/cockpit-view-model.spec.ts` :: `a resumed blank run-bound session stays editable instead of readonly_viewer` |

## Context

- `deriveSessionMode` 把 `blank && isRunBoundWorkingDir(wd,cwd)` 判成 `readonly_viewer`（cockpit-view-model.spec.ts 固定）；`installReadOnlyViewerComposerLock.sync` 对每个 blank summary 用它。
- `resumePendingCaseInChat` 正是 `sessions.create` → `session/enter bind` → blank+run-bound。
- Checked rejected: none: R-043..R-046 不涉及。

## Goals / Non-Goals

- Goal: resumed 会话可编辑；viewer 仍只读。
- Non-goal: 不改 Cases 打开 viewer 的只读语义，不改 vendor。

## Decisions

- 用显式 `isResumed` 标志（`resumedSessions` 集合，localStorage 持久化）区分 resumed 与 viewer；`deriveSessionMode` 只在 `isResumed` 时把 blank+run-bound 当 live。
- 三个 UI 调用点 + canShowBlankIntake + lock sync 传 isResumed；brief `isHistoricalDossier` 对 resumed 不算历史。
- 不新增 SessionMode（4-state matrix 不变）。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `isResumed` | 未标记 → 原只读语义 | n/a | n/a | resume 成功 → live | 新 session | localStorage 丢 → 回退只读，可重新点 resume |

## Alternatives

- Promote to openspec/rejected/: no (contract-conforming bugfix)

## Risks / Trade-offs

- localStorage 残留 marker 会让同名 session 可编辑（session id 唯一，风险可忽略）。
- 不新增 mode，避免改 4-state 能力矩阵。

## Migration Plan

none
