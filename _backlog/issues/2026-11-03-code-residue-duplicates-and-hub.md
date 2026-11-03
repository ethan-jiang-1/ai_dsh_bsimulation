---
status: 推敲中
opened: 2026-11-03
type: Task
---

# Issue: 收口 `md.mjs` 枢纽与残留重复实现

## 问题与期望结果

`lib/md.mjs` 名义是 markdown helpers，实际是 fs/string 包装的枢纽：16 个 importer 里 13 个只要
`exists`/`read`/`has`，改一次 `exists()` 就是一次 16 消费者的编辑。另有 3 组残留重复实现：

| 组 | 位置 A | 位置 B |
|---|---|---|
| `isRecord` | `src/hitl/answers.mjs` | `src/lib/gates/basis.mjs` |
| `iterationNumber` | `src/lib/decisions.mjs` | `src/lib/gates/pev.mjs` |
| `stableStringify` | `src/lib/brief-core.mjs` | `src/lib/pack-id.mjs` |

`iterationNumber` 最重：同一正则、同一注释，`iter-<n>` 的命名契约现在有两个 owner。

## 当前情况

- 第三轮大扫除已收掉 4 组（含安全相关的 `canonicalPath`、`inside`），这 3 组是剩下的。
- 大函数级别的重复已收敛（264 个 >300 字符函数体，Jaccard >0.86 的对数为 0）。
- 47 条 `../../../src/lib/*.mjs` 深层 import 来自 15 个 `commands/*` 文件，只有一个模块有 shim。

## 期望的验收

- `md.mjs` 的 fs 包装移出（或直接内联到消费者），开一个新模块名与职责一致；
- 3 组重复各收一份，函数体归一化哈希扫描的重复组为 0；
- 深层 import 要么补 alias，要么收成一个 shim 层，二者选一并写进 `src/README`。

