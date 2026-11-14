---
topic: artifact-grammar
intent: 修复波之后 bug 仍在文档/路径/身份边界出现；回答这是测试资产问题还是产品协议缺语法，以及下一步该建什么
---

# 产物协议：从判例法到文法

## 0. 结论先行

这个产品交付的是**一组文档**（GOAL、CURRENT、BASIS、ASSESSMENT、FINAL、PLAN、
PANEL、BRIEF、ledger、receipt）。它们其实是一门小语言：有块结构、标题、表格、路径、
身份。**这门语言的文法从来没有被写成一份规范。**

它是以**判例法**的方式长出来的：每出一次事故，就往出事 gate 所属的 capability 里
加一条 requirement（"fenced text 不算 structure"、"顶层 outcome 块"、"header 大小写
不敏感"）。现在这样的结构类 requirement 有 14 条，散在 7 个 capability 里；解析入口
有 35 个；`md.mjs` 只有 130 行；夹具 9 个、全部是合法文档，非法文档语料是 0。

测试资产照着判例法长：一条判例一个用例。于是测试恰好采样了**已经发生过的事故**，
而探索测试是唯一在采样**文法空间**的人。它当然总赢。

下一台阶不是"更多用例"，是**把文法写一次、用一个解析层执行、用一份语料采样**。
规则一句话：**语法类 bug 只加文档，不加测试。**

## 1. 上一台阶有效，但只管到语义

已经落地的三件事都值得保留：

- 可观察断言（入口/看到/反例）——管"完成"的定义；
- 车道 + 真入口 + 红绿证据 + `prove-red`——管"证据为真"；
- 每文件覆盖账本——管"覆盖不是总分"。

它们解决的是**语义层**：这个功能在正常文档上是否成立、证据是否真。它们不解决**语法
层**：什么样的文本才算一个 section、一个表、一个合法目标。语法层没有 owner，所以每
次都靠事故来发现。

## 2. 本轮 7 张卡的共同形状：不是三个原语

我上一版的读法是"文本结构 / 路径包含 / 原子写"三个原语。再往下一层看，它们是同一个
东西的三个面：**判据在解释一份文档或一个身份，而"解释"没有文法。**

- BUG-068：`## X` 出现在 fenced block 里也算 section——"section"没有定义。
- BUG-069：outcome 头出现在任何位置都算——"头"没有定义位置。
- BUG-072：header 比对大小写——"头"没有定义大小写。
- BUG-073：case 目标可以是 run-set 根——"目标"没有定义身份。
- BUG-074：同名 case 在另一个 workspace 也算——"身份"没有定义作用域。
- BUG-071：写到 symlink 目标——"写"没有定义边界。
- BUG-070：写一半——"写"没有定义事务。

它们的失败模式不同，但成因相同：**同一份文档被每个 gate 用自己的方言解释。**

## 3. 文法在哪里：已成为判例法

证据（复算见 [evidence](2026-11-14-grammar-evidence.md)）：

- 结构/格式类 requirement **14 条，散在 7 个 capability**（cockpit、distribution、
  expert-panel、host-boundary、legacy-runs、run-gates、run-protocol）。只有 1 条
  （"A gate reads document structure, not fenced text"）是事故之后补的，其余是从
  语义 requirement 里顺带长出来的。
- gate 里 **35 个解析入口**（`sectionTable` / `hasSection` / `sectionBody` /
  `topHeaderValue` / `headerValue` + 局部正则），而底层 `md.mjs` 只有 130 行。
- `has()` 仍是全文子串（43 个调用点）；围栏感知只在新加的 `hasSection`/`hasLine` 上。
  于是同一概念有两个词汇表，没有任何东西规定新检查该用哪个。
- 夹具 **9 个文件**（bp/brief/page），**非法文档语料 0**；测试里 "duplicate
  heading" 0 个文件、"casefold" 0 个、"fence" 4 个（还都是这次事故补的）。

这不是"测试写得少"。这是**规范没有可执行的语法**，于是只能靠事故补。

更直接的证据是杀伤率：在当前树上注入 8 个同族缺陷，**全车道只杀掉 7/8**。活下来的两个
（围栏内的表格、header 大小写）恰好都是"同一条规则在相邻构件上"——规则只在事故点成立。
详见 [mutation audit](2026-11-14-mutation-audit.md)。

## 4. 为什么探索总赢

判例法的样本空间 = 过去的事故。文法空间的样本 = 所有结构组合（围栏、重复标题、大小写、
CRLF、BOM、转义管道、嵌套表、兄弟前缀、symlink、跨 workspace）。

探索测试做的事，本质是**用人类直觉采样文法空间**。资产如果只覆盖判例，那么每一次
探索都会命中一个"没判过"的组合——不是探索强，是资产的范围被判例法限定了。

一个可量化的旁证：74 个 BUG 里 64 个是最近 4 天开的。这不是质量突然变差，是探索强度
变了。**bug 数量度量的是发现强度，不是缺陷率**。

那上一轮改善到底有没有效？有，但**体感上的度量选错了**：

- 上一轮打的是 client 异步那一族（模块图 + 真入口）；本轮 7 张卡里 client 异步 **0 张**
  ——它确实奏效了。
- 但它奏效的方式是"那一族不再复发"，而不是"bug 总数下降"。总数由探索强度决定，所以
  改善被噪声吞掉了。
- 唯一能显示改善的指标是**杀伤率**：同一组注入缺陷，修之前有几个被杀、修之后有几个。
  这个数字现在才第一次有（7/8）。没有它，"改善的空间"只能靠感觉。

## 5. 修复波本身是证据：做对了三件，缺了一件

四个修复 change 我逐个看了 diff：

| change | 做对的 | 没做的 |
|---|---|---|
| `gate-section-fence` | 真正的 parser seam：`fenceFlags` + `hasSection`/`hasLine`；并写了一条 spec requirement | `has()` 保留，词汇表一分为二；没有写"section 的语法"，只写了"fence 不算" |
| `case-identity-containment` | 新 helper `assertCaseTarget`，**7 处采用**；身份边界集中 | 仍不覆盖跨 workspace 同名（publish 用相对路径比较） |
| `brief-write-integrity` | 事务写 + 可注入 `rename` 的故障点（测试可注入） | 写在 `brief-render` 内部，不是共享 writer；其余 25 处 `writeFileSync` 不变 |
| `document-header-identity` | 两处都修了 | 逐点修补，没有抽 header 词法 |

一句话：**每个 fix 都在自己那一格做了一件对的事，但没有一份"文法"告诉下一格该长什么样。**
修复的验收问题是"症状没了吗"，不是"文法多了一条吗"。这就是判例法继续生长。

## 6. 下一台阶：文法 + AST + 语料

三个 change：

**A. `artifact-grammar-spec`——把文法写一次。**
一份规范（进 spec，不进散文）：文档 = 块序列；块 = 标题/表格/段落/围栏；section = 围栏
外的标题；同名 section 的处理；表格 = 表头 + 分隔行 + 行，列按表头名；header 的键与大小
写；路径与身份（case 根、run-set 根、workspace、receipt）；写入的事务边界。已有的 14 条
判例改写成"由文法导出"的用例，不删历史。

**B. `document-ast`——一个解析层，gate 只读 AST。**
`md.mjs` 长成 `document.mjs`：解析一次，返回块树；`sections`/`tables`/`headers` 是查询，
不是正则。gate 里 35 个解析入口收成一个；加一条 lint：gate 不得 `split('\n')` 做结构判断。
结构判断只有一种写法，绕过就红。

**C. `grammar-corpus`——用文档采样，不用用例采样，并带杀伤率基线。**
`tests/fixtures/grammar/<artifact>/{valid,invalid}/`，每个非法文档带一个期望规则 id；
一个 spec 车道用例遍历语料。**每个语法 bug 的修复只加一份文档**；判例测试被语料吸收后
删除。语料是可以在事故发生前写的——这是它和判例测试的根本区别。

配套一份**可重跑的杀伤率基线**：10 个左右的规范 mutant（围栏标题/围栏表格/重复标题/
header 大小写/兄弟前缀/symlink/run-set 根/跨 workspace 同名/半写/非事务写），一条命令
输出"杀几个"。这是"改善有没有体感"的唯一诚实答案：基线 7/10 → 目标 10/10，之后每次
都能量。

非目标：不写完整 Markdown 解析器（只覆盖产品用到的子集）；不改产品行为；不追求覆盖率数字。

## 7. 淘汰与保留

**淘汰**：
- gate 内的逐点结构谓词（`has('## ...')`、局部 `split('\n')` 正则）；
- 判例式结构测试（被语料吸收后删除）；
- 对 prompt/skill 文本的正则断言；
- `has()` 作为结构谓词的用法（保留为散文检查，或直接改名为 `mentions()`）。

**保留**：车道、真入口、红绿证据、`prove-red`、每文件账本、四个修复 change 的成果。

## 8. 可证伪点

1. 若文法 + 语料落地后，下一次探索仍在**语法层**找到新缺陷：是语料不全，加文档；若连续
   两次同型，说明文法本身太模糊，改文法。
2. 若语料里超过 20% 的非法文档无法从文法推导：文法失败，不要用测试兜。
3. 若 lint 的绕过白名单超过 5 条：AST 的签名不对，改签名。
4. 若语料套件超过 1 秒：放错车道（它应在 spec 车道）。
5. 若六周后"同一族复发"没有下降：整个判例→文法的判断错了，回到逐案修复并承认现状。

## 9. 与既有研究的关系

- [test-asset-fence](../../_archive/research/2026-11-13-test-asset-fence/README.md)：成本。
- [dsh-test-strategy](../../_archive/research/2026-11-13-dsh-test-strategy/README.md)：形状。
- [why-bugs-escape](../../_archive/research/2026-11-13-why-bugs-escape/README.md)：完成标准。
- 本文：**协议文法**。前三条解决"证据真不真、贵不贵"，本文解决"证据采样的空间对不对"。

## 10. 结果（2026-11-14 收口）

三个 change 全部落地并归档：

- 文法一次写成：`docs/design/85-artifact-grammar.md` 的 `G1`–`G20`，一条
  `run-gates` requirement，14 条历史结构 requirement 逐条标为"导出/判例"。
- 一个解析器：`src/lib/document.mjs`；`md.mjs` 变门面；六个重复的行寄存器扫描器
  （decisions / ledger / assessment / final / sources / basis）退役；`panel` 的
  标题与键读取收口；新门禁 `document-only` 禁止在 gate 里重新推导结构，白名单为空。
- 一份语料 + 一条基线：`tests/fixtures/grammar/`（3 个 artifact、6 条拒绝规则各一份
  非法文档、各 artifact 一份合法文档）；`pnpm test:mutants` 十个规范 mutant **10/10**
  被杀（起点 7/8；M9 兄弟前缀第一次仍幸存，补了包含矩阵才被杀）。

门禁：`pnpm test` 164 文件 / 0 fail，`pnpm test:coverage` PASS（88 个产品文件），
`pnpm verify:fast` 16 gates PASS，`pnpm openspec:check` PASS。

下一台阶的度量已经就位：六周后看"同族复发率"是否下降；基线暂不进提交路径，进
release/pre-push 由下一张卡决定。
