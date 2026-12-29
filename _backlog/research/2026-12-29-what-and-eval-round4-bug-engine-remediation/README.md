---
status: 已定性
opened: 2026-12-29
review: agent
reviewed: 2026-12-29
reviewer: agent:round4-owner
review_note: 完成四轴一手取证、三项源码纠偏（保留 frontmatter 扁平方言、复用 read.ts ReadResult、借 shell:false execFile 守住 R-019）与 11:07 脏树清理，晋升 4 张待落地 issue 串联落地。
---

# 06 第四轮剥洋葱：关停 1,195 个历史 Bug 的四重结构生成器

> 问题：在前三轮（Wave 1–4、Phase A1、Round 3 pending-ask + public-seam）之后，1,195 个历史 Bug 暴露出的硬功夫、流程、下笔改码思路与智能体质量思路的深层结构性生成器是什么？如何中肯取舍既有二轮评估交接建议，并制定可证伪、不重复前三轮的根本改观蓝图（待 Frontier 拍板后晋升待落地 issue 并交由 `/goal` 推进）？
> 消费者：用户委托（2026-12-29，第四轮剥洋葱与根本改观规划）
> 产出的卡：[2026-12-29-round4-dev-yaml-and-real-escalation](../../_archive/issues/2026-12-29-round4-dev-yaml-and-real-escalation.md)、[2026-12-29-round4-boundary-decode-codec](../../_archive/issues/2026-12-29-round4-boundary-decode-codec.md)、[2026-12-29-round4-lead-deep-typed-tools](../../_archive/issues/2026-12-29-round4-lead-deep-typed-tools.md)、[2026-12-29-round4-governance-and-test-subtraction](../../issues/2026-12-29-round4-governance-and-test-subtraction.md)
> 结论：1,195 个历史 Bug 由四重结构发动机持续生产（`defect-class.ts` 伪升格漏洞、`preset-lead` 裸 `tool-bash`、两处 dev 侧真 YAML 影子解析器 + 缺失零依赖字段解码模块 + `R-003` 手写 PDF/OOXML 解析器、以及叠层 `roundN-*` 脆测）；经三项源码纠偏（保留 `tools/backlog/frontmatter.ts` 扁平方言、复用 `src/lib/read.ts` 的 `ReadResult`、借 `shell: false` `execFile` 委派 `bsim` CLI 守住 `R-019`）后，已按 Track 1 → Track 2 → Track 3a → Track 4 晋升为 4 张串行 `待落地` Issue（Track 3b 卸载 `tool-bash` 挂在 `T-037` 与真模型 `repeat >= 3` 实测门控之后）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [what-and-eval-round4-bug-engine-remediation.md](what-and-eval-round4-bug-engine-remediation.md) | 活文档：中肯评判交接建议；不重复前三轮的四层根因诊断（流程伪升格漏洞、Lead 裸 `tool-bash` 双重虫窝、硬功夫真热点 vs 伪 God-file 归因、下笔改码删减纪律）；四轨道可证伪蓝图与 Frontier 决策清单 | 2026-12-29 |
| [2026-12-29-bug-engine-forensics.md](2026-12-29-bug-engine-forensics.md) | 时点证据台账（HEAD `f6c06737a`）：1,195 历史 Bug 与 65 卡伪升格分布、全仓 LOC 与 `fix/KLOC` 实测、W1/W2 真实 `bash` 调用与越界通道统计、`shell.ts`/`egress.ts`/`role-guard.ts` 精确可回收行数、三处 dev 侧影子 YAML 解析器坐标、`checks/gates/openspec.ts` 逐函数护产品映射、`tests/` 141K 全量盘点 | 2026-12-29 |
