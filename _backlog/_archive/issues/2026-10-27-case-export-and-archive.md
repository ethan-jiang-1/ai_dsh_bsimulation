# Issue: case export、archive 与 retention

> 立卡: 2026-10-27 | 状态: 已结 | 类型: Feature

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

已定：

1. 格式：USTAR tar + `manifest.json`（schema 1），不引入 zip/外部依赖；Windows 用同一份 Node 实现。
2. 范围：默认包含 `history/`，`--no-history` 排除；排除 `.bsim.lock`、`*.tmp`、`*.tar`、`*.tgz`、`.git/`、`node_modules/`；不含 session log。
3. 归档位置：`<root>/.archive/<basename>__<utc>/` + sidecar `<archived>.json`；`list` 已跳过 dot 目录。
4. 删除语义：`archive` 只移动；`restore` 回原 root；`purge` 只对 archived case，要求 `--id <run_id>` + `--yes` + audit。
5. 导入：`bsim import <tar> <new-dir>` 校验 manifest/哈希/路径，目标必须空；pack mismatch 仍是读警告，不拒绝。
6. retention：`history/`、`logs/` 的自动 retention 明确留到后续 issue；本卡只做 export/import + archive/restore/purge，不自动删任何东西。

## 下一步

按两个 change 落地：export/import，然后 archive/restore/purge；实现、测试、归档后关闭本卡。

## 方案与取舍

- **Export first**：只读、风险低、直接兑现“可带走”；manifest + USTAR tar；默认含 case 文件、`logs/present.jsonl`、`logs/checks.md`，不含 session log/`.bsim.lock`/tmp；不含绝对路径。
- **Archive second**：移动而非删除；隐藏到 `<root>/.archive/`；`restore` 回原 root 或 `--to`；保留 `state.json`/`RUN_RECORD`。
- **Purge last**：只有 `.archive` 内的 case 才允许；`--id <run_id>` + `--yes`；写 `.archive/_audit.jsonl`；不碰 session log。
- 不引入外部压缩/解压依赖；用最小 USTAR writer/reader，路径安全校验在 reader 内。

## 验收标准

- `bsim export` 产出的 manifest 有 schema、pack identity/digests、case run_id/schema、文件清单+哈希、工具版本；包内无绝对路径、无 secret、无 `.bsim.lock`/tmp。
- `bsim export` + `bsim import` roundtrip 后 case 可 `status`/`check`；旧目录不改。
- `bsim archive` 后 `list` 不显示，`restore` 可恢复；`purge` 需显式确认且不删 session log。
- 文档数据卡/README/手册说明“导出/归档/删除留什么”，与测试一致。

## Change map
- change_count: 2
- changes: 2026-10-27-case-export, 2026-10-27-case-archive
- why_this_many: export/import 与 archive/restore/purge 是两条可独立验收、独立回退的生命周期；前者只读，后者移动/删除，评审边界不同。
- not_split_because: 导出包格式和 manifest 先定；归档/恢复/清理共享同一套 case 身份与审计，但可以独立落地。
- landing_order: export/import -> archive/restore/purge。

## 落地关联
- change: `2026-10-27-case-export` (archived 2026-10-27)
- change: `2026-10-27-case-archive` (archived 2026-10-27)
