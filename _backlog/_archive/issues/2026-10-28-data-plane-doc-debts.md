# Issue: case 数据面的文档债（adapter 边界、平面标签、cwd、digest 范围）

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

24 之后复查 67 / 80 / pack README，发现四处 "代码是对的、文档没说到位" 的债。
它们不改行为，但会让下一个人重新推一遍，或者得出相反结论：

1. **四个 DSH 私有格式副本没有共同的名字。** session log（v3/v4 + zstd framing，
   291 行）、profile `cordis.patch.yml`（115 行）、home/profile 解析（304 行）、
   receipt 直写（`node:fs`，60 行）。D72 只把第一个收成了 adapter，其余三个散着；
   `_backlog` 里也没有一条 DSH gap 记录。
2. **`setup.json` 的平面标签自相矛盾。** 67 把它放在 "H host state"，80 说
   "The deployment record is P4 configuration"。这是两个轴（6+2 平面 vs P0–P4
   承诺），但读者只看到两个不同的标签。
3. **"case 必须是 session 的工作目录" 是隐含约定。** 沙箱是 `workspace-write`，
   模型写不到 case 外；L4 证据一直是 `cwd=runs/<case>`，但 66/80 都没把它写成
   不变量，`bsim init` 在 repo 里跑、模型在 case 外跑时会被拒。
4. **`agent_pack.behaviorDigest` 的范围没写清。** 它只覆盖 pack 的
   `package.json/cordis.patch.yml/presets/src/scripts`；profile 里对 `preset-lead`
   的整段覆盖不会改变 digest，`accept-pack` 也拦不住。卡上必须写 "digest 钉的是
   pack，不是 profile"。

期望：这四条进 67 / 80 / 66 / pack README 与 `docs/decisions.md`，一处定义、
其余引用；不改任何 `src/`、`scripts/` 行为。

## 当前情况

- `dsh` CLI 只有 `plugin/acp/headless/sdk/sdk-minimal/web`；没有 session 读口，
  也没有 config 写口。`ctx.storageDomain`/`sessionQuery`/`ctx.fs` 都是进程内服务，
  `bsim` 是独立进程，拿不到。
- 67 的 "deliberate exceptions" 列了 CLI 与 `setup.json`，但没列四个格式副本的
  维护成本，也没有指向一条 gap。
- 80 的 "trust model and limits" 没有 cwd/沙箱条目，也没有 digest 范围条目。
- 66-standalone 的示例先 `cd` 到 case 再 `dsh`，但没说明这是约束。

## 未决问题

none: 只是把已有事实写清，不改契约。

## 下一步

直接改 67 / 80 / 66 / pack README + `docs/decisions.md`（0 change），然后关闭本卡。
适配器的命名**不搬目录**：D74 的 flat test 映射与所有 import 会为一次纯改名付代价。

## 方案与取舍

- **adapter 边界写在 67 的一节 + `session-log.mjs` 文件头**，不新建
  `src/lib/dsh/`：没有行为收益，churn 会打乱 `docs/spec-trace.md` 的 proof 路径。
- **gap 卡就是本卡**，外加 decisions 一行 "adapter 是契约，不是 service"，不伪装成
  change；等 DSH 提供 out-of-process 读口时再触发复核。
- **平面标签二选一写成 "H-plane file with a P4 promise"**，67 引用 80，不各写一套。
- **cwd 写成 Operational invariant**（80 的 trust/limits + 66 的启动步骤），不是
  gate；沙箱行为由宿主拥有，插件只声明依赖。
- **digest 范围写成 pack-level**，是否记录组合身份另开
  `2026-10-28-case-composition-identity`，本卡不实现。
- 不引入 `@deepseek-ai/dsh-util-home-paths`：source-mode/standalone 下包不在
  profile 里，会增加运行时依赖；把这个取舍写进 67。

## 验收标准

- 67 有一节列出四个副本、各自对应的 DSH 服务、以及 "为什么拿不到"。
- 80 有 cwd/沙箱条目与 digest 范围条目；`setup.json` 的平面/承诺标签只在一处定义。
- 66 的启动步骤写明 "case 是 session 的 working directory（或其下）"。
- `docs/decisions.md` 有一行钉住 adapter 边界与 gap 的存在。
- 不改 `src/`、`scripts/` 行为；`pnpm verify` 绿。

## Change map
- change_count: 0
- changes: none
- why_this_many: 只改文档与一条决定，没有可观察行为；adapter 已经存在于 D72，本卡只补名字与 gap。
- not_split_because: 四处都是同一张数据地图的注释，拆开只会重复同一句引用。
- landing_order: 67 -> 80 -> 66 -> README -> decisions -> 关闭本卡。

## 落地关联
- change: none (docs and one decision only)
