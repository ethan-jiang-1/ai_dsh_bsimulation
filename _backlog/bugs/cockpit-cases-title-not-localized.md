# BUG-002: 中文界面下 Cases tab 标题仍是英文
> 严重级别: P2 | 发现: 2026-10-24 | 状态: 修就绪
> 修复: none（直接修）

## 症状

- locale=zh 时，右栏 chip 和 guide 显示 `BizSim Cases`；预期 `案件`。
- 同一界面里的其他文案（筛选、阶段、就绪度）已经是中文，只有这个标题没有走字典。
- `cases.title=案件` 已经在 zh 字典里存在，但 chip/guide 没有使用它。
- 只有文案问题，没有数据或行为错误；但违反 cockpit 的本地化 requirement：中文 copy 应翻译 prose/actions/states/help，只有 `BizSim`、`FINAL` 等标识保留英文。

## 根因

- `packages/bizsim-pack/src/client/client.js` 里 `sidebarRightTabs.register` 的 `title` 和 `guide[].title` 返回字面量 `'BizSim Cases'`（约 796–807 行）。
- keyed `sidebar.right.pane.tab.title` 也直接返回 `'BizSim Cases'`（约 820–823 行），没有走 `ctx.locale.bind(NS)` 的 `t()`。
- Brief 的 chip 标题 `'BizSim'` 是产品名，保留英文没问题；但同样写死，顺手改成 `t('tab.title')` 以保持一致。

## 复现

1. profile/locale 设 zh。
2. 打开右栏 guide，或打开已存在的 Cases tab。
3. 观察 chip 与 guide 标题仍是 `BizSim Cases`。
4. 切 en 再切 zh，仍是字面量（keyed title 不依赖 locale 变化）。

## 修好判据

- Cases 的 type title、keyed chip title、guide title 全部使用 `t('tab.cases')` / `t('cases.title')`。
- zh：`案件`；en：`Cases`；guide 同样。
- zh/en 字典 key 集一致；`cases.title` 不再有未使用的副本。
- 已打开的 tab 在刷新后由 keyed title 更新；契约测试覆盖标题和字典 parity。
- 不把图标、留白、chip 宽度混进这个 bug（那属于 visual issue）。

## 修复关联

- change: none（直接修，P2）
- 处理顺序: 2/5（BUG-001 之后）
