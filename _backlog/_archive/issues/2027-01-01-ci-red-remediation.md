---
status: 已结
opened: 2027-01-01
type: Task
review: agent
reviewed: 2027-01-01
reviewer: subagent:review-release-flow
review_note: Re-reviewed spec+standards: 0.7.6 tag CI red (keyless export-dist --check) -> 0.7.7 tag CI 53036946015 green; preflight is release-facts-only (7 steps incl. export-dist --check), release-status derives from package.json, page-replay waits for the persisted new session, reconnect waits for idle; no gate lowered.
---

# Issue: 0.7.5 tag CI 仍红：dsh-page 探针 wait 回归 + annotated-tag CI 警告 + reconnect 间歇失败

## 问题与期望结果

0.7.5 的 tag CI（run 53016424867）与 master CI（53016376618）仍红，三项：

1. **dsh-page 探针**：`pnpm test:page:dsh` 本地可复现失败（`directState:
   这个会话还没有打开案件`，bind 200 但座舱 no-case）。git bisect 154 个提交
   → first bad `76975e50c`；在该提交上只回退 `probes/e2e/page-replay.ts`
   → PASS。**是探针 wait 重构的回归，不是产品 UI。**
2. **annotated-tag CI 警告**：`verify --strict-warnings` 报 `tag 0.7.5:
   lightweight tag`。actions/checkout 对 tag push 用 `--no-tags` 按 sha 拉，
   本地建 lightweight ref → gate 看不到 annotated tag 对象。
3. **whole-client reconnect 间歇失败**：`dsh-whole-client-reconnect.vitest.ts`
   `blank session matching no case stays idle` 期望 `idle` 得到 `bound`
   （tag 重跑红，master 重跑与本地 59/59 过）。

期望：三项修掉；0.7.6 的 tag CI 绿（`verify --strict-warnings` + test +
client:whole + mutants + dsh-page + export-dist --check）。

## 当前情况

- 研究记录：`_backlog/research/2027-01-01-ci-red-since-dec27/`（含 bisect
  表、已排除假设、隔离实验）。
- 0.7.4 的 `export-dist --check` 失败已由 0.7.5 的 `tsc -b --force` 修复。
- CI vendor-build 缓存路径 bug 已修（`20daa171f`），待推。
- 0.7.5 tag 已推送（不可动，R-012）→ 修完切 0.7.6。

## 未决问题

- page-replay 的 wait 重构里，具体哪一处 wait 造成失败（候选：
  `waitForCondition` 先检查后 sleep 跳过 settle 窗口）。
- annotated tag 的修法：workflow 补 `git fetch --tags`，还是 gate 按 API 判？
- reconnect 失败是否与 load 有关（在 CI 的 tag rerun 才红）。

## 下一步

1. 开 `release-flow-and-ci-green` change（本卡与
   `2027-01-01-release-evidence-in-the-loop` 一起落）。
2. page-replay 逐 hunk 定位 wait；修。
3. tag checkout 的 annotated 修复。
4. reconnect flake 调查与修。
5. 切 0.7.6，推，CI 绿。

## 方案与取舍

- 不重切 0.7.5（R-012）。
- 不把 page 探针失败当产品回归去改 UI——bisect 已证明是探针。
- 不新加门禁；本卡是修既有门禁的假红与探针回归。
- 与 `2027-01-01-release-evidence-in-the-loop` 同一个 change：同一次发布
  流程的修复，拆开会留下半绿状态。

## OpenSpec 落点

- capability: `platform/distribution`
- 入口: `pnpm test:page:dsh`、tag CI 的 `pnpm verify --strict-warnings`、
  `pnpm test:client:whole`
- 看到: 0.7.6 tag CI 全绿；`pnpm test:page:dsh` 本地 PASS；tag CI 不再报
  lightweight tag。
- 反例: `page-replay.ts` 的 wait 让 direct brief 找不到；tag checkout 的
  lightweight 警告；reconnect 的 `bound` 取代 `idle`。
- 证据面: `tests/checks/release/*`（preflight/tag gate）、
  `probes/e2e/page-replay.ts` 回归、`tests/contracts/dsh-whole-client-reconnect.vitest.ts`。
- 明确不做: 不改产品 UI；不放宽 strict warnings；不重切已推的 tag。

## 验收标准

- AC1: dsh-page 探针失败定位到具体 wait 并修掉；`pnpm test:page:dsh` 本地
  PASS，0.7.7 tag CI 的 real DSH page job PASS。
- AC2: tag CI 的 `verify --strict-warnings` 不再因 annotated-tag 警告变红。
- AC3: whole-client reconnect 间歇失败有根因与修复（或机制证明 + 消除）。
- AC4: 0.7.7 tag CI 全绿（keyless、client-and-mutants、real DSH page）。

## Change map

- change_count: 0
- changes: none
- carried_by: release-flow-and-ci-green
- why_this_many: 由 change `release-flow-and-ci-green` 承载（carried）。
- not_split_because: 三项 CI 失败与 release 流程同属「发布前必须绿」的同一组交付。
- landing_order: 1

## 落地关联

- change: `release-flow-and-ci-green` (archived 2027-01-01)
- AC1: `probes/e2e/page-replay.ts` 的 `new session persisted` wait；`pnpm test:page:dsh` PASS；0.7.7 tag CI 53036946015 的 dsh-page success
- AC2: `.github/workflows/release-canary.yml` 的 `Restore the annotated tag object on tag pushes` 步；0.7.7 tag CI keyless verify --strict-warnings success
- AC3: `tests/contracts/dsh-whole-client-reconnect.vitest.ts` 等 data-bind-state === 'idle'；0.7.7 tag CI client-and-mutants success
- AC4: 0.7.7 tag CI run 53036946015 全绿（keyless、client-and-mutants、dsh-page、windows）
