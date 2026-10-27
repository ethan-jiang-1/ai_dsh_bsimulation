# BUG-001: npm 发布版 DSH 上 BizSim 品牌槽被官方品牌占用

> 严重级别: P0 | 发现: 2026-10-26 | 状态: 已修 
> 修复: none

## 症状

在 DSH 的 **npm 发布版**（rc.2 和 rc.3 都复现）中安装 0.1.0 tarball 后，Web 页面
控制台报两条错：

```text
single slot "sidebar.brand.mark" already has a registration at priority 0 ...
single slot "sidebar.brand.name" already has a registration at priority 0 ...
```

侧边栏显示宿主官方品牌 `DeepSeek Harness`，pack 的 `BizSim` 品牌没有出现。
`vendor/dsh` 的源码/开发构建不报错并显示 `BizSim`，所以之前的 live 证据没有覆盖
npm 发布构建。

## 根因

`packages/bizsim-pack/src/client/client.js` 用默认 priority 0 注册
`sidebar.brand.mark` / `sidebar.brand.name`；npm 发布版的
`@deepseek-ai/dsh-client-ui-brand-official` 也在 priority 0 注册同一对 single slot。
发布版 slot core 把同 priority 的重复 single-slot 注册当作错误；开发构建的旧
client 组合没有触发这条路径。源码/开发构建与发布构建因此表现不同。

## 复现

1. 干净 `HOME` / `DSH_HOME`，创建 `bizsim` web profile；
2. `dsh plugin --profile bizsim add <0.1.0 tarball>`；
3. `dsh --profile bizsim --port <free> --no-open`，打开 token URL；
4. 页面控制台出现上述两条错误；展开侧边栏，品牌是 `DeepSeek Harness`。

rc.3 与 rc.2 的 npm 发布版都可复现；rc.2 的 `vendor/dsh` 源码构建不复现。

## 修好判据

- npm 发布版 rc.2 与 rc.3 的页面 0 条品牌 slot 错误，侧边栏显示 `BizSim`；
- 契约测试断言两个 brand 注册的 `priority` 都是 `-1`；
- 不放宽宿主 single-slot 规则，也不改宿主标题。

## 修复关联

- none (0-change direct edit, 2026-10-26):
  `packages/bizsim-pack/src/client/client.js` 两个 brand 注册加 `priority: -1`；
  `tests/contracts/cockpit-client.test.mjs` 断言该 priority。
  修复落在工作树 `0.1.1`（未提交、未打 tag），`_dist` 已按 0.1.1 重新生成；
  rc.2 与 rc.3 的 npm 发布版临时 tarball 复测均 0 console error、显示 `BizSim`。
