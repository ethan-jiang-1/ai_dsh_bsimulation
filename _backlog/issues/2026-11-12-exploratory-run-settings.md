---
status: 待落地
opened: 2026-11-12
type: Task
---

# Issue: 推演设置的探索性测试：用可证伪假设找 run-settings 的 bug

> 立卡：2026-11-12 ｜ 类型：Task ｜ 毕业：做 ｜ 可关闭：是
>
> **结论/去向**：exploratory testing — 本卡按轮次探索 `run-settings` 波次及其相邻面；
> 发现缺陷另开 `_backlog/bugs/` 卡，本卡不改产品代码、不改契约、不改 vendor。
>
> **授权边界**：静态 / keyless / 真页面可自主；live 模型轮按每轮小预算、隔离 workspace
> 跑（入口与预算写在 Round 头）。不修产品代码；不改 vendor；不把「跑绿」当结论。
>
> **来源**：借鉴另一个项目 `ai_dsh_company` 的
> `ai_dsh_company/_backlog/issues/2026-11-12-deep-surface-continuous-bug-hunt.md` 的
> 「宪章 + 每轮可证伪假设 + 独立 oracle + 证据坐标」做法，缩到一个刚落地、证据最薄的
> 功能波次，而不是全仓长期扫描。

## 问题与期望结果

`run-settings` 波次在 2026-11-12 由三个 change 落地：`run-posture-contract`、
`run-start-at-h0`、`run-settings-surface`。三块都通过了当时的 keyless 门禁，也有一次 zh
界面的 live H0 建案，但**证据不是均匀的**：有的验收条目只做了页面截图，有的只做了
路由 happy path，有的写进了合同却没有消费者。刚修完已知问题不等于这个面已经可信。

具体地说，归档卡的验收表里这些条目没有实跑证据：

- **B3**：改一个值后输入框旁按钮文案跟着变（`设置 · 快`）。
- **B4**：页内没有语言选择，交付语言跟随界面（en 界面 → en 简报）。
- **B5**：H0 之后设置页只读；cockpit 简报仍只读。
- **A4**：自定义输入「两天内要结果」被映射到快/中速并复述。
- **A5**：创建后档位只读；再说「改快」时回答「要换档位请新建案件」，不改 state。
- **C2**：posture 随 `export/import` 保留；老 run 无 posture 仍绿。
- **X1**：`_run-settings.json` 的坏形状、并发、路径边界没有对抗夹具。

**期望结果：** 每轮只打一个面，先写 6–10 条可证伪假设与独立 oracle，再做 keyless /
真页面 / 小预算 live；每格给 `confirmed / refuted / unverified` 判决、证据坐标、
bug 卡或观察。不写「没有 bug」；未跑面逐条保留并标 owner。

## 当前情况

- 三个 change 已归档：
  [run-posture-contract](../../openspec/changes/archive/2026-11-12-run-posture-contract/proposal.md)、
  [run-start-at-h0](../../openspec/changes/archive/2026-11-12-run-start-at-h0/proposal.md)、
  [run-settings-surface](../../openspec/changes/archive/2026-11-12-run-settings-surface/proposal.md)。
- 源卡已归档：
  [_archive/issues/2026-11-12-run-settings.md](../_archive/issues/2026-11-12-run-settings.md)；
  B3/B4/B5/A4/A5/C2 的原文在「验收标准」一节。
- 已知实跑：`pnpm test`（交付记录 1032 pass）、`pnpm verify:fast`（15 gates PASS）、
  `pnpm openspec:check`；`frame` gate 的 negative cases；`CURRENT.md` 的 posture 行；
  设置页 zh / en 两张真页面截图；一次 zh 界面 H0 → 建案 → 绑定
  （`case-east-china-dc`，`session_id` + `workingDirectory`，`cwdMismatch:false`）。
- R20 重估实跑（2026-11-13，HEAD `31a922d`）：`pnpm test:spec` 62 files / 472 pass /
  0 fail（3.2s）；覆盖率账本与面重估见 Round 20。全量 `pnpm test` 未在本轮跑。
- 已知未跑：上述 B3/B4/B5/A4/A5/C2；en 界面的 H0 建案；设置页值的持久化 + H0 消费；
  设置页会话切换；`export/import` 的 posture。
- 相邻未结卡：`2026-11-12-retire-new-case-form` 已经覆盖「旧表单入口」；本卡不重复它的
  范围，只在 X5 里确认它没有被这次探索误伤。其 change 已在探索期间归档：
  [retire-new-case-form](../../openspec/changes/archive/2026-11-13-retire-new-case-form/proposal.md)。
- 开卡基线：HEAD `878826c`（Land the run settings surface and its posture contract），
  当时另有未提交的归档/文档修正（`_backlog` 归档移动、D119 链接、`start` skill 文案）。
  探索期间工作树还出现了 `retire-new-case-form` 的归档改动（非本卡产生）；本卡证据
  取自独立临时目录，不受这些改动影响。R20 时 HEAD `31a922d`，工作树干净；
  `_backlog/issues/` 只剩本卡，`_backlog/bugs/` 无 live bug，`openspec/changes` 无
  active change。

## 探索宪章（轮转面）

| ID | 面 | 为什么低置信 | 首批入口 |
|---|---|---|---|
| X1 | **设置存储 / 路由**（`_run-settings.json`、`GET/POST /bizsim/run-settings`） | **R20 降级**：`run-settings.spec.mjs` 已有 10 条 writer/mapping 断言，route 的 400 / run-bundle / 缺 payload 在 `cockpit-cases.e2e.mjs`；`run-settings.mjs` 仅 2 行未覆盖。剩余风险是「回归时命名断言真的会红吗」，不是未知实现。 | [`run-settings.mjs`](../../packages/bizsim-pack/src/lib/run-settings.mjs)、[`routes.mjs`](../../packages/bizsim-pack/src/cockpit/routes.mjs)、[`run-settings.spec.mjs`](../../tests/lib/cockpit/run-settings.spec.mjs)、[`cockpit-cases.e2e.mjs`](../../tests/lib/cockpit/cockpit-cases.e2e.mjs) |
| X2 | **设置界面 / 入口** | **R20 重开（证据衰减）**：B3 默认/保存已有 hook 断言（`cockpit-settings-client.spec.mjs:267`），但 live 截图早于 `e7acf7d` 的 `.mjs` 拆分；`client/settings.mjs` 是拆分后新增的 374 行 store（19 行未覆盖）。B5 仍是语义问题。 | [`surfaces/settings.mjs`](../../packages/bizsim-pack/src/client/surfaces/settings.mjs)、[`settings.mjs`](../../packages/bizsim-pack/src/client/settings.mjs)、[`registration.mjs`](../../packages/bizsim-pack/src/client/registration.mjs)、[`cockpit-client.spec.mjs`](../../tests/contracts/cockpit-client.spec.mjs) |
| X3 | **H0 创建 / 绑定** | **R20 维持**：`start` skill 自 `3669ffb`（04:20）后未变，Round 10 的 live H0 仍对 skill 有效；`surfaces/brief.mjs` 的 bind 轮询被 refactor 改过，由 hook 套件覆盖。未跑：同会话第二个 run、缺 `DSH_SESSION_ID`。 | [`start/SKILL.md`](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)、[`surfaces/brief.mjs`](../../packages/bizsim-pack/src/client/surfaces/brief.mjs)、[`cases.mjs`](../../packages/bizsim-pack/src/cockpit/cases.mjs)、[`host/workspace.mjs`](../../packages/bizsim-pack/src/host/workspace.mjs) |
| X4 | **设置 → 运行**（pace / evidence / output / language） | **R20 维持（最薄）**：`POSTURE_MAP` 与 `start` 文案已有 spec，A4/A5 的模型复述仍只能 live；assembled surface 只记 skill `description`、不记正文，不能替代 live。 | [`start/SKILL.md`](../../packages/bizsim-pack/presets/lead/skills/start/SKILL.md)、[`init.mjs`](../../packages/bizsim-pack/src/lib/init.mjs)、[`state.mjs`](../../packages/bizsim-pack/src/lib/state.mjs)、[`posture.mjs`](../../packages/bizsim-pack/src/lib/posture.mjs) |
| X5 | **契约 / 生命周期 / 旧入口** | **R20 收口**：`posture.spec.mjs` 已覆盖 duplicate / unknown / out-of-enum；export/import、v10、旧路由 keyless 均 PASS。旧路由真页面不再必要（UI 已退役）。 | [`frame.mjs`](../../packages/bizsim-pack/src/lib/gates/frame.mjs)、[`navigation.mjs`](../../packages/bizsim-pack/src/lib/navigation.mjs)、[`retire-new-case-form` change](../../openspec/changes/archive/2026-11-13-retire-new-case-form/proposal.md) |

**排除：**

- 修产品代码、改 contract / presets / scaffold / vendor；发现缺陷只开卡或记录。
- 重跑已经稳定的全量门禁（`pnpm verify` 的 pack-install 等）；只在需要的面抽样。
- 把单场 live 写成稳定；把未跑折成 PASS；把「页面能打开」当成「值能消费」。

## 方法（每轮固定）

1. **选面 + 先写期望**：从宪章选一个面，先写 6–10 条可证伪假设和独立 oracle；
   oracle 只能是归档验收 / design / D-line / 合同 / 用户可见承诺，不拿实现当 oracle。
2. **静态取证**：读代码、测试、probe、归档 change 的「未跑」、`checks/quality/
   coverage-baseline.json` 的 per-file `maxUncovered`；列出「测试只在固定夹具上
   成立」的判据。账本是选面的输入，不是 oracle。
3. **对抗夹具**：优先 keyless 真文件 / 真路由 / 真构造；每条关键断言做一次最小破坏，
   看现有 spec / 门禁是否真的会红。破坏在 `runtime/tmp/explore/mutant-tree` 的临时
   worktree 里做，不动产品树；跑 `pnpm test:<lane>`，不直接 `node --test`。
4. **真实入口**：按面选择 dev GUI 页面 probe、`pnpm test:<lane>` 的窄套件、或一次小预算
   live H0；live 只在必须回答模型行为时跑，用隔离 workspace / home；一次性模型轮优先
   `dev/headless.sh`，页面证据仍用 dev GUI。
5. **判决 + 证据**：每格给 `confirmed / refuted / unverified`（执行面可另记
   PASS / FAIL）；FAIL 立刻开 `_backlog/bugs/` 卡（severity、复现、oracle 冲突、
   红→绿判据）；P0/P1 卡按 `bug-guard-loop` 写 `## 本该红的检查`，修复写
   `- 永久回归:`；观察标 owner。
6. **回填**：追加 `## Round N`，不覆盖旧结论；同步 `pnpm backlog:status`；记录
   lane + file/test 计数；不改产品代码。

**证据落点：** `runtime/tmp/explore/`（gitignored，可复跑）+ 卡内 Round + 需要的真页面
截图 / 会话 id；命令面记原文，文件面记路径 / 大小 / 哈希 / mtime。证据 ≤ 8 MiB。

## Round 1（X1 设置存储/路由 + X2 入口标签 + X4 语言/自定义映射）

**选面理由：** 这是最便宜、最容易复跑的一轮，且正好覆盖归档验收里证据最薄的几条：
设置存储的坏形状、入口按钮 B3、语言 B4、custom 的消费。X3 的 live H0 和 X5 的
export/import 留到下一轮，不在本轮用模型调用代替 keyless 证据。

**本轮边界：** 只跑 keyless + 静态；不开 live 模型；不改产品代码；不跑全量 `verify`。

**先写假设（结果列在跑后回填）：**

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R1-H1 | 未知 `pace/evidence/output` 会被**拒绝**或以可识别方式报错，而不是静默回落 `auto` | `run-settings-surface` task 1.2「validate and normalize」；route 返回值应能解释写入 | **refuted** — 200 + 回落 `auto`，不报错；按 normalize 语义可接受 |
| R1-H2 | `custom` 档在没有 `pace_text` 时不会被持久化（或被当作 `auto`），因为 H0 无法复述一个空要求 | 归档卡 B2「选自定义才出现输入框」+ A4「自定义输入被映射并复述」+ `start` skill「`custom` uses `pace_text` and must be echoed」 | **confirmed** — [BUG custom](../_archive/bugs/BUG-020-run-settings-custom-not-consumed.md) |
| R1-H3 | settings 文件损坏 / 不可读时，GET 不会把「损坏」伪装成「默认 auto」；至少与「从未设置」可区分 | 归档卡「数据只落两处」+ design「No existing file: defaults auto」只授权缺失，不授权损坏 | **confirmed（观察）** — 损坏/目录都读成默认 auto；design 只授权缺失，未判缺陷 |
| R1-H4 | 路由只接受真正的 workspace（或至少不会在任意目录创建 `runs/_run-settings.json`） | `run-settings-surface` design「bounded host route ... after `assertWorkspace`」；`workspaceOfInput` 的 workspace 语义 | **confirmed（观察）** — 普通目录被当 workspace，创建 `runs/_run-settings.json`；新项目可为空，未判缺陷 |
| R1-H5 | 两次并发 POST 不会留下半文件 / 临时文件，最终文件是其中一次完整写入 | task 1.2「atomic write」；`writeRunSettings` 的 rename 承诺 | **refuted** — 两次 200，最终完整，无 `.tmp` |
| R1-H6 | 带空格 / unicode / symlink 的 workspace 路径可读写，且不会写到链接外 | portability 规则；`assertWorkspace` / `canonicalPath` 先例 | **refuted** — 空格/unicode 读写通过、mode 600；symlink 写进真实目录 |
| R1-H7 | 设置入口按钮会反映当前档位（`设置 · 快`），而不是固定文案 | 归档卡 B3 原文 | **confirmed** — [BUG entry](../_archive/bugs/BUG-021-run-settings-entry-label-static.md) |
| R1-H8 | H0 建案会把界面语言写进 `state.language`（en 界面 → en 交付），而不是永远 `zh` | 归档卡 B4「交付语言跟随界面」；D118；旧 `createCase` 的 `language` 参数 | **confirmed** — [BUG language](../_archive/bugs/BUG-015-h0-run-language-not-following-ui.md) |
| R1-H9 | `evidence` / `output` 的 `custom` 与 `named_human` 在设置选项、posture 枚举、`start` skill 之间有确定的映射，不会出现「UI 可选、合同不可写」 | `run-settings.mjs` 的 `EVIDENCE_VALUES` / `OUTPUT_VALUES`；`posture.mjs` 的 `POSTURE_VALUES`；`start` skill 第 3 步 | **confirmed** — 与 H2 同一张 [BUG custom](../_archive/bugs/BUG-020-run-settings-custom-not-consumed.md) |

**首批入口：**

- 路由：`registerCockpitRoutes` 的 `/bizsim/run-settings`，用真 `Readable` 请求 + 假
  `res`，不启动 HTTP server。
- 存储：`readRunSettings` / `writeRunSettings` / `runSettingsPath`。
- 语言：`initRun`（无 `--language` / `--language en`）+ `deriveCompass` + `start/SKILL.md`。
- 入口标签：`surfaces/settings.mjs` + `registration.mjs` 的静态数据流。
- 证据脚本：`runtime/tmp/explore/round1-settings.mjs`（本轮创建）。

### Round 1 结果（2026-11-12）

**本轮结果：** X1 的存储/路由 + X2 的入口标签 + X4 的语言/自定义映射跑完；**3 张 BUG 卡**；
无产品代码改动。X2 的会话切换、B5 只读、X3 的 live H0、X5 的 export/import 仍未跑。

**实跑：**

- `node runtime/tmp/explore/round1-settings.mjs` → 结果落
  `runtime/tmp/explore/round1-results.json`；覆盖路由默认/坏形状/并发/路径/标签/语言/枚举。
- `node runtime/tmp/explore/repro-custom-posture.mjs` → 证明 `custom` 照抄进 posture 会让
  `frame` gate 红。
- `node packages/bizsim-pack/scripts/bsim/cli.mjs init ...`（不带 / 带 `--language en`）
  → `state.language` 分别为 `zh` / `en`。
- 静态：`start/SKILL.md:32` 的 `bsim init` 无 `--language`；
  `60-registration.js:154` 的 entries label 固定 `t('settings.entry')`；
  `run-settings.mjs:6` 与 `posture.mjs:9` 的枚举表不一致。

**关键输出（原文摘录）：**

```text
R1-H1b: POST invalid -> status=200 pace=auto pace_text="two days" evidence=auto output=auto
R1-H2: custom persisted with empty text — status=200 pace=custom pace_text=""
R1-H3: corrupt file reads as default auto — status=200 pace=auto updatedAt=null
R1-H5: both 200, complete final, no tmp — final=slow tmp=0
R1-H7: entry label is static; no pace/· data flow — entry=label: function () { return t('settings.entry'); }
R1-H8b: start skill omits --language — - `bsim init --workspace <workspace> --slug <slug> --bp <file> --type <resolved> --question "<question>"`
R1-H9a: evidence enums diverge — settings-only=["auto","custom"] posture-only=["named_human"]
R1-H9b: output enums diverge — settings-only=["auto","custom"] posture-only=[]
```

**额外发现（H 表外）：**

- **R1-X5 重复 `## Run posture` 表被忽略**：在合法 v11 frame 后追加第二张表（含
  `family: platform` / `evidence: magic`），`runGate('frame')` 仍绿；`parsePosture`
  只读第一张表。合同没有明文禁止第二张表，但「一个 frame 一个 posture」与
  「gate 能红在形状上」的方向不一致。记录为观察，owner `run-protocol`；是否升 bug
  由下一轮决定。
- **R1-X1 设置文件不进入 case 列表**：`/bizsim/cases` 对带 `_run-settings.json` 的
  workspace 返回 `runs=0`，`_*` 未被误读成 run；符合预期。
- **R1-H3 观察**：settings 文件损坏或本身是目录时，GET 都静默返回默认 auto；
  design 只说「无文件 → 默认」，未说损坏；是否要求数据诚实由 owner 决定。
- **R1-H4 观察**：`assertWorkspace` 允许普通目录（无 `runs/`、无 `.bizsim.json`），
  POST 会创建 `runs/_run-settings.json`。新项目目录可以是空的，所以本轮不判缺陷；
  但「bounded route」的边界写的是 workspace，而实际只校验「不是 run set / 不在 pack
  或 home 内」。

**本轮未跑（留待后续轮或 owner）：**

- X2：B3 改值后的真页面（静态已证没有数据流，仍需一张 after 截图）；B5 H0 后只读；
  会话切换时 `SettingsTab.workspace` 是否跟随（静态只看到 `useState` 初始化，
  需要真页面/槽位生命周期判断）。
- X3：live H0 的 stop 不建案、confirm 建案、`bsim session` 绑定、同会话第二个 run、
  `DSH_SESSION_ID` 缺失、`/bizsim/session/enter` 失败后的重试。
- X4：A4 自定义「两天内要结果」的 H0 复述；A5 创建后说「改快」不改 state；
  evidence/output `custom` 的真模型映射（本轮只证枚举不一致和 gate 负例）。
- X5：`export/import` 是否保留 posture；v10 老 run；旧创建路由/组件与新 H0 共存；
  `retire-new-case-form` 落地后的回归。

## Round 2（X1/X2/X3/X5 修复回归 + 新面）

**选面理由：** Round 1 修完后，最大的未知不再是原实现，而是**修复本身**：新的共享
settings store、locale handoff、workspace guard、binding 路径和 posture parser 都是
刚写的行为；同时 X3 的 live H0 仍未跑。本轮先用 keyless/静态把修复面打穿。

**本轮边界：** 只跑 keyless + 静态；不开 live 模型；本卡不改产品代码；缺陷修复走
单独的 change。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R2-H1 | 第二个 session 不能把已属于别人的 run 抢走 | cockpit spec「A run created by another session SHALL NOT be bound」；D119 | **confirmed** → [BUG binding](../_archive/bugs/BUG-022-session-binding-steals-run.md) |
| R2-H2 | run bundle / 文件系统根不能当 workspace | run-protocol「case only under `<workspace>/runs`」；D89/D90 | **confirmed** → [BUG workspace](../_archive/bugs/BUG-033-workspace-guard-accepts-run-bundle.md) |
| R2-H3 | 设置 POST 缺 `settings` 不能重置已有值 | cockpit「Run settings persist as one workspace file」 | **confirmed** → [BUG reset](../_archive/bugs/BUG-029-settings-post-missing-settings-resets.md) |
| R2-H4 | 设置写入失败不能留下 `.tmp` | 同一 requirement 的「write only that file」 | **confirmed** → [BUG temp](../_archive/bugs/BUG-032-settings-write-failure-leaves-temp.md) |
| R2-H5 | 延迟的 locale POST 不能覆盖后发的用户保存 | cockpit「A settings save preserves the locale」+ D120 | **confirmed** → [BUG race](../_archive/bugs/BUG-026-settings-locale-save-race.md) |
| R2-H6 | locale 写入失败要有有界重试，不能永远回退 zh | 归档卡 B4「交付语言跟随界面」；D120 | **confirmed** → [BUG retry](../_archive/bugs/BUG-027-settings-locale-write-failure-not-retried.md) |
| R2-H7 | 设置读取失败后要能恢复，不能永久不可用 | 归档卡 B2/B3 的可用性 | **confirmed** → [BUG read](../_archive/bugs/BUG-030-settings-read-failure-no-retry.md) |
| R2-H8 | cwd 清空后不能继续写旧 workspace | 设置页的 workspace 单一来源 | **confirmed** → [BUG stale](../_archive/bugs/BUG-031-settings-workspace-stale-after-session-clear.md) |
| R2-H9 | 第二张 Run posture 表必须让 frame gate 红 | run-protocol「exactly one table」 | **confirmed** → [BUG posture](../_archive/bugs/BUG-019-posture-duplicate-table-ignored.md) |
| R2-H10 | 非法 `--question` 必须在 run-set 写入前被拒 | deployment「A rejected init leaves the workspace unchanged」 | **confirmed** → [BUG question](../_archive/bugs/BUG-017-init-question-failure-leaves-run-set.md) |

**实跑：**

- `runtime/tmp/explore/round2-session-link.mjs`、`round2-enter-session.mjs`：修复前
  `stolen:true` / `bound:[run]`；修复后 owner 不变、route 返回 refusal。
- `runtime/tmp/explore/round2-route.mjs`：缺 `settings` 从 200 改 400；失败 rename
  无 `.tmp`；run bundle / `/` 被拒。
- `runtime/tmp/explore/round2-store.mjs`：locale/save 竞态、读失败不重试、cwd 清空
  stale；修复后由 `cockpit-settings-client.spec.mjs` 的 4 个新 hook 测试覆盖。
- `runtime/tmp/explore/round2-posture.mjs`：修复前 `{ok:true}`；修复后
  `Run posture appears more than once`。

**修复落点（10 个 confirmed，10 个已修）：**

| BUG | fix change | 状态 |
|---|---|---|
| binding steal | `session-binding-ownership` | 已应用，protected，待用户 review 后归档 |
| workspace guard | `workspace-guard` | archived |
| settings reset + temp | `settings-file-integrity` | archived（2 张卡同一 closeout） |
| locale race + retry + read retry + stale cwd | `settings-store-lifecycle` | archived（4 张卡同一 closeout） |
| duplicate posture | `posture-single-table` | archived |
| init question residue | `init-question-prestage` | archived |

**验证：** `pnpm test` 1106 pass / 0 fail；`pnpm verify:fast` 15 gates PASS；`pnpm openspec:check` PASS；两个 protected change 已归档（见 Round 19）。
新增的 `cockpit` / `run-protocol` requirement 的 spec-trace 行已补；两个 protected
change 已按用户授权的 closeout 归档。

**新发现但未立卡的观察：**

- settings 文件损坏/是目录仍静默读成默认 auto；本轮未改（上一轮已记录，设计只授权
  「无文件 → 默认」）。
- `settingsEntryLabel` 在「无缓存 + 读失败」时显示裸入口而不是 `未读取`；
  spec 只要求不声称档位，裸入口是合法 fallback，未升级为 BUG。
- 新增的 bounded retry 使用真实 timer；浏览器 live 的恢复时序仍待到 X2 真页面轮。

**未跑（下一轮）：** X3 live H0 的 stop / confirm / bind / 同会话重试；X5
`export/import` posture、v10 老 run、旧创建路由回归；X2 真页面 B3 after 截图、
B5 只读语义、真实会话切换。

## Round 3（X3 相邻：host auto-link 的 settle）

**选面理由：** Round 2 修了绑定 ownership，但 host auto-link 的**重试生命周期**还没打：
一个 session 在第一轮事件时没有 case，是否就被永久标记为 settled？

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R3-H1 | 第一轮无 case 的 session，在 H0 建案后仍能被 host auto-link 链接 | host-boundary「the host half binds a session」；D119 | **confirmed** → [BUG settle](../_archive/bugs/BUG-023-session-link-settles-before-case.md) |

**实跑：** `runtime/tmp/explore/round3-session-link-settle.mjs`：修复前
`session_id:null`（第一轮无 case 即 `settled`，后续建案不再尝试）；修复后
`session_id:"session-later-0001"`。

**修复：** `session-link-retry`（archived）——no-case 分支不再写 `settled`；后续
`session/event` 继续解析。成功链接/owner 拒绝行为不变；host-session-link 测试 +
`pnpm test` 1082 pass / `verify:fast` PASS。

**未跑：** 同 Round 2 的 live H0 / export-import / 真页面；本轮只做了 host 监听器的
keyless 回归。

## Round 4（X1 相邻：locale 不能被一次保存丢掉）

**选面理由：** Round 2 修了 locale 的写入/竞态，但「一次保存能不能把已经记录的
locale 擦掉」还没判。规范写得很硬：`no save may drop it`。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R4-H1 | `locale: null` 或非法 locale 的保存不能覆盖已记录的 `en` | cockpit「Run settings persist as one workspace file」 | **confirmed** → [BUG locale-null](../_archive/bugs/BUG-028-settings-null-locale-drops-recorded.md) |

**实跑：** `writeRunSettings({locale:'en'})` → `writeRunSettings({pace:'fast',
locale:null})` 后读回 `locale:null`；路由同样 200 并丢值。

**修复：** `fix: direct` — 只有合法 `zh`/`en` 输入才覆盖，`null`/空/未知值保留已记录
locale；新增 writer 测试。`pnpm test` 1083 pass / 0 fail；`verify:fast` 15 gates PASS。

**未跑：** 同前，live / 真页面仍留待后续轮。

## Round 5（X2 相邻：locale 重试的版本）

**选面理由：** Round 4 修了「null 不能丢 locale」，但重试 timer 捕获旧 locale；
界面语言在重试等待中切换时，旧 timer 可能写回旧值。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R5-H1 | 旧 locale 的重试不能覆盖新 locale 的写入 | D120「the interface locale the client last observed」 | **confirmed** → [BUG retry-stale](../_archive/bugs/BUG-018-locale-retry-stale-after-switch.md) |

**实跑/修复：** 新增 hook 测试（en 写失败 → 切 zh → zh 也失败 → 放行）；修复前
最后一次成功 POST 为 en，修复后为 zh。`syncSettingsLocale` 记录 `localeWanted`，
切换时清旧 timer/计数，在旧请求落地后若 locale 已变则重新同步新 locale；timer
触发前再检查 `localeWanted`。`fix: direct`；`pnpm test` 1084 pass / 0 fail；
`verify:fast` 15 gates PASS。

**未跑：** live / 真页面仍待后续轮。

## Round 6（X3 相邻：客户端 bind 失败的恢复）

**选面理由：** host 侧的 bind 失败响应已被绑定守卫覆盖，但客户端如何对待一次
非 2xx 的 `/bizsim/session/enter` 还没判。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R6-H1 | bind 非 2xx 后不应永久保留 token，下一次投影轮询应能重试 | cockpit「The client binds the run created by its session」 | **confirmed** → [BUG bind-retry](../_archive/bugs/BUG-011-bind-failure-no-retry.md) |

**实跑/修复：** `Brief` 原来不检查 `response.ok`，非 2xx 仍 reload 且保留 `bindRef`
token；effect 只依赖 `failure.code`，轮询无法重跑。改为检查 `ok`、失败清 token，
并把依赖改为 failure 对象；新增 source contract 测试。`fix: direct`；
`pnpm test` 1085 pass / 0 fail；`verify:fast` 15 gates PASS。

**未跑：** live H0 / export-import / 真页面仍待后续轮。

## Round 7（X3 live H0 首次实跑）

**做法：** 用已有 dev GUI（3132，operator workspace）+ headless Chrome
（`--no-sandbox`）打开真实页面，贴 `tests/fixtures/bp/sample.md`，等 H0 卡出现。

**观察（真实页面）：**
- 页面在 `bizsim-operator-project` 新会话；设置入口显示 `设置 · 自动`，没有案件；
- Lead 加载 `start`，给出 H0 卡：决策问题、成功标准、硬约束、`自动 → 中速（stress_test）`、
  `family=underwriting / evidence=public_research / output=board_memo`；
- 语言明确写「工作区无语言记录，回落简体中文」；
- 选项为 `确认 / 修订 / 停`；H0 卡是 1/2 多问题卡（Round 8 完成提交）；
- `runs/` 在 H0 前仍只有 `case-east-china-dc`、`case-operator-1`，**没有新建 case**。

**证据：** `runtime/tmp/explore/live-h0/{after.json,h0.png,stop2.json,stop2.png}`；
`before/after` case 列表一致。页面是 dev GUI（full-access overlay），不是 release 证据。

**判决：** 没有新 bug；`A1` 的「H0 确认前不建案」得到一次真实页面观察；`停` 的提交
和 goal 生命周期见 Round 8。

**未跑：** H0 确认建案/绑定、export-import、真页面 B3/B5/会话切换。

## Round 8（X3 live：停的提交与 goal 生命周期）

**做法：** 重新打开同一 H0 会话，选 `停` → `下一题` → `提交`，再读 case 列表与 goal 状态。

**观察：**
- `runs/` 仍是 `case-east-china-dc`、`case-operator-1`，没有新 case；模型明确回复
  「没有建案、没有写任何文件、也没有抓取任何资料」；
- 但 goal 仍活跃：03:52–03:53 页面连续出现 3 次「继续执行目标」，模型反复检查
  workspace，最终 goal 变成「受阻的目标」，本次会话 297K tok。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R8-H1 | H0 停后 run goal 不应继续自动续跑 | `start` step 5、D116「publish 完成 / 硬停 blocked」 | **confirmed** → [BUG H0-goal](../_archive/bugs/BUG-016-h0-stop-leaves-goal-active.md) |

**修复：** `start` skill 第 5 步在 stop 时调用 `update_goal complete`（note
`H0 stopped; no case`），D123 修订 D116 的终止口径；skill contract 测试 +
`pnpm test` 1086 pass / `verify:fast` PASS。修复后的 live H0 停没有重跑（记录为未执行）。

**证据：** `runtime/tmp/explore/live-h0/{stop3.json,stop3.png,state.json}`；case
before/after 一致，`state.json` 含「继续执行目标」/「受阻的目标」。

## Round 9（X3 live：H0 确认建案 + bind 顺序）

**做法：** 新会话贴 sample BP，H0 选 `确认` → `提交`，等 case 目录出现后读 state /
frame / session log。

**观察：**
- 新建 `case-nordic-desk-dach`；state 最终 `phase: framed`、`session_id:
  session-a8e7b9fb-...`、`language: zh`、`run_type: stress_test`；frame 有合法
  `## Run posture`（family derived / evidence bp_only / output brief）。
- **但**：`start` 技能第 6 步的 `bsim session` 在 fresh session 上先失败：
  「has no working-directory/change; it is not yet bound」。模型自己读源码后发现
  要用 `working_directory` 工具把 cwd 切到 case，再 `./bin/bsim session .` 才成功。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R9-H1 | H0 建案路径按 `start` 技能即可完成 session 记录 | D119；`start` 第 6 步 | **confirmed** → [BUG bind-order](../_archive/bugs/BUG-014-h0-bind-needs-working-directory.md) |

**修复：** `h0-bind-order`（protected，D124）—— skill 在建案后先用
`working_directory` 工具切到 run，再 `bsim session`；attach proof / client bind 不变。
skill contract 测试 + `pnpm test` 1086 pass / `verify:fast` PASS。修复后的 fresh
live H0 在 Round 10 复跑通过。

**证据：** `runtime/tmp/explore/live-h0-confirm/result.json`；session log
`session-<redacted>`（seq 83/85 失败，113/115 切 cwd，
125 成功）。

## Round 10（X3 live 复跑：bind order 修复验证）

**做法：** 用 Alpine Robotics 的另一份 BP 新建会话，H0 确认建案，检查模型是否按新
skill 先切 working directory 再 bind。

**观察：**
- 新 case `case-alpine-robotics-de`；最终 `phase: framed`、`session_id` 有值、
  `language: zh`、`run_type: stress_test`；
- session log seq 117/119：`working_directory` 工具切到 case；
- seq 129：`./bin/bsim session . --id "$DSH_SESSION_ID"` 第一次成功；
- 模型不再读源码找恢复路径，按 skill 顺序一次完成。

**判决：** `h0-bind-order` 的 live 修复验证 **PASS**；没有新 bug。证据：
`runtime/tmp/explore/live-h0-confirm2/result.json` 与
`runtime/tmp/explore/live-h0-confirm2` 的截图/session log（id 已 redact）。

## Round 11（X2 真页面：B3 after）

**做法：** 复用 dev GUI，headless Chrome 打开新任务页，点 composer 的
`设置 · 自动`，在右栏选「快」，观察入口与 settings 文件。

**观察：**
- 点开后入口是 `设置 · 自动`；
- 选「快」后入口立即变为 **`设置 · 快`**；
- `_run-settings.json` 的 `pace` 变为 `fast`；
- 截图：`runtime/tmp/explore/live-b3/b3.png`；JSON：`live-b3/b3.json`。

**判决：** B3 的「改值后按钮文案跟着变」**live PASS**；没有新 bug。页面在 2.5s
时仍显示「保存中…」（locale 同步可能还在队列），但文件已 fast；B5 / 会话切换
仍未跑。

## Round 12（X5：export/import + v10）

**做法：** v11 case（language en + 合法 posture）export → import，比较 language 与
`## Run posture`；v10 case 去掉 posture 后跑 `frame` gate。

**结果：**
- imported `state.language = en`；
- posture 行 source/imported 完全相同；
- v10 无 posture：`runGate(frame)` **ok**，没有把老 run 当 v11。

**证据：** `runtime/tmp/explore/round12-x5.mjs` 输出。没有新 bug；X5 的
export/import + v10 面 **PASS**。旧创建路由/旧表单回归仍留待后续。

## Round 13（X3 live：修复后的停 + 设置消费）

**做法：** 新会话重新贴 sample BP，等 H0 卡，选 `停` → `提交`；检查 case 列表、
goal 状态和 H0 文案是否消费了 Round 11 写入的 `pace: fast`。

**观察：**
- `runs/` before/after 完全一致，没有新 case；
- 页面 goal 状态 **complete**，没有「继续执行目标」/「受阻的目标」；
- 模型回复「H0 · 已停止；没有建立案件、没有写 state、运行预算已关闭」，5m15s 完成；
- H0 文案写「快节奏、中文交付」——Round 11 的 live 设置被真实消费（settings→H0）。

**判决：** D123 的 live 修复 **PASS**；没有新 bug。证据：
`runtime/tmp/explore/live-h0-stop-afterfix/result.json` + `stop.png`。

## Round 14（宪章覆盖表 / 收口判断）

**本轮不新增代码或 bug**；只读复核 X1–X5 的证据与未跑面。

| 面 | 状态 | 证据 / 未跑 |
|---|---|---|
| X1 设置存储/路由 | **covered** | 缺 payload、temp、locale-null 等 7 个 bug 已修；corrupt file 仍是 observation |
| X2 设置 UI/入口 | **partial** | B3 live PASS；B5 只读语义是设计歧义（页面写 workspace 默认，不写 run），需用户定；会话切换只有 keyless 修复，无真页面切换 |
| X3 H0 创建/绑定 | **covered** | live stop（无 case、goal complete）、live confirm（case framed/session id）、bind-order live PASS；旧 `/cases/new` 路由未回归 |
| X4 设置→运行 | **partial** | locale fallback 与 `pace: fast` H0 消费 live；custom mapping 有测试；A5 post-create「改快」未 live |
| X5 契约/生命周期 | **covered** | duplicate posture、export/import posture/language、v10 gate 均 PASS；旧创建路由回归未跑 |

**结论：** 探索宪章的主要面已有结论；剩余是 **B5 语义（用户决定）**、**真页面会话
切换**、**旧创建路由回归**。没有「没有 bug」的结论；未跑面保留 owner。

## Round 15（X2 收尾：saving 状态）

**观察：** live B3 保存后 `_run-settings.json` 是 fast，入口是 `设置 · 快`，但页面
10s 后仍显示「保存中…」。用真实 bundle 的 hook harness 同时挂载 entry + tab，
点击 fast 后页面显示「已保存」，不出现「保存中」；因此没有把它升级成 BUG，留作
host 时序/队列观察。

**测试：** 新增 `a successful settings save clears the saving status`（entry + tab
同时挂载），`pnpm test` 1087 pass / 0 fail。

## Round 16（X2 会话切换 + X5 旧路由回归）

- 新增 hook 测试 `the settings page follows a session workspace switch`：cwd A → B，
  页面读取 B 的 settings 并显示「慢」；**PASS**。
- 旧 `/bizsim/cases/new` 路由：`node --test tests/lib/cockpit/new-case.e2e.mjs`
  **15 pass**；UI 退役后路由仍可用。
- `pnpm test`：**1088 pass / 0 fail**。
- 全局 `openspec:check` / `verify:fast` 仍因并发 session 的
  `closeout-evidence-gate` Delivery Record 为空而红；本卡的两个 active change
  单独验证 valid，没有改动那些文件。

没有新 bug；X2 会话切换和 X5 旧路由从 unverified 变为 keyless PASS。B5 语义仍
待用户决定。

## Round 17（X2 生命周期：卸载后的 locale 重试）

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R17-H1 | 设置组件卸载（listener 归零）后，locale 失败重试不应再写文件 | 设置页只对当前打开 workspace 生效；Round 5 的 bounded retry | **confirmed** → [BUG unmount-retry](../_archive/bugs/BUG-025-settings-locale-retry-after-unmount.md) |

**修复：** listener 归零时清 locale timer/count/`localeWanted`；timer 和
`syncSettingsLocale` 都检查 `listeners.length`。新增 unmount hook 测试；
`pnpm test` 1094 pass / 0 fail。累计 17 个 bug，15 archived，2 protected。

**全局门禁：** `openspec:check`/`verify:fast` 仍被并发 `closeout-evidence-gate`
的空 Delivery Record 阻塞；本卡 active change 单独 valid。

## Round 18（收口判断）

- 无新 bug；Round 17 的 unmount locale retry 已修复/归档，`pnpm test` **1094
  pass / 0 fail**。
- X2 会话切换、X5 旧路由均已 keyless PASS；X1/X3/X5 covered。
- 全局 `openspec:check` / `verify:fast` 仍被并发 `closeout-evidence-gate` 的空
  Delivery Record 阻塞；本卡两个 active change 单独 `openspec validate` valid。
- 只剩用户决定：B5 语义、两个 protected change review。没有新的高置信未跑面。

## Round 19（bug 收口）

- `session-binding-ownership` 与 `h0-bind-order` 已按 protected 流程归档；两张 P1
  bug 卡同 closeout 关闭。
- closeout review 发现并修复两个新缺陷：Cases 打开已绑定案件被 owner guard 拒绝
  → `session-open-view`（D125，read-only `mode: view`）；UTC 日期导致凌晨建卡/归档
  倒签 → `fix: direct`（`localDate`）。两张卡已归档。
- 最终证据：`pnpm test` **1106 pass / 0 fail**；`pnpm verify:fast` **15 gates
  PASS**；`pnpm openspec:check` PASS；`status-audit` PASS。
- 34 张 bug 卡全部 `已修`，`_backlog/bugs/` 已无 live bug；本卡剩余面只有 B5
  语义与未跑面，不再是 bug 阻塞。

## Round 20（基线重估：29 次提交后，探索面还剩什么）

**触发：** 本卡最后一轮写于 `0ff2e90`（Record the bug closeout on the exploratory
issue）；此后到 HEAD `31a922d` 共 **29 次提交**（从开卡基线 `878826c` 起算 42 次）。
其中 `e7acf7d`/`84564c3`/`18c818a`/`e55c5f6`/`e641e03`/`2be24e8`/`7d239c5`/`31a922d`
改的不是 run-settings 的行为，而是**证据的形状**：client 模块图、测试车道、覆盖率
账本、bug 卡字段、headless 入口。宪章里「为什么低置信」和「首批入口」因此需要
重估。结论是**收窄，不是扩面**：旧的实现 bug 面已被新的命名回归盖住，剩下的风险
集中在「重构后证据是否还成立」和「模型行为仍未 live」两处。

**本轮边界：** 只读代码/测试/账本 + 跑 `pnpm test:spec`；不改产品代码；不跑 live；
不新开面；不覆盖 Round 1–19 的旧结论。

### 取证：这 29 次提交改了什么

| 变化 | 坐标 | 对探索的影响 |
|---|---|---|
| client `parts/*.js` → `*.mjs`；`client.js` 变为生成物 | `e7acf7d`：删 `parts/54-surfaces-settings.js`，新增 `client/settings.mjs`（374 行），`surfaces/settings.mjs` / `surfaces/brief.mjs` 重命名 | X2/X3 的 `.js` 入口失效；Round 11 的 live 截图早于拆分。`client-modules.spec.mjs` 保证 `client.js` 是模块图的新鲜构建，hook 套件 import 真模块而不是 `new Function` 旧 bundle |
| 一条 runner + 四条车道 + 隔离 home + skip-is-red | `84564c3` / `18c818a` / `e55c5f6`：`pnpm test` → `checks/test/run.mjs`；`tests/checks/*.test.mjs` 之外的 `.test.mjs` 全部改后缀；`checks/test/preload.mjs` | 直接 `node --test tests/...` 不再是官方入口；证据命令应记 `pnpm test:<lane>`，直接跑只作窄复现。旧卡里的 `1088/1106 pass` 跨了车道口径，不能和新计数直接比 |
| 新的永久断言 | `tests/lib/cockpit/run-settings.spec.mjs`（10 条：映射、空 custom、locale-null、atomic、legacy、skill 文案）；`tests/lib/gates/posture.spec.mjs`（9 条：缺表、缺列、重复/未知/短行、placeholder、out-of-enum）；`cockpit-cases.e2e.mjs` 的 400 / run-bundle / 缺 payload | X1 的「只有一条 happy-path 路由测试」和 X5 的「duplicate posture 只是观察」前提都不再成立；R1/R2 的多数修复已有命名回归 |
| 按文件记 `maxUncovered` 的覆盖率账本 | `e641e03`：`checks/quality/coverage-baseline.json` | 选面第一次有了可复算输入：`run-settings.mjs` 2、`posture.mjs` 2、`routes.mjs` 46、`client/settings.mjs` 19、`registration.mjs` 19、`surfaces/settings.mjs` 6 |
| 新 P0/P1 bug 卡必须答 `## 本该红的检查`；修复写 `- 永久回归:` | `2be24e8`：`checks/backlog/templates/bug.md` + `checks/gates/openspec.mjs` | 本卡方法第 5 步已改；新 bug 卡不能再只写「复现 + oracle」 |
| 一次性 headless 入口挂 credential store | `31a922d`：`dev/headless.sh` + `docs/guides/63-dev-environment.md` | 小预算 live 可走 headless（隔离 `DSH_HOME`），不必每次开 GUI；页面证据仍用 dev GUI |
| assembled surface 快照 | `7d239c5`：`snapshots/surface/assembled.json` 只记 preset/skill `description`、patch、inject、composition | 能证明「模型能看到哪些 skill」，**不能**证明 `start` 正文、H0 复述或映射；X4 仍要 live |

### 重估：五个面还剩什么

| 面 | 旧判据 | R20 事实 | 处置 |
|---|---|---|---|
| X1 存储/路由 | 只有 happy path，坏形状/并发/路径在夹具外 | 10 条 writer/mapping 断言 + route 的 400/run-bundle/缺 payload；`run-settings.mjs` 仅 2 行未覆盖 | **降级**：不再找新实现 bug；R21 只验这些断言在回归时真的会红 |
| X2 界面/入口 | B3/B5 没有消费者，会话切换未跑 | B3 默认/保存已有 hook 断言（`cockpit-settings-client.spec.mjs:267`），会话切换/清 cwd 也有；但 live 截图早于 refactor，`client/settings.mjs` 是新代码 | **重开（证据衰减）**：B5 仍待用户；refactor 后补一次真页面（R22）；R21 把 store 的生命周期断言纳入回归 |
| X3 H0 创建/绑定 | stop/重试/多 run/缺 env/绑定失败都不在夹具上 | `start` skill 自 `3669ffb`（04:20）后未变，Round 10 的 live 仍对 skill 有效；host 侧 ownership/settle 有命名回归；`surfaces/brief.mjs` 轮询被 refactor 改过，由 hook 覆盖 | **维持**：不重跑 live H0；补「同会话第二个 run」「缺 `DSH_SESSION_ID`」的 keyless 断言 |
| X4 设置→运行 | 设置由模型读，A4/A5 未 live | `POSTURE_MAP` 与 `start` 文案有 spec；assembled surface 不记正文；A5「改快」、custom 复述、en H0 仍无 live | **维持（最薄）**：一次 headless 小预算 live（R23）；跑不了就标 owner 关闭 |
| X5 契约/生命周期 | duplicate posture、export/import、v10、旧路由 | `posture.spec.mjs` 9 条覆盖 duplicate/unknown/out-of-enum；export/import、v10、旧路由 keyless 均 PASS；旧路由 UI 已退役 | **收口**：旧路由真页面不再必要；X5 不再排轮 |

### R20 实跑

- `pnpm test:spec` → **62 files / 472 pass / 0 fail / 3.2s**（2026-11-13，HEAD
  `31a922d`）。这是 spec 车道，不等于全量 `pnpm test`；全量未跑。
- 静态：`grep -c '^test('` = `run-settings.spec.mjs` 10、`posture.spec.mjs` 9、
  `cockpit-settings-client.spec.mjs` 15；覆盖率账本取上面的值。
- 工作树：干净；`_backlog/issues/` 只剩本卡；`_backlog/bugs/` 只有 README；
  `openspec/changes` 无 active change。

### R20 未跑（明确留待）

- 变异回归（R21）：没有逐个撤回修复验证「命名断言会红」。
- 真页面（R22）：refactor 后的 B3 after、B5、会话切换未重新截图。
- live（R23）：A5、custom 复述、en H0 未跑；`dev/headless.sh` 未在本卡实跑过。
- 全量 `pnpm test` / `pnpm verify`：本轮只跑 spec 车道，不声称全量绿。

### 对宪章/方法做的修改

- 宪章表的 X1–X5「为什么低置信」改为 R20 事实；X2/X3 的 `.js` 标签改为 `.mjs`
  并补 `client/settings.mjs`。旧轮结论保留，不改写。
- 方法第 2 步加入覆盖率账本；第 3 步把「最小破坏」固定到
  `runtime/tmp/explore/mutant-tree` 临时 worktree，并规定走 `pnpm test:<lane>`；
  第 4 步把一次性 live 的首选入口改为 `dev/headless.sh`；第 5 步加入
  `## 本该红的检查` / `- 永久回归:`；第 6 步要求记录 lane + file/test 计数。
- 未新增 X6：`surfaces/cases.mjs`（347 行未覆盖）、`store.mjs`（211）、
  `surfaces/brief.mjs`（146）是真实缺口，但属于 Cases/投影面，按 S3 不塞进本卡。

### 调整后的剩余轮次（最多 3 轮）

1. **R21（keyless，先跑）· 回归守护**：在临时 worktree 里逐个撤回 R1 的 3 个 + R2
   的 10 个修复（custom、entry label、language；binding steal、workspace guard、
   settings reset/temp、locale race/retry/read/stale、duplicate posture、init
   question），跑命名断言：
   `host-workspace.spec.mjs:61`、`cockpit-cases.e2e.mjs:371/385`、
   `run-settings.spec.mjs:121`、`cockpit-settings-client.spec.mjs:267-503`、
   `posture.spec.mjs:76`、`case-creation.e2e.mjs:48`；unmount（R17）与 bind-order
   （R9）另跑各自的 hook/skill 断言。不红就开 P2 bug 卡，
   `## 本该红的检查` 写那条断言；全红则 R21 无新 bug。
2. **R22（真页面，B5 决定后）· 重构后入口**：`设置 · 自动` → 改「快」→
   `设置 · 快`；会话切换；B5 的只读语义按用户口径验。旧 `/cases/new` 只在仍被
   广告时回归，否则不排。
3. **R23（live，可选）· 模型消费**：`dev/headless.sh` 一次小预算，验 A5「改快」不改
   state、custom「两天内要结果」被复述、en H0 交付语言；每项一轮，失败即停、开卡；
   跑不了就逐项标 owner。
4. **停**：R21 无「不咬」的断言且 B5 有答案后，按 `已结 --review` 收口；不再新增
   产品面。

## Round 21（回归守护：15 个变异，1 条测试空转）

**做法：** 在 `runtime/tmp/explore/mutant-tree`（`git worktree` at HEAD `31a922d`，
`node_modules` 与 `vendor/dsh` 软链）里逐个撤回修复，跑命名断言
（`node --test --test-name-pattern`；脚本 `round21-guards.mjs` + `round21-refine.mjs`）。
每次只改一层，跑完恢复；产品树未动。

**覆盖：** 15 个变异 = R1 的 3 个 + R2 的 10 个 + R4 locale-null + R17 unmount。
R9 bind-order 没有纳入本轮。

**结果：**

| 变异 | 修复 | 首轮 | 修正后 |
|---|---|---|---|
| M1 custom 空值 | R1 | red | — |
| M2 入口标签 | R1 | red | — |
| M3 交付语言 | R1 | red | — |
| M4 binding 抢占 | R2 | red | — |
| M5 run bundle 当 workspace | R2 | GREEN（打错层） | red（改打 `state.json` 层） |
| M6 缺 settings 的 POST | R2 | red | — |
| M7 写入失败留 `.tmp` | R2 | red | — |
| M8 null locale 覆盖 | R4 | red | — |
| M9 读失败重试 | R2 | red | — |
| M10 locale 写失败重试 | R2 | GREEN | 冗余路径，行为仍覆盖 |
| M11 卸载后不重试 | R17 | GREEN | **仍 GREEN → 真缺口** |
| M12 cwd 清空 | R2 | red | — |
| M13 用户保存竞态 | R2 | red | — |
| M14 重复 posture 表 | R2 | red | — |
| M15 非法 question | R2 | GREEN（双层校验） | red（撤掉 CLI + initRun 两层） |

**判决：** 15 个变异里 **13 个在正确的层变红**；M10 是冗余重试路径，行为仍被
effect 覆盖，未升级为卡；M11 的命名测试是**空转**——卸载前 effect 已完成了第二次
POST（`MOUNTED_POSTS 2`），把 cleanup 撤掉后仍 1 pass，说明永久回归没有咬住 Round 17
的修复。已开 [BUG unmount-test](../_archive/bugs/BUG-050-unmount-locale-retry-test-not-biting.md)
（P2，`修就绪`，test-only）。

**证据：**

- `runtime/tmp/explore/round21-guards.mjs` → `round21-results.json`（15 行）；
- `runtime/tmp/explore/round21-refine.mjs` → `round21-refine.json`（M5b/M11b/M15b）；
- 单层 M11d：只撤 cleanup，测试仍 green；加 `console.error('MOUNTED_POSTS', ...)`
  可见 `dispose()` 前已有 2 次 POST。
- `mutant-tree` 保留，可复跑；`node --test` 是窄复现，不是全量车道。

**未跑：** R9 bind-order 的 skill/host 断言未变异；R22 真页面、R23 live 仍未跑。

## Round 22（客户端：真 bundle + 真路由，3 张卡）

**选面理由：** client 覆盖率仍然最薄（`surfaces/cases.mjs` 8%、`store.mjs` 17%、
`surfaces/brief.mjs` 55%），而 `.mjs` 拆分后真实 locale/链接/打开路径都跨
client→host 两层。本轮用真 `loadBundle` + `hooksRuntime` + 真实 handler，不跑 live。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R22-H1 | Cases 打开会把 `runPath` 与 `view` 传到 `/bizsim/session/enter` | cockpit spec「session-open-view」；D125；Cases 的 `openSelected` 三参调用 | **confirmed** → [BUG cases-open](../_archive/bugs/BUG-038-cases-open-drops-run-path.md) |
| R22-H2 | 客户端从 DSH locale 快照读到的 id 等于真实 active locale | `LocaleSnapshot {active,...}`（vendor）；cockpit spec:517-521 | **confirmed** → [BUG locale](../_archive/bugs/BUG-043-locale-snapshot-id-shape.md) |
| R22-H3 | loaded Brief / Decision / Process 的 FINAL 链接都通过 session 指向 bound run | cockpit spec:54/289；双 run workspace | **confirmed** → [BUG final-link](../_archive/bugs/BUG-042-final-link-drops-session.md)（三处都丢 session） |
| R22-H4 | 同一 workspace 的多个 CaseCard 有唯一 key 且 busy 不串 | React list key 契约；cockpit spec:205-210 | **confirmed（P3 观察，未开卡）** — 两卡 key 都是 `w1`；点一个两条都 busy/“Opening…”；owner `client` |
| R22-H5 | Cases 的 `current` 标记能命中当前 run | 代码语义 | **confirmed（P3 观察，未开卡）** — 比较 `row.path`（run）与 session workspace cwd，Current 标签/排序不触发；owner `client` |
| R22-H6 | 设置读在途时保存会把 `loading` 卡住 | 设置页可用性 | **refuted** — `settings` 已非空，页面不走 skeleton；不 material |
| R22-H7 | 最后一个 subscriber 离开后不再轮询 | store 生命周期 | **confirmed（P3 观察，未开卡）** — unsubscribe 后 4.3s 内 3 次 fetch，timer 仍 armed；owner `store` |
| R22-H8 | Process 页即使 `not_ready` 也展示已取到的 phase/gates | cockpit spec:289/320 | **confirmed（P3 观察，未开卡）** — `detail=process` 已 fetch，但页面先返回 not_ready box，phase `intake`/`check:intake` 不显示；owner `client/process` |
| R22-H9 | run-set 拒绝面板能同时命名 run set 与父目录 | cockpit spec:370-377/384-388 | **confirmed（P3 观察，未开卡）** — store 只保留 `{code,status}`，丢 `failure.workspace`，面板不命名任何目录；owner `client/store` |

**实跑：** `runtime/tmp/explore/round22-open-case.mjs`：
`case cards: 2 / sessionsCreated [{workspaceId:'w1'}] / enter calls: 0`；
`runtime/tmp/explore/audit-client/repro-locale.mjs`：en 快照 → POST `locale:"zh"`、
时间“前天”；`repro-final-link.mjs`：Brief/Process/**Decision** href 都用 workspace →
真实 handler 404，只有显式传 sessionId 才 200；`repro-cases-keys.mjs`：keys
`[w1,w1]`、busy `[case-a=true, case-b=true]`；`repro-poll-leak.mjs`：unsubscribe
后 3 次 fetch、timer armed；`repro-process-not-ready.mjs`：已 fetch detail 但
`intake`/`check:intake` 不可见；`repro-run-set-workspace.mjs`：失败对象只有
`{code,status}`，父目录/run-set 路径都不在可见文本里。

**未跑：** 真页面（R22 的浏览器形态）；H22-H4/H5/H7/H8/H9 只做了 hook/路由级复现。

## Round 23（host/CLI 拒绝边界：4 张卡 + 1 观察）

**选面理由：** 2026-11-13 的 init/adopt/setup 修复都只覆盖了 happy path；拒绝路径的
“不写、不留、不越界”是共享边界，最容易被新入口绕过。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R23-H1 | 拒绝的 `/cases/new` 不改 workspace | deployment「rejected init leaves unchanged」；route 注释 | **confirmed** → [BUG create-case residue](../_archive/bugs/BUG-041-create-case-refusal-residue.md)（非法 question 留 `runs/`；重复 slug 留 `.claim`） |
| R23-H2 | `bsim adopt` 拒绝 pack 内的 workspace | deployment「Case data stays outside the pack」 | **confirmed** → [BUG adopt-pack](../_archive/bugs/BUG-034-adopt-accepts-pack-root.md) |
| R23-H3 | 失败的 adopt 不在空 workspace 留 run set | adopt 注释「must not add `.gitignore`」 | **confirmed** → [BUG adopt-residue](../_archive/bugs/BUG-035-adopt-failure-leaves-run-set.md) |
| R23-H4 | `setup --create` 在受保护根校验之后才建目录 | deployment setup 边界 | **confirmed** → [BUG setup-create](../_archive/bugs/BUG-048-setup-create-before-guard.md) |
| R23-H5 | `bsim init` 的 BP 不可读也在建 run set 前失败 | deployment「rejected init leaves unchanged」 | **confirmed（观察，未开卡）** — `chmod 000 bp` 后留 `runs/.bizsim.json`/`.gitignore`；owner `deployment` |

**实跑：** `/cases/new` 非法 question：400 + `['runs']` + `['.gitignore']`；重复 slug：
`.new-dup.claim` 残留且 pid 存活；adopt 到 pack 副本：exit 0 + `<pack>/runs/case-src`；
adopt 源含 `.bsim.lock`：exit 2 + `dst/runs/.gitignore`；setup `--create` 到 home 内：
exit 2 + `home/project` 存在。

**未跑：** Windows 路径（`normalizePath` 只剥 `/`）仍是 portability 观察，未开卡。

## Round 24（run 生命周期 / gates：7 张卡 + 2 观察）

**选面理由：** 最近一系列 change 改了 candidate set、H2 phase、publish、posture 与
PEV lane；这些 gate 的负例最容易只测“错误 phase”，漏掉“正确 phase 的错误路径”。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R24-H1 | 2–3 成员候选集能 advance 到 validated 并记录 H2 | run-protocol:258/275/331 | **confirmed** → [BUG candidate-set](../_archive/bugs/BUG-037-candidate-set-never-validates.md)（P1） |
| R24-H2 | 候选路线 H2 只在 validated 被接受 | run-protocol:331/369-371 | **confirmed** → [BUG H2-before](../_archive/bugs/BUG-036-candidate-h2-before-validation.md) |
| R24-H3 | 已 publish 的 run 不会被再次 advance 降级 | run-protocol:661-687；D14 | **confirmed** → [BUG published-demote](../_archive/bugs/BUG-046-published-run-demoted-by-advance.md) |
| R24-H4 | 一个 frame 恰好一张 posture 表 | run-protocol:1325-1330/1354-1358 | **confirmed** → [BUG posture-table](../_archive/bugs/BUG-045-posture-duplicate-table-accepted.md)（同 heading 第二张表被忽略） |
| R24-H5 | `/bizsim/cases` 对坏 bundle 降级而不是抛 | cockpit「no 500」；cases home | **confirmed** → [BUG cases-throw](../_archive/bugs/BUG-040-cases-route-throws-on-bad-ledger.md) |
| R24-H6 | doctor `--json`/run-set 报真实检查对象 | doctor 输出契约 | **confirmed（观察，未开卡）** — `--json --port 59999` 仍报 3132；`runs` 是文件时 run-set 假 PASS |
| R24-H7 | custom 文本要么完整保存、要么显式拒绝，不静默截断 | cockpit:483-499/524-540 | **confirmed** → [BUG settings-truncate](../_archive/bugs/BUG-047-settings-custom-text-truncated.md) |
| R24-H8 | 候选 PEV-C lane 出现在 projection/process | cockpit:265/306-313；run-protocol:256-260 | **confirmed** → [BUG pevc-invisible](../_archive/bugs/BUG-044-pevc-lane-invisible.md) |

**实跑：** `repro-set-validated.mjs`：PEV 绿但 `advance validated` exit 2
`plan gate needs an active candidate`；`repro-h2-before-validation.mjs`：
reviewed + candidates → H2 exit 0 + `DEC-005` reviewed 行；`repro-published-readvance.mjs`：
publish 后 `accepted_working_view` → advance closed exit 0 → `closed_unpublished`；
`01-posture-duplicate-table.mjs`：`frameOk:true`；`02-cases-throw.mjs`：
bad ledger → handler rejected（EISDIR/EACCES/ENOTDIR）；`04-settings-truncation.mjs`：
768→500 且 tail 丢失；`06-pevc-invisible.mjs`：candidate lane 存在但
`reliability.validation=missing`、`process.pev.iteration=null`。

**未跑：** `/bizsim/final` 的 EISDIR 同属 read-route throw，未单独开卡；doctor 两条
未开卡（P3 观察）。

### Round 22–24 汇总

- **15 张 bug 卡**，全部 `修就绪`、`fix: none`，未改产品代码：
  P1（3）：locale、cases-open、candidate-set；
  P2（12）：final-link、create-case residue、adopt-pack、adopt-residue、setup-create、
  H2-before、published-demote、posture-table、unmount-test（R21）、
  cases-throw、settings-truncate、pevc-invisible。
- 另有 7 条确认观察未开卡：init BP EACCES、doctor port/run-set、Cases key/busy、
  Cases current、store poll leak、Process not_ready、run-set parent 丢失；owner
  `deployment`/`client`/`store`。
- 全量 `pnpm test` 未在本轮跑；`openspec:check` PASS；15 张卡均过 guard。

## Round 25（gates：trace / panel + 1 refuted）

**选面理由：** 上一轮打了 candidate/publish/posture 的路径；本轮换到 trace 与 panel
这两个“门禁只看文件存在/phase”的薄弱处。工作树里有并发修复，本轮刻意只读
`src/lib/gates/**`（未修改）与对应 spec，避免和修复中的文件混在一起。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R25-H1 | blocked/superseded run 的 goal 必须 complete/blocked | run-gates:354-380 | **confirmed** → [BUG trace-blocked](../_archive/bugs/BUG-067-trace-blocked-goal-unchecked.md)（active goal 的 blocked run 仍 ok:true） |
| R25-H2 | panel/PANEL.md 必须报告 consensus/dissent/conditions/unanswered | expert-panel:68-72 | **confirmed** → [BUG panel-empty](../_archive/bugs/BUG-058-panel-empty-not-checked.md)（空文件仍 ok:true） |
| R25-H3 | FINAL 的 Open gaps 空白（含空格）必须失败 | decision-brief:70-73 | **refuted** — `sectionBody` trim 后为 `''`，gate 已失败 |
| R25-H4 | 每个 gate 的必需 section 用真实 section 判定，不用 substring | 各 gate 的 section 契约 | **unverified（观察）** — `basis`/`assessment` 的 `has('## ...')` 可被正文/代码块命中；未开卡 |

**实跑：** `runtime/tmp/explore/round25-trace-blocked.mjs`：blocked/simulated +
active goal + analyst/critic child → `{ok:true, errors:[]}`；panel 内联脚本：合法
RUBRIC/brief/3 verdict + 空 PANEL.md → `{ok:true, errors:[]}`；FINAL whitespace
Open gaps → 失败（refuted）。

## Round 26（CLI/读边界：6 张卡）

**选面理由：** trace/panel 是 gate；本轮看“gate 之外的写/读/诊断路径”：
doctor、list/index、restore、adopt/migrate 复制、publish receipt。仍避开工作树
中正在修改的 `cockpit/*`、`lifecycle`、`setup`、`adopt` 等文件；新卡都落在本轮
只读的 clean surfaces。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R26-H1 | doctor 的 run-set 必须区分目录/文件 | doctor 输出契约 | **confirmed** → [BUG doctor run-set](../_archive/bugs/BUG-055-doctor-run-set-false-pass.md)（runs 是文件仍 PASS） |
| R26-H2 | list/index 对 runs 文件给 actionable error，不抛 ENOTDIR | `bsim list` read-only 枚举 | **confirmed** → [BUG list/index](../_archive/bugs/BUG-057-list-index-broken-run-set-raw-error.md) |
| R26-H3 | doctor --json 的 port 等于实际检查的 port | --json 报告实际检查对象 | **confirmed** → [BUG doctor port](../_archive/bugs/BUG-054-doctor-json-port-mismatch.md)（`--port 59999` 仍报 3132） |
| R26-H4 | restore --to 不能写进 pack/home | deployment:158-162；assertCaseRoot 先例 | **confirmed** → [BUG restore](../_archive/bugs/BUG-063-restore-target-inside-home.md) |
| R26-H5 | adopt/migrate 不把源 symlink 带进目标 case | case-export 的 symlink refusal；run bundle 自包含 | **confirmed** → [BUG symlink copy](../_archive/bugs/BUG-052-case-copy-preserves-symlinks.md) |
| R26-H6 | publish 的 receipt seq 必须对应 FINAL 的 presented 事件 | publish/present 契约（FINAL 语义） | **confirmed** → [BUG publish receipt](../_archive/bugs/BUG-061-publish-receipt-wrong-file.md) |

**实跑：** doctor runs-file → `PASS run-set`；`bsim list/index` → status 2 +
`ENOTDIR ... scandir .../runs`；doctor `--json --port 59999` → `port:3132` /
`checks.port: "59999 is free"`；restore 到 home → exit 0 + `state.json`；adopt 源
symlink → exit 0 + 目标 symlink；publish 用 DRAFT 的 seq 7 + FINAL receipt →
`accepted_working_view`。

**未跑：** `bsim migrate-case` 的 symlink 端到端命令（与 adopt 同一 `copyTree`
模式，已静态确认）；Windows 路径。

### Round 25–26 汇总

- 新增 **8 张 bug 卡**，全部 `修就绪`、`fix: none`：
  trace-blocked、panel-empty、doctor-run-set、list-index、doctor-port、
  restore-target、symlink-copy、publish-receipt。
- 加上上一轮 15 张，共 **23 张 live bug 卡**（3 P1 / 20 P2）；本轮没有修改任何
  产品代码、测试或契约。
- 23 张卡过 guard；当前 `openspec:check` 被并发 active change
  `2026-11-14-candidate-set-validated` 的 Delivery Record 阻塞（不是本卡产物），未改它；
  全量 `pnpm test` 未跑（工作树有并发修复，本轮以 clean-surface 的 keyless/CLI 复现为准）。
- 并发修复说明：本轮发现都来自工作树未修改的 `src/lib/gates/**`、
  `commands/doctor.mjs`、`commands/runs.mjs`、`lib/case-archive.mjs`、
  `lib/case-adopt.mjs`、`lib/publish.mjs`；`cockpit/*` 等正在被修复的文件未用于
  新结论。

## Round 27（修复波之后：未修观察 + 修复自带边界，8 张卡）

**触发：** 上一轮 23 张卡已在 `f7b5810` 修复并归档；HEAD `6fc2e61` 是修复后的代码。
本轮专门打「修复没覆盖的旧观察」和「修复本身的新边界」，不重复已归档 bug。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R27-H1 | 最后一个 projection subscriber 离开后不再 poll | store 的 subscription/pause 契约 | **confirmed** → [BUG store-poll](../_archive/bugs/BUG-066-store-poll-after-unsubscribe.md) |
| R27-H2 | 同一 workspace 多 run 的 CaseCard key/busy/current 正确 | cockpit:205-210；React key | **confirmed** → [BUG cases-key](../_archive/bugs/BUG-053-cases-key-busy-current.md) |
| R27-H3 | Process 在 not_ready 时仍展示已取到的 phase/gates | cockpit:289/320 | **confirmed** → [BUG process-not-ready](../_archive/bugs/BUG-060-process-not-ready-hides-detail.md) |
| R27-H4 | run-set 拒绝面板同时命名 parent 与 run-set | cockpit:370-377/384-388 | **confirmed** → [BUG run-set-parent](../_archive/bugs/BUG-064-run-set-refusal-loses-parent.md) |
| R27-H5 | `bsim init` 的 BP 不可读也不留 run set | deployment:603-614 | **confirmed** → [BUG init-bp](../_archive/bugs/BUG-056-init-bp-unreadable-leaves-run-set.md) |
| R27-H6 | `bsim setup` 在 pack 预检失败前不创建 profile | D94；setup preflight 注释 | **confirmed** → [BUG setup-profile](../_archive/bugs/BUG-065-setup-creates-profile-before-preflight.md) |
| R27-H7 | panel gate 接受语义完整但不带四个标签的 PANEL | expert-panel:68-72（语义，无标签） | **confirmed** → [BUG panel-labels](../_archive/bugs/BUG-059-panel-report-requires-labels.md)（gate 与 skill/模板契约不一致） |
| R27-H8 | restore 的 sidecar basename 不能逃出 `runs/` | run bundle 位于 `<workspace>/runs` | **confirmed** → [BUG restore-sidecar](../_archive/bugs/BUG-062-restore-sidecar-basename-escapes-runs.md) |

**实跑：**

- `repro-poll-leak.mjs`：unsubscribe 后 4.3s 内 3 次 fetch，timer armed，listener 0。
- `repro-cases-keys.mjs`：keys `[w1,w1]`；点 case-a，case-a/case-b 都 busy。
- `repro-process-not-ready.mjs`：detail 已 fetch，页面仍只显示 not_ready box。
- `repro-run-set-workspace.mjs`：failure 只有 `{code,status}`，parent/run-set 不渲染。
- `init` + `chmod 000 bp`：exit 2，`runs/.bizsim.json` + `.gitignore` 存在。
- `setup` 空 home + 无 pack：exit 2，`profiles/bizsim` 已创建。
- panel 合法 verdict + 无标签 PANEL：四个 `does not report ...`。
- restore sidecar `original_basename: "../escaped"`：exit 0，run 到 `<ws>/escaped`。

**未跑：** 真页面（Cases/Process 的浏览器形态）；`setup` 的完整成功路径（本轮只打
失败预检）；Windows 路径。

### Round 27 汇总

- 新增 **8 张 P2 bug 卡**，全部 `修就绪`、`fix: none`；本轮未改产品代码/测试/契约。
- 累计探索产出 **31 张 bug 卡**：23 张已在 `f7b5810` 归档修复，8 张是本轮新 live。
- 当前工作树干净；`pnpm openspec:check` 待本轮卡面校验；全量 `pnpm test` 未跑。

## Round 28（修复波后新边界：gate 形状 / 写入原子性 / case target，7 张卡）

**触发：** 上一轮 8 张卡已由后续 fix wave 修复并归档（`03a7096`/`ee9434b`/`e116585`）；
本轮避开已修面，转打 gate 的 section 解析、brief 写入、basis digest、case target 和
publish 的 FINAL identity。旧 client 复现（poll/cases/process/run-set/locale/open-case）
均已通过，未重复开卡。

| ID | 假设 | 独立 oracle | 结果 |
|---|---|---|---|
| R28-H1 | gate 的 section 检查不会被代码块/prose 标题骗过 | structure 的 CURRENT 派生；assessment 的 Core conclusion；basis 模板的 Readiness Summary | **confirmed** → [BUG-068](../_archive/bugs/BUG-068-gate-heading-substring.md)（structure/assessment/basis 三个 gate） |
| R28-H2 | final gate 只从 FINAL 顶部 header 读 outcome_kind | decision-brief:75-91；FINAL 模板 | **confirmed** → [BUG-069](../_archive/bugs/BUG-069-final-outcome-header-anywhere.md)（移进 Open gaps 仍 PASS） |
| R28-H3 | `brief --write` 多文件失败要么全成功、要么全不变 | `writeBrief` 注释；brief gate 三文件 digest 一致 | **confirmed** → [BUG-070](../_archive/bugs/BUG-070-brief-write-partial.md)（FINAL 只读时 ASSESSMENT 已改） |
| R28-H4 | `brief --write` 不跟随 case 内 symlink 写到 bundle 外 | run bundle 自包含；case-export 的 symlink refusal | **confirmed** → [BUG-071](../_archive/bugs/BUG-071-brief-write-symlink.md) |
| R28-H5 | v2 basis digest 按 header 名规范化 readiness，大小写无关 | simulation-basis:116-128；sources gate 的大小写不敏感 | **confirmed** → [BUG-072](../_archive/bugs/BUG-072-digest-readiness-header-case.md)（只有小写 header 稳定） |
| R28-H6 | import/migrate/restore 不接受 run-set 根作为 case target | deployment:158-162；`<workspace>/runs/<case>` 布局 | **confirmed** → [BUG-073](../_archive/bugs/BUG-073-case-writer-accepts-run-set-root.md)（import 到空 `runs/` 破坏 workspace） |
| R28-H7 | publish 的 presented FINAL 必须属于当前 case，不是同名后缀 | publish/present；deliverables/presented 的 FINAL 语义 | **confirmed** → [BUG-074](../_archive/bugs/BUG-074-publish-presented-final-suffix.md)（另一个 workspace 同名 case 的 FINAL 事件也接受） |

**实跑：**

- structure：真实 `- phase: intake` + code-block `- phase: framed` → `ok:true`。
- assessment/basis：`## Core conclusion`/`## Readiness Summary` 只在 fenced block → `ok:true`。
- final：删顶部 `- outcome_kind`，在 `## Open gaps` 写 `- outcome_kind: adopted` → `ok:true`。
- brief partial：FINAL `chmod 444`，`brief --write` exit 2，ASSESSMENT changed `true`。
- brief symlink：ASSESSMENT symlink 到外部，`writeBrief` `ok:true`，外部 changed `true`。
- digest：`Readiness`/`READINESS` 表头下 readiness flip 改变 digest；`readiness` 不变。
- import：`<dst>/runs` 为空时 import exit 0，`<dst>/runs/state.json` 存在；`bsim list` 拒绝该 workspace。
- publish：FINAL receipt seq 7 + 另一 workspace 同名 FINAL 的 presented 事件 → `accepted_working_view`。

**未跑/未开卡：** `checkFinal` 空 section、`TBD` 全文等弱形状；已修 client 行为只做回归验证，
未重复开卡；全量 `pnpm test` 未跑（工作树有并发归档动作）。

### Round 28 汇总

- 新增 **7 张 P2 bug 卡**（BUG-068..074），全部 `修就绪`、`fix: none`；未改产品代码。
- 累计探索产出 **38 张卡**（31 张已归档/修，7 张本轮 live）；编号到 BUG-074。
- 当前工作树有并发 fixer 的归档移动（不是本卡产物）；本轮只用 clean/当前 HEAD 复现，
  不把并发改动当新缺陷。

## 未决问题

1. **语言来源用哪条**：首条消息的结构化可见前缀、DSH 会话元数据、还是客户端 bounded
   route？三个都能做到「不新增 state 字段」，但影响 `start` skill 与客户端契约；
   P1 修复前需要定一个。
   **R20 状态：已关闭** — `run-language-at-h0` 选了 locale 路线（`--language` >
   `_run-settings.locale` > `zh`），归档记录见「已结 BUG」。
2. **custom 的收敛方式**：是给 evidence/output 增加一张 settings→posture 映射表，
   还是干脆从设置页移除 `custom`、只保留可枚举值 + `auto`？`named_human` 是否要成为
   一级选项？这决定 B2 的「自由输入」是否还成立。
   **R20 状态：已关闭** — `run-settings-custom-contract` 采用 `POSTURE_MAP` +
   `named_human`；`run-settings.spec.mjs` 的映射断言固定了该选择。
3. **B3 的默认证**：默认按钮是「设置」还是「设置 · 自动」？归档卡只写了改值后的
   `设置 · 快`，没写默认；修复时不要自造。
   **R20 状态：已关闭** — 默认是 `设置 · 自动`
   （`cockpit-settings-client.spec.mjs:267`；R11 live 同）。
4. **B5 的语义**：`H0 之后设置页只读` 是指「当前 run 不可改」还是「页面整体禁用」？
   当前实现是 workspace 默认，仍可影响下一次 run；需要合同/用户确认，不能直接当 bug。
   **R20 状态：仍开放** — 唯一需要用户决定的问题；R22 以它为前提。
5. **重复 posture 表 / 普通目录**：是 hardening（下一轮观察）还是材料性缺陷？
   当前证据不足以判 P 级，先保留 owner。
   **R20 状态：拆分** — 重复 posture 已由 `posture-single-table` 修并由
   `posture.spec.mjs` 覆盖；普通目录仍是观察，owner `run-protocol`。

## 下一步

1. **B5 语义（用户决定）**：`H0 之后设置页只读` 是「当前 run 不可改」还是「页面整体
   禁用」；当前实现是 workspace 默认，仍影响下一次 run。需要合同决定，不能直接当
   bug。
2. **R21 回归守护（已完成，见 Round 21）**：15 个变异中 13 个在正确层变红；M10
   是冗余重试路径；M11 的 unmount 测试空转，已开 P2
   [BUG unmount-test](../_archive/bugs/BUG-050-unmount-locale-retry-test-not-biting.md)
   （`修就绪`，test-only），修复后回填。
3. **R22–R28（已完成，见上）**：累计 38 张探索卡（31 已归档，7 本轮 live）；
   修复走各自的 fix change（同根因/问题域可共享一个），不在本卡做。
4. **B5 真页面（用户决定后）**：refactor 后的 `设置 · 自动` / `设置 · 快`、会话切换、
   B5 只读语义；旧 `/cases/new` 不再被广告，不排回归轮。
5. **R23 live（可选，小预算）**：`dev/headless.sh` 验 A5「改快」、custom 复述、en H0；
   跑不了就逐项标 owner。
6. **收口**：本卡是 0-change 探索卡；产出是证据与 23 张 bug 卡。B5 有答案后按
   `已结 --review` 归档，不把“抓到卡”写成“已修复”。

## 方案与取舍

**S1（采用）· 一张 0-change 探索卡 + 每轮假设表 + 独立 bug 卡**

- 本卡只做探索与证据；发现缺陷另开 bug 卡，修复走各自的 fix change（同根因/问题域可共享一个）。
- 0-change 的理由：探索本身不产生产品契约；如果写成 change，会把「找 bug」和
  「修 bug」混在一个批准边界里，也会让未跑面看起来像已交付。
- 收益：每轮可停、可复跑、可审计；bug 卡能独立分诊；不把探索写成第二套测试门禁。

**S2 · 只给 run-settings 补一组 keyless 测试**

- 否决。测试能证明已有断言，但不能发现「验收表里根本没写进测试」的缺口；B3/B4/B5
  正是这种缺口。测试是探索的产物，不是探索的替代。

**S3 · 直接开一个全仓 continuous bug-hunt**

- 否决。当前最薄的面是刚落的 run-settings 波次；全仓扫描会稀释证据，也会把
  owner 不明的基础设施问题混进来。先把这一波打透，再决定是否扩面。

**S4 · 把 B3/B4/B5 当成已知未做，直接修**

- 否决。先按 oracle 判「是缺陷还是验收没做」，再决定修复载体；否则会把
  「没实现」和「实现错了」混成一个补丁，也会跳过复现。

**关键取舍：**

- **为什么先 keyless 后 live**：语言、custom、路由、入口标签都能在无模型下判定；
  只有 H0 的「模型是否按设置复述」必须 live。先 keyless 能把 live 预算留给真问题。
- **为什么 bug 卡不写修复方案**：本卡不改产品代码；修复方案属于 bug 卡的 `## 修好判据`
  或后续 change，避免探索卡越权。
- **为什么保留未跑面**：单场 live 不写稳定；未跑面标 owner，下一轮继续，不用「没发现」
  结案。

## 验收标准

1. X1–X5 每个面至少跑一轮，或逐项写「未跑 + 原因 + owner」；每轮有选面理由、
   假设表、实跑证据、逐格判决。
2. 每格判决只能是 `confirmed / refuted / unverified`；confirmed 必须有 bug 卡或
   观察落点；unverified 必须写为什么没跑、下次从哪进。
3. 发现缺陷立即开 `_backlog/bugs/` 卡；本卡不改产品代码，bug 卡的 `fix` 由后续
   分诊决定。
4. 每轮追加 `## Round N` 并同步 `pnpm backlog:status`；`pnpm openspec:check` 保持 PASS。
5. 证据可复读：脚本路径、命令原文、文件路径/哈希、真页面截图或会话 id；不用
   「看起来对」或单场 live 代替稳定结论。
6. 收口时写审查记录；0-change 卡按 `none:` 理由关闭，不留下未分诊的 confirmed。

## 关闭条件

- X1–X5 每面至少一轮，或逐项写未跑原因与 owner。
- 每轮假设全部判决；所有 confirmed 已开 bug 卡或记录观察；没有悬空的 FAIL。
- `pnpm backlog:status` 无本卡阻塞；`pnpm openspec:check` PASS；证据可复读。
- 审查记录齐后按 0-change 关闭。

## Change map

- change_count: 0
- changes: none
- why_this_many: none: 本卡是探索性测试，只产生证据与 bug 卡，不产生产品契约或代码改动。
- not_split_because: 一个探索宪章 + 每轮追加；按面拆成多张卡会让「未跑面」和 owner 分散。
- landing_order: none

## 已结 BUG（2026-11-13）

R1 的三张 confirmed BUG 已修复并归档（change + card 同一 closeout）：

- [H0 语言](../_archive/bugs/BUG-015-h0-run-language-not-following-ui.md) →
  `run-language-at-h0`：接口 `locale` 记入 `_run-settings.json`，`bsim init`
  按 `--language` > `locale` > `zh` 解析并记录 provenance。
- [custom 与映射](../_archive/bugs/BUG-020-run-settings-custom-not-consumed.md) →
  `run-settings-custom-contract`：空 custom 400 + 行内错误；`named_human`
  可选；`POSTURE_MAP` 覆盖三枚举，`custom` → 最近合法枚举 + `note`。
- [入口标签](../_archive/bugs/BUG-021-run-settings-entry-label-static.md) →
  `run-settings-entry-pace`：入口按共享缓存渲染 `设置 · <档位>`，保存后即时更新。

本卡剩余面（X2 会话切换 / B5、X3 live H0、X5 export/import）不变；上面的
「先分诊 3 张 BUG」已完成。
