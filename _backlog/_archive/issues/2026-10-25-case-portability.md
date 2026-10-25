# Issue: case 可迁移 — 数据不指回代码，版本与证据边界可判定

> 立卡: 2026-10-25 | 状态: 已结 | 类型: Task

## 问题与期望结果

一个 case 应该可以离开创建它的仓库/机器/DSH home，仍能被读取、check、继续（在兼容 pack 下）或被明确拒绝。期望：case 内没有绝对路径；`bin/bsim` 可重定位；case 记录 agent pack 版本/摘要；执行证据的边界明确；closed 与 published 可区分。

## 当前情况

- `init` 生成的 `bin/bsim` 写死绝对路径到 pack CLI；case 移动/重装即断。
- `created_with` 只记录不校验；旧 case 可被新 CLI 执行；manual drift 只比文档，提示指向仓库路径。
- `publish`/`trace` 依赖 `DSH_HOME` + session log；换 home 不可验证；case 仍自称完整产品状态。
- `bsim list` 默认 `./runs`，没有数据根配置；独立启动容易把数据建进 pack。
- `advance --to closed` 与 `publish` 都写 `accepted_working_view`；`runs/case-haitai-2` 是 closed + accepted + session_id null，而 publish 日志 FAIL。状态不能证明发布。
- 决策 owner 只有 human/operator，没有跨用户归属。

## 决策

- **多人边界**：只支持跨机器交接 case（各自 DSH home/凭证）；共享 Web/DSH home 是 non-goal，若要做另开 issue。
- **pin**：`state.json` + `RUN_RECORD.md` 增加结构化 `agent_pack {name, version, digest}`；新 case 必写，旧 case 视为 unpinned。只读命令警告，写命令 fail closed。
- **bin**：`bin/bsim` 解析 `BSIM_PACK` → PATH → 仓库相对 fallback；不再写绝对路径。不把 CLI 复制进 case。
- **证据**：session log 是宿主执行证据，仅本机可验；`TRACE.md` 是派生投影，不是 authority；`publish` 缺 log 时明确失败。
- **状态**：新增 `closed_unpublished`；`advance --to closed` 写它，`publish` 才写 `accepted_working_view`。
- **数据根**：`BSIM_CASES` 环境变量优先，`bsim list/index` 接受显式 root；本仓库默认 `./runs` 保持兼容。

## 方案与取舍

- 把 CLI 复制进 case：自包含但复制代码，违反 one publish unit，否决。
- 忽略版本：现状，静默漂移，否决。
- 推荐：结构化 pin + 可重定位 bin + 本地证据边界 + 状态拆分。理由：代码与数据保持分离，case 可交接，版本错配可行动。

## 验收标准

- 移动 case 到新路径/新 home，`bin/bsim status/list/check` 仍工作，case 内无绝对路径。
- 兼容 pack：status/check 通过；不兼容：只读警告，写命令 fail closed 并给出安装指引。
- `closed` 未 publish 与 published 的状态/compass/gate 可区分；不再出现 accepted + publish FAIL。
- trace/publish 在无 session log 时的消息明确，不冒充可验证 provenance。
- `BSIM_CASES` 与显式 root 能定位 case；默认 `./runs` 不变。

## Change map

- change_count: 1
- changes: case-portability
- why_this_many: one coherent “case can move” contract; pin, relocatable entry, status, and evidence boundary are reviewed together because each one alone still leaves the case non-portable.
- not_split_because: a relocatable bin without a version pin still runs the wrong code; a pin without a portable bin still cannot start the case; a status split without the evidence boundary still overclaims publication.
- landing_order: pack identity/pin -> relocatable bin -> closed_unpublished -> trace boundary -> data root.

## 落地关联

- change: `case-portability` (archived 2026-10-25)
