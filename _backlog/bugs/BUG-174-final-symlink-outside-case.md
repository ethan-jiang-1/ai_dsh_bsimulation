---
status: 修就绪
opened: 2026-11-19
severity: P1
fix: none
---

# BUG-174: /bizsim/final follows a symlink outside the case and answers POST/HEAD

## 症状

把 `<run>/deliverables/FINAL.md` 换成指向 `/tmp/secret.txt` 的 symlink，调用
注册的 `/bizsim/final?run=<run>` handler：
GET、POST、HEAD 都返回 200，body 是 `TOP-SECRET-OUTSIDE-THE-CASE`。只读 route
读了一个 case 外的任意可读文件，且不接受的非 GET 方法也返回 200。

## 根因

[routes.mjs](../../packages/bizsim-pack/src/cockpit/routes.mjs) 的
`finalRoute` 用 `path.join(run,'deliverables/FINAL.md')` + `existsSync` +
`readFileSync`，没有 lstat/containment 检查，也没有 method gate。owner：
`packages/bizsim-pack/src/cockpit/routes.mjs`。boundary：真正 case 内 FINAL 的
GET 200 不变；缺失/坏 run 的 404 不变；symlink/outside 要 400/404 带 code；
非 GET 要 405。证伪：symlink FINAL 被拒绝，这个观察就不成立。

## 复现

`runtime/tmp/explore/contract-first-2/case-cli-routes/README.md` §7：
init run；`ln -s /tmp/secret.txt $RUN/deliverables/FINAL.md`；GET/POST/HEAD
`/bizsim/final?run=$RUN` → 200 + secret body。

## 本该红的检查

cockpit 的 “read only known files” 与 host route containment。
[cockpit.e2e.mjs](../../tests/lib/cockpit/cockpit.e2e.mjs) 只测真实 FINAL 的
GET（没有 method 字段），没有 symlink 或 POST/HEAD。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit.e2e.mjs` :: `final refuses a symlink outside the case and non-GET methods`
  同时保持真实 FINAL、缺失 FINAL、坏 run 的 404/400。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/cockpit/routes.mjs`。同类位置：
[BUG-168](BUG-168-export-out-symlink-bypass.md) 的 symlink containment。
