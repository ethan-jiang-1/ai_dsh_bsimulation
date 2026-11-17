# Design

## Context

L1 接手评估（2026-11-17，HEAD 9b2225a）给出仅有的两个黄，见卡
`2026-11-17-release-facts-gate`：版本字面量在 7 处 prose 载体无闸门；
README `no workspace resolved` 行建议裸 `--workspace`，而 `bsim status` 是
run-local 零旗标（`scripts/bsim/args.mjs` 拒绝未知旗标并点名 allowed）。
手册（生成物）的版本/安装包/SHA/基线行已由 `artifactManifestProblems`
（checks/release/artifact-manifest.mjs:55-76）经 release gate 把守
（D64/D126 的机制面）。

## Goals / Non-Goals

Goals：升版时每一处手改字面量由 `pnpm verify` 点名；README 排障行与 CLI
事实一致并有契约测试；下一版升级从"靠人记 checklist"变成"闸门逐文件点名"。
Non-Goals：不生成 README；不改 `bsim status` CLI；不重切 `_dist/`（本改动
不触 `packages/bizsim-pack/`，lag gate 保持绿）；不打 tag、不发 npm。

## Decisions

1. **检测器，不生成 README。** 手册走"生成+闸门"因为它整体是交付物；README
   是叙事文档，接生成管道会引入第二写入方并吃 doc-contract 的行数预算
   （README ≤130 行）。补一个 release gate 行正好兑现 export-dist.mjs:398
   已自称的"由 pnpm verify 校验"承诺。
2. **65-release 的检查保持弱（包含当前版本字符串）。** 强锚定"working cut
   is X"句式会在打 tag 后的 prose 改写时误红；弱检查抓住主要失败模式
   （升版后整段忘更），历史叙述不受影响。
3. **不加第 15 个 mutant。** 负例单测承担先红证明；mutants 名单是文档语法
   语料的标准缺陷，本检测器的失效模式由负例直接覆盖。
4. **CLI 不改。** `status` 零旗标是 run-local 设计（67 §4.1）；README 行对齐
   手册第 365 行与 CLI 错误消息（workspace.mjs:108 已点名三条合法路径）。
   gap-audit P0-6 前例改 CLI 是因为 spec 要求 `list --workspace`；此处无该
   spec 要求。

## Alternatives

- 生成 README 安装小节（`<!-- generated -->` 标记块）：输在第二写入方 +
  行数预算 + 叙事文档不适合部分生成。
- 让 README 命令用 `$(ls _dist/*.tgz)` 之类的动态形式：输在收件人复制粘贴
  会碎，且手册是给非开发者的，README 与手册必须同形。
- 给 `bsim status` 加 `--workspace`：输在与 67 §4.1 的 run-local 设计相抵，
  且会造出第二条 workspace 解析路径。

## Risks / Trade-offs

- 弱 65 检查只能抓"完全没提新版本"，抓不住"提了但句子错"——接受：句子级
  正确性是人的判断，闸门只兜机械可查的。
- gate 对 README 的 tarball 名检查在"历史章节合法提及旧版 tarball 名"时会
  误红——README 现状不含此形态；若未来出现，把检查范围收窄到安装小节即可
  （错误消息已点名文件，改起来是一处）。
- 新 gate 行让 verify 的 gate 数加零（行进现有 release gate，不新 gate），
  verify 输出形态不变。

## Migration Plan

无数据/CLI 迁移。落地即生效：现树绿（三个载体都陈述 0.5.6）；下一次 bump
起由闸门接管。
