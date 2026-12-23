---
topic: recurring-bug-prevention
intent: 为「历次防漏沉淀为何收效有限」提供可复现的实测计数——243 张在盘卡、32 道门禁、四本基线、eval 与账本资产；只记录事实与命令，不给方案
---

# 实测证据台账（2026-12-23，只读）

> 边界：全部为只读读取与 git 计数；**未运行任何门禁、测试或探针**。测量时工作树为 clean。
> 外部材料（pstack 04）不在本文件范围内。

## 1. 在盘卡库存（`_backlog/_archive/bugs/`）

```sh
ls _backlog/_archive/bugs/*.md | wc -l                     # 243
```

| 项 | 值 |
|---|---|
| 卡数 / id 段 | 243 张，BUG-878..1129（252 个号位中缺 9 个 id） |
| `opened` | 2026-12-21（60）/ 12-22（21）/ 12-23（162） |
| severity | P0 **49**、P1 **157**、P2 37 |
| `source` | contract **216**、toolchain 18、gate 8、audit 1、**runtime 0、e2e 0** |
| status | 已修 239、不修 4 |
| family | 非 `none` 205、`none` 38、缺失 0；**44 个不同值** |
| 小节完整性 | `症状/根因/复现/本该红的检查/修复编组/修好判据/红绿证据/修复关联` **243/243 全在** |

## 2. 发现渠道与严重度（门禁到底抓到了什么）

| source | P0 | P1 | P2 | 合计 |
|---|---:|---:|---:|---:|
| contract（合同定向探索） | **42** | 137 | 37 | 216 |
| toolchain | 6 | 12 | 0 | 18 |
| gate（既有门禁当场拦住） | **1** | 7 | 0 | 8 |
| audit | 0 | 1 | 0 | 1 |
| runtime / e2e | 0 | 0 | 0 | **0** |

- 探索式打猎（contract + audit = 217 张，**89.3%**）贡献 **42/49 个 P0（85.7%）**。
- 8 张 `source: gate` **全部是门禁自身的缺陷**：`BUG-1114`（lint 规则集数值严重度被强转）、
  `BUG-1116`（hygiene `ls-files` quotepath 跳过非 ASCII）、`BUG-1121`（coverage gate NaN floor）、
  `BUG-1122`（版本子串匹配）、`BUG-1123`（vendor gitmodules URL 子串绕过）、
  `BUG-1124`（surface 例外覆盖兄弟前缀）、`BUG-1125`（terms 标记全局 HTML 注释绕过）、
  `BUG-1126`（lint 原生配置丢 rust 规则）。**没有一张是「门禁抓到了产品 bug」。**
- `runtime` 为 0：没有任何一张在盘卡来自真实用户或运行态报障。

## 3. 沉淀单位：family 与永久回归都按波次切碎

- 44 个 family 值中 **42 个以 `round<N>-` 开头**，覆盖 **201/243** 张卡；`none` 38 张；
  唯一与波次无关的具名 family 是 `placeholder-field-semantics`（4 张）。
- **没有任何具名 family 跨两个日期**；唯一跨日的是 `none`（12-22 与 12-23）。
- 「复发」在 243 张卡里出现 **0** 次；「同类」10 次（9 张卡）；**196/243** 张卡正文引用了别的 BUG id
  （其中 62 张引用了已不在盘的 BUG-001..876）。
- 永久回归：**103 张卡的回归落在 16 个 `roundN-` 命名的测试文件**里——
  `round7-gates-and-unit.spec.ts` 16、`round4-field-semantics.spec.ts` 16、
  `round7-cli-truth.e2e.ts` 14、`round7-host-fences.spec.ts` 13、
  `round7-cockpit-and-client.spec.ts` 11、`round2-parser-budgets.e2e.ts` 8、
  `round1-numeric-truth.spec.ts` 5、`round2-projection-truth.spec.ts` 5 …
- **跨日期同机制确实存在**，只是被命名切碎（去掉 `roundN-` 前缀后按机制聚合）：

| 机制 | 卡数 | 跨的日期 |
|---|---:|---|
| 「同一条规则有第二个 owner，各自实现」（case truth） | 43 | round2(14, 12-21) + round3(29, 12-21) |
| shell/bash 守卫与真 bash 的 parsegap | 20 | round3(7, 12-21) + round6(9, 12-23) + round7(4, 12-23) |
| 不可信输入解析边界（正则回溯 / 无预算上界） | 18 | round3(10, 12-21) + round6 pdf(4, 12-23) + round6 ooxml(4, 12-23) |
| gate 占位符 / 列查找（共享谓词逐调用点自愿采用） | 9 | round4(4, 12-22) + round6(5, 12-23) |
| 静态门禁自身可绕过（文本正则代替绑定解析） | 9 | round6(9, 12-23) |

  可直接核对的跨日期样本：shell 守卫 `BUG-910`（12-21，`round3-shell-guard-bash-semantics`）与
  `BUG-981`（12-23，`round6-shell-guard-parsegap`）根因同为「手写 tokenizer 与真 bash 不一致」；
  PDF 解析 `BUG-928`（12-21，`round3-untrusted-parser-bounds`）与 `BUG-1016`（12-23，
  `round6-pdf-parser-bounds`）根因同为「未闭合结构导致正则回溯至末尾」。
  **注意**：`case-truth-hardening` 的 43 张卡全部在 12-21 同一天（round2 + round3），所以它是
  「同一机制被切成两个 family」，不是「跨日期复发」——上表按日期如实区分。

## 4. 「本该红的检查」：100% 填了，但漏的是覆盖度

- **243/243** 张卡都有 `## 本该红的检查`；命名了具体测试/门禁路径的只有约 55 张，且这些路径
  **全部存在于磁盘**（0 个失效指针）。
- 用宽松正则 `/(既有|已有|现有)[^\n]{0,40}(回归|测试|spec|覆盖)/` 在该小节里命中 **50 张**（20.6%）；
  抽样核对三张确为「既有回归太窄」：
  - `BUG-1013`：「现有创建测试只覆盖目标不存在或非空目录的情形，未覆盖"预存空目录 + 回调失败"与
    "symlink 指向外部空目录"」
  - `BUG-1020`：「现有 `trajectory-diagnose` 测试只使用浅层结构事件，缺少深层嵌套 JSON 负载的
    fail-safe 回归测试」
  - `BUG-994`：「现有 `writeTransaction` 测试均为互不相同的目标路径，未覆盖别名/重复目标的
    `append: true`」
  → 复发机制不是「没加回归」，而是**上一轮回归的输入空间太窄**。
- 主题聚类（多标签）：断言缺口/只测正控 141、CLI 契约 31、路径与符号链接 30、跨读取面一致性 26、
  不可信解析预算 23、状态组合矩阵 23、占位符与字段语义 22、shell 差分语料 21、故障注入与回滚 20、
  静态门禁可绕过 16、原型键与 fail-open 14。

## 5. 修复落点：产品 vs 元层

- `## 修复关联` 指向 `packages/bizsim-pack` 的：**213/243（87.7%）**；
  指向 `checks`/`tools`/`probes`/`tests` 的：**30/243（12.3%）**。
- 提到 `vendor/dsh` 的卡 **14** 张；提到 `presets/`/`skills/`/`scaffold/` 的卡 **5** 张
  （`BUG-957`、`BUG-958`、`BUG-1011`、`BUG-1050`、`BUG-1061`）。
- 模型可见资产规模：5 个 preset patch + 12 个 `SKILL.md` + scaffold，合计 **2,275 行**。

## 6. 门禁、基线与账本

```sh
node --input-type=module -e 'const m=await import("./checks/gates/index.ts");console.log(m.GATE_LIST.length)'
```

- `GATE_LIST.length === 32`，并被 `tests/checks/verify/local-gates.test.ts:132` 冻结
  （超限即红，提示「retire or merge instead of bloating meta-gates」）。
- `checks/quality/gate-red-proofs.json` 与 32 道门禁一一对应；红证只校验**测试标题字符串存在**
  （`gate-red-proofs.ts:39-46,104-110`），从不执行。
- round6 的 9 张 `static-gate-bypass` 卡**全部发生在已有红证的门禁上**。
- 四本基线（`coverage-baseline.json` / `mutants/baseline.json` / `complexity-budget.json` /
  `lint-ruleset.baseline.json`）由 `baseline-guard.ts` 对 git base 单向比对；放松出口是
  `BSIM_ALLOW_BASELINE_RELAX="<reason>"`，**一次性把全部放松降级为 warning**
  （`baseline-guard.ts:498,512-518`）。
- 豁免 schema 只有 `{reason, remove}`（`coverage-gate.ts:17-30`），**无到期日、无 owner**；
  唯一活债是 `complexity-budget.json` 的 `pev.ts::checkPev: 57`（裸数字）。
  当前 `coverage-baseline.json` 的 `exempt` 为空、166 个文件里 `ignore` 条目为 0。
- 行内抑制全仓禁止（`static-shapes.ts:152-184`）；`故障注入` / `fault-injection` 在 `checks/`、`tools/`
  中**零命中**。
- 账本类资产全部是 `show`：`probes/analyze/escape-rate.ts:5-9`（"not a repository gate"）、
  `probes/e2e/consistency.ts:5`（"an on-demand diagnostic, not a gate"）、
  `docs/engineering/evaluation.md:76-82`（`probes/analyze` 不阻塞）。
- `escape-stats.json`：`recentDailyBuckets` **停在 2026-12-21**，`historicalRollup` 全 0；
  全期 `familyMapped` 362 / `familyUnmapped` **504（58%）**；`byFamily` 出现 64 个键而
  `defect-families.json` 只注册 23 个（`bugs` 映射 88 条）。
- 门禁与资产的只增曲线（按日期取 `git rev-list -1 --before` 后的树计数）：

| 日期 | `checks/gates` 文件 | `tests` 文件 | `docs/*.md` 行 |
|---|---:|---:|---:|
| 2026-11-01 | 14 | 137 | 3131 |
| 2026-11-15 | 22 | 247 | 3989 |
| 2026-12-01 | 26 | 319 | 4479 |
| 2026-12-15 | 36 | 439 | 4907 |
| 2026-12-23 | 37 | 490 | 5052 |

  git 全史只删过 2 个门禁：`ledger-routing`（12-04）、`openspec-version`（10-22）。

## 7. 概率轨道（`probes/eval` 与模型可见资产）

- `repeat >= 3` 由 `validateEvalManifest` 强制（`stats.ts:131-134`）；`passAtK`/`passPowK` 为 bigint 精确
  无偏估计（`stats.ts:35-82`）。
- 负向控制强：每个切片 No-op 必失败 + Gold 必通过，否则整轮抛错（`run.ts:594-628`）；oracle 自检另有
  5 个反向用例（`oracle.ts:770-850`）；套件含 2 条 over-refusal 反例与 3 条 metamorphic 变体。
- **无方差 / 置信区间 / inconclusive**：`grep -niE "variance|confidence interval|bootstrap|wilson|inconclusive|noise"`
  在 `probes/eval/*.ts` 零命中；`summarizeSliceTrials` 只给点估计（`stats.ts:281-308`）。
- **无预注册门槛**：`conditionalNfr` 算了不比较（`stats.ts:459-467`）；无 judge 实现
  （`grep judge probes/eval/run.ts` 零命中），judge 校验器为未实现的东西守门（`stats.ts:113-148`）。
- **原始 transcript 不留存**：trial 目录在 `finally` 里 `mat.cleanup()` 删除（`run.ts:804-806`），
  报告只留派生字段（`run.ts:931-943`）。
- 无 key 时 `SKIP` 且 **exit 0**（`run.ts:875-882`）；`grep probe:eval .github/workflows/*.yml` 零命中。
  盘上只有两次报告：`runtime/evals/2026-11-29T09-50-02-openrouter`、
  `runtime/evals/2026-11-29T10-18-37-openrouter`（单例、n=3）。
- 路由：`tools/dev/lane-router.ts:127` 把 `packages/bizsim-pack/**` 整体路由到 `pack` 档
  （`verify --strict-warnings` + `test:spec` + `test:e2e`），**无 eval 档**；唯一硬门禁是
  `surface-source` 字节快照（`surface-source.ts:28-46`）。
- 候选可见输入的考场词实测：23 个 `case.json` 的 `prompt`/`initialFiles` 无
  `eval/test/judge/score/benchmark/grade/oracle`，仅 4 条含普通英文 pass/fail。

## 8. 复现命令

```sh
# §1–§5 的卡级分布（frontmatter、小节、永久回归路径、修复关联落点）
node -e '
const fs=require("fs"),path=require("path");
const dir="_backlog/_archive/bugs";
for(const f of fs.readdirSync(dir).filter(f=>f.endsWith(".md"))){
  const t=fs.readFileSync(path.join(dir,f),"utf8");
  const g=(re)=>(t.match(re)||[])[1]||"?";
  console.log(f, g(/^opened:\s*(\S+)/m), g(/^severity:\s*(\S+)/m), g(/^source:\s*(\S+)/m), g(/^family:\s*(\S+)/m));
}' | sort

# family 是否跨日期
node -e '
const fs=require("fs");const fam={};
for(const f of fs.readdirSync("_backlog/_archive/bugs").filter(f=>f.endsWith(".md"))){
  const t=fs.readFileSync("_backlog/_archive/bugs/"+f,"utf8");
  const k=(t.match(/^family:\s*(\S+)/m)||[])[1]||"none";
  const d=(t.match(/^opened:\s*(\S+)/m)||[])[1]||"?";
  (fam[k]=fam[k]||new Set()).add(d);
}
console.log(Object.entries(fam).filter(([,v])=>v.size>=2));'

# 永久回归落在 roundN- 文件的计数
grep -ho "永久回归:.*" _backlog/_archive/bugs/*.md | grep -c "round[0-9]-"

# 「本该红的检查」里的「既有回归太窄」
grep -l "## 本该红的检查" _backlog/_archive/bugs/*.md | wc -l
awk '/^## 本该红的检查/,/^## 修复编组/' _backlog/_archive/bugs/BUG-994-*.md

# 门禁数与冻结
node --input-type=module -e 'const m=await import("./checks/gates/index.ts");console.log(m.GATE_LIST.length)'
grep -n "GATE_LIST.length <= 32" tests/checks/verify/local-gates.test.ts

# 只增曲线
for d in 2026-11-01 2026-11-15 2026-12-01 2026-12-15 2026-12-23; do
  sha=$(git rev-list -1 --before="${d}T23:59:59" HEAD)
  echo "$d gates=$(git ls-tree -r --name-only "$sha" -- checks/gates | wc -l)"
done
git log --diff-filter=D --name-only --pretty=format:"%ad" --date=short -- checks/gates
```

## 9. 边界

- 在盘卡只覆盖 BUG-878..1129；BUG-001..876 只有 `ledger.json` 的 id 段与 `escape-stats.json` 的聚合桶，
  **没有正文**，因此卡级主题分布与复发链路无法回溯到那 866 张。
- 所有「门禁会红/绿」的判断来自读取门禁与 CI 接线，**不是观测到的运行结果**。
- §4 的 50 张是宽松正则命中；更严格的人工读法约 14 张。两者都指向同一机制（上一轮回归的输入空间太窄），
  但精确比例不应被当作指标使用。
