# Design

## Context

- Checked rejected: R-053（coverage 在 CI/本地被人工关掉）、R-012（已打标
  artifact 不可重切）、R-054（L4 human 是 release acceptance）。
- 0.7.5 tag CI 仍红三项，证据在
  `_backlog/research/2027-01-01-ci-red-since-dec27/`：dsh-page 探针 wait
  回归（bisect → 76975e50c，回退 page-replay.ts 即 PASS）、annotated-tag
  CI 警告（actions/checkout 对 tag push 的 lightweight ref）、whole-client
  reconnect 间歇失败。
- 0.7.4 的 `export-dist --check` 失败已由 0.7.5 的 `tsc -b --force` 修复。
- 发布流程的证据在
  `_backlog/research/2027-01-01-release-flow-evidence-in-the-loop/`。

## Goals / Non-Goals

- Goal: 0.7.6 tag CI 绿；release:preflight 只做发布事实、可在打 tag 前判定。
- Non-goal: 不改产品 UI 行为；不放宽 strict warnings 或任何基线；不重切已推 tag。

## Decisions

### D1 — page-replay wait 回归

在 76975e50c 的 page-replay diff 里逐 hunk 定位（先把 page-replay 回退到父
提交 PASS 已证）。修法是恢复被 wait 重构吃掉的 settle 语义（或在正确的状态
上等），不重加盲目 sleep。

### D2 — annotated tag

workflow 的 checkout 之后、verify 之前，对 tag ref 补一步
`git fetch --force origin refs/tags/<tag>:refs/tags/<tag>`（或等价的带 tag
对象拉取），让 `git cat-file -t <tag>` 看到 annotated tag 对象。本地 tag 本身
没变，问题只在 CI 的 checkout 把 tag 对象丢了。

### D3 — reconnect 间歇失败

先复现/取证（CI 日志、`data-bind-state` 的 bound 值），再决定修 client 的
bind 状态机还是测试的时序；若是 client 状态机，改的是 shipped pack → 需要
x-conforms-to 或 spec delta（见下）。

### D4 — release:preflight = 发布事实

步骤（新）：
1. page-evidence
2. verify --strict-warnings --strict-release
3. export-dist -- --check
4. openspec:audit
5. release:home-canary
6. release:upgrade-smoke（mechanic）
7. release:upgrade-smoke --ref <prev>

删掉：test:coverage / test（CI 的 test 覆盖）、openspec:check（verify 的
openspec gate 同函数）、release:smoke（profile-smoke 已在 verify 的
pack-install；mutants 已由 strict-release 的 baseline digest 与 CI 的
test:mutants 覆盖）。
`--skip-coverage` 不再需要（删）。

### D5 — release-status 测试从 package.json 版本推期望

`tests/checks/release/release-status.test.ts` 不再读「最新 git tag」，改为
`packages/bizsim-pack/package.json` 的 version + 上一个 tag → 预检可在 tag 前判定。

### D6 — docs 顺序

`docs/distribution/release.md` 的 Cutting a release：bump → export-dist →
mutant baseline → tag → preflight → tag-manifest/tag-smoke → push。每步只依赖
已发生的步骤。

### D7 — coverage ledger 不是 release gate（R-053）

从 preflight 删掉 test:coverage。coverage ledger 与 `coverage:gate` 保留为
显式 `--coverage` 的可选手册，但不再在发布路径上。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `release:preflight` step list | 跑发布事实 7 步 | 缺一步 → 该步红 | n/a | n/a | n/a | 重跑同命令 |
| `release-status` 期望 | 从 package version 推 | 版本缺失 → 断言红 | 上一个 tag 作为 previous | 新版本即当前 version | n/a | n/a |

## UI/UX Contract

不适用：本 change 不改 client UI。


## Alternatives

- Promote to openspec/rejected/: no (R-053 already says coverage is not a gate; no new rejected route)
- 不做「保留完整 preflight 但加速」（缓存/并行/续跑）：路线是删掉重复，让 CI 成为同一棵树的唯一全量判据。
- 不把 page-replay 的失败当产品 UI 回归去改 UI：bisect 已证明是探针 wait 重构。

## Risks / Trade-offs

- 删掉 preflight 的 test/coverage 后，本地不再跑全量测试；全量由 CI 的 tag run 证明。
- tag 的 annotated 修复只在 CI checkout 后补拉 tag 对象，本地行为不变。
- reconnect flake 若修在 client，需要 x-conforms-to 或 spec delta。
