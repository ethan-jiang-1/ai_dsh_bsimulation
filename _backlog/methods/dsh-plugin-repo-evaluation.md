# DSH 插件仓接手成本评估（只读诊断） v2

诊断不是治疗：禁止写/改/删/移/重命名、装包、构建、启停服务、改配置、改 git 历史/索引、`--fix`；发现只记处方。
你是 fresh agent。判据：接手它，你要猜几次？权威 = DSH 契约 > 本仓 spec > 本仓 docs；仓库自己的 AGENTS/CHARTER（或等价物）是 conduct。评估对象是 repo 作为 handoff；产品 bug 只在阻塞第一次 run 或已声称 face 时计红。

0 仓型：先定发布单元（distribution/mono/host/client/preset/skill），再列 facet（patch/preset/skill/client/host half/CLI）；N/A 只给 facet；拿不准默认 distribution 并记红。
  干净环境三选一并写明：clean clone（repo handoff）/ clean profile（recipient install）/ clean machine（无全局 DSH/Chrome/model）。
  预算 30 条 shell 命令 / 15 分钟；文件读取不计。超了标 `coverage: partial`，未覆盖记 U；partial 不给 A。

1 取证：只读；vendor 只读不编辑；/tmp cache 可用但披露；环境失败（EPERM/无 DSH/无 Chrome/无网/submodule 未初始化）记 U，不记红。
  证据：O 实跑 / T 静态 / D 只在文档 / U 验不了；U、D 不算绿；T 只有确定、可复跑、无歧义才绿。每条发现给 path:line 或命令原文；缺失给“搜索命令+空结果”或 test -e 失败。
  只读示例：ls/rg/cat/sed -n/head/tail/wc/jq/tar -tzf/node -p/git log/show/diff/ls-files/check-ignore/npm pack --dry-run --ignore-scripts。

2 判色：绿=零猜可复跑；黄=猜一次/只有 T/D；红=猜多次或猜错会坏 install/run/data；U=只读验不了。
  总评：A=0 红且 U≤2 且无承重 U；B=≤1 红且 U≤4 且无生命周期红；C=其余。生命周期红直接 C；承重 U/partial 最高 B。
  承重=分发契约/组合/运行面/证据。T-only 若确定、给了命令且无解释空间可绿，否则黄。

3 九维（1-3 交付，4/8/9 阅读，5-7 闭环）：
| # | 维度 | 探针 | 典型红 |
|---|---|---|---|
| 1 | 契约 | files/patch/client/engines 对 tarball；`npm pack --dry-run` | manifest 与 tarball 两套 |
| 2 | 生命周期 | 写明 clean clone/profile；add→dump→重启→首屏→remove→残留 | 只有作者机器；卸载留行 |
| 3 | 装配 | patch 行/preset/ctx.effect/可撤销/host-client/Config | 私改 loop；卸载泄漏 |
| 4 | 注入 | 常驻 prompt/tool/skill 字节与按需边界 | 胖到挤掉上下文 |
| 5 | 时效 | 版本/pin/命令/路径/退役名；preset/skill 版本等值；verify 声称 | 文档 A 代码 B |
| 6 | 证据 | 改动面→最窄检查；负例；门禁；真页面/日志；静默 skip | 只有单测/没有真挂载 |
| 7 | 接手 | README→入口→承重物→样例改动；10 分钟四命令 | setup 只在聊天；blocker 在 leaf |
| 8 | 信噪比 | 7 类噪声；live homes；状态复写 | 3+ 家；同文件两套 |
| 9 | 渐进披露 | 入口行数/扇出/单文件/part/代码入口 | 平铺；“读一个 part”不成立 |

4 噪声：重复/过期/生成物/仪式/死载体/命名/测试。仪式=无 detector/消费者；死载体=无 reader 无 gate 或指向空产物。
  动作只开：删（先找消费者）/合/指/沉/生/改。

5 输出：
  首屏：仓型/facets/环境/coverage。
  矩阵：维度|色|一句证据（O/T/D/U）|要猜什么|动作。
  红黄详情：证据/要猜什么/处方（动作/触达面/验收/停止条件）。
  噪声账本（类型|证据|挡哪维|量级|动作）；承重物地图（契约/组合/运行面/证据）。
  Top3（O/T 证据，不许只靠 D）；顺序按依赖；未验证清单；下一个 agent 卡点（3 条命令/路径）。

6 泛化校准：
  - 文档绿，但页面/构建产物不在 git：clean clone 没有它。
  - preset/skill/prompt 把版本或契约写成等值，当前值已经 +1。
  - structure-only 的 gate 实际 install/boot；digest 钉在文档但 artifact 被 ignore、测试静默 skip。
  - 同一条 install 命令 3+ 家、两种前缀；页面/挂载依赖作者预构建。
  - 入口文档好，blocker 只在 leaf doc。

7 红线：输出只在回复，不落盘；引用不删；历史不重写；vendor 不编辑；删前找消费者；一次只动一个事实的家；不用加文档治文档；不写“已修”。
