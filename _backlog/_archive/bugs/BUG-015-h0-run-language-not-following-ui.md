---
status: 已修
opened: 2026-11-12
severity: P1
fix: run-language-at-h0
review: agent
reviewed: 2026-11-12
reviewer: agent:deepseek-v4.1-flash
review_note: Precedence flag>settings>default, check-log provenance, route locale preservation, real client mount writes locale:en; live model H0 not run (recorded).
---

# BUG-015: H0 建案丢失界面语言：英文界面仍写 zh 交付

## 症状

`run-start-at-h0` 把建案从客户端表单移到 Lead 的 H0 之后，**界面语言不再进入新 run**。
英文界面走「新会话 → 贴 BP → H0 确认」时，`start` 技能执行的 `bsim init` 没有
`--language`，`initRun` 的默认值是 `zh`，于是：

- `state.json` 的 `language` 是 `zh`；
- `CURRENT.md` 的 `language: zh`；
- 按 D118，`bsim pack` 和 FINAL/brief 的散文会按 `zh` 渲染。

归档卡
[`2026-11-12-run-settings`](../issues/2026-11-12-run-settings.md) 的 B4 明确写
「页内没有语言选择；交付语言跟随界面」，D118 也把交付语言写进了 case。旧创建 API
（`createCase` / `POST /bizsim/cases/new`）仍在：`51-surfaces-cases.js` 的 `NewCaseForm`
把 `localeOf(props)` 作为 `form.language` 交给 `onCreate`，`createCase` 再把它传给
`initRun`。新 H0 路径没有等价的来源，所以这是建案入口切换引入的回归，而不是
「语言功能本来就没有」。

## 根因

- [`start/SKILL.md:32`](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md#L32)
  的 `bsim init` 命令没有 `--language`；第 3 步只读 `pace` / `evidence` / `output`，
  没有语言字段，也没有「界面 locale 从哪里来」的说明。
- [`init.mjs:97`](../../packages/bizsim-pack/src/lib/init.mjs#L97) 和
  [`state.mjs:32`](../../packages/bizsim-pack/src/lib/state.mjs#L32) 默认
  `DEFAULT_LANGUAGE = 'zh'`；`bsim init` 支持 `--language zh|en`
  （[`lifecycle.mjs:25`](../../packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs#L25)），
  但新路径没有调用方。
- 客户端没有把界面 locale 带进 H0：`settings` 文件没有 language，第一条消息的可见
  前缀也没有 locale；Lead 在 H0 前没有可读的界面语言事实。
- 旧路径 [`new-case.mjs:100`](../../packages/bizsim-pack/src/cockpit/new-case.mjs#L100)
  仍把 `deliveryLanguage` 传给 `initRun`，说明底层能力在，断的是新入口的接线。

## 复现

用与 `start` 技能完全相同的命令建两个 run（一个不传 language，一个显式 en）：

```sh
TMP=$(mktemp -d /tmp/bsim-lang-XXXXXX)
mkdir -p "$TMP/project"
cp tests/fixtures/bp/sample.md "$TMP/bp.md"
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace "$TMP/project" \
  --slug no-lang --bp "$TMP/bp.md" --type quick_review
node packages/bizsim-pack/scripts/bsim/cli.mjs init --workspace "$TMP/project" \
  --slug with-en --bp "$TMP/bp.md" --type quick_review --language en
node -e "const fs=require('fs'); for (const d of ['case-no-lang','case-with-en']) \
  console.log(d, JSON.parse(fs.readFileSync('$TMP/project/runs/'+d+'/state.json','utf8')).language)"
```

实测（2026-11-12，HEAD `878826c` + 未提交 `start/SKILL.md` 文案）：

```text
case-no-lang zh
case-with-en en
```

也就是说，英文界面只要按 `start` 技能的命令走，得到的就是 `zh`；只有模型自己额外
补 `--language en` 才会正确，而技能没有要求它这样做。

静态对照：

```sh
grep -n "bsim init" packages/bizsim-pack/presets/lead/skills/start/SKILL.md
grep -n "language" packages/bizsim-pack/src/cockpit/new-case.mjs
```

## 本该红的检查

`tests/cli/case-creation.e2e.mjs` 与 `run-settings` 链路未校验 H0 建案沿用界面 `locale` 写入 `state.language` 及记录 `language_source`。

## 修好判据

- 永久回归: tests/cli/case-creation.e2e.mjs :: init resolves the interface locale, records its provenance, and warns on the default

- **一个确定的来源**：英文界面走 H0 时，`state.language` 必须是 `en`；中文界面必须是
  `zh`。接口可以是 Lead 在 H0 前读到界面 locale（例如首条消息的结构化前缀 / 会话元数据），
  或客户端通过 bounded route 把 locale 交给创建路径；不能依赖模型猜。
- `bsim init` 仍是唯一的建案入口（或由它派生），`--language` 由上述来源传入；
  默认 `zh` 只用于「来源确实没有语言」的老路径。
- 证据：一次 en 界面 live H0 → `state.language: en`、`CURRENT.md` `language: en`；
  一次 zh 界面 → `zh`；老 run 没有 `language` 仍读 `zh`。
- 负例测试：来源缺失时不能静默写 `zh` 而不记录；显式 `--language` 优先于默认。
- `pnpm test`、`pnpm verify:fast` 绿。

## 修复关联

`fix: run-language-at-h0`（已归档，2026-11-13；review: agent）。修复：
`<workspace>/runs/_run-settings.json` 记录客户端观察到的 `locale`；
`bsim init` 按显式 `--language` > 记录的 `locale` > `zh` 解析，并把
`language`/`language_source` 写进 `logs/checks.md`；缺来源时 stderr 警告。
证据：`case-creation` / `cockpit-cases` / `new-case` / `cockpit-client` /
`cockpit-settings-client` 的 keyless 测试（真实组件挂载写入 `locale: en`），
`openspec validate --all --strict` 与 `pnpm openspec:check`；en/zh 真页面
live H0 未跑（交付记录已注明）。来源卡：
[`2026-11-12-exploratory-run-settings`](../issues/2026-11-17-exploratory-tree-move.md)
R1-H8。
