# Issue: 产品的 profile 不显示宿主 Trajectory tab

> 立卡: 2026-11-02 | 状态: 已结 | 类型: Task

> 来源：2026-11-02 在本机启动 `dsh --profile bizsim` 后的产品反馈——
> **主 Tab 区的 Trajectory 不需要，去掉。** 本卡跟踪这个决定怎么落地、落在哪一层。

## 问题与期望结果

**问题**：主 Tab 区有一个 **Trajectory** 视图（宿主的 turn 级事件台账 + 时序概览）。
对 BizSim 的目标用户（管理者、业务同事）它是纯调试面：他们要看的是 Brief / Process / Decision，
以及「现在做到哪一步、该我拍什么板」。多一个能点开的技术台账，只是让人怀疑自己漏看了什么。

**期望结果**：用产品自己的 profile（`bizsim`）打开时，主 Tab 区**没有 Trajectory**；
用户不需要知道它存在，也不需要关掉它。

## 当前情况

- 这个 tab **不是本 pack 注册的**：它是宿主 `web-app` bundle 里的一行
  （`vendor/dsh/packages/bundle/web-app/cordis.patch.yml:457` →
  `@deepseek-ai/dsh-client-ui-trajectory`），我们只继承了它。
- id 可寻址：`dsh --profile bizsim --dump-config` 里能直接看到 `- id: ui-trajectory`（实测）。
- 本 pack 自己只注册三个 sidebar tab（`src/client/client.js:2207`），没有它。

## 方案与取舍

**分层归属决定了"去掉"该写在哪里。** 三个候选：

| 层 | 做法 | 结果 | 判定 |
|---|---|---|---|
| bundle patch | 在 `cordis.patch.yml` 里 `- id: ui-trajectory` + `disabled: true` | 任何装了本 pack 的 profile 都失去它 | ✗ 违反 D65「bundle 是礼貌访客」：把产品偏好强加给别人的日常 profile |
| **dedicated profile** | `bsim setup` 为 dedicated profile 追加 `disabled: true` 行；`bsim uninstall` 按文本一致收回 | 产品自己的 profile 干净；共享 profile 保留宿主原样 | ✓ 采用 |
| client 侧隐藏 | 在我们的 client 里不渲染它 | 做不到：tab 由宿主注册，不是我们的 slot | ✗ |

**采用第二层**，理由是它与既有归属一致：`agent-preset-registry.default`、`locale.preference`
本来就是「dedicated 才写」的产品体验行；Trajectory 是同一类东西（产品体验，不是数据、不是安全）。
共享 profile 保持宿主原样，装 BizSim 不会改变用户已有的界面。

**代价**：在别人的日常 `web` profile 里装本 pack，Trajectory 仍在。这是有意为之，写进文档。

## 验收标准

1. dedicated profile（`bsim setup --profile bizsim`）之后，`dsh --profile bizsim --dump-config`
   有 `- id: ui-trajectory` 且 `disabled: true`。
2. 页面主 Tab 区不再出现 Trajectory（真人/页面证据，不是只读 dump 就宣称）。
3. 共享 profile（`bsim setup --profile web` 之类）**不写**这一行，宿主默认不变。
4. `bsim uninstall` 把这一行也收回；重复执行幂等。
5. `pnpm verify` / `pnpm test` 全绿。

## Change map

- change_count: 1
- changes: pack-hide-trajectory
- why_this_many: 一处可观察行为（dedicated profile 关闭宿主的一行），收货点只有 profile 补丁与卸载两处，属同一个契约；不值得拆。
- not_split_because: 写行与收回行必须同一次落地，否则会重演「产品写了、卸载留残」的老问题。
- landing_order: pack-hide-trajectory

## 落地关联

- change: `pack-hide-trajectory` (archived 2026-11-02)
