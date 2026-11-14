---
status: 已修
opened: 2026-11-12
severity: P2
fix: settings-file-integrity
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Same settings writer: failed rename cleans temp; route/writer tests, pnpm test 1080 pass, verify:fast PASS
---

# BUG-032: 设置写入失败留下 .tmp 文件

## 症状

当 `runs/_run-settings.json` 这个目标路径被占用（例如它是一个目录，或 rename 因
权限/平台失败），`writeRunSettings` 已经写完随机 `.tmp` 文件，`renameSync` 抛错；
route 返回 400，但 **`.tmp` 文件留在 `runs/` 里**。重复失败会积累垃圾文件。

## 根因

[`writeRunSettings`](../../packages/bizsim-pack/src/lib/run-settings.mjs#L173)：

```js
fs.writeFileSync(tmp, ...);
fs.renameSync(tmp, file);
```

没有 `try/finally` 清理；`writeFileSync` 失败不会留下 tmp（还没写），但
`renameSync` 失败会。route 只捕获错误并 send 400，不做清理。

## 复现

```sh
node runtime/tmp/explore/round2-route.mjs
# R2-10 failed rename residue: status=400
# leftovers=["_run-settings.json.96582.12559y2yhzo.tmp"]
```

脚本先把 `runs/_run-settings.json` 建为目录，再 POST 一个正常 settings；route 400，
`runs/` 里出现 `.tmp`。

## 修好判据

- `writeRunSettings` 用 `try/finally` 删除自己创建的 tmp；无论 write、rename、权限
  失败，`runs/` 不留下 `.tmp`，原目标不变。
- 负例：目标为目录 / rename 失败；断言 400 且目录里无 `.tmp`。
- 正常原子写路径不变；并发写入仍不互相删除对方的 tmp（tmp 名带 pid+random，
  清理只针对本次路径）。
- `pnpm test` / `verify:fast` 绿。

## 修复关联

`fix: settings-file-integrity`（已归档，2026-11-13；review: agent）。修复：
`writeRunSettings` 用 `committed` 标记 + `finally` 清理，写失败时不留下
`*.tmp`、旧文件保持不变。证据：`tests/lib/cockpit/run-settings.test.mjs :: a failed
atomic write leaves no temporary file`；change 记录 targeted route/writer tests pass。
来源：[`2026-11-12-exploratory-run-settings`](../../issues/2026-11-12-exploratory-run-settings.md) R2-X1。
