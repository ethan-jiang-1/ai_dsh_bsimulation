---
status: 已定性
opened: 2026-12-28
review: agent
reviewed: 2026-12-28
reviewer: agent:round2-research
review_note: 二轮深读实证：W2 报告逐 trial 复算、canonical gold 反证、1,195 Bug 五工厂与 84.9K/141K 现场盘点；产出 Phase A1 issue。
---

# 06-what-and-eval-not-how 二轮剥洋葱深挖与根本改观方案：第一轮采纳（Wave 1–4）归档后，为何真模型 organic eval 仍仅 6/21（28.6%、4/7 切片 0/3）、1,195 个历史 Bug 背后的五大结构性虫窝未断血、B 桶流程机器仍自产 35.4% 近期 Bug 且 141K 测试仅净减 0.5%？如何对照 06-what-and-eval-not-how 与 Matt Pocock 体系做根本性改观而非继续补丁叠层？

> 问题：第一轮采纳（Wave 1–4）归档后，为何真模型 organic eval 仍仅 6/21（28.6%、4/7 切片 0/3）、1,195 个历史 Bug 背后的五大结构性虫窝未断血、B 桶流程机器仍自产 35.4% 近期 Bug 且 141K 测试仅净减 0.5%？如何对照 06-what-and-eval-not-how 与 Matt Pocock 体系做根本性改观而非继续补丁叠层？
> 消费者：用户委托（2026-12-28，06-what-and-eval-not-how 二轮剥洋葱深挖）
> 产出的卡：[2026-12-28-round2-organic-eval-oracle-truth](../../issues/2026-12-28-round2-organic-eval-oracle-truth.md)
> 结论：Wave 1–4 后仍有 3 处 HOW-oracle 与 H0 秘密答案键，且 gold 照 oracle 手抄、self-check 盲绿（静态复算 6/21 → 10/21、pass^3 1/7 → 2/7）；历史 1,195 Bug 来自五座未关工厂（Lead 裸 tool-bash→5,079 行静态围栏、双事实源、缺边界解码、dev 手写 YAML/God Files、84.9K 流程机器）。已立 Phase A1 评测量尺卡，其余 Phase A2–E 见主文档 §3。
> 归档：2026-12-28

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [what-and-eval-round2-root-remediation.md](what-and-eval-round2-root-remediation.md) | 活文档：第一轮→第二轮剥洋葱差量、五大 Bug 工厂动力学、四大支柱根本改观方案、Phase A–E 可证伪蓝图与 4 项 Frontier 战略决策清单 | 2026-12-28 |
| [2026-12-28-wave2-eval-autopsy-and-bug-factories.md](2026-12-28-wave2-eval-autopsy-and-bug-factories.md) | 时点记录：HEAD `feaf4a77` 一手证据台账——Wave 2 真模型 `organic` eval（6/21 = 28.57%）逐片尸检、1,195 历史 Bug / 近 65 卡五大工厂归因、Wave 4 后测试与元机器实测盘点、Matt 上游二轮增量映射 | 2026-12-28 |
| [2026-12-28-oracle-circularity-and-rescore.md](2026-12-28-oracle-circularity-and-rescore.md) | 时点记录（Round 2 新增）：三处残余 HOW-oracle 与 H0 秘密答案键、gold 照 oracle 手抄导致 `--self-check` 盲绿的实证，以及只修 oracle 后 6/21 → 10/21 的静态复算 | 2026-12-28 |
