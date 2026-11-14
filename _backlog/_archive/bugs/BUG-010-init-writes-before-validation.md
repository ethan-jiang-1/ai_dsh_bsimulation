---
status: 已修
opened: 2026-11-04
severity: P2
fix: 2026-11-04-case-creation-hardening
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: red repro showed the run set left behind before the fix; init now validates first, adopt is staged, fault injection and 3x concurrency pass, 950/950 tests and 15 gates green. Spec-trace rows land in the same closeout.
---

# BUG-010: bsim init 在 slug 校验前写入 run set

## 症状

`bsim init` 在 `--slug` 非法时以 2 退出，但已经在用户项目里写下
`<workspace>/runs/`、`.gitignore` 和 `.bizsim.json`（run-set marker）。
`commands/lifecycle.mjs:34-35` 的注释声称“usage typo 不得留下 run set 或
marker”，代码却在 43-52 行先写，55 行才校验 slug。

同一根因还覆盖 `bsim adopt`：它直接 `cpSync` 到最终 `case-*`，只有“计数不一致”
会回滚；`cpSync` 抛错或进程中断会留下半个 case。cockpit 的 `createCase` 已有
claim + 清理协议，CLI 这条路径没有共享它。

## 根因

- 案例创建/迁移的规则分散在三处：CLI `init`、cockpit `createCase`、`adopt`；
  slug 正则 3 份，`RUN_TYPES` 一份 canonical + 两份副本。
- CLI 的顺序是“先准备 run set，再校验 slug/占用”；准备动作不可回滚。
- `adopt` 没有 staging：目标目录就是最终目录，异常路径没有统一清理。

## 复现

```sh
rm -rf /tmp/ws && mkdir -p /tmp/ws
printf '# BP\n' > /tmp/bp.md
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace /tmp/ws --bp /tmp/bp.md --type quick_review --slug BAD_SLUG
# exit=2
find /tmp/ws -maxdepth 2
# /tmp/ws/runs
# /tmp/ws/runs/.bizsim.json
# /tmp/ws/runs/.gitignore
```

本仓库 `runtime/` 下的临时复现得到同样结果；复现目录已清理。

## 修好判据

- 全新 workspace + 非法 slug / 坏 BP / 不支持的 run type → 非零退出，且
  `<workspace>/runs` 不存在。
- 已有 workspace → 失败前后不变（marker 与 `.gitignore` 不被改写）。
- `adopt` 拷贝或校验失败 → 无 `case-*` 残留，source 不变。
- 并发 `bsim init` 同一 slug → 恰好一个 case；败者无残留，winner 的
  `state.json` 可读。
- 先有红测试再有实现；`pnpm test` 与 `pnpm verify` 绿。

## 修复关联

- change: `2026-11-04-case-creation-hardening`（修就绪后由 `openspec:new` 链接）。
- 取舍：只重排校验不够，adopt 仍会留半个 case；完全合并 `createCase`（claim +
  rename 统一）风险更大。本轮取中间路径：共享 slug / run-type / run-set 规则，
  `init` 写前校验，`adopt` staging+rename，cockpit 保留自己的 claim 协议。
