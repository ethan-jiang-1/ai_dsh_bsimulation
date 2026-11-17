---
status: 推敲中
opened: 2026-11-17
type: 未定
---

# Issue: a synthetic face-root path in a frozen card has no declared out-of-scope channel

## 问题与期望结果

`surface` 的 redirect ledger 把冻结层里**任何**反引号 face-root 路径当作"retired path claim"：
`checks/`、`probes/`、`tools/`、`dev/` 下不存在的 token 必须有 redirect 行，否则
`frozen X names retired <path>, which no row covers`。这条规则对真实搬动是对的，但对
**卡片里作为复现输入写的合成路径**（一个从未在树里存在过的 probe 目录）同样生效，而
`OLDER_DRIFT` 是"早年真实退役、本 ledger 不负责"的清单，不是"这句话不是路径断言"的通道。

本次触发：`BUG-098` 的卡在 `## 症状` 里用反引号写了一个合成的 probe 目录作为复现输入；
卡归档后 freeze 扫描立刻红，只能改卡（重写冻结层）或往 `OLDER_DRIFT` 塞一个从未存在过的
路径——两者都不理想。期望：冻结层里的"示例"与"退役路径声明"有一个明确的区分方式，
归档一张引用合成路径的卡不需要改写历史。

## 当前情况

- 规则与实现：`docs/surface-redirects.md`「Coverage is judged against the disk」+
  `checks/gates/surface.mjs` 的 `ledgerUseErrors` / `frozenTokens` / `OLDER_DRIFT`。
- 本次现场：`_backlog/_archive/bugs/BUG-098-docs-links-directory-only-glob.md` 的
  `checks/probe/<one>.mjs/` 已改写为占位符（落地时 disclosing），gate 恢复绿。
- 同类风险：任何归档卡/change 用反引号引用"探测出来的、从未存在的 face-root 路径"
  （空扫描探针、glob 探针）都会再次触发。

## 未决问题

1. 通道选哪个：(a) 冻结 token 的显式标记（例如只认 `retired:` 前缀/表格同步），
   (b) 在 ledger 里加一份 `EXAMPLES` 清单（仍是清单，但语义是"不是声明"），
   (c) 让扫描只读"声明性"位置（prose 段落 vs 复现代码块），(d) 归档工具在复制卡时
   把未解析的 face-root token 改写成占位符并记录。
2. 一旦选定，是否需要把 `OLDER_DRIFT` 的 6 条也迁移到新通道。
3. 归档卡是否允许在归档后做这类"不改变历史主张"的示例改写（本次采用并披露）。

## 下一步

先做一次小样本：把 BUG-098 的案例固化成 `surface.test.mjs` 的负例，看 (a)/(c) 哪种能用
一个 fail-closed 断言表达，再决定通道；不要新增第二个清单。

## 方案与取舍

待定。约束：不重写冻结层的历史主张；不新增第二个维护清单；不给 surface 加"人工白名单"
式判断。

## 验收标准

待定（`待落地` 时补 AC1..ACn 与 Change map）。
