# Issue: restricted run 只关了 web 工具，没关 bash

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

`restricted` 源的语义是"这份内容不许外发"。现行 guard 只拦
`web_fetch`/`web_search`；Lead 仍然有 `dsh-tool-bash`，一条
`curl -d @file https://…` 就能把受限内容送出去。FAQ 24/26 的 secret/egress
纪律、以及 run manual 的 "A restricted source blocks web for the whole run"
都只覆盖工具面，没有覆盖 shell。

期望：受限 run 里 `bash` 只允许 case CLI（`./bin/bsim …`、`bsim …`、
`node bin/bsim.mjs …`、`node …/scripts/bsim/cli.mjs …`），其余一律拒绝；
public run 不受影响。

## 当前情况

- `src/hitl/egress.mjs` 的 `webEgressDecision` 对非 web 工具直接 `return null`。
- 只有 Lead 有 `tool-bash`（analyst/critic/panelist/validator 没有），所以影响面
  是主编会话。
- `simulation-basis` 的 requirement 只写 "deny every web tool"；这是它的字面
  边界，不是安全边界。
- 技能文件不依赖 bash；Lead 的 bash 主要用于 `./bin/bsim`。

## 未决问题

none: 允许列表与拒绝理由已定。

## 下一步

开 change `restricted-shell-fence`：一条 requirement、五个测试、guard 一个函数。

## 方案与取舍

- **允许 case CLI，而不是拒绝全部 bash**：`./bin/bsim` 是产品的主路径，禁掉会
  让受限 run 无法 advance/publish。
- **严格整串匹配 + 拒绝链式字符**：`;`、`&&`、`||`、`|`、反引号、`$(` 都拒绝，
  避免 "`./bin/bsim status; curl …`" 绕过。
- 不做"识别 curl/wget"的黑名单：可绕过，且误伤。
- 不依赖 DSH sandbox 的网络隔离：当前 sandbox 只覆盖文件效果。

## 验收标准

- 受限 run：`bash curl …` 拒绝并说明原因；`bash ./bin/bsim status .` 放行；
  `bash ./bin/bsim status .; curl …` 拒绝。
- public run：`bash curl …` 放行（不改变普通 run 行为）。
- 非 bash 工具不受影响。
- 67/80 写明这条边界；`pnpm test` 绿。

## Change map
- change_count: 1
- changes: restricted-shell-fence
- why_this_many: 一个受限 run 的出网边界；web 工具与 shell 是同一承诺的两条路径。
- not_split_because: 只补 web 会留下 shell 洞；只补 shell 会留下 web 洞。
- landing_order: requirement -> 测试 -> guard -> 67/80 -> 关闭本卡。

## 落地关联
- change: `restricted-shell-fence` (archived 2026-10-28)
