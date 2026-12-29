---
status: 已定性
opened: 2026-12-29
review: agent
reviewed: 2026-12-29
reviewer: agent:round4-research
review_note: 第 4 轮定性：第三轮 input-space-matrix 升格只扩大了 195 行测试矩阵，没删掉 checks/gates/pack.ts 317 行手写 YAML 扫描器；6 张同类 bug 同日复发、三个合法 YAML 形状实测错杀/漏放；产出 single-owner change 卡。
---

# 06 第四轮剥洋葱：第三轮升格只加了输入矩阵，没有删掉影子 YAML 解析器

> 问题：前三轮修好评测量尺与公开 seam 之后，为什么 `handwritten-yaml-rewrite` 在第三轮以 `input-space-matrix` 升格后仍在 2026-12-25 同一天复发 6 张 bug？第 4 层根因是不是：升格只增大输入矩阵、却保留了一个影子 YAML 规范；把 `checks/gates/pack.ts` 的手写 YAML 扫描器换成宿主同款 `yaml` 解析器（single owner），能否让这类缺陷不再可能？
> 消费者：用户委托（2026-12-29，第四轮剥洋葱）
> 产出的卡：[2026-12-29-round4-pack-gate-yaml-single-owner](../../issues/2026-12-29-round4-pack-gate-yaml-single-owner.md)
> 结论：第三轮 `input-space-matrix` 升格没有删掉影子规范——`checks/gates/pack.ts:70-386` 的 317 行手写 YAML 扫描器仍在，6 张同类 bug 同日复发；第 4 层是 single-owner：改用宿主同款的 `yaml` 解析器（core + `!!js`）读 patch，删掉扫描器。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [what-and-eval-round4-shadow-parser.md](what-and-eval-round4-shadow-parser.md) | 活文档：第 4 层判断；`input-space-matrix` 对影子规范为什么是死路；single-owner 最小 change 与验收 | 2026-12-29 |
| [2026-12-29-shadow-parser-evidence.md](2026-12-29-shadow-parser-evidence.md) | 时点记录：6 张 bug 的 `第几轮/升格`、317 行扫描器坐标、宿主 `parseEntryYaml` 坐标、三个合法 YAML 形状的实测红 | 2026-12-29 |
