---
status: 修就绪
opened: 2026-11-14
severity: P2
fix: 2026-11-14-brief-write-integrity
---

# BUG-070: bsim brief --write 失败时 ASSESSMENT 已改、FINAL/JSON 未改

## 症状

`bsim brief --write` 在 FINAL 不可写时退出 2，但 ASSESSMENT 已经被改写，FINAL 与
DECISION.json 没跟上：

```text
brief --write -> exit 2
stderr: EACCES: permission denied, open '.../deliverables/FINAL.md'
assessment changed: true
```

下一次 gate 看到的 ASSESSMENT/FINAL/JSON 三者不一致。

## 根因

`packages/bizsim-pack/src/lib/brief-render.mjs` 的 `writeBrief`：

- 先验证 brief、构造 `writes`；
- 然后按 `[ASSESSMENT.md, FINAL.md]` 顺序直接 `fs.writeFileSync`；
- 最后才写 DECISION.json 的 `brief_digest`。

任何一个文件写入失败，前面已写入的文档不会回滚；没有 preflight 可写性，
也没有 staging/atomic 多文件提交。

## 复现

```sh
# 复制一个 v9/v11 run，accept-pack；改 DECISION.json 的 confidence_reason；
# chmod 444 deliverables/FINAL.md；运行 bsim brief <run> --write
# => exit 2；assessment/ASSESSMENT.md 已变化
```


## 本该红的检查

brief 测试覆盖“无 marker/非法 brief 拒绝前不写”，没有“第二个文件系统写失败”
的多文件原子性负例；`writeBrief` 注释的 “refuses before writing anything” 只被
当作文档承诺。

## 修好判据

- 永久回归: `tests/cli/commands.spec.mjs` ::
  `a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged`。
- 预检每个 target 的父目录/文件可写（或先写到临时区），全部成功后再替换；
  失败时回滚任何已替换文件，并保持 JSON digest 不落。
- 正常 --write 仍更新两文档 + digest。

## 修复关联

- 期望 `fix: direct`（brief 多文件写入的 preflight/staging）。
- oracle：`writeBrief` 注释 “refuses before writing anything”；brief gate 要求
  ASSESSMENT/FINAL/JSC 三者 digest 一致。
