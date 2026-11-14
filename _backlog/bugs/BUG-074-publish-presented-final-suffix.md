---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-case-identity-containment
---

# BUG-074: publish 接受另一个 case 同名 FINAL 的 presented 事件

## 症状

publish 收到一个 FINAL receipt，session log 的 `deliverables/presented` 事件却
指向**另一个 workspace 下同名 case** 的 FINAL，仍接受：

```text
receipt: seq 7, path deliverables/FINAL.md
log event: seq 7, files [/tmp/other-workspace/runs/case-pub/deliverables/FINAL.md]
publish => accepted_working_view
```

## 根因

`packages/bizsim-pack/src/lib/publish.mjs` 的 `presentedFinal`：

```js
const rel = path.relative(path.dirname(path.dirname(target)), target);
if (normalized === rel || normalized.endsWith(`/${rel}`)) return true;
```

`rel` 是 `<case-basename>/deliverables/FINAL.md`；任意同一 basename 的 case 路径都以
它结尾，即使不是当前 run 的 bundle。`endsWith` 是为了移动过的 case，但同时放过了
同名 case。

## 复现

```sh
# 复制 case-pub；accept-pack；state.status=closed_unpublished；session log
# 的 seq 7 事件 files=[<other>/case-pub/deliverables/FINAL.md]；
# logs/present.jsonl 写 Final receipt seq 7；publishRun => accepted_working_view
```


## 本该红的检查

publish 测试有 wrong-file/DRAFT 负例，但没有“另一个同名 case 的 FINAL”；
`presentedFinal` 的 suffix fallback 没有 identity 约束。

## 修好判据

- 永久回归: `tests/lib/gates/publish.spec.mjs` ::
  `a presented FINAL from a different case root does not publish this run`。
- 移动 case 的兼容用 **run identity**（如原绝对路径 + state.run_id 的映射）或
  只接受 realpath 等于当前 target / 同一 run 的旧路径；不靠 basename suffix。
- 合法的 present/移动路径仍通过。

## 修复关联

- 期望 `fix: direct`（publish presented path identity）。
- oracle：`openspec/specs/run-protocol/spec.md` 的 publish/present；
  `deliverables/presented` 的 FINAL 语义。
