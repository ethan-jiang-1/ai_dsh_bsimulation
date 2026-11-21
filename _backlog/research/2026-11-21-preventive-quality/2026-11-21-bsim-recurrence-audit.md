---
topic: preventive-quality-bsim-recurrence-audit
intent: 审计本仓 174 张归档缺陷（尤其 2026-11-16..19 后棘轮 100 张）的复发链，并用 HEAD 50a8749 只读源码探针验证当前仍然存在的同源结构缺口
---

# 本仓缺陷复发链与 HEAD `50a8749` 源码实证审计

## 一、为什么说“前期治理做对了，但还没止血”

本仓此前已经历两轮高质量的测试与治理改造：

- `2026-11-13`：[why-bugs-escape](../../_archive/research/2026-11-13-why-bugs-escape/README.md) 与 [dsh-test-strategy](../../_archive/research/2026-11-13-dsh-test-strategy/README.md) 落地了四车道、`prove-red` 与可观察完成标准；
- `2026-11-14..16`：[artifact-grammar](../../_archive/research/2026-11-14-artifact-grammar/README.md) 与 [governance-ratchet](../../_archive/research/2026-11-14-governance-ratchet/README.md) 落地了 `CHARTER.md` §4/§7/§12、`document.mjs`（G1–G20）、`document-only` 门禁与 14 个规范 mutant。

但实盘统计 `_backlog/_archive/bugs/` 全部 **174 张归档缺陷卡**（`BUG-001`..`BUG-183`，含早期日期命名卡）的立卡日期分布：

| 日期区间 | 立卡数 | 所处阶段 |
|---|---:|---|
| `2026-11-02`..`11-04` | 9 | 早期审计与试点 |
| `2026-11-12`..`11-14` | 64 | 前三波探索（催生 `why-bugs-escape` / `artifact-grammar` / `governance-ratchet`） |
| **`2026-11-16`..`11-19`** | **100** | **治理棘轮与产物文法落地之后**：11-16（19）、11-17（21）、11-18（40）、11-19（20） |
| 无 `opened` 旧卡 | 1 | 早期归档卡 |

**核心观察**：前期治理成功阻止了“半截子归档”和“旧样本回退”，但它没有阻止探索测试在 **4 天内连续挖出 100 个相邻缺陷**。把 `BUG-084`..`BUG-183` 按修复契约家族归并，会发现它们并不是 100 个随机意外，而是高度集中在 **7 条可指认的结构性复发链** 上。

---

## 二、七条复发链与 HEAD `50a8749` 实证探针

下表与各分节严格区分 **历史已修**（已归档卡，不重报为未修缺陷）与 **当前源码缺口**（对 HEAD `50a8749` 读源 + 只读内存探针证实，说明“按卡修完旧点位后，同类义务为什么仍会漏给下一个入口”）。

### 链 R1：CLI 参数解析与路径角色校验分散（`args.mjs` × 14 个命令）

- **历史已修链**：`BUG-084/093`（nested home inside `~/.dsh`）→ `BUG-149`（`setup` 无值 `--port` 变成 `1`）→ `BUG-169`（`adopt` 缺位置参数时 `--move` 删 cwd）→ `BUG-170`（布尔 flag 吃掉下一个位置参数）→ `BUG-171`（`list`/`index` 把 run dir 当 workspace）→ `BUG-172`（无值 `--workspace` 被静默忽略）。
- **结构成因**：`packages/bizsim-pack/scripts/bsim/args.mjs` 维护了一份全局 `BOOLEAN_FLAGS` 集合（L4–8），与各命令自己的 `allowFlags(...)` 完全脱节；且 `parse(argv)`（L10–29）对无值 flag 返回 `true`，把“区分布尔/字符串/整数/路径角色”的义务推给了每一个命令文件。
- **HEAD `50a8749` 只读源码与探针实证**（`node --input-type=module` 内存调用 `parse()` + 静态扫描 `packages/bizsim-pack/scripts/bsim/commands/`）：
  1. **14 个命令文件仍在直接读 `flags.<name>`**，绕开了 `requireText` / `optionalText` 保护；
  2. `packages/bizsim-pack/scripts/bsim/commands/ledger.mjs` L102 把 `flags.events` 当布尔开关，但 `'events'` **不在 `BOOLEAN_FLAGS` 中**；实测 `parse(['--events', '/tmp/case'])` 返回 `{ positional: [], flags: { events: '/tmp/case' } }`（吃掉位置参数，与 `BUG-170` 同源）；
  3. 实测 `parse(['--port'])` 返回 `{ flags: { port: true } }`，`Number(true) === 1`；`packages/bizsim-pack/scripts/bsim/commands/start.mjs` L19 仍直接 `Number(flags.port)`（与 `BUG-149` 同源），`packages/bizsim-pack/scripts/bsim/commands/ledger.mjs` L125 仍直接 `Number(flags.tail)`；
  4. 实测 `parse(['--out'])` 返回 `{ flags: { out: true } }`，`String(true) === 'true'`；`packages/bizsim-pack/scripts/bsim/commands/export.mjs` L10、`packages/bizsim-pack/scripts/bsim/commands/archive.mjs` L21、`packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` L208–209、`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` L29 仍直接 `String(flags.*)`；
  5. `packages/bizsim-pack/scripts/bsim/commands/start.mjs` L18、L28 用 `typeof flags.* === 'string'` 静默回退默认值（与 `BUG-172` 同源）。
- **结论**：只要 `args.mjs` 不把 flag 类型、必填性与路径角色（`workspace` / `runDir` / `outFile`）收回声明式命令规格，每修一个命令的 `BUG-149/170/172`，其余十几个命令仍然随时可被探索再挖出同类卡。

### 链 R2：产物通道只管 `src/lib/`，导致 `src/cockpit/` 多重双读/三读与 `document.mjs` 开放文法长尾

- **历史已修链**：`BUG-065/068/072` → `artifact-grammar`（G1–G20）→ `BUG-120..124`（5 个 gate 接受空节/仅表头）→ `BUG-151..156`（跨文档引用/重复 D-ID/Run 绑定）→ `BUG-164/175/176/182/183`（HTML 注释满足节/偷表、H1 未结束节、转义管道、`###` 冒充 `##`）。
- **HEAD `50a8749` 只读源码与探针实证**：
  1. **`document-only` 门禁盲区**：`checks/gates/document-only.mjs` L15 硬编码 `SCAN_DIR = 'packages/bizsim-pack/src/lib'`，完全未扫描 `packages/bizsim-pack/src/cockpit/`。只读调用该门禁自带的 `violationsIn()` 扫描 `packages/bizsim-pack/src/cockpit/`，**当场命中 11 处违规**：
     - `packages/bizsim-pack/src/cockpit/projection.mjs` L97（`validation_verdict` 原始正则）、L262/264/265（原始 `split('\n')` + `/^\|/` 表格计数）；
     - `packages/bizsim-pack/src/cockpit/process.mjs` L53/82/175（三处手写 `.split('|')` 解析 `checks.md`、`DECISIONS.md`、`VALIDATE.md`）、L172（`validation_verdict` 原始正则）；
     - `packages/bizsim-pack/src/cockpit/new-case.mjs` L92/107（直接 `fs.writeFileSync`）。
  2. **`validation_verdict` 存在三套互不一致的读者**：
     - 权威门禁 `packages/bizsim-pack/src/lib/gates/pev.mjs` L95–102 走 `document.mjs`（`headerValue`），允许 `'pass' | 'fail' | 'human_review_required'`；
     - `packages/bizsim-pack/src/cockpit/projection.mjs` L97 用无围栏/无注释感知的 `/validation_verdict:\s*([a-z_]+)/i`；
     - `packages/bizsim-pack/src/cockpit/process.mjs` L172 用 `/validation_verdict:\s*([a-z]+)/i`（**缺下划线 `_`**，遇到合法值 `human_review_required` 会截断成 `human`）。
  3. **检查点 phase 事实副本漂移（且被旧测试固化）**：
     - 状态写方 `packages/bizsim-pack/src/lib/ledger.mjs` L63–70（`DECISION_PHASES`）与门禁 `packages/bizsim-pack/src/lib/gates/authorize.mjs` L12、引导 `packages/bizsim-pack/src/lib/state.mjs` L396 均规定：`basis_authorize` 只能在 `basis` 阶段记录，`candidate_selection` 只能在 `reviewed` 阶段记录；
     - 但 `packages/bizsim-pack/src/cockpit/projection.mjs` L156–166（`pendingHitl`）手写了一份私有副本，在 `framed` 提示 `basis_authorize`、在 `candidates` 提示 `candidate_selection`（同时重抄了 `options` 字符串）；并且 `tests/lib/cockpit/cockpit.e2e.mjs` L138、L141 把这份漂移副本写成了测试期望——正如 `ai_dsh_deep_research` 在 `start-lock` 观察到的“测试本身固化了错误契约”。
     - 同样，`packages/bizsim-pack/src/cockpit/process.mjs` L13–29 手抄了 `PHASES` 与 `PHASE_GATES`，未从 `packages/bizsim-pack/src/lib/state.mjs` 与 `packages/bizsim-pack/src/lib/check.mjs` 导入。
  4. **`document.mjs` 开放文法仍缺组合性质检验**：`packages/bizsim-pack/src/lib/document.mjs` L276–277 先执行 `scanFences` 再执行 `scanComments`，且 `scanComments` 不识别行内反引号代码。只读内存探针确认：
     - HTML 注释块内含 ```` ``` ```` 时，同时触发未闭合 `G4` 与 `G21`；
     - 正文行内代码写 `` `<!--` `` 时，触发未闭合 `G21` 报错。
     - 本质不是再补两个正则，而是手写行级扫描器缺少**文法组合性质测试 / 标准 CommonMark 差分参照**。

### 链 R3：路径包含与多步生命周期原子性旁路

- **历史已修链**：`BUG-070/071`（brief 写事务与 symlink）→ `BUG-131/139`（`archive`/`restore` 先搬迁再写审计，11-18 修）→ `BUG-150`（`setup --create` 失败留目录）→ `BUG-168`（`export --out` symlink 绕过）→ `BUG-173`（`purge` 先删再写审计，11-19 即复发！）→ `BUG-174`（`/bizsim/final` symlink 外泄 + POST/HEAD）。
- **HEAD `50a8749` 只读源码实证**：
  - `packages/bizsim-pack/src/lib/paths.mjs` L110–125 已经拥有完整的逐段 symlink 包含校验 `assertContainedPath(rootDir, targetPath, { rejectSymlinks: true })`（并有 `M13` 变异守卫）。
  - 但 `packages/bizsim-pack/src/cockpit/routes.mjs` L114–130（`finalRoute`）修复 `BUG-174` 时**没有调用 `assertContainedPath`**，而是手写了叶子文件 `fs.lstatSync(file).isFile()` 检查——若父目录 `deliverables` 本身是指向 case 外的 symlink，叶子 `lstatSync` 仍看到普通文件而放行。
  - `packages/bizsim-pack/src/lib/case-archive.mjs` 中 `archiveCase`（L28–75）、`restoreCase`（L78–121）、`purgeCase`（L127–152）各自手写了“前置检查 + 移动/删除 + 审计 + 回滚”序列，正是为什么 `BUG-131/139` 在 11-18 修完、11-19 就漏出 `BUG-173`。

### 链 R4：Cockpit 客户端异步状态机竞态（3 套手写 fetch/seq 状态机）

- **历史已修链**：`BUG-140/141/144/145/160/161/162/163`（2026-11-18 单日 8 张卡，集中爆发在 `cockpit-projection-freshness` 与 `cockpit-cases-settings-freshness` 两簇）：陈旧响应覆盖新响应、刷新失败清空上次正常行、`no-run` 后残留旧数据、保存失败饿死 locale 同步、保存前发起的读响应覆盖新保存。
- **HEAD `50a8749` 只读源码实证**：
  - `packages/bizsim-pack/src/client/store.mjs` L48–99（`load` / `useProjection`）补上了 `current.seq` 与 `storeGeneration`；
  - `packages/bizsim-pack/src/client/settings.mjs` L61–156 补上了 `loadSeq`、`writeSeq` 与 `writeChain`；
  - 但同在 `packages/bizsim-pack/src/client/store.mjs` L182–215 的 **`useProcess(cwd)` 仍没有 `seq` 序号守卫**（窗口 `focus` 触发第二次 `fetchProcess()` 时，更早发起的慢响应仍会覆盖更新响应，与 `BUG-162` 同源），且刷新 `.catch` 直接 `setView({ loading: false, data: null, error })` 清空已有数据（与 `BUG-145` 同源）；
  - `packages/bizsim-pack/src/client/settings.mjs` L372–380 的 `resetSettings()` 清空了 `settingsCache = {}`，但**未递增 generation 计数器**（对比 `store.mjs` L271 `storeGeneration += 1`），重置前已发出的 `loadSettings`/`saveSettings` 返回后仍可通知旧监听者。
- **结构成因**：四个前端异步消费面（`useProjection`、`useProcess`、`useCases`、`useSettings`）没有共享一个**“最新请求胜出 + generation 隔离 + 刷新错误保旧值”**的客户端资源控制器，也没有用受控 Promise 交错矩阵（FAQ 30 `03` §3）统一验证全部客户端异步入口。

### 链 R5：打包表面与多份 `shippedFiles` 副本漂移

- **历史已修链**：`BUG-105`（`terms` 漏扫 preset skills）→ `BUG-106/107`（tarball 误打入 client 源码与 dev 文档）→ `BUG-118`（`pack-id` 摘要包含未打包文件）→ `BUG-125/126`（`pack-id` 与 `terms` 同时漏掉 shipped dotfiles）→ `BUG-129`（packed-doc 扫描漏命令 flag 中的仓路径）。
- **HEAD `50a8749` 只读源码实证**：
  - `packages/bizsim-pack/src/lib/pack-id.mjs` L50–117 与 `checks/terms.mjs` L85–203 **复制粘贴了两份独立的 `globToRegExp` + `walkPack` + `shippedFiles`**，而 `checks/release/artifact.mjs` L168 调用真实打包器 `pnpm pack --dry-run --json`。
  - 这两份手写副本**已经出现行为分叉**：`checks/terms.mjs` L89–97 规范化前导 `./` 并展开裸目录项（`stat.isDirectory()` → `bare/**`）；`packages/bizsim-pack/src/lib/pack-id.mjs` L103–117 没有这两步处理，且 `collect()`（L26）跳过 `.DS_Store` 和 `*.tgz` 而 `walkPack()`（L86）未跳过。
  - 这与 `ai_dsh_company` 的 `content-family`（源树门禁 vs shipped 检查器双消费者）几乎是镜像问题。

### 链 R6：模型可见载体（Presets / Skills / Scaffold）与运行契约脱节 + 静态伪回放

- **历史已修链**：`BUG-108..115`（run manual 引用仓路径、广告已退役 repo-copy fallback、未打包的 `tsx` 依赖）→ `BUG-177..181`（2026-11-19，正是 HEAD `50a8749` 刚刚关掉的 5 卡：`H1/H2` 一张卡还是两张卡跨 5 个载体自相矛盾、panel 门禁引用不存在的模板、synthesize 要求不存在的 brief marker、basis skill 漏写门禁必填的 `Readiness Summary`、**没有任何 skill 推进到 `candidates` 或 `validated` 导致 H2 不可达**！）。
- **HEAD `50a8749` 只读源码实证**：
  1. **静态伪回放（命中 FAQ 29 核心反模式）**：`tests/evidence/recorded-turn.spec.mjs` L6–88 只做 `fs.readFileSync('snapshots/session/lead-short/session.v4.jsonl')` 并对静态旧 JSONL 做断言，**完全不启动 `dsh-llm-replay`，不执行今天的 preset / skill / `cordis.patch.yml` / `bsim` 工具**。而 pinned `vendor/dsh/packages/test-support/README.md` 已提供 `llm-replay`、`session-snapshot` 与 `loader-smoke`。
  2. **跨载体契约仍是事后正则补丁**：`tests/contracts/presets.spec.mjs` 与 `tests/contracts/doc-contract.spec.mjs` L352–373 是在每波 BUG 后手写零散正则（如检查 `Readiness Summary`、检查 `advance <run> --to candidates`），而不是从机器权威表（`PHASES`、`TRANSITIONS`、`GATES`、`phaseGates`、各 gate 导出的必填节/模板路径、`scaffold/templates/run/`）**自动派生“阶段可达性 + 必填节覆盖 + 模板存在性”的跨载体断言**。
  3. **宿主插件 `Config` 声明缺位（按 FAQ 30 附注观察）**：`packages/bizsim-pack/src/index.js` L51 接收 `config = {}` 并读取 `config?.credentials`，未导出 Schemastery `Config` 声明。当前配置面极窄（仅可选 `credentials`），暂不构成主要故障源，列为观察项而非优先改造项。

### 链 R7：仓内门禁自盲与冻结的 14-Mutant 基线

- **历史已修链**：`BUG-090..104`、`BUG-116/117`、`BUG-127/128/136`——单是 `checks/gates/` 与 `tools/` 自身就在 11-16..18 产出了 **18 张缺陷卡**，典型模式包括：空扫描假绿（`BUG-096/103`）、仅匹配目录的 glob 假绿（`BUG-097/098`）、`surface` 重定向表连补四轮（`BUG-101/127/128/136`）、以及 `checks/gates/surface.mjs` L84–108 自己在门禁里重抄手写 Markdown 表格扫描器。
- **HEAD `50a8749` 只读源码实证**：
  - `checks/mutants/run.mjs` L24–144 的 `MUTANTS` 清单自 `2026-11-14` 冻结为 14 条（全部指向 `document.mjs` / `paths.mjs` / `write.mjs` / `panel.mjs` / `present-receipt.mjs`）。
  - 之后 4 天修复的 100 张缺陷卡中，**新增规范 mutant 为 0，跨消费者接线负控为 0**。`prove-red` 只能证明“撤销某张卡的补丁时，那张卡的单个具名用例会红”，无法证明“新消费者接线断开”或“新加入的命令/载体受同一契约保护”。

---

## 三、本轮只读探针复算命令

以上对 HEAD `50a8749` 的全部源码发现均可随时在仓库根只读复算（不写任何 tracked 文件）：

```sh
node --input-type=module <<'JS'
import fs from 'node:fs';
import { parse } from './packages/bizsim-pack/scripts/bsim/args.mjs';
import { parseDocument } from './packages/bizsim-pack/src/lib/document.mjs';
import { violationsIn } from './checks/gates/document-only.mjs';

console.log('R1 --events eats positional:', parse(['--events', '/tmp/case']));
console.log('R1 valueless --port ->', Number(parse(['--port']).flags.port));
console.log('R1 valueless --out ->', String(parse(['--out']).flags.out));

console.log('R2 fence in comment:', parseDocument('## S\n<!--\n```\n-->\n\nOk.\n').issues);
console.log('R2 inline code <!--:', parseDocument('## S\nUse `<!--` here.\n').issues);

for (const file of fs.readdirSync('packages/bizsim-pack/src/cockpit').sort()) {
  if (!file.endsWith('.mjs')) continue;
  const rel = `packages/bizsim-pack/src/cockpit/${file}`;
  const hits = violationsIn(fs.readFileSync(rel, 'utf8'), rel);
  if (hits.length) console.log('R2 cockpit bypass:', hits.join('\n'));
}
JS
```
