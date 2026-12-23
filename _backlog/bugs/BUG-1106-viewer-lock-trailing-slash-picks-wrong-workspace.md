---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1106: viewer-lock workspace prefix matching fails on trailing slash and picks wrong workspace

## 症状

When a workspace entry path ends with `/` (e.g. `"/my/ws/"`), `resolveTargetWorkspace` and `resumePendingCaseInChat` fail to match `"/my/ws/runs/case-1"` and fall back to `items[0]`, binding the resumed session inside the wrong workspace.

## 根因

`packages/bizsim-pack/src/client/contract/viewer-lock.ts` (`resolveTargetWorkspace`, `resumePendingCaseInChat`) checks `startsWith(`${item.path}/`)` without normalizing trailing slashes (creating `"/my/ws//"`). Boundary: unrelated sibling workspace prefixes (`/my/ws2`) still must not match.

## 复现

`items = [{ id: "ws-wrong", path: "/other" }, { id: "ws-right", path: "/my/ws/" }]`, `cwd/runPath = "/my/ws/runs/case-1"`:
- `resolveTargetWorkspace` → `ws-wrong`
- `resumePendingCaseInChat` → `pickedWsId: "ws-wrong"`

## 本该红的检查

客户端路径前缀匹配测试未覆盖尾斜杠 `workspace.path`（同类 Round 6 `BUG-1047` review 修复仅覆盖服务端）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/contracts/cockpit-viewer-lock.spec.ts（待修时落测） :: `normalizes trailing slash when matching target workspace`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/viewer-lock.ts` (`resolveTargetWorkspace`, `resumePendingCaseInChat`)
- 来源：Round 7 Hunter #4。
