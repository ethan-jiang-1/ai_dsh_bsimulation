# BUG-001: cockpit 右栏内容不可滚，贴边文字被裁
> 严重级别: P1 | 发现: 2026-10-24 | 状态: 修就绪
> 修复: none（直接修）

## 症状

- `BizSim Cases` 在 575×719 的 pane 里实测 `scrollHeight=771`、`clientHeight=719`、`overflow:hidden`，底部 52px 永远不可达。
- `Brief` 根节点从 pane 左边界开始（实测 `x=705`），`padding:0`；标题也从 `x=705` 开始，右侧 level 结束在 `x=1280`（正好是 pane 右边界）。截图里左侧“决策简报”首字贴边被裁，右侧“决策评审”只剩“决策评”。
- 当前截图里的 Brief 刚好没有超高，所以只看到下方空白、没有滚动条；内容一长或窗口一矮，就是同样的裁切。
- 同一壳子下的 `DecisionView` 也没有统一 inset；窄栏下宽表可能把整页撑宽。

## 根因

- DSH 的 `sidebar.right.pane.tab` 外层是 `.tabBody { height:100%; overflow:hidden; display:flex; flex-direction:column }`（`vendor/dsh/packages/client/ui-sidebar-right/src/client/shell/SidebarRight.module.css`）。
- `packages/bizsim-pack/src/client/client.js` 的 `Brief` / `Cases` 返回普通块级 `div`：没有 `height:100%`、没有自己的 scroller、没有 padding。外层 `.paneBody` 虽然是 `overflow:auto`，但孩子被撑成正好 100% 高，`scrollHeight === clientHeight`，所以没有可滚动内容。
- 两个 surface 各自用 `Card` + `marginBottom` 拼布局，没有共享 shell；inset 只存在于卡片内部，不在内容根上。

## 复现

1. 1280×757 打开 bizsim dev profile，右栏 575×719。
2. 打开“案件”页（至少 5 个 case），滚轮/触控板向下：最后一张卡被切，滚不动。
3. 或把窗口高度调矮，打开 Brief：FINAL 在视野外且无法滚到。
4. 观察 header：标题/level 贴 pane 边界，窄屏或截图裁切时首尾字被切。

## 修好判据

- 一个共享 `CockpitShell`：
  - root `height:100%; display:flex; flex-direction:column; min-height:0`；
  - 38px 固定 header；
  - body `overflow-y:auto; overscroll-behavior:contain; scrollbar-gutter:stable`；
  - 16px inline inset；宽面板内容 `max-width:720px` 居中。
- 任何 `scrollHeight > clientHeight` 的内容都能滚到最后一个元素；Cases 的 52px 可达。
- 320 / 390 / 575 / 920 宽下无横向溢出；header 标题、level、Tag 不被裁。
- docked / fullscreen / split / floating 四种形态都验；不修改 `vendor/dsh`。
- CDP 探针记录 before/after；契约测试覆盖 shell 的 `height/overflow` 和 tab 注册。

## 修复关联

- change: none（直接修，P1）
- 处理顺序: 1/5（先 BUG-001，再 BUG-002，然后 process / surface / ask）
- 备注：这是 `cockpit-surface` 与 `cockpit-process` 的前置；先让内容可达，再谈视觉。
