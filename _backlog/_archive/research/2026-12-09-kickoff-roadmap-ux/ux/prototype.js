/* kickoff-roadmap-ux prototype player.
 * 「现状 v8」剧本逐字取自真实会话 session-e2448af5（见 ../2026-12-09-live-session-autopsy.md）；
 * 「交底版」剧本是方案 A+B 的示意。t = 距用户发消息的秒数。 */
'use strict'

const BP = '请帮我推演以下商业计划：我们计划在华东二线城市新开 10 家精品社区咖啡直营店，单店初始投入 85 万元，预计日均 240 杯、客单价 26 元、毛利率 64%、单店月固定成本 7.5 万元，目标 14 个月内回本。核心决策问题：按当前资金与单店模型，是立即铺开 10 家店，还是先开 3 家试点验证复购？'
const QUESTION = '立即开 10 家，还是先开 3 家试点验证复购？'
const MODEL_TABLE = '<table><tr><th>项</th><th>数</th></tr><tr><td>日营收</td><td>6,240 元</td></tr><tr><td>月营收</td><td>187,200 元</td></tr><tr><td>月毛利（64%）</td><td>119,808 元</td></tr><tr><td>月固定成本</td><td>75,000 元</td></tr><tr><td>月经营利润</td><td>44,808 元</td></tr><tr><td><b>静态回本</b></td><td><b>19.0 个月</b></td></tr></table>'

/* ───────────── 注解（为什么） ───────────── */
const NOTES = {
  // 现状的问题
  'p-open': { kind: 'problem', title: '第一句话不是对你说的', body: '「检查工作区的路由状态」「CURRENT.md」「加载 start 技能」「fixture」——前 40 秒你看到的全是内部动作。没人告诉你接下来要多久、分几步、什么时候轮到你。', ref: 'autopsy · 3 s / 8 s / 36 s' },
  'p-order': { kind: 'problem', title: '先让你拍板，后给理由', body: '这张卡弹出时，最关键的发现（回本 19 个月 ≠ 14 个月）还没给你看。卡片 header 直接写「H0 立项」。', ref: 'autopsy · 43 s' },
  'p-after': { kind: 'problem', title: '依据在确认之后才「补上」', body: '注意第一句：「H0 已确认。我先给你补上决策卡里那部分核对结果」。顺序倒了。', ref: 'autopsy · 56 s' },
  'p-ids': { kind: 'problem', title: '四个内部标识一口气讲给你', body: 'case 目录名、decision_review、schema 版本 11、入口技能 intake——对拍板毫无帮助。', ref: 'autopsy · 67 s' },
  'p-surprise': { kind: 'problem', title: '这张卡你没被预告过', body: '文档说 3 个检查点，实际在「选路线」之前已经弹了 4 张卡。每一张都是突然出现的。', ref: 'autopsy · 286 s' },
  'p-todo': { kind: 'problem', title: '唯一的路线图：第 7 分钟、满是内部词', body: '9 项待办里有 B-*、digest、PEV-A、C-*、present 后 publish。而且 BizSim 进度条出现时，CSS 把 DSH 原生 todo 面板藏了起来。', ref: 'autopsy · 452 s · surface.css:222' },
  'p-terms': { kind: 'problem', title: '一个概念三个词，进度三套说法', body: 'Lead 说「基座」，进度条说「基准」，术语表叫「推演依据」。Lead 自称「第 3/6 步」，可从来没人说过 6 步是哪 6 步；进度条按产物分 5 格，过程页按状态机分 8 格。', ref: 'autopsy · 三套进度说法' },
  'p-hash': { kind: 'problem', title: '64 位哈希进了你的问题', body: '「标识 9da29501fc60…」是审计层的东西，不该出现在请你拍板的句子里。', ref: 'autopsy · 607 s' },
  'p-silence': { kind: 'problem', title: '约 7 分钟，一句话都没有', body: '只有工具行在滚。你不知道这段要多久，也不知道要不要做点什么——「不知所措」最集中的地方。', ref: 'autopsy · 607→1043 s' },
  'p-back': { kind: 'problem', title: '中途回头找你，但没预告过', body: '内容很诚实（自查出一处错误），问题是你事先不知道「可能会回头」。', ref: 'autopsy · 1289 s' },
  'p-leak': { kind: 'problem', title: '工具层限制原样讲给你', body: 'basis_authorize、simulated → basis、rerun、decisions/ 整卷归档——这是给维护者看的。', ref: 'autopsy · 1399 s' },
  'p-source': { kind: 'problem', title: 'Lead 在翻自家 CLI 源码', body: '用 sed/grep 读 lib/bsim-cli.js 学 DECISION.json 字段，工具描述还是英文。既拖时间又暴露给你。（顺带发现，建议另开 bug 卡）', ref: 'autopsy · 1903 s 之后' },
  'p-dock': { kind: 'info', title: '进度条（v8 现状，按代码复原）', body: '按产物文件是否存在点亮「基准·情景·评估·评审·验证」，标签显示就绪度「未就绪」。它不告诉你「现在要不要你」。', ref: 'ambient.tsx · LiveStepStrip' },
  'p-end': { kind: 'info', title: '真实会话截至这里', body: '34 分钟、179 次工具调用、4 张卡，还没走到「选路线」。切到「交底版」看同一件事怎么讲。', ref: 'autopsy · 统计' },

  // 交底版的设计理由
  'd-hero': { kind: 'design', title: 'B4 · 发送前就知道会发生什么', body: '首屏只加一行流程预告：先看路线再开工、中途要拍板几次、最后拿到什么。文案级改动。', ref: 'kickoff-roadmap-ux.md §3 B4' },
  'd-first': { kind: 'design', title: 'A1 · 第一句是人话', body: '读材料之前先告诉你：我要干什么、多久、然后会给你看路线。工具描述也用人话。', ref: '§3 A1' },
  'd-plainwork': { kind: 'design', title: '工作细节照常有，但说人话', body: '同样的读文件、算账动作，描述写「核算单店模型」而不是 python3 -c …。DSH 原生的工作细节会在完成后自动折叠。', ref: '§3 A1' },
  'd-kick': { kind: 'design', title: 'A2 · 开场交底：一屏讲清路线', body: '问题一句话 → 我先看到的 → 5 步各做什么 → 哪几步需要你（黄色）→ 中途可能回头。≤12 行，紧接着就是确认卡。', ref: '§3 A2' },
  'd-order': { kind: 'design', title: 'A3 · 先依据、后拍板', body: '「19 个月不是 14 个月」已经在上面给你看了，所以这张卡你是知情确认。header 写「确认问题 / 推演深度 / 证据范围」，不写 H0。', ref: '§3 A3' },
  'd-todo': { kind: 'design', title: 'A4 · 待办就是那 5 步', body: '确认后第一次写待办，就用开场里的同一套 5 步，人话、无 B-*/PEV。每一步结束更新一次。', ref: '§3 A4' },
  'd-dock': { kind: 'design', title: 'B1 + B2 · 进度条 = 同一套 5 步 + 要不要你', body: '进度条从「按产物」改成「按 5 步」（由已有的 phase 字段纯函数推出，不加新读取）。右侧永远回答一个问题：现在要不要你？', ref: '§3 B1 B2' },
  'd-need': { kind: 'design', title: 'B2 · 需要你时，进度条变黄', body: '有卡等你时，进度条写「等你：确认查哪些资料」（卡的人话标题），不写 H1/研究批准。', ref: '§3 B2' },
  'd-brief': { kind: 'design', title: '阶段简报用「第 n/5 步」', body: '和开场、待办、进度条同一套编号。五行格式不变（COMMUNICATION §2 已有），只是抬头不再自编 /6。', ref: '§3 A4' },
  'd-nohash': { kind: 'design', title: '依据确认卡不写哈希', body: '把「之后要改任何一条我会再问你」说清楚就够了；哈希留在审计层。', ref: '§3 A4' },
  'd-free': { kind: 'design', title: '安静的那 7 分钟，现在你知道不用管', body: '工作量一样多，但进度条一直写着「推演中 · 暂不需要你」——你可以去干别的。', ref: '§3 B2' },
  'd-back': { kind: 'design', title: '回头找你，是预告过的', body: '开场最后一句就说了「如果推演中发现依据有错，我会停下来请你重新确认」。所以这张卡不突兀。', ref: '§3 A2' },
  'd-route': { kind: 'design', title: '选路线（示意）', body: '真实会话还没走到这一步。这里展示同一套语言下 H1 长什么样：选项写后果，不写 finalize/candidates。H1 和 H2 仍是两张卡（R-017）。', ref: '§4 护栏 R-017' },
  'd-adopt': { kind: 'design', title: '是否采纳（示意）', body: 'H2 不设推荐、不设超时，推荐理由写正文——这些规则不变，只是语言换成人话。', ref: 'Lead persona · H2' },
  'd-end': { kind: 'design', title: '没动的东西', body: '没有新面板、新路由、新组件；Cases、决策台、右栏结构都没动；阶段机、门禁、拍板次数都没动。改的是「话」和进度条上的几个词。', ref: '§3 不做什么' },
}

/* ───────────── 现状 v8 剧本（逐字取自真实会话） ───────────── */
const V8 = [
  { t: 0, type: 'title', text: '社区咖啡店推演' },
  { t: 3, type: 'ai', html: '我先检查工作区的路由状态。', note: 'p-open' },
  { t: 3, type: 'work', raw: true, rows: [['bash', 'List workspace root — pwd; ls -a'], ['glob', 'CURRENT.md']] },
  { t: 8, type: 'ai', html: '工作区根目录没有 <code>CURRENT.md</code>，说明当前没有绑定案件。现在加载 <code>start</code> 技能。' },
  { t: 8, type: 'work', raw: true, rows: [['skill', 'start'], ['bash', 'Inspect runs dir and settings — ls runs/ | head -50; cat runs/_run-settings.json'], ['bash', 'node "$CLI" init --help 2>&1 | head -60'], ['bash', 'cd runs/_inbox-mxajlaf7-ad270c && ls -R . && cat manifest.json']] },
  { t: 36, type: 'ai', html: '工作区根目录下没有已绑定的案件，并且 <code>runs/_inbox-mxajlaf7-ad270c</code> 只是一个测试用的 fixture，与本次无关。你在消息里已经贴出 BP 和决策问题，所以现在直接进入 H0 立项检查点。<p>我先把单价模型核算一遍，再给你决策卡。</p>' },
  { t: 36, type: 'work', raw: true, rows: [['bash', 'python3 -c "rev_d=240*26; rev_m=rev_d*30; gm=rev_m*0.64; fix=75000; p=gm-fix …"']] },
  { t: 43, type: 'ai', html: '数字已经核对完，发现一个关键矛盾，放在决策卡里。先建目标，再给你 H0 决策卡。' },
  { t: 43, type: 'work', raw: true, rows: [['create_goal', '为「华东二线城市新开10家精品社区咖啡直营店」完成可审计推演…必须通过 H0（立项确认）、H1（路线裁决）、H2（候选处置）三道人工门禁，产出 assessment/DECISION.json + FINAL.md…']] },
  { t: 43, type: 'ask', note: 'p-order', top: '需要你回答 3 个问题', qs: [
    { h: 'H0 立项', jargon: true, text: '这次推演，按下面拟定的问题与边界开跑吗？', opts: [['确认立项，按拟定问题与边界开跑 (Recommended)', '一句话问题：在当前资金约束与单店模型下，应立即铺开10家，还是先开3家试点验证复购、再决定剩余7家。'], ['确认立项，但把范围收窄为只比较「10家 vs 3家」两条路径的现金与回本', '不做品牌/选址/菜单层面的展开，只算资金曲线与风险敞口，交付更短。'], ['先不立项，我先补齐资金总额、租金与日均杯量依据', '我把缺口清单给你，你补完材料再开跑；此轮不产出简报。']] },
    { h: '推演深度', text: '推演深度选哪一档？', opts: [['决胜推演：并列比较3条资本路径 + 红队 + 专家panel (Recommended)', '850万一次性投入且租约/装修不可逆，核心不确定性集中在复购。'], ['压力测试：只在现有单店模型上做敏感性与下行情景', '更快更省，但不产生候选方案的正面比较，H1 只能给建议或停止。'], ['快速复核：只做数字一致性与明显风险点', '适合你只想先要一份体检结论。']] },
    { h: '证据档位', text: '证据要用到哪一档？', opts: [['公开研究：补华东二线城市社区咖啡的日均杯量/租金/竞品密度对标 (Recommended)', '你的日均240杯是模型里最没有依据的一项，且它直接决定19个月还是14个月回本。'], ['只用 BP 自带数字', '不外采数据，缺口只标注不验证。'], ['内部数据：我提供实际门店或同业经营数据', '需要你先给出数据路径或内容。']] },
  ] },
  { t: 56, type: 'ai', note: 'p-after', html: '<p>H0 已确认。我先给你补上决策卡里那部分核对结果，然后建案。</p><p><b>单店模型自检（按你给的数字，30 天/月）</b></p>' + MODEL_TABLE + '<p><b>首要矛盾</b>：按你自己的模型，回本是 <b>19 个月</b>，不是 14 个月。要做到 14 个月，日均需 <b>272 杯</b>（+32 杯），或固定成本砍到 5.91 万（-21%），或毛利率提到 72.5%。三项都未在你给的 BP 里出现。这是本次推演必须先解决的第一个缺口，不是措辞问题。</p>' },
  { t: 67, type: 'ai', note: 'p-ids', html: '案件已创建：<code>case-community-coffee-rollout</code>，类型为 <code>decision_review</code>，schema 版本 11。CURRENT.md 指向的入口技能是 <code>intake</code>。' },
  { t: 67, type: 'dock', note: 'p-dock', state: { kind: 'v8', tag: '未就绪', steps: {} } },
  { t: 95, type: 'ai', html: '现在写决策框架，含目标、成功标准、固定约束与决策偏好。' },
  { t: 95, type: 'work', raw: true, rows: [['write', 'frame/GOAL.md'], ['bash', './bin/bsim decide "$PWD" --type frame_run --option confirm'], ['bash', './bin/bsim check "$PWD" --gate frame'], ['bash', './bin/bsim advance "$PWD" --to framed'], ['skill', 'basis'], ['bash', 'grep -n "Basis Items\\|Readiness Summary" reference/EVIDENCE.md']] },
  { t: 226, type: 'ai', html: 'Basis 校验规则已确认：<code>## Basis Items</code>、<code>## Sources</code>、<code>## Coverage</code>、<code>## Readiness Summary</code> 四张表，每个 <code>B-*</code> 行 8 个必填字段 + <code>frame_ref</code> 规则。现在写来源账本与基座。' },
  { t: 226, type: 'work', raw: true, rows: [['write', 'basis/BASIS.md'], ['write', 'basis/sources.json'], ['bash', './bin/bsim check "$PWD" --gate basis 2>&1 | tail -12']] },
  { t: 276, type: 'ai', html: '基座与来源账本均通过校验。现在起草公开研究计划（需你批准后才会抓取）。' },
  { t: 276, type: 'dock', state: { kind: 'v8', tag: '未就绪', hitl: '研究批准', steps: { basis: 'done' } } },
  { t: 286, type: 'ask', note: 'p-surprise', top: '需要你回答 2 个问题', qs: [
    { h: '研究计划', text: '先确认：这 5 个公开来源的抓取计划批准吗？（瑞幸 IR 与 20-F、星巴克年报与 10-K、国家统计年鉴，逐一针对杯量/租金/复购三个缺口）', opts: [['批准，按 5 个来源执行 (Recommended)', '目标是弄清 240 杯/日处在行业分布的什么位置。'], ['缩减为 2 个：瑞幸与星巴克的年报口径', '只看上市公司法披口径。'], ['不抓取，全部按区间推演', '结论会更多地「取决于」。']] },
    { h: '资金档位', text: 'BP 没写可动用资金总额，而它直接决定 850 万能不能承受。你的自有可动用资金大致在哪一档？', opts: [['≥ 850 万元', '两条路都在射程内。'], ['255–850 万元', '铺开 10 家需要外部融资或分期。'], ['暂不披露，按资金档位给条件式结论', '我按三档分支给条件式结论。']] },
  ] },
  { t: 447, type: 'ai', html: '研究计划已批准（DEC-002）。抓取工作交给研究子代理执行，我同时推进阶段。' },
  { t: 447, type: 'dock', state: { kind: 'v8', tag: '未就绪', steps: { basis: 'done' } } },
  { t: 452, type: 'todo', note: 'p-todo', title: '待办（todo_write · 第 7 分钟首次出现）', items: [['completed', '读完 BP、锁定决策框架（目标/成功标准/约束/偏好/立场）'], ['completed', '写基座：29 条 B-*、来源账本、覆盖缺口登记'], ['in_progress', '公开对标抓取并回填来源（R-1，5 个 URL）'], ['pending', '按资金三档回填 B-27，计算 digest 并取得基座授权'], ['pending', '建情景与模型：10 家 / 3 家 / 混合分期，含爬坡与资金曲线'], ['pending', '组队推演：analyst 域分析、critic 红队、3 名 panelist 评审、PEV-A 独立复核'], ['pending', '综合 assessment 与 D-ID 登记，发 H1 路线裁决'], ['pending', '按 H1 结论建候选方案（C-*）并过计划门禁与 PEV-C'], ['pending', '发 H2 采纳决定，写 FINAL 与决策简报，present 后 publish']] },
  { t: 528, type: 'ai', html: '子代理没有 <code>web_fetch</code> 和 shell，此路不通。我自己抓，工具都在。' },
  { t: 528, type: 'work', raw: true, rows: [['web_fetch', 'https://ir.luckincoffee.com/…'], ['web_fetch', 'https://www.sec.gov/…20-F'], ['web_fetch', 'https://investor.starbucks.com/…'], ['web_fetch', 'https://www.stats.gov.cn/sj/ndsj/']] },
  { t: 579, type: 'ai', html: '公开对标路线被反爬挡死，这本身是重要发现：240 杯/日 只能靠本店实测，外部对标无法替代。现在按研究结果更新基座。' },
  { t: 607, type: 'brief', bad: true, note: 'p-terms', head: '【第 3/<mark>6</mark> 步 · <mark>基座</mark>完成】', lines: [['进度', '3/6，32 条基座条目、3 个来源已登记'], ['结论', '14 个月回本在你的模型里不成立。静态口径是 19.0 个月；计入开业爬坡与总部成本后，10 家路径约 25 个月。要做到 14 个月，日均需 272 杯（静态）/ 297 杯（含爬坡与总部成本）'], ['依据', 'B-11（静态回本 19.0 个月）、B-12（14 个月所需月利润 6.07 万元）、B-30（资金三档）'], ['待定', '需要你确认这份基座快照；另外若能给出可动用资金金额，我把三档收敛成一档'], ['可靠性', '32 条中 22 条可用、10 条条件性；5 个公开来源只有 1 个返回正文且无可用数值；杯量、租金、复购三项仍是缺口']] },
  { t: 607, type: 'ask', note: 'p-hash', top: '需要你回答 1 个问题', qs: [
    { h: '基座授权', jargon: true, text: '基座快照已冻结（32 条，标识 9da29501fc603d831572d2590fc4cf171262c32db8c383cc9f69b5c36018e52c）。后续情景与结论都建立在这份快照上，你批准吗？', opts: [['批准这份基座快照 (Recommended)', '快照标识 9da29501…，之后若改任何条目我会重新征求授权。'], ['先改一条再授权', '比如把 7.5 万固定成本拆成房租/人工/水电。'], ['不批准', '你说明哪里不认可，我重写对应条目后再问一次。']] },
  ] },
  { t: 640, type: 'work', raw: true, rows: [['bash', './bin/bsim decide "$PWD" --type basis_authorize --option approve --digest 9da29501…'], ['bash', './bin/bsim advance "$PWD" --to basis'], ['skill', 'simulate'], ['bash', 'cat scenarios/SCENARIOS.template.md'], ['bash', 'python3 - <<\'PY\' # cash curves 10/3/hybrid …'], ['bash', 'python3 - <<\'PY\' # ramp-up months 1..36 …'], ['bash', './bin/bsim calc "$PWD" --formula payback_months …'], ['write', 'scenarios/model.json'], ['bash', './bin/bsim check "$PWD" --gate scenario 2>&1 | tail -20'], ['bash', 'sed -n \'1,80p\' scenarios/SCENARIOS.md'], ['bash', 'python3 - <<\'PY\' # fix rounding …'], ['bash', './bin/bsim check "$PWD" --gate scenario']] },
  { t: 1043, type: 'gap', bad: true, note: 'p-silence', text: '⋯ 607 s → 1043 s：约 7 分钟，没有一句话，只有工具行 ⋯' },
  { t: 1043, type: 'ai', html: '三档情景已算清。先把情景与模型写入案卷，模型脚本一并留存以便复核。' },
  { t: 1043, type: 'dock', state: { kind: 'v8', tag: '未就绪', steps: { basis: 'done', scenario: 'done' } } },
  { t: 1124, type: 'ai', html: '情景通过校验。现在按固定编制组队：3 名域分析 + 1 名红队，并行开工。' },
  { t: 1124, type: 'work', raw: true, rows: [['analyst', '市场域分析'], ['analyst', '财务域分析'], ['analyst', '运营域分析'], ['critic', '红队：证据质量与否决条件'], ['wait_agent', '…']] },
  { t: 1252, type: 'ai', html: '运营分析发现基座里有一处真实错误：我把 3 家店的总部成本摊薄算成了 1.7–2.7 万元/店（把 10 家合计的 5–8 万直接除以 3），这与 B-28 自己的“3 家合计 3–4 万元/月”矛盾。先核实并修好，再继续。' },
  { t: 1289, type: 'ask', note: 'p-back', top: '需要你回答 1 个问题', qs: [
    { h: '基座修订授权', jargon: true, text: '推演中途发现基座一处自查错误，已修正，需要重新授权：…原写法把试点的成本劣势夸大了 5–10 倍，而这是反对试点的主要论据之一。修正后快照标识变为 b830da70…，你批准吗？', opts: [['批准修订后的快照 (Recommended)', '只改动了陈述错误的那两格，B-28 数值与全部 32 条条目未变。'], ['我还要再改一处', '你指出哪一句要改，我改完再问一次。']] },
  ] },
  { t: 1399, type: 'ai', note: 'p-leak', html: '工具层有个硬限制：<code>basis_authorize</code> 只能在 <code>basis</code> 阶段登记，而 <code>simulated → basis</code> 没有回退通道；唯一的回退手段 <code>rerun</code> 会把 <code>decisions/</code> 整卷归档，连研究批准记录一起清掉。所以我把快照还原为已授权版本，把更正写成独立可审计文件。' },
  { t: 1537, type: 'ai', html: '推演主体已完成。现在同时启动独立复核（1 名验证者）与专家评审（5 席）。' },
  { t: 1537, type: 'work', raw: true, rows: [['panelist', '席位 1'], ['panelist', '席位 2'], ['panelist', '席位 3'], ['panelist', '席位 4'], ['panelist', '席位 5'], ['validator', '独立复核 PEV-A iter-1']] },
  { t: 1751, type: 'ai', html: '五席结论收敛为「有条件支持」，但理由各不相同。主席报告按不取平均、保留分歧的规则写。' },
  { t: 1751, type: 'dock', state: { kind: 'v8', tag: '未就绪', steps: { basis: 'done', scenario: 'done', panel: 'done' } } },
  { t: 1778, type: 'ai', html: '复核判定 <code>fail</code>（零 CRITICAL，3 项 MAJOR），全是可修的痕迹性问题。逐条修，然后开第二轮独立复核。' },
  { t: 1903, type: 'ai', html: '第二轮复核在跑。同步加载综合与评估方法。' },
  { t: 1903, type: 'work', raw: true, note: 'p-source', rows: [['skill', 'synthesize'], ['bash', 'Read required DECISION.json top-level keys — sed -n \'1740,1800p\' "$PACK/lib/bsim-cli.js"'], ['bash', 'Read call/criteria/crux validators — sed -n \'1830,1960p\' "$PACK/lib/bsim-cli.js"'], ['bash', 'Check how adoptionGuardsOpen … — grep -n "adoptionGuardsOpen" -A 18 "$PACK/lib/bsim-cli.js"'], ['bash', 'Read assessment gate D-register rules — sed -n \'2660,2760p\' "$PACK/lib/bsim-cli.js"']] },
  { t: 2031, type: 'end', note: 'p-end', text: '真实会话截至此处：34 分钟、179 次工具调用、4 张卡，还没走到「选路线」。' },
]

/* ───────────── 交底版剧本（方案 A + B 示意） ───────────── */
const STAGES = [
  ['确认问题', '就是现在：确认题目、推演深度、要不要查公开资料', true],
  ['整理依据', '把 BP 的数字、假设、缺口整理成一份推演依据（选了查资料会先问你查哪些）', true],
  ['推演测算', '算三条路线的现金曲线；3 位分析师 + 1 位红队并行挑错', false],
  ['专家会审', '5 位独立专家评审 + 独立复核，给出推荐路线', true],
  ['定案交付', '写决策简报，请你决定是否采纳', true],
]
const NEXT = [
  { t: 0, type: 'title', text: '社区咖啡店推演' },
  { t: 2, type: 'ai', note: 'd-first', html: '收到。我先花一分钟读完你的材料、把账算一遍，然后给你看我打算怎么推演——你确认后再开工。' },
  { t: 2, type: 'work', note: 'd-plainwork', rows: [['读取', '你贴的计划文本'], ['读取', '推演默认设置（语言、节奏）'], ['计算', '核算单店模型：日营收、月利润、回本期'], ['计算', '反推：要 14 个月回本，日均需要多少杯']] },
  { t: 40, type: 'kick', note: 'd-kick' },
  { t: 43, type: 'ask', note: 'd-order', top: '开工前请你确认 3 件事', qs: [
    { h: '确认问题', text: '这次要回答的问题，这样表述对吗？', opts: [['对，就按这个问题推演 (推荐)', '在当前资金与单店模型下，立即开 10 家，还是先开 3 家试点验证复购、再决定剩余 7 家。'], ['对，但只比较「10 家 vs 3 家」的现金和回本', '不展开品牌、选址、菜单，交付更快。'], ['先不开始，我先补资金总额、租金和杯量依据', '我把缺口清单给你，补完再开工。']] },
    { h: '推演深度', text: '推演做多深？', opts: [['深：三条路线并列比较 + 红队 + 5 位专家 (推荐)', '850 万一次性投入、租约和装修不可逆，值得做全。通常要半小时以上。'], ['中：只在现有模型上做敏感性和下行情景', '更快，但不做路线之间的正面比较。'], ['浅：只核对数字是否自洽', '几分钟出一份体检结论。']] },
    { h: '证据范围', text: '要不要查公开资料？', opts: [['查：补杯量、租金、竞品密度的公开对标 (推荐)', '日均 240 杯是最没依据的一项，直接决定 19 个月还是 14 个月。'], ['不查，只用 BP 里的数字', '缺口只标注，不验证。'], ['我来提供内部数据', '需要你给出数据位置或内容。']] },
  ] },
  { t: 56, type: 'ai', html: '好，按「深度推演 + 查公开资料」开工。我把 5 步记成待办，走完一步勾一步。' },
  { t: 56, type: 'todo', note: 'd-todo', title: '待办', items: [['completed', '1 确认问题'], ['in_progress', '2 整理依据'], ['pending', '3 推演测算'], ['pending', '4 专家会审'], ['pending', '5 定案交付']] },
  { t: 67, type: 'dock', note: 'd-dock', state: { kind: 'next', stage: 2 } },
  { t: 67, type: 'work', rows: [['建案', '为这个问题建立案卷'], ['整理', '从 BP 提取数字、假设、缺口'], ['整理', '标出决定性的缺口：可动用资金、杯量依据、租金'], ['起草', '公开资料查询清单（5 个来源）']] },
  { t: 280, type: 'ai', html: '依据初稿整理好了（32 条）。有两件事要你定：按刚才选的「查公开资料」，我拟了 5 个来源；另外 BP 没写你能动用多少资金，这一条直接决定 10 家开不开得起。' },
  { t: 280, type: 'dock', note: 'd-need', state: { kind: 'next', stage: 2, need: '确认查哪些资料' } },
  { t: 286, type: 'ask', top: '第 2 步 · 整理依据：需要你定 2 件事', qs: [
    { h: '查哪些资料', text: '按这 5 个公开来源去查，可以吗？（瑞幸年报与 20-F、星巴克年报与 10-K、国家统计年鉴；针对杯量 / 租金 / 复购三个缺口）', opts: [['可以，5 个都查 (推荐)', '目标是看清 240 杯/日在行业里处于什么位置。'], ['只查瑞幸和星巴克的年报', '口径最硬，覆盖面窄一些。'], ['不查，全部按区间推演', '结论会更多地写成「取决于」。']] },
    { h: '可动用资金', text: '你大致能动用多少资金？', opts: [['≥ 850 万元', '两条路都开得起，重点变成「该不该先买信息」。'], ['255–850 万元', '开 10 家需要融资或分期。'], ['暂不披露，按档位给条件式结论', '我按三档分别给结论，你对号入座。']] },
  ] },
  { t: 447, type: 'dock', state: { kind: 'next', stage: 2 } },
  { t: 447, type: 'work', rows: [['查资料', '瑞幸投资者关系页'], ['查资料', '瑞幸 20-F'], ['查资料', '星巴克年报'], ['查资料', '国家统计年鉴'], ['登记', '4 个来源被网站拦截：如实登记，不用推测的数字填补']] },
  { t: 607, type: 'brief', note: 'd-brief', head: '【第 2/5 步 · 整理依据完成】', lines: [['进度', '2/5，推演依据 32 条，来源 3 个'], ['结论', '14 个月回本在你的模型里不成立：静态 19 个月；算上开业爬坡和总部成本，10 家约 25 个月'], ['依据', '单店投入、日均杯量、总部成本三条'], ['待定', '需要你确认这份依据，之后的测算都以它为准'], ['可靠性', '公开对标 5 个来源有 4 个被拦截，杯量没有外部依据']] },
  { t: 607, type: 'dock', state: { kind: 'next', stage: 2, need: '确认推演依据' } },
  { t: 607, type: 'ask', note: 'd-nohash', top: '第 2 步 · 整理依据：请你确认', qs: [
    { h: '确认依据', text: '后面所有测算、专家评审和结论都以这份 32 条推演依据为准。确认吗？', opts: [['确认 (推荐)', '之后如果要改任何一条，我会再来请你确认。'], ['先改一条再确认', '比如把 7.5 万固定成本拆成房租、人工、水电。'], ['不确认', '告诉我哪里不认可，我改完再问你。']] },
  ] },
  { t: 640, type: 'dock', note: 'd-free', state: { kind: 'next', stage: 3 } },
  { t: 640, type: 'todo', title: '待办', items: [['completed', '1 确认问题'], ['completed', '2 整理依据'], ['in_progress', '3 推演测算'], ['pending', '4 专家会审'], ['pending', '5 定案交付']] },
  { t: 640, type: 'work', rows: [['测算', '三条路线的月度现金曲线（10 家 / 3 家 / 混合分期）'], ['测算', '开业爬坡 1–36 个月'], ['测算', '回本期与资金缺口'], ['校验', '数字逐个复核']] },
  { t: 1043, type: 'gap', text: '⋯ 同样约 7 分钟的测算——进度条一直写着「推演中 · 暂不需要你」⋯' },
  { t: 1124, type: 'work', rows: [['分析师', '市场'], ['分析师', '财务'], ['分析师', '运营'], ['红队', '专挑证据和结论的毛病']] },
  { t: 1252, type: 'ai', html: '<b>【需要你】依据里有一处我算错了</b><p>运营分析师发现：3 家店的总部成本，我错把 10 家的合计数除以 3，摊到每家是 1.7–2.7 万；实际应是 1.0–1.3 万。这把试点的成本劣势夸大了 5–10 倍，而它正是反对试点的主要理由之一。已经改好，需要你重新确认。</p>' },
  { t: 1252, type: 'dock', state: { kind: 'next', stage: 3, need: '确认依据更正' } },
  { t: 1289, type: 'ask', note: 'd-back', top: '中途回头：请你确认一处更正', qs: [
    { h: '确认更正', text: '按更正后的依据继续推演，可以吗？', opts: [['可以 (推荐)', '只改了算错的那两格，其余 31 条不变，现金曲线不受影响。'], ['我还要再改一处', '告诉我哪一句，我改完再问你。']] },
  ] },
  { t: 1537, type: 'brief', head: '【第 3/5 步 · 推演测算完成】', lines: [['进度', '3/5，三条路线已算完，红队已过一遍'], ['结论', '三条路线没有一条能在 14 个月内回本；3 家试点的现金风险最小'], ['依据', '现金曲线、杯量敏感性、红队意见'], ['待定', '不需要你；专家会审完我会请你选路线'], ['可靠性', '杯量仍无外部依据；独立复核未跑']] },
  { t: 1537, type: 'dock', state: { kind: 'next', stage: 4 } },
  { t: 1537, type: 'work', rows: [['专家', '席位 1–5 独立评审'], ['复核', '独立验证者检查数字与引用'], ['修正', '按复核意见修 3 处引用'], ['复核', '第二轮独立复核']] },
  { t: 2300, type: 'brief', illus: true, head: '【第 4/5 步 · 专家会审完成】', lines: [['进度', '4/5，5 位专家已评审，独立复核通过'], ['结论', '5 位都是「有条件支持」先试点，但理由各不相同（保留分歧，不取平均）'], ['依据', '专家意见、复核报告'], ['待定', '需要你选路线'], ['可靠性', '证据 7/9；缺租金实测和复购数据']] },
  { t: 2300, type: 'dock', state: { kind: 'next', stage: 4, need: '选路线' } },
  { t: 2310, type: 'ask', illus: true, note: 'd-route', top: '第 4 步 · 专家会审：请你选路线', qs: [
    { h: '选路线', text: '评审完了，接下来走哪条路？', opts: [['按推荐结论出简报 (推荐)', '「先开 3 家试点，6 个月复购达标再开剩余 7 家」，进入是否采纳。'], ['先把 2–3 个备选方案并排比较', '多花一轮时间，比完再请你选。'], ['到此为止', '保留全部评审记录，不出简报。']] },
  ] },
  { t: 2900, type: 'dock', state: { kind: 'next', stage: 5, need: '是否采纳' } },
  { t: 2910, type: 'ask', illus: true, note: 'd-adopt', top: '第 5 步 · 定案交付：请你决定', qs: [
    { h: '是否采纳', text: '是否采纳「先开 3 家试点，6 个月复购达标再开剩余 7 家」？我的推荐写在简报正文里，这里不替你选。', opts: [['采纳，附条件', '条件：① 试点 6 个月复购率 ≥ 35%；② 单店日均 ≥ 200 杯；③ 预留 120 万应急资金。'], ['改一条再采纳', '告诉我改哪一条。'], ['不采纳，换一个方案', '回到备选方案。']] },
  ] },
  { t: 2950, type: 'dock', state: { kind: 'next', stage: 6 } },
  { t: 2950, type: 'todo', title: '待办', items: [['completed', '1 确认问题'], ['completed', '2 整理依据'], ['completed', '3 推演测算'], ['completed', '4 专家会审'], ['completed', '5 定案交付']] },
  { t: 2950, type: 'deliver', illus: true },
  { t: 2950, type: 'end', note: 'd-end', text: '交底版回放结束。切回「现状 v8」可以逐处对照。' },
]

/* ───────────── 思考链（静态） ───────────── */
const CHAIN = `
<h3>① 我先看了什么</h3>
<ul>
<li>你 dev 环境里正在跑的那次真实会话（社区咖啡 BP）前 <b>34 分钟</b>：179 次工具调用、4 张卡、1 条阶段简报、最长 7 分钟无一句话。</li>
<li>现有界面代码：进度条、过程页、词典；Lead 的提示词与 start 技能；COMMUNICATION 沟通规范。</li>
<li>过去 21 轮 UX 研究：几乎都在改界面；10-28 设计过「开场白」，落地时丢了。</li>
</ul>
<div class="arrow">↓</div>
<h3>② 归出的五个根因</h3>
<ol>
<li><b>没有开场交底</b>——不知道要多久、几步、何时轮到我</li>
<li><b>先拍板后给依据</b>——关键发现在确认之后才出现</li>
<li><b>人工时刻不可预期</b>——说 3 次，实际更多，且都没预告</li>
<li><b>一词多义、进度三套说法</b>——依据/基准/基座；5 格/8 格/自编 6 步</li>
<li><b>内部词泄漏</b>——建案前没有任何话术约束</li>
</ol>
<div class="arrow">↓ 都在「话」上，不在「面」上</div>
<h3>③ 五条设计原则</h3>
<ol>
<li>先交底，再动手</li>
<li>一条路标，处处一致（5 步）</li>
<li>永远能回答「现在要不要我？」</li>
<li>先给依据，再请拍板</li>
<li>不加面：不加 slot / 路由 / 组件 / 状态</li>
</ol>
<div class="arrow">↓</div>
<h3>④ 方案</h3>
<ul>
<li><b>A 改话</b>：第一句人话 → 开场交底（≤12 行）→ 先依据后卡片 → 待办与简报用同一套 5 步</li>
<li><b>B 对齐路标</b>：进度条显示 5 步 + 「暂不需要你 / 等你：…」；基准→依据；首屏一句预告</li>
</ul>
<h3>⑤ 想过但没选</h3>
<ul>
<li><span class="x">DSH 原生 plan mode</span>：最贴题，但要宿主自动进入、v8 已禁用 ui-plan、会和立项卡变成两次审批</li>
<li><span class="x">新做路线图卡组件</span>：建案前没有数据可读，要新通道；收益和一段话一样</li>
<li><span class="x">重做界面 v9</span>：问题不在界面，风险最大、最伤信心</li>
</ul>
<h3>⑥ 等你拍板</h3>
<ol>
<li>5 步的名字行不行？</li>
<li>先只做 A，还是 A+B 一起？</li>
<li>「Lead 翻源码」要不要另开 bug 卡？</li>
</ol>`

/* ───────────── 播放器 ───────────── */
const $ = (sel) => document.querySelector(sel)
const col = $('#col'), flow = $('#flow'), dock = $('#dock'), notesLive = $('#notesLive')
const BASE = { ai: 1100, work: 260, ask: 500, todo: 700, kick: 1400, brief: 1200, dock: 150, gap: 1000, deliver: 800, end: 400, title: 0 }
let mode = 'next', speed = 1, idx = 0, timer = null, waiting = false, started = false, skipping = false, seenNotes = new Set()

function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])) }
function fmt(t) { const m = Math.floor(t / 60), s = Math.floor(t % 60); return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` }
function script() { return mode === 'v8' ? V8 : NEXT }

function renderHero() {
  col.innerHTML = ''
  const expect = mode === 'next'
    ? '<div class="expect" data-note="d-hero">交材料 <i>→</i> 先给你看路线再开工 <i>→</i> 中途请你拍板 3–4 次 <i>→</i> 拿到决策简报</div>'
    : ''
  col.insertAdjacentHTML('beforeend', `<div class="hero" id="hero"><span class="mark" style="display:block"></span><h1>BizSim</h1><p>把商业计划或资料文件夹交给我，自动算清账、找漏洞、出决策简报</p>${expect}
    <div class="hero-cards"><div class="hero-card"><b>提交计划书资料包（选文件夹）</b><span>多份材料一键导入</span></div><div class="hero-card"><b>只有一个商业想法</b><span>3 个问题帮您整理成完整方案</span></div><div class="hero-card"><b>1 分钟看完整示例</b><span>一键启动社区咖啡店推演</span></div></div></div>`)
}

function reset() {
  clearTimeout(timer); idx = 0; waiting = false; started = false; skipping = false; seenNotes = new Set()
  renderHero()
  dock.hidden = true; dock.innerHTML = ''
  $('#draft').value = BP; $('#sendBtn').disabled = false
  $('#chatTitle').textContent = '新会话'; $('#sideSession').textContent = '（发送后出现）'
  $('#clock').innerHTML = '会话时间 <b>00:00</b>'
  notesLive.innerHTML = '<div class="notes-empty">点输入框右侧的 ↑ 发送示例 BP，开始回放。<br><br>红色 = 现状的问题，绿色 = 交底版的设计理由。点任一条可跳到对应位置。</div>'
  if (mode === 'next') addNote('d-hero')
  document.querySelectorAll('#modeSeg button').forEach(b => b.classList.toggle('on', b.dataset.mode === mode))
  document.querySelectorAll('#speedSeg button').forEach(b => b.classList.toggle('on', Number(b.dataset.speed) === speed))
}

function addNote(id) {
  const n = NOTES[id]; if (!n || seenNotes.has(id)) return
  seenNotes.add(id)
  const empty = notesLive.querySelector('.notes-empty'); if (empty) empty.remove()
  notesLive.querySelectorAll('.note.latest').forEach(x => x.classList.remove('latest'))
  const label = n.kind === 'problem' ? '现状的问题' : n.kind === 'design' ? '交底版 · 设计理由' : '说明'
  const el = document.createElement('div')
  el.className = `note ${n.kind} latest`
  el.innerHTML = `<div class="nk">${label}</div><div class="nt">${esc(n.title)}</div><div class="nb">${esc(n.body)}</div><div class="nr">${esc(n.ref)}</div>`
  el.onclick = () => {
    const target = col.querySelector(`[data-note="${id}"]`)
    if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash') }
  }
  notesLive.prepend(el)
}

function append(html, note) {
  const wrap = document.createElement('div'); wrap.innerHTML = html.trim()
  const el = wrap.firstElementChild
  if (note) el.dataset.note = note
  col.appendChild(el)
  flow.scrollTop = flow.scrollHeight
  if (note) addNote(note)
  return el
}

function illusTag(ev) { return ev.illus ? '<span class="illus-tag">示意 · 真实会话尚未走到</span>' : '' }

function renderDock(state) {
  dock.hidden = false
  if (state.kind === 'v8') {
    const ids = [['basis', '基准'], ['scenario', '情景'], ['assessment', '评估'], ['panel', '评审'], ['pev-a', '验证']]
    const steps = ids.map(([id, label]) => `<span class="dock-step"><span class="dot ${state.steps[id] === 'done' ? 'done' : ''}"></span>${label}</span>`).join('')
    dock.innerHTML = `<div class="dock-head"><span class="mark" style="width:14px;height:14px;border-width:1.5px"></span><span class="dock-q">按当前资金与单店模型，是立即铺开 10 家店，还是先开 3 家试点验证复购？</span><span class="tag">${state.tag}</span>${state.hitl ? `<span class="tag warn">${state.hitl}</span>` : ''}<span class="tag">打开简报</span><span class="tag">收起</span></div><div class="dock-steps">${steps}</div>`
    return
  }
  const steps = STAGES.map(([name], i) => {
    const n = i + 1
    const cls = n < state.stage ? 'done' : n === state.stage ? (state.need ? 'wait' : 'active') : ''
    return `<span class="dock-step ${n === state.stage ? 'cur' : ''}"><span class="dot ${cls}"></span>${n} ${name}</span>`
  }).join('')
  const status = state.stage > 5 ? '<span class="tag free">已交付</span>'
    : state.need ? `<span class="tag warn">等你：${state.need}</span>` : '<span class="tag free">推演中 · 暂不需要你</span>'
  dock.innerHTML = `<div class="dock-head"><span class="mark" style="width:14px;height:14px;border-width:1.5px"></span><span class="dock-q">${QUESTION}</span>${status}<span class="tag">打开简报</span></div><div class="dock-steps">${steps}</div>`
}

function renderKick() {
  const rows = STAGES.map(([name, what, you], i) => `<div class="stage-row"><span class="n">${i + 1}</span><span class="name">${name}</span><span class="what">${what}</span><span class="need ${you ? 'you' : 'free'}">${you ? '需要你' : '不需要你'}</span></div>`).join('')
  return `<div class="kick"><h4>【开工前，先对一下路线】</h4>
    <p class="q"><b>你要拍板的是：</b>按当前资金和单店模型，立即开 10 家，还是先开 3 家试点验证复购？</p>
    <p class="find"><b>我先看到的：</b>按你给的数字，单店回本约 <b>19 个月</b>，不是 14 个月——要做到 14 个月，日均需约 272 杯（你写的是 240）。</p>
    <div class="plan-h">我打算分 5 步走（这一档通常要半小时以上，中途不用盯着）：</div>${rows}
    <div class="foot">如果推演中发现依据有错，我会停下来请你重新确认。进度看输入框上方的进度条。</div></div>`
}

function renderAsk(ev) {
  const qs = ev.qs.map((q, qi) => `<div class="ask-q" data-qi="${qi}"><span class="ask-h ${q.jargon ? 'jargon' : ''}">${esc(q.h)}</span><div class="ask-text">${esc(q.text)}</div>${q.opts.map(([l, d], oi) => `<button class="opt" data-oi="${oi}"><b>${esc(l)}</b><span>${esc(d)}</span></button>`).join('')}</div>`).join('')
  const el = append(`<div class="ask"><div class="ask-top">🗳 ${esc(ev.top)}${illusTag(ev)}<span style="margin-left:auto;font-size:11px">回放：选哪项都不改变后续剧情</span></div>${qs}<div class="ask-foot"><button class="btn-primary" disabled>提交</button></div></div>`, ev.note)
  const picks = new Array(ev.qs.length).fill(null)
  const submit = el.querySelector('.btn-primary')
  el.querySelectorAll('.ask-q').forEach(qEl => {
    qEl.querySelectorAll('.opt').forEach(o => o.onclick = () => {
      qEl.querySelectorAll('.opt').forEach(x => x.classList.remove('sel')); o.classList.add('sel')
      picks[Number(qEl.dataset.qi)] = Number(o.dataset.oi)
      submit.disabled = picks.some(p => p === null)
    })
  })
  const finish = () => {
    const summary = ev.qs.map((q, i) => `${esc(q.h)}：${esc(q.opts[picks[i] ?? 0][0])}`).join('<br>')
    el.classList.add('done')
    el.innerHTML = `<div class="ask-top">✓ 已回答${illusTag(ev)}</div><div class="ask-summary">${summary}</div>`
    waiting = false; schedule()
  }
  submit.onclick = finish
  if (skipping) { skipping = false }
  waiting = true
  if (AUTO && answered < HOLD) setTimeout(() => { answered += 1; el.querySelectorAll('.ask-q').forEach(q => q.querySelector('.opt').click()); finish() }, 1200 / speed)
}

function render(ev) {
  const c = $('#clock')
  c.innerHTML = `会话时间 <b>${fmt(ev.t)}</b>${ev.illus ? ' <span class="illus">· 示意</span>' : (mode === 'v8' ? ' · 真实会话' : ' · 交底版')}`
  switch (ev.type) {
    case 'title': $('#chatTitle').textContent = ev.text; $('#sideSession').textContent = ev.text; break
    case 'ai': append(`<div class="msg-ai">${ev.html}${illusTag(ev)}</div>`, ev.note); break
    case 'work': {
      const last = col.lastElementChild
      const rows = ev.rows.map(([tool, d]) => `<div class="work-row ${ev.raw ? 'raw' : ''}"><span class="tool">${esc(tool)}</span>${esc(d)}</div>`).join('')
      if (last && last.classList.contains('work') && !ev.note) { last.insertAdjacentHTML('beforeend', rows); flow.scrollTop = flow.scrollHeight }
      else append(`<div class="work"><div class="work-head">工作细节</div>${rows}</div>`, ev.note)
      break
    }
    case 'gap': append(`<div class="gap ${ev.bad ? 'bad' : ''}">${esc(ev.text)}</div>`, ev.note); break
    case 'ask': renderAsk(ev); return
    case 'todo': append(`<div class="todo"><div class="todo-title">${esc(ev.title)}</div>${ev.items.map(([s, x]) => `<div class="todo-row ${s}"><span class="box"></span><span>${esc(x)}</span></div>`).join('')}</div>`, ev.note); break
    case 'kick': append(renderKick(), ev.note); break
    case 'brief': append(`<div class="brief ${ev.bad ? 'bad' : ''}"><div class="bh">${ev.head}${illusTag(ev)}</div>${ev.lines.map(([k, v]) => `<div><span class="k">${esc(k)}：</span>${esc(v)}</div>`).join('')}</div>`, ev.note); break
    case 'dock': renderDock(ev.state); if (ev.note) addNote(ev.note); if (ev.note) dock.dataset.note = ev.note; break
    case 'deliver': append(`<div class="deliver">📄 <b>决策简报 · 先开 3 家试点，复购达标再扩张（有条件支持）</b>${illusTag(ev)}<button class="btn-primary">打开简报</button></div>`); break
    case 'end': append(`<div class="end">${esc(ev.text)}</div>`, ev.note); $('#sendBtn').disabled = true; break
  }
}

function schedule() {
  clearTimeout(timer)
  const list = script()
  if (waiting || idx >= list.length) return
  const ev = list[idx]
  const delay = skipping ? 30 : (BASE[ev.type] ?? 500) / speed
  timer = setTimeout(() => {
    idx += 1
    render(ev)
    if (!waiting) schedule()
  }, delay)
}

function send() {
  if (started) return
  started = true
  const hero = $('#hero'); if (hero) hero.remove()
  append(`<div class="msg-user">${esc($('#draft').value || BP)}</div>`)
  $('#draft').value = ''; $('#sendBtn').disabled = true
  schedule()
}

/* wiring */
$('#sendBtn').onclick = send
$('#restartBtn').onclick = reset
$('#skipBtn').onclick = () => { if (!started) send(); if (!waiting) { skipping = true; schedule() } }
document.querySelectorAll('#modeSeg button').forEach(b => b.onclick = () => { mode = b.dataset.mode; reset() })
document.querySelectorAll('#speedSeg button').forEach(b => b.onclick = () => {
  speed = Number(b.dataset.speed)
  document.querySelectorAll('#speedSeg button').forEach(x => x.classList.toggle('on', x === b))
})
document.querySelectorAll('.notes-tabs button').forEach(b => b.onclick = () => {
  document.querySelectorAll('.notes-tabs button').forEach(x => x.classList.toggle('on', x === b))
  $('#notesLive').hidden = b.dataset.tab !== 'live'
  $('#notesChain').hidden = b.dataset.tab !== 'chain'
})
$('#notesChain').innerHTML = CHAIN
const params = new URLSearchParams(location.search)
const AUTO = params.get('auto') === '1'
const HOLD = params.has('hold') ? Number(params.get('hold')) : Infinity
let answered = 0
if (params.get('mode') === 'v8') mode = 'v8'
if (params.get('speed')) speed = Number(params.get('speed')) || 1
reset()
if (AUTO) setTimeout(send, 600)
