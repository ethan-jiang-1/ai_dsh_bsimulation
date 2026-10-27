# Issue: case export、archive 与 retention

> 立卡: 2026-10-27 | 状态: 推敲中 | 类型: Feature

## 问题与期望结果

0.1.6 已经有 case 数据卡、默认 root、`doctor --data` 和部署元数据 `clean`，但用户带走/归档一个 case 仍然只能手动复制目录，删除也没有软删或确认。FAQ 26 把“删除/保留/迁移”列为一等设计；这是发布后最值得补的生命周期缺口。

期望：`bsim export <case>` 产出可审查的 case 包（manifest + 文件哈希 + pack identity），`bsim archive` 提供软删/归档，`bsim restore`/`purge` 有明确确认和宽限；不复制 DSH session log，不包含凭据/秘密。

## 当前情况

- case 是一个目录；用户可以手动 `cp`/`rm`，数据卡已说明。
- `bsim clean` 只清 `$DSH_HOME/bizsim` 部署记录，不碰 case。
- `bsim list` 跳过 dot 目录；`INDEX.md` 是派生索引。
- `history/iter-*`、`logs/checks.md`、`journal.md` 无自动 retention。
- `migrate-case` 是 copy-forward fork，不是 export/import。

## 未决问题

1. 导出格式：tar（Node 无内置 zip）还是 zip（需要依赖/系统工具）？manifest 文件名、哈希算法、是否包含 `logs/present.jsonl`。
2. 导出范围：默认排除 `.bsim.lock`、`*.tmp`、`history/`？还是默认包含 history、用 `--no-history` 排除？
3. 归档位置：`<root>/.archive/<case>-<timestamp>/` 还是 case 内 `.archived` 标记？两者对 `bin/bsim`、相对路径和 workspace 的影响不同。
4. 删除语义：只软删（archive），还是提供 `purge --yes` 物理删？是否需要 confirm token/宽限期？
5. 是否需要 `bsim import <archive>` 解包到新 root，并校验 manifest/哈希/pack identity？
6. retention：`history/` 和 `logs/` 多久清、谁清、审计怎么写？

## 下一步

先写 design，再决定是否开一个 OpenSpec change；不在 0.1.6 内实施。

## 方案与取舍

- **Export first**：只读、风险低、直接兑现“可带走”；manifest + tar；默认含 case 文件、`logs/present.jsonl`、`logs/checks.md`，不含 session log/`.bsim.lock`/tmp；不含绝对路径。
- **Archive second**：移动而非删除；`list` 跳过；保留 `state.json`/`RUN_RECORD`；`restore` 回到原 root 或指定 root。
- **Purge last**：只有 archive 之后才允许；`--yes` + 显式 case id 确认；不碰 session log。
- 不引入外部压缩依赖；优先 tar（POSIX/Windows 的 `tar` 在 CI 可用，或写一个最小 tar writer）。

## 验收标准

- `bsim export` 产出的 manifest 有 schema、pack identity/digests、case run_id/schema、文件清单+哈希、工具版本；包内无绝对路径、无 secret、无 `.bsim.lock`/tmp。
- `bsim export` + `bsim import` roundtrip 后 case 可 `status`/`check`；旧目录不改。
- `bsim archive` 后 `list` 不显示，`restore` 可恢复；`purge` 需显式确认且不删 session log。
- 文档数据卡/README/手册说明“导出/归档/删除留什么”，与测试一致。

## Change map
- change_count: pending
- changes: none
- why_this_many: export、archive、retention 是三个独立生命周期问题；先定 export 的最小 slice，再决定是否拆 change。
- not_split_because: pending: 先完成 design 和用户对包格式/删除语义的选择。
- landing_order: pending: export -> archive -> purge/retention。

## 落地关联
- change: none (design-only; no OpenSpec change yet)
