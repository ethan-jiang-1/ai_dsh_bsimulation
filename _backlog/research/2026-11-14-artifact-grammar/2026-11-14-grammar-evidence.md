---
topic: grammar-evidence
intent: 主分析引用的每个数字与审计，附复算命令；供下一个 change 直接引用
---

# 证据账本（2026-11-14）

## 1. 结构/格式类 requirement 的分布

`grep -rn "^### Requirement:.*\(structure\|heading\|header\|table\|fenced\|format\|column\|path\|identity\|receipt\)" openspec/specs/*/spec.md`

命中 14 条，分布在 7 个 capability：

| capability | 条数 | 例子 |
|---|---:|---|
| run-protocol | 8 | 身份记录 write-once、publish 接受 portable receipt、持久证据用可移植路径 |
| run-gates | 1 | A gate reads document structure, not fenced text |
| run-gates 之外的 legacy-runs / cockpit / distribution / expert-panel / host-boundary | 5 | v8 structure gate、composer 入口、打包身份、present receipt |

**读法**：只有 run-gates 那条是"文档结构的文法"；其余是语义或身份。且它由事故
（BUG-068）补入，是判例，不是文法。

## 2. 解析入口与采用

| 指标 | 数值 | 命令 |
|---|---:|---|
| gate 里的解析入口 | 35 | `grep -rn "sectionTable(\|hasSection(\|sectionBody(\|topHeaderValue(\|headerValue(" packages/bizsim-pack/src/lib/gates/*.mjs \| wc -l` |
| gate 里的局部正则 | 8 | `grep -rn "\.match(\|RegExp(" packages/bizsim-pack/src/lib/gates/*.mjs \| wc -l` |
| `md.mjs` 行数 | 130 | `wc -l packages/bizsim-pack/src/lib/md.mjs` |
| `has()` 调用点 | 43 | `grep -rn "\bhas(" packages/bizsim-pack/src --include=*.mjs \| wc -l` |
| `insidePath()` 调用点 | 12 | `grep -rn "insidePath(" packages/bizsim-pack/src --include=*.mjs \| wc -l` |
| `path.relative` 直接判断 | 7 | `grep -rn "path.relative(" packages/bizsim-pack/src --include=*.mjs \| wc -l` |
| `assertCaseTarget` 采用 | 7 | `grep -rn "assertCaseTarget" packages/bizsim-pack/src packages/bizsim-pack/scripts \| wc -l` |
| `writeFileSync`（src/lib） | 25 | `grep -rn "writeFileSync" packages/bizsim-pack/src/lib \| wc -l` |

## 3. 夹具与语料

| 指标 | 数值 | 命令 |
|---|---:|---|
| `tests/fixtures` 文件 | 9 | `find tests/fixtures -type f \| wc -l` |
| 目录 | 3（bp / brief / page） | `find tests/fixtures -type d` |
| 非法文档语料 | 0 | （没有 `invalid/` 目录） |
| 测试提到 fence | 4 文件 | `grep -ril "fence" tests --include=*.mjs \| wc -l` |
| 测试提到 duplicate heading | 0 | `grep -ril "duplicate heading" tests --include=*.mjs \| wc -l` |
| 测试提到 casefold | 0 | `grep -ril "casefold" tests --include=*.mjs \| wc -l` |

## 4. 修复波的 adoption 审计

四个修复 change（`243d034` `da5b435` `a64a737` `eb3f914`）：

| 项 | 修复前 | 修复后 | 读法 |
|---|---:|---:|---|
| `gate-section-fence`：新结构谓词 | — | `hasSection`/`hasLine` + `fenceFlags` | 真 parser seam |
| `has()` 调用点 | 43 | 43 | 未收口；散文与结构现在两套词汇 |
| 标题检查走 `has('## ')` | 3 | 0 | 事故点已清 |
| `insidePath()` 采用 | 12 | 12 | 未收口 |
| `path.relative` 直接判断 | 7 | 7 | 未收口 |
| `assertCaseTarget` | 0 | 7 | 新 helper 全量采用 |
| `brief` 事务写 | 无 | `writeBrief` 内实现，可注入 `rename` | 好范式，未共享 |
| `writeFileSync`（src/lib） | — | 25 | 无共享 writer |

**读法**：四个 fix 各自做对了一格；没有一份文法告诉它们"收口"长什么样。

## 5. 时间分布（说明 bug 数量的含义）

| 窗口（自 2026-10-21 起） | bug 卡 opened |
|---|---:|
| 第 1 周 | 0（早期卡无 opened 或日期在归档迁移中丢失） |
| 第 2 周 | 8 |
| 第 3 周 | 1 |
| 第 4 周 | 64 |

复算：逐卡 `grep '^opened:'`。**读法**：64/74 是最近 4 天，说明数量度量的是发现强度
（探索轮次），不是缺陷率。质量信号应为"同族复发"。

## 6. 口径边界

- "结构类 requirement 14 条"是按标题关键词筛的，属**判断集**，不是机械全集；换关键词
  会得到 12–18 的区间。结论（只有 1 条文法、其余语义/身份）在区间内稳定。
- `has()` 43 个调用点不等于 43 个结构判断；其中多数是散文检查。结论是"词汇表二分、
  无规则约束"，不是"43 处都会出错"。
- adoption 计数是调用点计数，不是正确性证明；它只能说明"没有收口"，不能说明每一处都错。
