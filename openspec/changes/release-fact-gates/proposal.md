# Proposal: release-fact-gates

<!-- If this change records a durable decision, add one row to docs/decisions.md: <a id="dN"></a>DN, a <=160-character present-tense conclusion, and one resolvable home link. Reasoning stays in design.md; a replaced row moves to ## Superseded / Void. -->

## Why

L1 接手评估（2026-11-17，HEAD 9b2225a）在本仓只找到两个黄，都不是新事实而是
"事实缺闸门"：①`0.5.6` 字面量散布在 7 处 prose 载体（README 安装命令、
CHANGELOG 小节、65-release 的 Current state），升版时全靠 release checklist
的人力条目，没有任何机械检测；②README `no workspace resolved` 排障行建议裸
`--workspace <dir>`，而 `bsim status` 是 run-local 零旗标（手册生成源已写对，
README 是唯一错的载体）。手册自身已有 `artifactManifestProblems` 把守
（D64/D126），本 change 把同一承诺补到剩下的手改载体上。

## 可观察断言

- 入口: 发布作者在 `packages/bizsim-pack/package.json` 改 version 后跑
  `pnpm verify`（release gate）；写手在 README 改排障行后跑 doc-contract
  断言（spec 车道）。
- 看到: bump 后 verify FAIL，错误逐文件点名（README.md 的 tarball 名、
  CHANGELOG.md 缺 `## <version>`、65-release 未提当前版本）；排障行回归裸
  旗标建议时 doc-contract 断言红并引用该行。
- 反例: 把 README 安装命令改回 `dsh-bizsim-pack-0.5.6.tgz`（版本已是别的）→
  release gate 红；把排障行改回 "Pass `--workspace <dir>`" → doc-contract 红。

## What Changes

- release gate 新增 install-fact 检测器：README 的 tarball 名、CHANGELOG 的
  当前版本小节、65-release 对当前版本的陈述，负例进 checks 车道。
- README `no workspace resolved` 行改为只点名真正解析 workspace 的入口
  （`bsim start --workspace` / `BSIM_WORKSPACE` / `bsim setup --workspace`），
  并注明 `bsim status` run-local 零旗标；doc-contract 加防回归断言。
- 明确不做：不生成 README；不改 `bsim status` CLI；不给手册加第二套检测器
  （已有）；不重切 `_dist/`、不打 tag、不发 npm（pack 源未动）。

## Capabilities

### New Capabilities

- none: 两条 requirement 都落在既有 `distribution` 能力内

### Modified Capabilities

- `distribution`: 新增 "Hand-edited release carriers state the current version"
  与 "Install troubleshooting rows name only entrances the CLI accepts" 两条
  requirement（ADDED，见 specs/distribution/spec.md）。

## Impact

- Owner files: `checks/gates/release.mjs`（检测器+接线）、
  `tests/checks/release/install-literals.test.mjs`（新，checks 车道）、
  `tests/contracts/doc-contract.spec.mjs`（新断言）、`README.md`（一行）、
  `docs/spec-trace.md`（archive 时两行）、`checks/test/suite-census.json`
  （新套件登记）。
- Compatibility: 无 CLI/数据面变化；gate 新行在现树绿，下一次 bump 才咬人。
- Acceptance: 卡 AC1–AC4（负例先红；落地树 keyless 全量绿）。

## Decomposition

- source_issue: `2026-11-17-release-facts-gate`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 一条契约家族——"手改载体必须陈述当前发布事实、并与 CLI 行为一致"；一个 release gate 检测器加一条 doc-contract 断言即可全覆盖
- not_split_because: README 行修复与字面量闸门共享同一消费者（下一次版本切割）与同一条证据车道（release/doc 契约）
- landing_order: not applicable (one change).

## Change Focus

- primary owner: checks/gates/release.mjs（release gate）
- seam: gate
- bounded question: 升版时手改载体的发布字面量由谁兜底
- adjacent contracts: 手册的生成+闸门（D64，不动）；65-release 的人工
  Current state 惯例（不重写，只加检测）
- evidence seam: release gate（verify 输出）+ doc-contract（spec 车道）
- not in scope: tag、export-dist 重切、npm 发布、`bsim status` CLI
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

<!-- contract: write `- none: not a protected surface` and delete the approval fields.
     protected: delete the `none` line; write `approver: human: <name>`, `decision: approved`,
     and a `decision_id: D<n>` that resolves in docs/decisions.md. -->

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: docs/guides/65-release.md（release facts owner）
- discovery entry: README#install-in-five-minutes（收件人路径）；65 §Cutting a release（发布者路径）
- earliest capture layer: L0（verify release gate 的结构性失败）
