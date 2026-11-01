# 插件生命周期一致性：从"能装进 profile"到"能被社区市场正确安装"

> 问题：为什么上一轮已经把 pack 做成了 bundle、`dsh plugin add` 也能装能跑，`_dist/` 看起来仍与"DSH 推荐的分发/安装/初始化"差一截？差距是文档措辞，还是插件在打包、发布、安装、初始化、卸载上仍有设计层面的错位？如果是后者，错在哪一段、代价是什么、按什么顺序修才能让"发布到社区市场"变成顺手的一步。
> 消费者：[2026-11-01-plugin-lifecycle-release](../../issues/2026-11-01-plugin-lifecycle-release.md)（本轮的方案卡）；上游产品定义 [2026-10-29-bizsim-product-journey](../../issues/2026-10-29-bizsim-product-journey.md)。
> 产出的卡：[2026-11-01-plugin-lifecycle-release](../../issues/2026-11-01-plugin-lifecycle-release.md)。
> 归档：2026-11-02

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-01-install-lifecycle-probes.md](2026-11-01-install-lifecycle-probes.md) | 时点记录：在隔离 home 上实跑装/初始化/卸载/共享 profile/发布面，给每条结论配命令与输出 | 2026-11-01 |
| [lifecycle-gap-audit.md](lifecycle-gap-audit.md) | 主分析：十段对照、P0/P1/P2 差距（G1–G10）、目标形态 D1–D6、与既有卡的关系 | 2026-11-01 |
| [publish-forms.md](publish-forms.md) | market 的机械事实：三种 spec、index 字段与生成器义务、一份可用 index、会翻车的三个点、"顺手"的验收 | 2026-11-01 |

## 一句话

**包形已经对了，身份还停在开发者机器上。** 给用户的是 `file:<本机绝对路径>/x.tgz`，而市场只认 `name@version` 或 git commit；为了让这个 tarball 装上以后能用，产品又去写用户的 profile 补丁，于是初始化越界、卸载留残、Desktop 叙事不成立。修的顺序因此不是"再写一版手册"，而是：**先把产品从用户 profile 里退出来（不写、或可回收），再把制品变成可解析的版本，最后才是市场索引。**

## 与既有研究的关系

[2026-11-01-plugin-as-product](../2026-11-01-plugin-as-product/README.md) 的数据面结论（run 在 `<workspace>/runs/`、session 开在项目 workspace、`setup.json` schema 2）**继续有效**，本轮不重开。它已经发现"手册把 CLI 当默认、缺 Plugins 页/Desktop/验收"（该研究 P0-10）；本轮把那条观察推进成**生命周期契约**：判据从"手册写没写"变成"宿主认不认这个形态"，并给出发布身份的判定与顺序。
