---
topic: round1-retro-early-prevention
intent: 复盘 Round 1 的 47 个 P0/P1 缺陷怎样被动态猎虫发现，旧测试为何仍绿，以及下一轮最值得先补的测试资产、门禁与流程。
---

# Round 1 47 bug 复盘：绿测试为何未提前红，下一次把预防写进哪里

> 时点：2026-12-20。修复区间：`6ac65df9..f37d31d6`。
> 数据来源：`runtime/round1-bug-report/round1-bug-hunt-report.md`、47 张已归档 BUG 卡、42 条 git 提交、3 个 E/F/G 修复 change 的测试与 reviewer 往返。
> 这不是第二轮猎虫结论，而是对已经发生的一轮的归因；没有在本文里偷偷把建议变成已批准的工单。

## 一、先把事实摊平

- Round 1 留下 **47 张 `source: contract` 卡**：24 P0、23 P1。不是 47 个互不相干的笔误，而是 **10 个具名缺陷家族 + 3 张 solo**，归并为 **13 个 OpenSpec changes**。
- 从建档、修复、review 到全部归档共 **42 条提交**，其中 12 条是 fix/refactor/style，15 条以 test 开头，4 条 docs，6 条 chore。为 47 张卡新增 7 个 `round1-*` 回归文件，总 diff 189 个文件、约 13k 行。
- 六个动态猎虫 Track 分别贡献 11 / 9 / 7 / 7 / 7 / 6 个确认缺陷；`R1-22` 整条被 RELAY 剔除，多个子断言也有「限定」标记。**47 是确认证据的保守数，不是重复计数。**
- 最终：`pnpm verify` 32 gates PASS（2 个容量 warning），`pnpm test:spec` 155 文件 / 1582 测试通过，`pnpm test:e2e` 65 文件 / 610 测试通过，47 张卡全部 `已修` 归档。

这组数字说明两件事。第一，动态猎虫的产出确实高；第二，修复和证明链的体量不亚于实现本身——这本身就是流程信号。

## 二、真正高产的是哪些测试思路

高产的共同点不是「测试写得多」，而是**让两个能够互相核对的真实真相源互相开枪**。

| 思路 | 代表卡 | 为什么它比普通断言更容易抓到 bug |
|---|---|---|
| 与真实执行器做差分 | 810、811、814、818、850 | 不是用我们理解的 shell/数值语义做 oracle，而是用 `/bin/bash`、同一公式的 host/client 实现做 oracle；实现漏掉的边界由另一端吐出来。 |
| Writer → reader roundtrip | 837、838、846、847 | 写者产生的东西马上交给真实读者/gate 再读；没有用「看起来合理」的 Markdown 假数据。 |
| 对抗性边界与畸形输入 | 837、844、846、848、852、855 | 单反引号、CR/LF、`null`、原型键、嵌套引号、坏 zstd、非数组容器的价值不在「更极端」，而在它们能穿过解析器/守卫的类型假设。 |
| 跨状态、跨投影一致性 | 832–835、842、849、854 | 从同一份状态生成 CURRENT、brief、projection、TRACE；不一致本身是 bug，不需要先知道哪一个错了。 |
| 有先后关系的状态序列 | 839–843、851 | 单条命令的成功各自都对；`rerun` 之后旧收据还能用、`approve` 之后 `reject` 不生效、H2 之后才加 pending guard 才是漏洞。 |
| 故障注入与零残留 | 831、836、853、829 | 不只看「返回了错误」，还看失败前后磁盘、锁、housekeeping 身份有没有变。 |
| 真实运行时形状 | 844、855 | 手写 fixture 是「我以为 DSH 会发的形状」；真实 v4 的 `data.arguments` 是 JSON 串、request/header 有多次。 |

## 三、为什么原有整套门禁和测试还是绿

### 1. 同一条规则有多个主人，测试只问了其中一个

`writeBrief` 和 `checkBrief` 各自能绿；host `computeMetric` 和 client `computeWhatIfMetric` 各自有测试；`nextGate` 与 `gate structure` 各自算 gate 列表；三个 shell 解析器各自只测自己熟悉的输入。**两边都自洽，但彼此不相等。** 818、838、842、850、856 都有这种「镜像漂移」形状。

测试缺的不是更多 unit assertion，而是**成对 owner 的同一颗语料**：一个输入同时喂给两边，或者写者的输出原样喂给读者，再加一条「如果只改一边，语料必须红」的反例。

### 2. 夹具是手写的简化形状，不是系统真实发出的形状

最强的假绿来自 844：很多已有测试把 v4 `tool/call.data.arguments` 写成普通对象，所以 PEV anti-tamper 永远「看得见」；真实 DSH v4 发的是 JSON 字符串，于是整个 Lead 篡改检测静默失明。852 的 YAML 双单引号和嵌套 `config.disabled`、855 的第二次 `request/header` 也说明：**fixture 如果不经过真实生产者序列化，就是在测我们想象中的协议。**

最小修法不是再多写一个 `arguments: { ... }` 的用例，而是换掉 fixture helper：从真实 golden event 或至少经过 `JSON.stringify` 写盘、读盘之后再生效。

### 3. 只测一条命令，不测真正改变世界的那条序列

单看 839：`publishRun` 收据存在、`rerun` 会转目录，各自都没问题；连起来才出现旧 receipt 在 rerun 后继续被信任。840 的 `approve` 单元测试和 `reject` 单元测试都各过；把 reject 放在 approve 后面才暴露。841 的 guard、H2、brief 也各自正确。**权限、证据的「当前」语义是序列语义。**

这类 bug 不应该靠穷举命令得到。可由 phase graph 生成合法序列，并在每一步后断言：当前状态与所有派生视图一致；改变真相的命令会让旧证据失效；被拒绝的命令不留下状态或磁盘变化。

### 4. 只测正路和 nominal 值；异常路径没被计入契约

`runGate` 遇到坏 `RUN_RECORD.md` 会抛、`checkBrief` 遇到非数组 `conditions` 会抛、`publish` 遇到坏 invalidation 标记会漏判、`rerun` 遇到坏 zstd 会被日志挡住——这些不是同一个 bug，却共享「边界输入应当返回可判定的失败，而不是异常/静默通过」。旧测试大多只覆盖合法输入或「预期会回错误」的输入。

**每个 gate 都应有一个 hostile-shape 矩阵**：missing、empty、wrong type、`null`、duplicate、malformed JSON、symlink、过旧/过新的版本。至少要保证：不逃逸出承诺的返回类型，不带宿主机路径，不因守卫自己的分析器而崩溃。

### 5. 门禁拿自己声明的证据当真相

847 的 `brief_digest`、841 的 H2 后的 conditional guard、834 的 `superseded` 投影、854 的自声明 summary，都指向同一种假绿：**「有摘要/有字段/有 gate 名称」不等于「从当前 authored truth 重算过」**。门禁呈现 `ok:true`，但它没有重做上游该做的工作。

测试侧的最小警报是：给 gate 一个自洽但伪造的 artifact，看它是否仍然只比对声明的 digest。正像 Round 1 报告标题里写的，gate 存在并不等于安全。

### 6. 失败只测「throws/returns false」，没测失败前后世界是否完整

831 失败 takeover 已写 state；836 失败创建留 `.gitignore`；853 失败 setup 留 home/profile；829 restore 的 sidecar basename 被篡改却曾「清洗后成功」。这些行为在「成功路径」测试中永远看不到。最小资产单位是**先建现场、注入失败、再断言磁盘与身份**，而不是继续加函数的返回断言。

## 四、这一次修复过程里追加的证据：新 guard 自己就是新风险面

E/F/G 的 reviewer 在实现和 `pnpm verify` 已经通过之后，仍连续指出了一批问题，其中有几类值得直接写进流程：

- 修 `v8` 的 navigation 时只改了 `navigation.ts`，`gates/structure.ts` 里还有独立的 gate-line 计算，直到 `on-demand.e2e` 才发现 v8 CURRENT 与 structure 对同一题给出不同答案。
- 新的 rerun 水位先只补了「旧 receipt 不能过」，却让 **新 session 的 receipt seq 小于旧 session 水位** 的合法 re-link 被错误拒绝；又让 **损坏 zstd 的 session log** 在 rerun 时抛错；再把 marker 截坏，则 `sessionId:null` 被误当成无水位而 fail-open。也就是说，一条「防旧证据」的修正引发了三种新的错误判定。
- `adoptionGuardsRejection` 在 malformed `conditions` 上抛；新加的 gate 调用点把它直接暴露成 gate 抛错。若只测 pending/未 pending 两种合法形状，必然看不到。
- `invalidatePresentEvidence` 删旧 receipt 时用了未做 containment 校验的绝对路径；logs 是 symlink 时会删外部文件。原实现没有这个风险，是修复自己新开的洞口。
- full `test:spec` 报 3 个红，修完后 `test:e2e` 又有 8 个红（其中 2 个是 BUG-853 合法收紧导致旧期望过时，1 个是更早 BUG-829 的旧测试一直没更新，4 个是负载下超时）。这些都不是 `pnpm verify` 会运行的。

所以「在修好旧 bug 后，先让 reviewer 从反例打一遍新 guard」的回报特别高。更便宜的是在写 guard 前就写出小决策表：旧/新、同/异 session、缺/坏 marker、symlink/正常、损坏/可读日志。**把新 guard 当新契约来测，而不是把它当修复的附属品。**

## 五、按「下一次能省多少事」排序的改进候选

### 1. 先做：把「跑过真正的受影响测试」变成 closeout 的硬证据（流程）

**本次证据**：32 个 `verify` gates 已经 PASS，`pnpm test:spec` 仍有 3 个失败；修完后 `pnpm test:e2e` 又有 8 个失败；最终才由 reviewer 和人工补跑发现。`pnpm verify` 的设计是结构/静态门禁，**不是**测试执行器；本地 pre-push 的 pack 路由也不含 e2e，CI 的 `test:coverage` 才覆盖全 lane。归档工具当前接受 `未执行的检查` 里写未跑。

**最小改动**：

- 为代码改动提供一个明确的 `pnpm verify:closeout`（或等价文档命令）＝ `verify` + `test:spec` + `test:e2e`；只有 docs-only 才允许裁掉后两者。不要让「verify 32 gates PASS」在总结中看起来等同于全部测试通过。
- 更机械：closeout 收据绑定 HEAD/tree hash 和实际跑的 lane，`openspec:archive` 对 contract change 检查这条记录；至少对 `未执行的检查: test:spec/test:e2e` 时给出红，而不是允许用「未执行」白名单换过关。
- 把 e2e 加入本地 pack pre-push 的 fast proof，或至少让完整本地 `verify:ci` 的说明和输出明确写明它会跑 e2e。今天它只在 full CI/coverage 里全跑。

### 2. 先做：给「成对 owner」一个共同语料，而不是各测各的（测试资产）

**本次证据**：838、842、844、847、850、856 的假绿都能归到「两个同规则实现只有一个被断言」。修法应继续消灭双写；在不能立刻合并的地方，资产侧也必须成对：

- 建一份 **owner-pair 清单**（例如 `writeBrief` ↔ `checkBrief`、`computeMetric` ↔ `computeWhatIfMetric`、`nextGate` ↔ `gates/structure`、`shell.ts` ↔ bash/egress/trace、`basisDigest` ↔ `research accept`）。每行至少有一条「同一 fixture 喂两边」的差分/roundtrip；有差异必须有一边改变判定。
- 把清单放进现有 `tests/lib/README.md` 或 `docs/engineering/testing.md` 的测试地图，而不是另起一个巨型 registry。每张修卡如果改双实现之一，要求同时写一个跨 owner 的永久回归（现有 `prove-red` 已经自然地要求「恢复旧行为变红」，只差把这类用例选进去）。
- 最便宜的第一批：shell 与真实 `/bin/bash` 的 shared corpus、brief writer/gate 的 `roundtrip`、host/client 的 numeric parity、v8 gate list 的 navigation/structure parity。

### 3. 下一批：fixture 用真实生产形状，不用手写的「差不多」对象（测试资产）

**本次证据**：844 的 v4 arguments、855 的多次 request/header 与坏 zstd、852 的 YAML 单引号/嵌套字段。**改一个共享 fixture builder 的收益大于补十个用例**：

- session event 必须从真实 v4 JSONL/经过同样的 JSON 序列化生成，`arguments` 永远是字符串；读回文件再喂 gate。
- 对 ingest/archive/session-log 的二进制/结构化样本，至少保留一个真实 golden 文件和其反例（坏 zstd、NFC/NFD 同名、带注释 YAML）。
- 如果某个 fixture 不能证明和生产者同形，把它列为「假绿风险」而不仅是测试缺陷。

### 4. 下一批：用「状态序列 + 不变量」补协议的盲区（测试资产）

**本次证据**：839–843、851、855 都是单命令各自正确、组合成漏洞。建议用已有 phase graph（run-protocol 的合法状态图）生成小规模的确定性序列：

- `rerun → present → publish`；`approve → reject → approve → block`；`H2 adopt → conditional_go pending guard → brief/final`；`review_route finalize → 修改 decision → compass/gate`；`retry exhaust → plural/singular select`；`default → lead preset 的 header 切换`。
- 每一步后断言**反向**关系：状态与 CURRENT/compass/projection 一致；gate 的结果等于从当前 authored truth 重新推导；任何「已经失效」的 receipt、guard、accept、预设都不再生效。
- 这类模型测试的价值是能覆盖下一条状态序列，而不是只覆盖已出现的那条。优先做 10–20 条带种子的序列（含 `block`/`superseded`/legacy v8 等旁支），不必先追求全枚举。

### 5. 下一批：每个新 guard 带「决策表 + 反例」；每个 gate 带 hostile-shape 共形测试（流程/门禁）

**本次证据**：runtime 水位、malformed marker、symlink deletion、malformed conditions、v8 gate-line 的回归都出现在修复之后的 review，而不是旧 bug 的 walkthrough 中。建议把这几条写进 bug-fix / review 的模板（已有步骤的强化，不是新制度）：

- 任何新 guard 的 PR 都写六格：**缺省 / malformed / 旧版本或旧身份 / 新身份 / 同 session & 新 session / 失败后重试**；治理 guard 还要测 symlink 与不可读输入。
- gate 永远返回 `{ok:false, errors}`，不把异常泄漏给调用者；对 `runGate`、brief/final/PEV 等共享一个「hostile artifact」小矩阵，一个坏对象同时喂给所有 gate，断言无 throw、无绝对路径。
- reviewer 第一轮读设计/补丁时先做 falsifier，而不是最后只看测试绿不绿；实现者的上下文压力最大，reviewer 的低上下文正是它的价值。

### 6. 顺手补齐：给 Round 1 的家族补 owner/asset/status 元数据（流程）

**本次证据**：`probes/analyze/defect-families.json` 的静态范围仍是 `BUG-337..BUG-424`；但 `escape-rate --families` 也会直接读卡片 frontmatter 的 `family`，所以 Round 1 的 10 个家族**并非看不见**——它们已经以 `live`、`owner: -`、`label` 等于 slug 的裸条目出现，firstAsset 也能从永久回归推出。真正缺的是这些新家族的 owner、asset、status 元数据，以及「每波结束把家族登记完整」的结账动作；否则 `--families` 只能列名字，无法直接当下一轮探针地图。

**最小改动**：把 810–856 的 10 个家族补进 `defect-families.json` 的 `families` 元数据（不改已有 337–424 的 bugs 映射，也不必重复 frontmatter 已有的 membership）；补一条 `escape-rate --families` 的 Round 1 fixture，确认 label/owner/asset 取自账本且不会出现裸 `live`。这个改动小，却能让下一轮选探针时有真实的分母和负责人。

### 7. 有余力再做：修复证明的机械摩擦（工具经济）

本次同时留下两类纯工具成本：E/F/G 因为三个 change 同批落地，`影响面` 只能把三套文件并集写给每个 change（reviewer 已把它记为 non-blocking，归属变粗）；`prove-red` 还需手工按卡切 reverse diff，`.trim()` 会在末尾空白 context 上两次切坏 patch（840 修过）。可考虑：

- 让 `closeout` 接受每 change 自己的 changed-files manifest，或者默认按 cluster 独立提交/归档，避免并集污染归属；
- 给「按卡的 reverse patch 生成」一个标准工具，并在嵌入前做 `git apply --check`，不用手工挑 hunk。

## 六、对下一轮的最短行动单

如果只能做三件事：

1. **`verify:closeout` 真正跑到 `test:spec` + `test:e2e` 并能被 archive 证伪**（先把「绿」说得诚实）。
2. **给最危险的双 owner 写 same-corpus 差分/roundtrip 测试**（shell、数值、brief/gate、nav/structure 优先；每一对只需一个真实借款，不需要新 gate 框架）。
3. **在每个新 guard 的 PR 里先写「缺省/畸形/异身份/旧证据」决策表，reviewer 第一轮就按表逐格打**（避免「修好的 bug 生出下一个 bug」）。

这三件都符合仓库现有的方向：把验证单位从「一个文件一个断言」抬到「一个契约两端的同一语料」，把一次性的检查表变成可重复的门禁，把审阅从收尾盖章变成提前攻击。无需它们就不做新的 writer、不改 vendor、不新增一套状态账本。

## 七、这篇研究没有产出的东西

- 没有创建新的 issue / bug / OpenSpec change；这些候选先作为研究结论保有，等待用户决定哪些值得升格。
- 没有重新跑一轮 47 个动态探针；本文用现有的 Round 1 报告、归档卡与 git 作为证据。
- 没有把任何未执行的测试写成绿；文中数字来自本次实际跑过的 `verify`、`test:spec`、`test:e2e` 和 reviewer 复现。
