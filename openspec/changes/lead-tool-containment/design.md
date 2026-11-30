# Design

## Context

- smell 规则的唯一事实源在 `src/host/trace-log.mjs`（`SOURCE_FISHING_RE`、`BSIM_CLI_INVOCATION_RE`、`isProtectedBashWrite` 等已被 `trajectory-diagnose.mjs` import）；本轮把"是否 fishing"从裸正则升级为两个导出谓词，两侧共用。
- 观察侧（`installRuntimeToolObserver`）能拿到会话 `header.cwd`、resolved run、pack 根与 DSH_HOME；诊断侧（`analyzeSession`）从 session 事件的 `cwd` 捕获工作区。
- persona/skill 属模型可见 agent 平面；谓词属确定性软件平面。both。

## Goals / Non-Goals

- Goals：宿主 home 树内、已知根之外的搜索命令在运行时观察与事后诊断两侧都入账（`host-home-fishing`）；读产品自带包内文件不再误报；`start` 技能与 persona 声明缺材料先问人、搜索/读取的边界。
- Non-Goals：不在工具层硬封 bash 路径（宿主沙箱的职责）；不改 `bsim` CLI 豁免语义；不处理 read 工具对绝对路径的读取（人类显式给出的路径必须可读，无法与自找的路径机械区分——行为侧由技能/persona 约束）。

## Decisions

- `isSourceTreeFishing(text)`：先把 `node_modules/dsh-bizsim-pack…` 整段掩为占位符再测 `SOURCE_FISHING_RE`——包内自带文件是产品数据不是"源码树"；`vendor/dsh` 与其他 `node_modules` 维持入账。
- `isHomeFishingBash(command, {homeRoot, allowedRoots})`：命令含搜索原语（find/grep/rg/fd/ag）且展开 `~`/`$HOME` 后携带 home 树内、不在任何 allowedRoot 之下的绝对路径 → 入账。`cd <home> && find .` 因 `cd` 携带 home 绝对路径同被覆盖；相对路径搜索（工作区内）天然干净。
- allowedRoots 的传递：观察侧 `[session.cwd, run, packRoot(), DSH_HOME]`；诊断侧 `[session.cwd, runDir 及其父工作区（diagnoseRun）, packRoot(), DSH_HOME]`——两侧同一谓词，不再出现规则漂移。
- 新 smell id：`host-home-fishing`（warn，detail=命令）；probe CLI 与 `--strict` 无需改（smells 数组通用）。
- 行为侧：persona 启动路由行扩一句边界声明；`start` 技能第 1 步后插"材料缺失"分支（列缺项、请人给文件/路径、请求自由文本输入、禁止搜索）。谓词先行红（检测器当前对 home 扫描盲），行为侧文本由冻结 sidecar 与 presets.spec 结构断言锁。

## Alternatives

- 在宿主工具沙箱里封 `~`：不可行——沙箱属 vendor，且"人类显式给出的绝对路径必须可读"要求可豁免；提示层 + 检测层是这个边界的正确层次。
- read 工具对越界绝对路径也入账：拒绝——无法机械区分"用户刚给的路径"与"自找的路径"，会把合法边界打成 smell；边界留给行为层与 home 搜索类。
- 每个调用点各自写正则（维持现状的双拷贝风险）：拒绝——诊断与观察的规则必须同源，否则下一条 smell 规则又会漂移（本次 false positive 的根源之一）。

## Risks / Trade-offs

- `isHomeFishingBash` 依赖 shell 文本的启发式（路径抽取）：以"三条现场命令必中、工作区/附件/相对路径必不中"的用例钉行为；未来新的搜索原语按需扩 `HOME_SEARCH_RE`。
- 诊断导出 ZIP 在异地机回放时 `os.homedir()` 可能不是原 home：`--zip` 场景 allowedRoots 以诊断机已知根为准，跨机场景该 smell 可能漏报——记录为限制（诊断侧）；同机取证（probe 的主场景）不受影响。
- persona 字节增长（≈+110 bytes → lead patchBytes ≈5650/6200）：预算内。

## Migration Plan

- none: smell 类新增向后兼容；旧日志不重写。

## Open Questions

- none
