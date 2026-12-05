---
status: 已修
opened: 2026-11-03
severity: P1
fix: distribution-engine-range-bounded
review: agent
reviewed: 2026-11-03
reviewer: agent
review_note: reconciled the spec to D98; the merge and the new coupling test are the evidence
---

# BUG-004: distribution-spec-engine-range-inverted

## 症状

规范层要求 `engines.dsh` **只能有下限**，并要求 pack gate **拒绝上限**；而 manifest、
gate 与决策 D98 全部要求"有上限的受测区间"。按 `docs/00-index.md` 的 precedence
（specs 是最新权威），照规范做事的 agent 会把 `pnpm verify` 改红，或把 D98 回退。

- `openspec/specs/distribution/spec.md:148-155` — requirement 正文写 "SHALL be a
  floor … SHALL NOT declare an upper bound; the pack gate SHALL fail a range that
  carries one"。
- 同文件 `:162-172` — 两个 scenario（"A floor admits the next host minor" /
  "An upper bound is refused"）把反向行为写成断言。
- `docs/decisions.md:107`（D98）与 `:102`（D93 的 amend）写明"受测区间"。
- 代码与测试站在 D98 一侧：`checks/gates/pack.mjs:28`、
  `tests/checks/distribution-contract.test.mjs:50`、`tests/checks/tag-manifest.test.mjs:35`。

## 根因

归档只加不删：`openspec/changes/archive/2026-11-02-distribution-contract/` 的 delta
写的是 floor-only，D98 在 2026-11-03 把决策改成 bounded，但主 spec 没被同步；
`openspec:check` 校验形状与"archive 的 REMOVED 是否残留"，不校验"决策 amend 是否
回到主 spec"。`docs/spec-trace.md:63` 的 proof cell 还指向
`tests/checks/manual-facts.test.mjs`（讲 profile/port），与引擎范围无关。

## 复现

```sh
sed -n '148,172p' openspec/specs/distribution/spec.md     # 要求 floor-only
grep -n 'engines' tests/checks/distribution-contract.test.mjs   # 要求 <0.3.0
grep -n 'D98' docs/decisions.md                            # 要求 bounded
pnpm verify                                                # 绿：三处矛盾无人发现
```

## 本该红的检查

`tests/checks/release/tag-manifest.test.mjs` 与 `docs/spec-trace.md` 未把 `openspec/specs/platform/distribution/spec.md` 与 `engines.dsh` 有上限区间契约耦合起来。

## 修好判据

- 永久回归: tests/checks/release/tag-manifest.test.mjs :: a package bin or an unbounded engine range fails

- `specs/distribution/spec.md` 的 requirement 与三个 scenario 与 D98 一致（bounded
  tested range，gate 拒绝"缺上限"），并删除"拒绝上限"的 scenario。
- `docs/spec-trace.md` 该行改名为真实断言，proof cell 指向
  `tests/checks/tag-manifest.test.mjs :: a package bin or an unbounded engine range fails`。
- 新增一个把"规范文本里的范围"与 `packages/bizsim-pack/package.json#engines.dsh`
  耦合的测试，使同类漂移不能再静默通过。
- `pnpm openspec:check` + `pnpm verify` + `pnpm test` 绿。

## 修复关联

需走 change（specs 只能由 archive 写）：建议 `class: contract`，delta 对
`distribution` 做 MODIFIED；载具见
[第二轮复核](../research/2026-11-03-seven-dimension-sweep/2026-11-03-round2-fresh-agent.md)。
