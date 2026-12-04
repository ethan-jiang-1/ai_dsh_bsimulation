---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
---

# BUG-448: 按安装手册首次启动落入标准模式，BizSimHeroMark 仍显示 Lead 资料投喂副标题而 QuickstartDock/导入文件夹入口及默认工作区告警全部隐藏

## 症状

按 `README.md` / 安装手册执行全新配置启动（`dsh --profile bizsim --from-default-profile web` + `dsh plugin --profile bizsim add ...`）并在浏览器打开 DSH Web GUI 时：
1. 宿主默认选中的预设为 `标准模式`（`default`）而非 `lead`，`QuickstartDock` 与 `ImportFolderEntry` 均返回 `null`，导致新手引导、推演模式选择、案件/项目入口以及对 `default-workspace` 的 `dsh-default-workspace` 切换提醒（“使用 default-bsim-workspace”）全部不可见；
2. 与此同时，`conversation.hero.brand.mark` 槽位内的 `BizSimHeroMark` 未判定会话预设，仍在 `标准模式` 空白页渲染面向 Lead 接诊台的 `hero.subtitle`（“把商业计划或资料文件夹交给我，选好推演方式就可以开始。”），承诺有文件夹入口和推演方式选择但页面上没有任何对应控件，违反 `openspec/specs/cockpit/ui/spec.md`（Blank Lead sessions SHALL show a bilingual manager subtitle on `conversation.hero.brand.mark`, render Quickstart dock and folder-import entry）。

## 根因

`packages/bizsim-pack/cordis.patch.yml` 刻意未设置 profile 默认 preset（首次启动停留在 DSH 的 `default` / 标准模式），而 `packages/bizsim-pack/src/client/helpers.mjs` 的 `BizSimHeroMark` 无条件渲染 `hero.subtitle`，未按当前会话 preset（或 `QuickstartDock` 是否实际接诊）做守卫；同时 `QuickstartDock`（`surfaces/quickstart.mjs`）把 `dsh-default-workspace` 告警也锁死在 `hostDef === 'lead'` 条件之内。Adjacent boundary：Lead 预设空白会话上的 Hero 品牌标题/副标题、QuickstartDock、ImportFolderEntry 与非 BizSim 常规对话预设需保持隔离清晰；可通过在全新独立 `DSH_HOME` 按安装步骤建 profile 后于真 Chrome 检查首次首屏 preset 与 Hero/Dock/Import DOM 状态证伪。

## 复现

1. 按安装手册在隔离 `DSH_HOME` 运行 `dsh --profile bizsim --from-default-profile web` 并 `dsh plugin --profile bizsim add link:packages/bizsim-pack`。
2. 启动 `dsh --profile bizsim --no-open` 并用 Chrome 打开首屏空白会话，关闭 Developer Preview 弹窗。
3. 观察底栏预设按钮显示 `标准模式`，输入框上方既无 `QuickstartDock`（也无默认工作区切换提醒），左侧工具栏也无 `ImportFolderEntry`，但中央 Hero 区域仍显示“把商业计划或资料文件夹交给我，选好推演方式就可以开始。”。

## 本该红的检查

现有 UI 单测直接传入 `agentPreset: 'lead'` 渲染各组件，E2E 脚本也主动切到或构造 Lead/项目工作区会话，未覆盖按 `README.md` 从零 `dsh --profile bizsim --from-default-profile web` 安装后首次打开浏览器落入的真实默认首页。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
