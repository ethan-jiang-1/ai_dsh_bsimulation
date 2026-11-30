---
status: 调查中
opened: 2026-11-30
severity: P2
fix: none
---

# BUG-328: the conversation renders raw harness actions and host paths to the business reader

## 症状

### 现场

同一场评估，`对话` 标签（业务读者唯一能看到的进度面）。用户从屏幕上抄下来的实际内容：

```text
运行命令
List workspace root contents
读取
~/ai_dsh_bsimulation/runtime/harness-home/attachments/v1/files/e5/e5346d0e…/INPUTS.md
思考
There's no CURRENT.md, so load `start` skill. Let's also look at runs directory.
加载技能
start
失败
运行命令
Inspect runs and raw materials dirs
退出码 1
…
创建目标
```

一次 3 分钟的 H0 准备里，屏幕上呈现的是：工具动词（运行命令 / 读取 / 思考 / 加载技能 / 创建目标）、
**英文**动作描述、宿主绝对路径（`~/ai_dsh_bsimulation/runtime/harness-home/attachments/v1/files/<sha>/INPUTS.md`
——用户看到的是哈希目录，不是自己那份"INPUTS.md"）、以及"失败 / 退出码 1"。没有一句中文说明
"我在找什么、为什么、还差什么"。随后整段 H0 长文灌进来（见 BUG-327），中间没有任何可读的阶段简报。

### 契约 vs 实际

`docs/architecture/cockpit-copy.md`：

- 规则 1：**Translate the experience.** "Actions, states, help, errors, recovery copy … are Chinese in `zh`."
- 规则 9：**The model prose follows the same boundary.** "…user-facing prose: Chinese, with identifiers and enums English."
- 规则 10：main list 从不出现 PASS/FAIL 或 gate 名，工程行归 `技术明细` / Technical detail。

`presets/lead/preset.patch.yml` 的 persona 也写了："面向用户的文字用案件的交付语言……".

实际：工具 `description` 是英文（`List workspace root contents`、`Inspect runs and raw materials dirs`、
`Search filesystem for haitai BP content`），reasoning 是英文且被渲染到屏幕上，附件以宿主路径呈现，
错误只给"失败 / 退出码 1"。zh 会话里，业务读者看到的主体是英文 + 内部路径 + 工程动词。

## 根因

暂定（调查中）：三层都没管这条缝——

1. **模型**：bash/read 的 `description` 用英文写，reasoning 也是英文；persona 只有一句泛泛的
   "面向用户的文字"，没有点名"工具描述与阶段简报必须用交付语言"。
2. **客户端**：`对话` 直接渲染宿主的工具卡（工具名 + 描述 + 参数），没有把附件换成文件名、
   没有把内部路径折叠，也没有给业务读者一个替代的进度面（`决策` 只管 brief）。
3. **文案契约**：`cockpit-copy` 管的是客户端字典，没有一条覆盖"模型产出的工具描述 / reasoning"。

boundary：工程读者仍要能在 `轨迹`（或 `技术明细`）里看到原样命令与路径；`决策` 与右栏不受影响；
错误仍要可诊断（不能只留一句"出错了"）。

证伪：若同一条中文 persona 下，工具描述与 reasoning 稳定输出中文，则第 1 条不成立。

## 复现

1. 开一个 zh 的 Lead 会话（`runs/_run-settings.json` 的 `locale: zh`）。
2. 发一条需要读附件 + 找文件的输入（例如附 `INPUTS.md` 并说"来评估一下这个"）。
3. 看 `对话`：工具卡逐条出现，描述为英文，`读取` 显示宿主绝对路径，失败命令显示"退出码 1"。

无需改文件，正常一次 H0 即可重现。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 只审客户端字典的键与 CJK 字面量；模型产出的
`description`/reasoning 不在客户端 bundle 里，检查不到。`tests/contracts/executive-language.spec.mjs`
审的是 brief 的语言，不覆盖工具卡。所以这是**空间**缺口：没有任何检查面覆盖"会话流里的模型文案"。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-324 是同一受众的另一个面（标签栏里的轨迹），已单独成卡。

## 修好判据

- 永久回归: 待建 —— 一条回放/契约用例：zh 会话渲染出的工具描述与阶段简报为中文，附件显示为文件名而非宿主路径；最迟在 `已落修` 时存在
- boundary: `轨迹` / `技术明细` 仍保留原样命令与路径；`决策`、右栏、brief 排版不变；错误仍可诊断。

## 红绿证据

（待 `已落修` 时填：先红、后绿、变异 + 反向补丁。）

## 修复关联

（待 `已落修` 时填：fix change + 系统路径。）
