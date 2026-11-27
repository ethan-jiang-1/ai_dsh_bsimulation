// GENERATED FILE — do not edit. Source: src/client/**/*.mjs; run pnpm build:client.
window.__ModuleLoader__.load({
  id: 'dsh-bizsim-pack',
  factory: function (require) {
// The React runtime seam. The browser wrapper installs the loader-provided
// React; a keyless suite installs its own stub. Modules read the live binding at
// render time, so one installation per client instance is enough.
/** @type {any} */
let React = null;

function setReact(react) {
  React = react;
}

// DSH UI primitives runtime seam and safe fallback wrappers.
// Consumers pass host primitives through `createClient(react, primitives)`.


/** @type {any} */
let PRIMITIVES = null;

function setDshPrimitives(mod) {
  PRIMITIVES = mod && typeof mod === 'object' ? mod : null;
}

function isHostPrimitive(comp) {
  return typeof comp === 'function' || (Boolean(comp) && typeof comp === 'object' && '$$typeof' in comp);
}

function hasDshPrimitives() {
  return Boolean(PRIMITIVES && (isHostPrimitive(PRIMITIVES.Button) || isHostPrimitive(PRIMITIVES.Tag) || isHostPrimitive(PRIMITIVES.StateDot)));
}

function mergeClass() {
  var out = [];
  for (var i = 0; i < arguments.length; i += 1) {
    if (arguments[i]) out.push(arguments[i]);
  }
  return out.length ? out.join(' ') : undefined;
}

function dshIcon(name, props) {
  var Icon = PRIMITIVES && PRIMITIVES[name];
  if (isHostPrimitive(Icon)) return React.createElement(Icon, props || { size: 16 });
  return null;
}

function DshButton(props) {
  var variant = props.variant || 'ghost';
  var HostButton = PRIMITIVES && PRIMITIVES.Button;
  if (isHostPrimitive(HostButton)) {
    var nextProps = {
      variant: variant,
      size: props.size || 'sm',
      className: props.className,
      disabled: props.disabled,
      onClick: props.onClick,
      title: props.title,
      type: props.type || 'button',
      'aria-label': props['aria-label'],
      'aria-expanded': props['aria-expanded'],
      'aria-haspopup': props['aria-haspopup'],
    };
    if (props.buttonRef !== undefined) nextProps.ref = props.buttonRef;
    if (props.icon !== undefined) nextProps.icon = props.icon;
    return React.createElement(HostButton, nextProps, props.children);
  }
  var fallbackClass = mergeClass(
    'bsim-button',
    variant === 'primary' ? 'bsim-button--primary' : '',
    props.className,
  );
  var fallbackProps = {
    type: props.type || 'button',
    className: fallbackClass,
    disabled: props.disabled,
    onClick: props.onClick,
    title: props.title,
    'aria-label': props['aria-label'],
    'aria-expanded': props['aria-expanded'],
    'aria-haspopup': props['aria-haspopup'],
  };
  if (props.buttonRef !== undefined) fallbackProps.ref = props.buttonRef;
  return React.createElement('button', fallbackProps, props.icon ? React.createElement('span', { className: 'bsim-btn-icon' }, props.icon) : null, props.children);
}

var TAG_TONES = {
  neutral: 'neutral',
  success: 'success',
  warn: 'warning',
  warning: 'warning',
  danger: 'danger',
  info: 'info',
  outline: 'outline',
  solid: 'solid',
  quiet: 'quiet',
};

function DshTag(props) {
  var rawTone = props.tone || 'neutral';
  var HostTag = PRIMITIVES && PRIMITIVES.Tag;
  if (isHostPrimitive(HostTag)) {
    return React.createElement(HostTag, {
      tone: TAG_TONES[rawTone] || 'neutral',
      className: props.className,
    }, props.children);
  }
  return React.createElement('span', {
    className: mergeClass('bsim-tag', 'bsim-tag--' + rawTone, props.className),
  }, props.children);
}

var DOT_STATES = {
  done: 'done',
  completed: 'done',
  active: 'ongoing',
  current: 'ongoing',
  ongoing: 'ongoing',
  rework: 'warning',
  warn: 'warning',
  warning: 'warning',
  blocked: 'error',
  error: 'error',
};

function DshStateDot(props) {
  var raw = String(props.state || 'idle').replace(/[^a-z_]/gi, '');
  var HostDot = PRIMITIVES && PRIMITIVES.StateDot;
  if (isHostPrimitive(HostDot)) {
    return React.createElement(HostDot, {
      state: DOT_STATES[raw] || 'idle',
      size: props.size,
      appearance: props.appearance,
      className: props.className,
    });
  }
  return React.createElement('span', {
    className: mergeClass('bsim-dot', 'bsim-dot--' + raw.replace(/[^a-z]/g, ''), props.className),
    style: props.style,
  });
}

var MD_LABELS = { copy: '', copied: '', code: '', diagram: '' };

function escapeCurrencyDollars(raw) {
  var value = String(raw || '');
  return value.replace(
    /(^|\n)(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?)?\n\2[^\n]*(?=\n|$)|(`+)[\s\S]*?\3|\$\$[\s\S]*?\$\$|\\[\s\S]|\$(?=\d)/g,
    function (match) {
      return match === '$' ? '\\$' : match;
    },
  );
}

function DshMarkdown(props) {
  var content = props.text === null || props.text === undefined ? '' : String(props.text);
  var HostMd = PRIMITIVES && PRIMITIVES.MarkdownText;
  if (isHostPrimitive(HostMd)) {
    return React.createElement(HostMd, {
      text: escapeCurrencyDollars(content),
      streaming: false,
      labels: MD_LABELS,
      variant: props.variant || 'body',
    });
  }
  return React.createElement('p', { className: props.className || 'bsim-hero-reason' }, content);
}

function DshPathLabel(props) {
  var value = props.path === null || props.path === undefined ? '' : String(props.path);
  var HostPath = PRIMITIVES && PRIMITIVES.PathLabel;
  if (isHostPrimitive(HostPath)) {
    return React.createElement(HostPath, { path: value, className: props.className });
  }
  return React.createElement('code', { className: props.className || 'bsim-path' }, value);
}

function DshSegmentedTabs(props) {
  var HostTabs = PRIMITIVES && PRIMITIVES.SegmentedTabs;
  if (isHostPrimitive(HostTabs)) {
    return React.createElement(HostTabs, {
      items: props.items,
      value: props.value,
      onChange: props.onChange,
      label: props.label || '',
      className: props.className,
    });
  }
  return React.createElement('div', {
    role: 'tablist',
    'aria-label': props.label || '',
    className: mergeClass('bsim-seg-tabs', props.className),
  }, (props.items || []).map(function (item) {
    var active = item.value === props.value;
    return React.createElement('button', {
      key: item.value,
      id: item.id,
      type: 'button',
      role: 'tab',
      'aria-selected': active,
      'aria-controls': item.panelId,
      className: mergeClass('bsim-seg-tab', active ? 'bsim-seg-tab--active' : ''),
      onClick: function () { props.onChange(item.value); },
    }, item.label);
  }));
}

function DshInput(props) {
  var HostInput = PRIMITIVES && PRIMITIVES.Input;
  if (isHostPrimitive(HostInput)) return React.createElement(HostInput, props);
  var next = Object.assign({}, props, { className: mergeClass('bsim-input', props.className) });
  delete next.icon;
  return React.createElement('input', next);
}

function DshTooltip(props) {
  var HostTooltip = PRIMITIVES && PRIMITIVES.Tooltip;
  if (isHostPrimitive(HostTooltip)) return React.createElement(HostTooltip, props, props.children);
  return props.children || null;
}

function DshMenuSurface(props) {
  var HostSurface = PRIMITIVES && PRIMITIVES.MenuSurface;
  if (isHostPrimitive(HostSurface)) return React.createElement(HostSurface, props, props.children);
  return React.createElement('div', { className: mergeClass('bsim-menu-surface', props.className) }, props.children);
}

function usePopoverDismiss(open, onClose, containerRef, triggerRef) {
  var closeRef = React.useRef(onClose);
  closeRef.current = onClose;
  React.useEffect(function () {
    if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
    var onKeyDown = function (event) {
      if (!event || event.key !== 'Escape') return;
      if (typeof closeRef.current === 'function') closeRef.current();
      var trigger = triggerRef && triggerRef.current;
      if (trigger && typeof trigger.focus === 'function') trigger.focus();
    };
    var onPointerDown = function (event) {
      var container = containerRef && containerRef.current;
      if (!container || typeof container.contains !== 'function') return;
      if (event && event.target && container.contains(event.target)) return;
      if (typeof closeRef.current === 'function') closeRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return function () {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open, containerRef, triggerRef]);
}

function encodeAddressSegment(segment) {
  return encodeURIComponent(segment).replace(/%3A/gi, ':');
}

// Match vendor/dsh workspace-path file-address.js `sessionFileAddress` grammar.
function sessionFileAddress(sessionId, filePath) {
  var normalized = String(filePath || '').replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  var pathPart = normalized.split('/').map(encodeAddressSegment).join('/');
  return 'dsh-resource://file/session/' + encodeAddressSegment(String(sessionId || '')) + '/' + pathPart;
}

function openCaseDocument(sidebarRight, sessionId, runPath, relPath) {
  if (!sidebarRight || typeof sidebarRight.openResource !== 'function' || !sessionId || !runPath) return false;
  var base = String(runPath).replace(/\/+$/, '');
  var rel = String(relPath || '').replace(/^\/+/, '');
  var target = rel ? base + '/' + rel : base;
  try {
    sidebarRight.openResource(sessionFileAddress(sessionId, target), { preferNewPane: true });
    return true;
  } catch (err) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('bizsim: openResource fallback', err);
    }
    return false;
  }
}

// Client constants: ids, kinds, and limits shared by the bridge, the surfaces,
// and the slot registration. No React and no side effects.
//
// Section map: constants -> dictionaries -> style tokens -> host bridge -> pure helpers
// -> surface renderers -> run settings surface -> slot registration -> entry.

var ID = 'dsh-bizsim-pack';
    var KIND = 'bizsim-cockpit';
    var CASES_ID = 'dsh-bizsim-cases';
    var CASES_KIND = 'bizsim-cases';
    var PROCESS_ID = 'dsh-bizsim-process';
    var PROCESS_KIND = 'bizsim-process';
    var VIEW_ID = 'bizsim-decision';
    var SETTINGS_ID = 'bizsim-settings';
    var SETTINGS_KIND = 'bizsim-settings';
    var NS = 'bizsim';
    var POLL_MS = 2000;
    var MAX_CASE_PATHS = 50;
    var MAX_VIEW_CANDIDATES = 200;
    var MAX_NEW_BP_BYTES = 1024 * 1024;

// The zh dictionary: every key is bilingual; cockpit-client.spec.mjs checks parity.

    // --- Dictionaries: every user-facing label; identifiers stay English ---
var ZH = {
      'tab.title': 'BizSim',
      'tab.guide': 'BizSim Cockpit',
      'hub.brief': '简报',
      'brief.title': '决策简报',
      'brief.noWorkspace': '没有工作区',
      'brief.loading': '正在读取案件…',
      'brief.error': '暂时读不到这个案件，请稍后重试',
      'brief.noCase': '这个会话还没有打开案件',
      'brief.noCaseHint': '从 案件 打开一个，或开始一个新会话并贴 BP；这里会显示它的决策简报',
      'brief.runSet': '这个工作区是 runs 目录本身，不是项目目录',
      'brief.runSetHint': '请打开它的上一级项目目录；案件都在那里',
      'brief.degraded': '部分文件读取失败，显示的是降级视图',
      'brief.legacy': '这个案件早于决策简报；可以打开 FINAL',
      'brief.notReady': '简报还没准备好',
      'brief.missing': '还缺',
      'brief.unreadable': '简报文件读不了',
      'brief.unreadableHint': '文件存在但无法解析；修复 assessment/DECISION.json 后再刷新。',
      'brief.call': '我的判断',
      'brief.crux': '关键点',
      'brief.ask': '你的决定',
      'brief.final': 'FINAL',
      'brief.updated': '截至',
      'brief.recommended': '推荐',
      'brief.answer': '在对话里回答；这里只读',
      'level.quick': '快速评审',
      'level.stress': '压力测试',
      'level.decision': '决策评审',
      'readiness.ready': '完整',
      'readiness.ready_with_gaps': '有已记录的缺口',
      'readiness.not_ready': '未就绪',
      'readiness.legacy': '旧版',
      'recommendation.go': '进入',
      'recommendation.conditional_go': '有条件进入',
      'recommendation.no_go': '不进入',
      'recommendation.insufficient_evidence': '证据不足',
      'confidence.low': '低',
      'confidence.medium': '中',
      'confidence.high': '高',
      'view.decision': '决策',
      'view.call': '判断',
      'view.crux': '关键点',
      'view.change': '最可能改变判断的',
      'view.against': '反方',
      'view.gaps': '还不知道的',
      'view.instrument': '这个 run 是怎么做出来的',
      'view.ask': '你的决定',
      'view.evidence': '证据',
      'view.answerInComposer': '在对话里回答；这里不回答问题',
      'view.recorded': '已记录',
      'view.none': '无',
      'view.recommended': '推荐',
      'view.owner': '负责人',
      'view.clock': '时点',
      'view.reversibility': '可逆性',
      'view.review': '复查',
      'view.trigger': '重开条件',
      'view.condition': '条件',
      'view.source': '来源',
      'view.variable': '变量',
      'view.currentValue': '当前',
      'view.threshold': '阈值',
      'view.effect': '影响',
      'view.resolve': '解决',
      'view.kill': '止损',
      'view.notProvided': '未提供',
      'view.route': '路径',
      'reversibility.two_way': '可逆',
      'reversibility.one_way': '不可逆',
      'reversibility.irreversible': '不可逆',
      'cases.title': '案件',
      'cases.found': '{n} 个案件',
      'cases.newSession': '新建会话',
      'cases.filterAll': '全部',
      'cases.filterAttention': '待你决定',
      'cases.filterActive': '进行中',
      'cases.filterClosed': '已关闭',
      'cases.searchPlaceholder': '搜索案件、问题或工作区…',
      'cases.noMatches': '没有匹配的案件',
      'cases.selectHint': '在左侧选择一个案件，即可在这里只读预览决策简报',
      'cases.closePreview': '收起预览',
      'process.title': '过程',
      'process.guide': '推演过程',
      'process.guideDesc': '看这个结论怎么被生产出来',
      'process.error': '暂时读不到过程',
      'process.phases': '阶段',
      'process.verdicts': '评审意见',
      'process.pev': '验证',
      'process.hitl': '人工决策',
      'process.checks': '校验历史',
      'process.findings': '发现',
      'process.dissent': '分歧',
      'process.gaps': '缺口',
      'process.noChecks': '没有校验记录',
      'process.truncated': '已截断',
      'process.na': '不适用',
      'process.done': '完成',
      'process.current': '当前',
      'process.pending': '待走',
      'process.skipped': '未走',
      'process.blocked': '阻塞',
      'process.scopeSimulated': '模拟操作席位',
      'process.scopeHuman': '人工决策',
      'process.scopeMixed': '混合：{o} 模拟 / {u} 人工',
      'process.scopeUnknown': '口径未记录',
      'process.notBoard': '不是真实董事会决定',
      'brief.retry': '重试',
      'ask.noRecommendation': '未给出推荐',
      'ask.showAll': '查看全部选项',
      'ask.showLess': '收起选项',
      'cases.guide': '选择案件',
      'cases.loading': '正在读取案件…',
      'cases.error': '暂时读不到案件',
      'cases.empty': '还没有案件工作区',
      'cases.entryHint': '开始一个新推演：新会话 → 贴 BP',
      'cases.pickProject': '选择项目目录',
      'cases.picking': '正在选择目录…',
      'cases.pickHint': '选择一个已存在的项目文件夹；产品只会在里面创建自己的运行目录，不会改动其它文件。',
      'cases.pickFailed': '选择或登记项目目录失败',
      'cases.pickUnavailable': '当前浏览器无法打开系统目录选择器，请点击左侧边栏工作区旁的「+」添加项目目录。',
      'cases.pickCanceled': '已取消，没有写入任何内容',
      'cases.notRun': '另有工作区不是案件',
      'cases.refresh': '刷新',
      'cases.open': '打开',
      'cases.linked': '会话已挂接',
      'cases.unreadable': '案件读不了',
      'cases.unreadableHint': '这个案件的 state.json 无法读取；修复后刷新再打开',
      'cases.unreadableDecisionsHint': '这个案件的 decisions/DECISIONS.md 无法读取；修复后刷新再打开',
      'cases.unlinked': '会话未挂接',
      'cases.opening': '正在打开…',
      'cases.openFailed': '打开失败',
      'cases.question': '决策问题',
      'cases.phase': '阶段',
      'cases.updated': '更新',
      'cases.readiness': '就绪度',
      'cases.pendingQuestion': 'H0 待填写',
      'cases.noService': '工作区服务不可用',
      'phase.intake': '立项',
      'phase.framed': '已框定',
      'phase.basis': '基准',
      'phase.simulated': '已模拟',
      'phase.reviewed': '已评审',
      'phase.candidates': '候选',
      'phase.validated': '已验证',
      'phase.closed': '已关闭',
      'step.basis': '基准',
      'step.scenario': '情景',
      'step.assessment': '评估',
      'step.panel': '评审',
      'step.pev-a': '验证',
      'process.stage.done': '完成',
      'process.stage.active': '进行中',
      'process.stage.rework': '返工',
      'process.stage.blocked': '阻塞',
      'process.stage.pending': '待走',
      'process.stage.skipped': '未走',
      'process.stage.na': '不适用',
      'process.summary.intakeConfirmed': '问题、边界与成功标准已确认',
      'process.summary.intakePending': '待确认立项',
      'process.summary.framedFrozen': '框架已冻结',
      'process.summary.framedPending': '待冻结框架',
      'process.summary.basisStats': '数据 {total} 条：可用 {usable} / 有条件 {conditional} / 缺 {missing} / 冲突 {conflicting}',
      'process.summary.basisUnknown': '数据与假设未统计',
      'process.summary.simulatedDone': '情景与评估已生成',
      'process.summary.simulatedPending': '情景与评估待生成',
      'process.summary.reviewedStats': '{seats} 席独立评审：支持 {support} / 有条件 {conditional} / 反对 {oppose}',
      'process.summary.reviewedNone': '评审未跑',
      'process.summary.candidatesSkipped': '未走候选流程',
      'process.summary.candidatesPending': '待走候选',
      'process.summary.candidatesDone': '候选已生成',
      'process.summary.validatedSkipped': '未走验证流程',
      'process.summary.validatedPending': '待验证',
      'process.summary.validatedDone': '验证已完成',
      'process.summary.closedDelivered': '已关闭并交付',
      'process.summary.closedPending': '待关闭与交付',
      'process.summary.unknown': '状态未记录',
      'process.summary.reviewedNa': '不适用',
      'process.summary.reviewedQuick': '快速评审：无需独立评审',
      'process.summary.candidatesNa': '不适用',
      'process.summary.validatedNa': '不适用',
      'process.exception.validation': '验证未通过（{iteration}）：需人工裁决或重跑',
      'process.exception.blocked': '运行已暂停：需人工处置',
      'process.exception.gate': '最后一步校验未通过：修复后重跑',
      'process.exceptionTitle': '需要处理',
      'process.techDetail': '技术明细',
      'process.techSummary': '{attempts} 次校验，{fails} 次未通过',
      'process.reliability': '可靠性',
      'process.reliabilityEvidence': '证据 {usable}/{total}',
      'process.reliabilityPanel': '独立评审 {seats} 席',
      'process.reliabilityValidation': '验证 {verdict}',
      'process.reliabilityUnknown': '证据未统计',
      'process.reliabilityMissing': '未跑',
      'process.reliabilityNa': '不适用',
      'process.verdict.pass': '通过',
      'process.verdict.fail': '未通过',
      'process.verdict.human_review_required': '需人工',
      'process.critical': '关键',
      'process.verdict.missing': '未跑',
      'verdict.support': '支持',
      'verdict.conditional': '有条件',
      'verdict.oppose': '反对',
      'verdict.other': '其他',
      'crux.verified': '已验证',
      'crux.not_verified': '未验证',
      'crux.rejected': '被推翻',
      'brief.falsifier': '什么会推翻',
      'brief.against': '反方',
      'brief.noAgainst': '无已记录的反方',
      'brief.againstDissent': '反对',
      'brief.againstRedTeam': '红队',
      'brief.gaps': '还不知道的',
      'brief.noGaps': '无已记录缺口',
      'brief.impact': '影响',
      'brief.gapOwner': '负责人',
      'brief.gapDue': '期限',
      'brief.next': '下一步',
      'brief.hitl': '待你决定：{type}',
      'brief.noHuman': '无需你操作',
      'hitl.frame_run': '立项确认',
      'hitl.review_route': '路线选择',
      'hitl.candidate_disposition': '采纳决定',
      'hitl.blocked': '已阻塞，待人工复核',
      'hitl.option.confirm': '确认',
      'hitl.option.approve': '批准',
      'hitl.option.finalize': '继续采纳',
      'hitl.option.candidates': '先看候选',
      'hitl.option.stop': '停',
      'hitl.option.adopt': '采纳',
      'hitl.option.revise': '修订',
      'hitl.option.alternative': '选替代',
      'hitl.option.reject': '拒绝',
      'hitl.owner.user': '人工',
      'hitl.owner.operator': '模拟',
      'hitl.status.confirmed': '已确认',
      'hitl.basis_authorize': '基准授权',
      'cases.needsYou': '待你决定',
      'cases.active': '进行中',
      'cases.closed': '已关闭',
      'cases.pending': '待你决定',
      'cases.blocked': '已阻塞',
      'cases.current': '当前',
      'common.loading': '正在读取…',
      'settings.title': '推演设置',
      'settings.subtitle': '只影响新推演；BP 和问题在对话里',
      'settings.pace': '档位',
      'settings.pace.auto': '自动',
      'settings.pace.fast': '快',
      'settings.pace.medium': '中速',
      'settings.pace.slow': '慢（尽调）',
      'settings.pace.custom': '自定义',
      'settings.pace.customHint': '自定义：写出你的要求',
      'settings.pace.autoHint': '我根据 BP 判断',
      'settings.pace.fastHint': '半天～1 天，直接判断',
      'settings.pace.mediumHint': '2～3 天，评审团 + 红队',
      'settings.pace.slowHint': '一周+，候选 + 独立验证',
      'settings.evidence': '证据',
      'settings.evidence.auto': '自动',
      'settings.evidence.bp_only': '只看 BP',
      'settings.evidence.public_research': '公开研究',
      'settings.evidence.internal_data': '内部数据',
      'settings.evidence.named_human': '指定人访谈',
      'settings.evidence.custom': '自定义',
      'settings.output': '交付',
      'settings.output.auto': '自动',
      'settings.output.brief': '决策简报',
      'settings.output.one_pager': '一页纸',
      'settings.output.board_memo': '投委会材料',
      'settings.output.custom': '自定义',
      'settings.customPlaceholder': '写出你的要求',
      'settings.customRequired': '自定义需要写出要求，空着不会保存',
      'settings.saved': '已保存',
      'settings.saving': '保存中…',
      'settings.saveFailed': '保存失败',
      'settings.noWorkspace': '没有工作区',
      'settings.entry': '设置',
      'settings.entryWith': '{entry} · {pace}',
      'settings.entryUnread': '设置 · 未读取',
      'settings.entryLocaleLost': '设置 · 语言未记录',
      'settings.localeUnrecorded': '界面语言没有写入设置文件；H0 会按 zh 回退。检查连接后重试，或在 H0 说明交付语言。',
      'settings.note': '只写工作区的设置文件；不碰案件文件。',
      'new.taskDetail': '需要：一个决策问题 + 可读的商业计划。交付：决策简报与一页纸 FINAL，带出处。拍板：你——系统只给建议，不代替你采纳。',
      'language.zh': '中文',
      'language.en': 'English',
      'new.submitting': '正在创建…',
      'doc.basis': 'BASIS.md',
      'doc.scenarios': 'SCENARIOS.md',
      'doc.assessment': 'ASSESSMENT.md',
      'doc.panel': 'PANEL.md',
      'doc.previewFinal': '分屏预览 FINAL',
      'ambient.openBrief': '打开简报',
      'ambient.openProcess': '查看过程',
      'ambient.openSettings': '推演设置',
      'ambient.openCases': '案件总览',
      'ambient.expand': '展开进度',
      'ambient.collapse': '收起进度',
      'ambient.deliverable': '已生成决策简报',
      'cmd.bizsimDesc': '打开 BizSim 简报、过程、设置或案件面板',
      'cmd.paceDesc': '设置下一次新推演的默认档位',
      'process.subagentSection': '角色推演对话',
      'process.openSubagent': '查看子会话',
      'process.subagentUnavailable': '记录不可用',
    };

// The en dictionary: every key is bilingual; cockpit-client.spec.mjs checks parity.

var EN = {
      'tab.title': 'BizSim',
      'tab.guide': 'BizSim Cockpit',
      'hub.brief': 'Brief',
      'brief.title': 'Decision brief',
      'brief.noWorkspace': 'No workspace',
      'brief.loading': 'Reading the case…',
      'brief.error': 'The case is not available right now; try again',
      'brief.noCase': 'This session has no case open yet',
      'brief.noCaseHint': 'Open one from Cases, or start a new session and paste the BP; its brief appears here',
      'brief.runSet': 'This workspace is the runs folder itself, not the project',
      'brief.runSetHint': 'Open the parent project directory; the cases live there',
      'brief.degraded': 'Some files failed to read; this is a degraded view',
      'brief.legacy': 'This case predates the decision brief; FINAL is available',
      'brief.notReady': 'The brief is not ready',
      'brief.missing': 'Missing',
      'brief.unreadable': 'The brief file cannot be read',
      'brief.unreadableHint': 'The file exists but cannot be parsed; repair assessment/DECISION.json and refresh.',
      'brief.call': 'The call',
      'brief.crux': 'The crux',
      'brief.ask': 'Your decision',
      'brief.final': 'FINAL',
      'brief.updated': 'As of',
      'brief.recommended': 'Recommended',
      'brief.answer': 'Answer in the composer; this surface is read-only',
      'level.quick': 'Quick review',
      'level.stress': 'Stress test',
      'level.decision': 'Decision review',
      'readiness.ready': 'Complete',
      'readiness.ready_with_gaps': 'Owned gaps',
      'readiness.not_ready': 'Not ready',
      'readiness.legacy': 'Legacy',
      'recommendation.go': 'Go',
      'recommendation.conditional_go': 'Conditional go',
      'recommendation.no_go': 'No-go',
      'recommendation.insufficient_evidence': 'Insufficient evidence',
      'confidence.low': 'Low',
      'confidence.medium': 'Medium',
      'confidence.high': 'High',
      'view.decision': 'Decision',
      'view.call': 'The call',
      'view.crux': 'The crux',
      'view.change': 'What would change the answer',
      'view.against': 'The case against',
      'view.gaps': "What we don't know",
      'view.instrument': 'How this run was made',
      'view.ask': 'Your call',
      'view.evidence': 'Evidence',
      'view.answerInComposer': 'Answer in the composer; this surface does not answer',
      'view.recorded': 'Recorded',
      'view.none': 'none',
      'view.recommended': 'Recommended',
      'view.owner': 'Owner',
      'view.clock': 'Clock',
      'view.reversibility': 'Reversibility',
      'view.review': 'Review',
      'view.trigger': 'Reopen trigger',
      'view.condition': 'Condition',
      'view.source': 'Source',
      'view.variable': 'Variable',
      'view.currentValue': 'Current',
      'view.threshold': 'Threshold',
      'view.effect': 'Effect',
      'view.resolve': 'Resolve',
      'view.kill': 'Kill',
      'view.notProvided': 'Not provided',
      'view.route': 'Route',
      'reversibility.two_way': 'Two-way',
      'reversibility.one_way': 'One-way',
      'reversibility.irreversible': 'Irreversible',
      'cases.title': 'Cases',
      'cases.found': '{n} cases',
      'cases.newSession': 'New session',
      'cases.filterAll': 'All',
      'cases.filterAttention': 'Needs you',
      'cases.filterActive': 'Active',
      'cases.filterClosed': 'Closed',
      'cases.searchPlaceholder': 'Filter cases, questions, or workspaces…',
      'cases.noMatches': 'No matching cases',
      'cases.selectHint': 'Pick a case on the left for a read-only Brief preview',
      'cases.closePreview': 'Close',
      'process.title': 'Process',
      'process.guide': 'Run process',
      'process.guideDesc': 'How this conclusion was produced',
      'process.error': 'The process is not available yet',
      'process.phases': 'Phases',
      'process.verdicts': 'Panel verdicts',
      'process.pev': 'PEV',
      'process.hitl': 'HITL records',
      'process.checks': 'Check history',
      'process.findings': 'findings',
      'process.dissent': 'Dissent',
      'process.gaps': 'Gaps',
      'process.noChecks': 'No check records',
      'process.truncated': 'Truncated',
      'process.na': 'N/A',
      'process.done': 'Done',
      'process.current': 'Current',
      'process.pending': 'Pending',
      'process.skipped': 'Skipped',
      'process.blocked': 'Blocked',
      'process.scopeSimulated': 'Simulated operator',
      'process.scopeHuman': 'Human decisions',
      'process.scopeMixed': 'Mixed: {o} operator / {u} human',
      'process.scopeUnknown': 'Scope not recorded',
      'process.notBoard': 'Not a real board decision',
      'brief.retry': 'Retry',
      'ask.noRecommendation': 'No recommendation given',
      'ask.showAll': 'Show all options',
      'ask.showLess': 'Show fewer options',
      'cases.guide': 'Choose a case',
      'cases.loading': 'Reading cases…',
      'cases.error': 'The cases are not available yet',
      'cases.empty': 'No case workspaces yet',
      'cases.entryHint': 'Start a new run: new session → paste the BP',
      'cases.pickProject': 'Choose a project folder',
      'cases.picking': 'Selecting folder…',
      'cases.pickHint': 'Pick an existing project folder; the product only creates its own run folder inside it and touches nothing else.',
      'cases.pickFailed': 'Could not choose or register the project folder',
      'cases.pickUnavailable': 'The native folder picker is unavailable in this browser. Click "+" next to Workspaces in the left sidebar to add a project folder.',
      'cases.pickCanceled': 'Canceled; nothing was written',
      'cases.notRun': 'Other workspaces are not cases',
      'cases.refresh': 'Refresh',
      'cases.open': 'Open',
      'cases.linked': 'Session linked',
      'cases.unreadable': 'Case unreadable',
      'cases.unreadableHint': 'This case state.json cannot be read; repair it and refresh',
      'cases.unreadableDecisionsHint': 'This case decisions/DECISIONS.md cannot be read; repair it and refresh',
      'cases.unlinked': 'Session not linked',
      'cases.opening': 'Opening…',
      'cases.openFailed': 'Could not open the case',
      'cases.question': 'Decision question',
      'cases.phase': 'Phase',
      'cases.updated': 'Updated',
      'cases.readiness': 'Readiness',
      'cases.pendingQuestion': 'H0 pending',
      'cases.noService': 'The workspaces service is unavailable',
      'phase.intake': 'Intake',
      'phase.framed': 'Framed',
      'phase.basis': 'Basis',
      'phase.simulated': 'Simulated',
      'phase.reviewed': 'Reviewed',
      'phase.candidates': 'Candidates',
      'phase.validated': 'Validated',
      'phase.closed': 'Closed',
      'step.basis': 'Basis',
      'step.scenario': 'Scenarios',
      'step.assessment': 'Assessment',
      'step.panel': 'Panel',
      'step.pev-a': 'PEV',
      'process.stage.done': 'Done',
      'process.stage.active': 'In progress',
      'process.stage.rework': 'Reworked',
      'process.stage.blocked': 'Blocked',
      'process.stage.pending': 'Not started',
      'process.stage.skipped': 'Skipped',
      'process.stage.na': 'Not applicable',
      'process.summary.intakeConfirmed': 'Question, boundary, and success measures confirmed',
      'process.summary.intakePending': 'Framing not confirmed',
      'process.summary.framedFrozen': 'Frame frozen',
      'process.summary.framedPending': 'Frame not frozen',
      'process.summary.basisStats': '{total} data rows: {usable} usable / {conditional} conditional / {missing} missing / {conflicting} conflicting',
      'process.summary.basisUnknown': 'Data and assumptions not counted',
      'process.summary.simulatedDone': 'Scenarios and assessment produced',
      'process.summary.simulatedPending': 'Scenarios and assessment pending',
      'process.summary.reviewedStats': '{seats} independent reviews: {support} support / {conditional} conditional / {oppose} oppose',
      'process.summary.reviewedNone': 'Review not run',
      'process.summary.candidatesSkipped': 'Candidate path skipped',
      'process.summary.candidatesPending': 'Candidate path pending',
      'process.summary.candidatesDone': 'Candidates produced',
      'process.summary.validatedSkipped': 'Validation skipped',
      'process.summary.validatedPending': 'Validation pending',
      'process.summary.validatedDone': 'Validation complete',
      'process.summary.closedDelivered': 'Closed and delivered',
      'process.summary.closedPending': 'Close and delivery pending',
      'process.summary.unknown': 'State not recorded',
      'process.summary.reviewedNa': 'Not applicable',
      'process.summary.reviewedQuick': 'Quick review: no separate panel',
      'process.summary.candidatesNa': 'Not applicable',
      'process.summary.validatedNa': 'Not applicable',
      'process.exception.validation': 'Validation failed ({iteration}): human review or rerun needed',
      'process.exception.blocked': 'Run paused: a human decision is needed',
      'process.exception.gate': 'The last check did not pass: fix and rerun',
      'process.exceptionTitle': 'Needs attention',
      'process.techDetail': 'Technical detail',
      'process.techSummary': '{attempts} checks, {fails} failed',
      'process.reliability': 'Reliability',
      'process.reliabilityEvidence': 'Evidence {usable}/{total}',
      'process.reliabilityPanel': '{seats} independent reviews',
      'process.reliabilityValidation': 'Validation {verdict}',
      'process.reliabilityUnknown': 'Evidence not counted',
      'process.reliabilityMissing': 'Not run',
      'process.reliabilityNa': 'Not applicable',
      'process.verdict.pass': 'passed',
      'process.verdict.fail': 'failed',
      'process.verdict.human_review_required': 'needs a human',
      'process.critical': 'critical',
      'process.verdict.missing': 'not run',
      'verdict.support': 'Support',
      'verdict.conditional': 'Conditional',
      'verdict.oppose': 'Oppose',
      'verdict.other': 'Other',
      'crux.verified': 'Verified',
      'crux.not_verified': 'Not verified',
      'crux.rejected': 'Rejected',
      'brief.falsifier': 'What would falsify it',
      'brief.against': 'The case against',
      'brief.noAgainst': 'No recorded countercase',
      'brief.againstDissent': 'Dissent',
      'brief.againstRedTeam': 'Red team',
      'brief.gaps': 'What we do not know',
      'brief.noGaps': 'No recorded gaps',
      'brief.impact': 'Impact',
      'brief.gapOwner': 'Owner',
      'brief.gapDue': 'Due',
      'brief.next': 'Next step',
      'brief.hitl': 'Waiting on you: {type}',
      'brief.noHuman': 'No action needed from you',
      'hitl.frame_run': 'framing',
      'hitl.review_route': 'route choice',
      'hitl.candidate_disposition': 'adoption',
      'hitl.blocked': 'Blocked, needs human review',
      'hitl.option.confirm': 'Confirm',
      'hitl.option.approve': 'Approve',
      'hitl.option.finalize': 'Finalize',
      'hitl.option.candidates': 'Candidates',
      'hitl.option.stop': 'Stop',
      'hitl.option.adopt': 'Adopt',
      'hitl.option.revise': 'Revise',
      'hitl.option.alternative': 'Alternative',
      'hitl.option.reject': 'Reject',
      'hitl.owner.user': 'Human',
      'hitl.owner.operator': 'Simulated',
      'hitl.status.confirmed': 'Confirmed',
      'hitl.basis_authorize': 'basis authorization',
      'cases.needsYou': 'Needs you',
      'cases.active': 'In progress',
      'cases.closed': 'Closed',
      'cases.pending': 'Needs you',
      'cases.blocked': 'Blocked',
      'cases.current': 'Current',
      'common.loading': 'Loading…',
      'settings.title': 'Run settings',
      'settings.subtitle': 'Applies to new runs only; BP and question live in the chat',
      'settings.pace': 'Pace',
      'settings.pace.auto': 'Auto',
      'settings.pace.fast': 'Fast',
      'settings.pace.medium': 'Standard',
      'settings.pace.slow': 'Slow (diligence)',
      'settings.pace.custom': 'Custom',
      'settings.pace.customHint': 'Custom: write your requirement',
      'settings.pace.autoHint': 'I decide from the BP',
      'settings.pace.fastHint': 'Half a day; a direct call',
      'settings.pace.mediumHint': '2–3 days; panel + red team',
      'settings.pace.slowHint': 'A week+; candidates + independent validation',
      'settings.evidence': 'Evidence',
      'settings.evidence.auto': 'Auto',
      'settings.evidence.bp_only': 'BP only',
      'settings.evidence.public_research': 'Public research',
      'settings.evidence.internal_data': 'Internal data',
      'settings.evidence.named_human': 'Named human',
      'settings.evidence.custom': 'Custom',
      'settings.output': 'Delivery',
      'settings.output.auto': 'Auto',
      'settings.output.brief': 'Decision brief',
      'settings.output.one_pager': 'One-pager',
      'settings.output.board_memo': 'Board memo',
      'settings.output.custom': 'Custom',
      'settings.customPlaceholder': 'Write your requirement',
      'settings.customRequired': 'Custom needs your requirement; an empty one is not saved',
      'settings.saved': 'Saved',
      'settings.saving': 'Saving…',
      'settings.saveFailed': 'Save failed',
      'settings.noWorkspace': 'No workspace',
      'settings.entry': 'Settings',
      'settings.entryWith': '{entry} · {pace}',
      'settings.entryUnread': 'Settings · Unavailable',
      'settings.entryLocaleLost': 'Settings · Language not recorded',
      'settings.localeUnrecorded': 'The interface language was not written to the settings file; H0 will fall back to zh. Retry after checking the connection, or state the delivery language in H0.',
      'settings.note': 'Writes the workspace settings file only; no case file.',
      'new.taskDetail': 'Needs: one decision question plus a readable business plan. Delivers: a decision brief and a one-page FINAL with provenance. Decides: you; the system only recommends.',
      'language.zh': '中文',
      'language.en': 'English',
      'new.submitting': 'Creating…',
      'doc.basis': 'BASIS.md',
      'doc.scenarios': 'SCENARIOS.md',
      'doc.assessment': 'ASSESSMENT.md',
      'doc.panel': 'PANEL.md',
      'doc.previewFinal': 'Preview FINAL',
      'ambient.openBrief': 'Open brief',
      'ambient.openProcess': 'View process',
      'ambient.openSettings': 'Run settings',
      'ambient.openCases': 'Cases hub',
      'ambient.expand': 'Expand phases',
      'ambient.collapse': 'Collapse phases',
      'ambient.deliverable': 'Decision deliverable',
      'cmd.bizsimDesc': 'Open BizSim Brief, Process, Settings, or Cases hub',
      'cmd.paceDesc': 'Set default pace for upcoming runs',
      'process.subagentSection': 'Subagent chats',
      'process.openSubagent': 'Open subagent chat',
      'process.subagentUnavailable': 'Transcript unavailable',
    };

// Client module: style.js.

    // --- Style tokens and small markup primitives ---
    var TOKENS = {
      text: { color: 'var(--dsw-alias-fg)' },
      muted: { opacity: 0.65 },
      border: { border: '0.5px solid var(--dsw-alias-border-l2)' },
      accent: { color: 'var(--dsw-alias-link)' },
      error: { color: 'var(--dsw-alias-state-error-primary)' },
      card: {
        border: '0.5px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-md)',
        padding: '10px 12px',
        marginBottom: 10,
        background: 'var(--dsw-alias-bg-module-platform)',
      },
      button: {
        fontSize: 12,
        fontFamily: 'inherit',
        cursor: 'pointer',
        color: 'var(--dsw-alias-link)',
        background: 'transparent',
        border: '0.5px solid var(--dsw-alias-border-l2)',
        borderRadius: 'var(--dsw-radius-sm)',
        padding: '2px 8px',
      },
    };

    function text(value, fallback) {
      return value === null || value === undefined || value === '' ? fallback : String(value);
    }

    function tr(t, key, fallback) {
      var value = t ? t(key) : null;
      return value && value !== key ? value : text(fallback, key);
    }

    function fill(template, params) {
      var out = template;
      for (var key in (params || {})) {
        if (Object.prototype.hasOwnProperty.call(params, key)) out = out.split('{' + key + '}').join(String(params[key]));
      }
      return out;
    }

    function trParams(t, key, params, fallback) {
      return fill(tr(t, key, fallback), params);
    }

    function reliabilityText(t, reliability) {
      if (!reliability) return tr(t, 'process.reliabilityUnknown');
      var parts = [];
      var evidence = reliability.evidence || {};
      if (evidence.state === 'ok' || evidence.state === 'gaps') {
        parts.push(trParams(t, 'process.reliabilityEvidence', {
          usable: Number(evidence.usable || 0) + Number(evidence.conditional || 0),
          total: evidence.total || 0,
        }));
      } else {
        parts.push(tr(t, 'process.reliabilityUnknown'));
      }
      var panel = reliability.panel || {};
      if (panel.state === 'na') parts.push(tr(t, 'process.reliabilityNa'));
      else if (panel.state === 'ok') parts.push(trParams(t, 'process.reliabilityPanel', { seats: panel.seats || 0 }));
      else parts.push(tr(t, 'process.reliabilityMissing'));
      var validation = reliability.validation || {};
      if (validation.state === 'na') {
        if (panel.state !== 'na') parts.push(tr(t, 'process.reliabilityNa'));
      } else if (validation.state && validation.state !== 'missing') {
        parts.push(trParams(t, 'process.reliabilityValidation', { verdict: tr(t, 'process.verdict.' + validation.state, validation.state) }));
      } else parts.push(tr(t, 'process.reliabilityMissing'));
      return parts.join(' · ');
    }

    function summaryText(t, summary) {
      if (!summary || !summary.key) return '';
      return trParams(t, 'process.summary.' + summary.key, summary.params || {}, summary.key);
    }

    function exceptionText(t, exception) {
      if (!exception || !exception.key) return '';
      return trParams(t, 'process.exception.' + exception.key, exception.params || {}, exception.key);
    }

    function verdictLabel(t, verdict) {
      if (!verdict) return '—';
      if (verdict === 'support' || verdict === 'strong_support') return tr(t, 'verdict.support');
      if (verdict === 'conditional') return tr(t, 'verdict.conditional');
      if (verdict === 'oppose' || verdict === 'strong_oppose') return tr(t, 'verdict.oppose');
      return tr(t, 'verdict.other');
    }

    function reversibilityLabel(t, value) {
      if (!value) return '—';
      return tr(t, 'reversibility.' + value, value);
    }

    // One store per run path. Both surfaces subscribe; one fetch feeds both.

// Client module: async-guard.js.

// One latest-wins/generation controller for the client's four async surfaces
// (`useProjection`, `useProcess`, `useCases`, `settings`). A surface owns one
// generation counter (a reset bumps it) and each entry owns one sequence counter
// (a request bumps it). A token is current only while both still match, so a
// stale response, a late failure, or a response from before a reset never writes
// state.

function createGeneration() {
  return { value: 0 };
}

function bump(generation) {
  generation.value += 1;
}

function begin(seq, generation) {
  seq.value += 1;
  return { seq: seq.value, generation: generation.value };
}

function isCurrent(seq, generation, token) {
  return token !== null
    && token.seq === seq.value
    && token.generation === generation.value;
}

// Client module: store.js.


    // --- Host bridge: one store, conditional fetch, polling hooks ---
    var store = {};
    var storeGeneration = createGeneration();
    var passiveBySession = {};
    var passiveListeners = {};
    var autoOpenedSessions = {};
    var decisionViewCount = 0;
    var decisionViewListeners = [];
    var resetHooks = [];
    var subscribeHooks = [];

    function retainDecisionView() {
      decisionViewCount += 1;
      if (decisionViewCount === 1) decisionViewListeners.slice().forEach(function (fn) { fn(true); });
      return function () {
        if (decisionViewCount > 0) decisionViewCount -= 1;
        if (decisionViewCount === 0) decisionViewListeners.slice().forEach(function (fn) { fn(false); });
      };
    }
    function useDecisionViewActive() {
      var s = React.useState(decisionViewCount > 0);
      React.useEffect(function () {
        decisionViewListeners.push(s[1]);
        s[1](decisionViewCount > 0);
        return function () { decisionViewListeners = decisionViewListeners.filter(function (fn) { return fn !== s[1]; }); };
      }, []);
      return s[0];
    }
    function hasAutoOpenedSession(sessionId) { return Boolean(sessionId && autoOpenedSessions[sessionId]); }
    function markAutoOpenedSession(sessionId) { if (sessionId) autoOpenedSessions[sessionId] = true; }
    function tryAutoOpenCockpitTab(sidebarRight, sessionId) {
      if (!sessionId || hasAutoOpenedSession(sessionId)) return true;
      if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return false;
      try {
        sidebarRight.openTab(KIND, { params: { section: 'brief' } });
        markAutoOpenedSession(sessionId);
        return true;
      } catch (_error) {
        // bizsim-lint-allow no-silent-error-collapse: DSH sidebarRight.openTab throws until the session pane React tree calls adopt(sessionId); caller retries on a bounded backoff
        return false;
      }
    }

    function notifyPassive(sessionId) {
      var list = sessionId ? passiveListeners[sessionId] : null;
      if (list) list.slice().forEach(function (fn) { fn(); });
    }

    function usePassiveProjection(sessionId) {
      var setTick = React.useState(0)[1];
      React.useEffect(function () {
        if (!sessionId) return undefined;
        var fn = function () { setTick(function (v) { return v + 1; }); };
        if (!passiveListeners[sessionId]) passiveListeners[sessionId] = [];
        passiveListeners[sessionId].push(fn);
        return function () {
          if (!passiveListeners[sessionId]) return;
          passiveListeners[sessionId] = passiveListeners[sessionId].filter(function (item) { return item !== fn; });
          if (passiveListeners[sessionId].length === 0) delete passiveListeners[sessionId];
        };
      }, [sessionId]);
      return getCachedProjection(sessionId);
    }

    function onStoreReset(fn) {
      if (typeof fn === 'function' && resetHooks.indexOf(fn) < 0) resetHooks.push(fn);
    }

    function onStoreSubscribe(fn) {
      if (typeof fn !== 'function') return function () {};
      if (subscribeHooks.indexOf(fn) < 0) subscribeHooks.push(fn);
      return function () {
        subscribeHooks = subscribeHooks.filter(function (item) { return item !== fn; });
      };
    }

    function getCachedProjection(sessionId) {
      if (!sessionId) return null;
      return passiveBySession[sessionId] || null;
    }

    function refreshProjection(key) {
      if (!key) return;
      var current = store[key];
      if (current && (current.started || current.listeners.length > 0)) load(key);
    }

    function refreshAllProjections() {
      Object.keys(store).forEach(function (key) {
        var current = store[key];
        if (current && (current.started || current.listeners.length > 0)) load(key);
      });
    }
    function entry(key) {
      if (!store[key]) {
        store[key] = { data: null, error: null, failure: null, loading: true, listeners: [], timer: null, started: false, seq: { value: 0 } };
      }
      return store[key];
    }
    function snapshot(current) {
      // `failure` is the classified refusal; dropping it here is what let the
      // panels fall back to the error branch for every non-200.
      return { loading: current.loading, data: current.data, error: current.error, failure: current.failure };
    }
    function notify(current) {
      var next = snapshot(current);
      for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next);
    }
    function schedule(key) {
      var current = entry(key);
      if (current.timer) clearTimeout(current.timer);
      // A response that lands after the last subscriber left must not rearm
      // the poll; a new subscriber starts it again through subscribe().
      if (!current.started || current.listeners.length === 0) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      current.timer = setTimeout(function () { load(key); }, POLL_MS);
    }
    function pause(key) {
      var current = entry(key);
      if (current.timer) clearTimeout(current.timer);
      current.timer = null;
    }
    // A key is either a run path or `session:<id>`; the host resolves the
    // session's bound run, so the client never has to know a run path.
    function projectionUrl(key, detail) {
      var base = /^session:/.test(key)
        ? '/bizsim/projection?session=' + encodeURIComponent(key.slice('session:'.length))
        : '/bizsim/projection?run=' + encodeURIComponent(key);
      return detail ? base + '&detail=' + detail : base;
    }
    function load(key) {
      var current = entry(key);
      // One key, one current answer: a response applies only to the request that
      // produced it, so a focus reload cannot be overwritten by an older poll.
      var token = begin(current.seq, storeGeneration);
      if (current.loading && !current.data) notify(current);
      if (typeof fetch !== 'function') {
        current.loading = false;
        current.error = 'fetch unavailable';
        notify(current);
        return;
      }
      fetch(projectionUrl(key), { cache: 'no-store' })
        .then(function (response) {
          if (response.ok) return response.json();
          // A refusal carries a code; the status is diagnosis, not copy.
          return response.json().catch(function () { return {}; }).then(function (body) {
            var failure = /** @type {any} */ (new Error((body && body.error) || 'projection read failed'));
            failure.code = (body && body.code) || 'error';
            failure.status = response.status;
            // The run-set refusal names the parent so the panel can render it.
            if (body && typeof body.workspace === 'string') failure.workspace = body.workspace;
            throw failure;
          });
        })
        .then(function (data) {
          if (!isCurrent(current.seq, storeGeneration, token)) return;
          current.data = data;
          current.error = null;
          current.failure = null;
          current.loading = false;
          if (/^session:/.test(key)) {
            var hitSid = key.slice('session:'.length);
            passiveBySession[hitSid] = { data: data, noCase: false };
            notifyPassive(hitSid);
          }
          notify(current);
          schedule(key);
        })
        .catch(function (error) {
          if (!isCurrent(current.seq, storeGeneration, token)) return;
          current.error = error.message;
          current.failure = {
            code: error.code || 'error',
            status: error.status || 0,
            ...(error.workspace ? { workspace: error.workspace } : {}),
          };
          current.loading = false;
          if (current.failure.code === 'no-run') current.data = null;
          if (/^session:/.test(key) && (current.failure.code === 'no-run' || current.failure.code === 'no-case')) {
            var missSid = key.slice('session:'.length);
            passiveBySession[missSid] = { data: null, noCase: true };
            notifyPassive(missSid);
          }
          notify(current);
          schedule(key);
        });
    }
    function subscribe(key, listener) {
      var current = entry(key);
      current.listeners.push(listener);
      if (!current.started) {
        current.started = true;
        load(key);
        subscribeHooks.slice().forEach(function (fn) { fn(key, true); });
      } else {
        listener(snapshot(current));
      }
      return function () {
        current.listeners = current.listeners.filter(function (item) { return item !== listener; });
        if (current.listeners.length === 0) {
          current.started = false;
          pause(key);
          subscribeHooks.slice().forEach(function (fn) { fn(key, false); });
        }
      };
    }
    function cwdKey(props, cwd) {
      return props && props.sessionId ? 'session:' + props.sessionId : cwd;
    }
    function useProjection(cwd) {
      var state = React.useState({ loading: Boolean(cwd), data: null, error: null });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!cwd) {
          setView({ loading: false, data: null, error: 'no-workspace' });
          return undefined;
        }
        setView({ loading: true, data: null, error: null });
        var unsubscribe = subscribe(cwd, function (next) { setView(next); });
        var focus = function () { load(cwd); };
        var visibility = function () {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') pause(cwd);
          else load(cwd);
        };
        if (typeof window !== 'undefined') window.addEventListener('focus', focus);
        if (typeof document !== 'undefined') document.addEventListener('visibilitychange', visibility);
        return function () {
          unsubscribe();
          if (typeof window !== 'undefined') window.removeEventListener('focus', focus);
          if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', visibility);
        };
      }, [cwd]);
      return {
        loading: view.loading,
        data: view.data,
        error: view.error,
        failure: view.failure,
        reload: function () { load(cwd); },
      };
    }

    function normalizePath(value) {
      if (typeof value !== 'string' || value === '') return null;
      var trimmed = value.replace(/\/+$/, '');
      return trimmed === '' ? '/' : trimmed;
    }

    // The client sends only the workspace paths it already has, at most the
    // host bound. It never scans a runs root for cases.
    function workspacePaths(items) {
      var seen = {};
      var paths = [];
      for (var i = 0; i < items.length; i += 1) {
        var current = normalizePath(items[i] && items[i].path);
        if (!current || seen[current]) continue;
        seen[current] = true;
        paths.push(current);
        if (paths.length === MAX_CASE_PATHS) break;
      }
      return paths;
    }

    function workspaceSnapshot(workspaces) {
      return workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
        ? workspaces.list.getSnapshot()
        : null;
    }

    // The process document is heavy; fetch it lazily for the visible tab only,
    // never on the Brief/Decision 2s poll. Focus refreshes it.
    function useProcess(cwd) {
      var state = React.useState({ loading: Boolean(cwd), data: null, error: null });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!cwd) {
          setView({ loading: false, data: null, error: 'no-workspace' });
          return undefined;
        }
        setView({ loading: true, data: null, error: null });
        var alive = true;
        var seq = { value: 0 };
        var fetchProcess = function () {
          var token = begin(seq, storeGeneration);
          fetch(projectionUrl(cwd, 'process'), { cache: 'no-store' })
            .then(function (response) {
              if (!response.ok) throw new Error('process HTTP ' + response.status);
              return response.json();
            })
            .then(function (data) {
              if (!alive || !isCurrent(seq, storeGeneration, token)) return;
              setView({ loading: false, data: data, error: null });
            })
            .catch(function (error) {
              if (!alive || !isCurrent(seq, storeGeneration, token)) return;
              setView(function (current) {
                return { loading: false, data: current.data, error: error && error.message ? error.message : String(error) };
              });
            });
        };
        fetchProcess();
        var focus = function () { fetchProcess(); };
        if (typeof window !== 'undefined') window.addEventListener('focus', focus);
        return function () {
          alive = false;
          if (typeof window !== 'undefined') window.removeEventListener('focus', focus);
        };
      }, [cwd]);
      return view;
    }

    function useCases(workspaces, refresh, sessionId) {
      var version = React.useState(0);
      var setVersion = version[1];
      React.useEffect(function () {
        var list = workspaces && workspaces.list;
        if (!list || typeof list.subscribe !== 'function') return undefined;
        return list.subscribe(function () { setVersion(function (value) { return value + 1; }); });
      }, [workspaces]);
      var snapshot = workspaceSnapshot(workspaces);
      var items = snapshot && snapshot.items ? snapshot.items : [];
      var paths = workspacePaths(items);
      var key = paths.join('\n');
      var state = React.useState({ loading: true, rows: [], error: null, currentRun: undefined });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (paths.length === 0) {
          setView({ loading: false, rows: [], error: null, currentRun: undefined });
          return undefined;
        }
        if (typeof fetch !== 'function') {
          setView({ loading: false, rows: [], error: 'fetch unavailable', currentRun: undefined });
          return undefined;
        }
        var alive = true;
        setView(function (current) { return { loading: true, rows: current.rows, error: null, currentRun: current.currentRun }; });
        fetch('/bizsim/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(sessionId ? { paths: paths, session: sessionId } : { paths: paths }),
          cache: 'no-store',
        })
          .then(function (response) {
            if (!response.ok) throw new Error('cases HTTP ' + response.status);
            return response.json();
          })
          .then(function (data) {
            if (!alive) return;
            var rows = Array.isArray(data) ? data : data && Array.isArray(data.cases) ? data.cases : [];
            // Keep "the host answered null" (no run bound) distinct from "the host does not
            // answer currentRun at all" (a legacy projection the owner row may stand in for).
            var currentRun = data && typeof data === 'object' && !Array.isArray(data) && 'currentRun' in data
              ? (typeof data.currentRun === 'string' ? data.currentRun : null)
              : undefined;
            rows.forEach(function (ws) {
              var runs = ws && Array.isArray(ws.runs) ? ws.runs : [];
              runs.forEach(function (run) {
                if (run && run.isRun && run.sessionId && !passiveBySession[run.sessionId]) {
                  passiveBySession[run.sessionId] = {
                    noCase: false,
                    data: {
                      run: { id: run.slug, path: run.path },
                      readiness: { state: run.ready || 'not_ready' },
                      ask: { hitl: run.pending ? { type: run.pending } : null },
                    },
                  };
                  notifyPassive(run.sessionId);
                }
              });
            });
            setView({ loading: false, rows: rows, error: null, currentRun: currentRun });
          })
          .catch(function (error) {
            if (!alive) return;
            // Keep the last good rows: one failed refresh must not blank the
            // whole cases home while a single degraded row is being reported.
            setView(function (current) { return { loading: false, rows: current.rows, error: error.message, currentRun: current.currentRun }; });
          });
        return function () { alive = false; };
      }, [key, refresh, version[0], sessionId]);
      return { view: view, items: items, paths: paths, snapshot: snapshot };
    }

    /** Drop every cached projection and its poll timer; a fresh client starts empty. */
    function resetStore() {
      bump(storeGeneration);
      Object.keys(store).forEach(function (key) { pause(key); });
      store = {};
      passiveBySession = {};
      passiveListeners = {};
      autoOpenedSessions = {};
      decisionViewCount = 0;
      decisionViewListeners = [];
      subscribeHooks = [];
      resetHooks.forEach(function (fn) { fn(); });
    }

// Client module: cases.js.


function caseReadiness(t, ready) {
      if (ready === true) return tr(t, 'readiness.ready');
      if (ready === false) return tr(t, 'readiness.not_ready');
      if (typeof ready === 'string' && ready !== '') return tr(t, 'readiness.' + ready, ready);
      return '—';
    }

    function caseQuestion(t, question) {
      if (!question || question === '(H0 pending)') return tr(t, 'cases.pendingQuestion');
      return question;
    }

    // Join the host project rows to the workspace snapshot by canonical path.
    // A row is a project workspace with its runs; a run is never a project.
    function joinCases(items, rows, paths) {
      var byPath = {};
      var posted = {};
      var i;
      for (i = 0; i < rows.length; i += 1) {
        var rowPath = normalizePath(rows[i] && rows[i].path);
        if (rowPath) byPath[rowPath] = rows[i];
      }
      for (i = 0; i < paths.length; i += 1) posted[paths[i]] = true;
      var cases = [];
      var notRun = 0;
      var seen = {};
      for (i = 0; i < items.length; i += 1) {
        var item = items[i];
        var path = normalizePath(item && item.path);
        if (!path || !posted[path] || seen[path]) continue;
        seen[path] = true;
        var row = byPath[path];
        if (!row) continue;
        if (!row.isWorkspace || !Array.isArray(row.runs)) {
          notRun += 1;
          continue;
        }
        for (var runIndex = 0; runIndex < row.runs.length; runIndex += 1) {
          cases.push({ workspace: item, row: row.runs[runIndex] });
        }
      }
      cases.sort(function (left, right) {
        return String(right.row.updatedAt || '').localeCompare(String(left.row.updatedAt || ''));
      });
      return { cases: cases, notRun: notRun };
    }

    function groupCases(cases, currentCwd) {
      var groups = { needsYou: [], active: [], closed: [] };
      var current = normalizePath(currentCwd);
      for (var index = 0; index < cases.length; index += 1) {
        var item = cases[index];
        if (item.row && item.row.pending) groups.needsYou.push(item);
        else if (item.row && item.row.phase === 'closed') groups.closed.push(item);
        else groups.active.push(item);
      }
      for (var key in groups) {
        groups[key].sort(function (left, right) {
          var leftCurrent = normalizePath(left.row && left.row.path) === current ? 0 : 1;
          var rightCurrent = normalizePath(right.row && right.row.path) === current ? 0 : 1;
          if (leftCurrent !== rightCurrent) return leftCurrent - rightCurrent;
          return String(right.row && right.row.updatedAt).localeCompare(String(left.row && left.row.updatedAt));
        });
      }
      return groups;
    }

// Client module: settings.js.


// Run settings store: one cached workspace read/write shared by the page and
    // the composer entry. It sits beside the projection store because both are
    // the host bridge. The interface locale handoff rides the same file, so a
    // save that does not mention `locale` must not be the only writer.
    var settingsCache = {};
    // resetSettings() bumps the generation so an in-flight response cannot write
    // an entry the reset cleared or wake a listener the reset removed.
    var settingsGeneration = createGeneration();
    function settingsEntry(workspace) {
      var key = normalizePath(workspace);
      if (!key) return null;
      if (!settingsCache[key]) {
        settingsCache[key] = {
          workspace: key, loading: true, settings: null, persisted: null, error: null, unavailable: null,
          saving: false, saved: false, saveError: null,
          listeners: [], started: false, localeSyncing: false, localeError: null,
          writeSeq: 0, writeChain: Promise.resolve(), loadSeq: 0,
          retryTimer: null, retryCount: 0,
          localeRetryTimer: null, localeRetryCount: 0, localeWanted: null,
        };
      }
      return settingsCache[key];
    }
    function settingsSnapshot(current) {
      return {
        loading: current.loading, settings: current.settings, error: current.error, unavailable: current.unavailable,
        saving: current.saving, saved: current.saved, saveError: current.saveError,
        localeError: current.localeError,
      };
    }
    function notifySettings(current) {
      var next = settingsSnapshot(current);
      for (var i = 0; i < current.listeners.length; i += 1) current.listeners[i](next);
    }
    function settingsFailure(response) {
      return response.json().catch(function () { return {}; }).then(function (body) {
        var failure = /** @type {any} */ (new Error((body && body.error) || ('settings HTTP ' + response.status)));
        failure.status = response.status;
        failure.code = (body && body.code) || 'settings-error';
        failure.field = (body && body.field) || null;
        throw failure;
      });
    }
    function clearReadRetry(current) {
      if (!current || !current.retryTimer) return;
      clearTimeout(current.retryTimer);
      current.retryTimer = null;
    }
    function scheduleReadRetry(current) {
      if (!current || current.retryTimer || current.retryCount >= 2 || current.listeners.length === 0) return;
      current.retryCount += 1;
      var delay = 250 * current.retryCount;
      current.retryTimer = setTimeout(function () {
        current.retryTimer = null;
        if (current.listeners.length > 0) loadSettings(current.workspace);
      }, delay);
      if (current.retryTimer && typeof current.retryTimer.unref === 'function') current.retryTimer.unref();
    }
    function loadSettings(workspace) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve();
      if (typeof fetch !== 'function') {
        current.loading = false;
        current.error = 'fetch unavailable';
        notifySettings(current);
        return Promise.resolve();
      }
      var seq = (current.loadSeq += 1);
      var writeSeq = current.writeSeq;
      var generation = settingsGeneration.value;
      clearReadRetry(current);
      current.loading = true;
      current.error = null;
      notifySettings(current);
      return fetch('/bizsim/run-settings?workspace=' + encodeURIComponent(current.workspace), { cache: 'no-store' })
        .then(function (response) {
          if (!response.ok) return settingsFailure(response);
          return response.json();
        })
        .then(function (data) {
          if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
          current.settings = data && data.settings ? data.settings : null;
          current.persisted = current.settings;
          current.loading = false;
          current.error = null;
          current.unavailable = data && !data.settings && data.code === 'dsh-default-workspace' ? data.code : null;
          current.saved = false;
          current.saveError = null;
          current.retryCount = 0;
          clearReadRetry(current);
          notifySettings(current);
        })
        .catch(function (error) {
          // A read that a save already superseded must not surface its failure.
          if (seq !== current.loadSeq || writeSeq !== current.writeSeq || generation !== settingsGeneration.value) return;
          current.loading = false;
          current.error = error.message;
          notifySettings(current);
          scheduleReadRetry(current);
        });
    }
    function saveSettings(workspace, next) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve(null);
      if (typeof fetch !== 'function') {
        current.saveError = 'fetch unavailable';
        notifySettings(current);
        return Promise.resolve(null);
      }
      var seq = (current.writeSeq += 1);
      var generation = settingsGeneration.value;
      current.settings = next;
      current.saving = true;
      current.saved = false;
      current.saveError = null;
      notifySettings(current);
      var request = function () {
        return fetch('/bizsim/run-settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ workspace: current.workspace, settings: next }),
          cache: 'no-store',
        })
          .then(function (response) {
            if (!response.ok) return settingsFailure(response);
            return response.json();
          })
          .then(function (data) {
            if (seq !== current.writeSeq || generation !== settingsGeneration.value) return current.settings;
            current.settings = data && data.settings ? data.settings : current.settings;
            current.persisted = current.settings;
            current.saving = false;
            current.saved = true;
            current.saveError = null;
            notifySettings(current);
            return current.settings;
          })
          .catch(function (error) {
            if (seq !== current.writeSeq || generation !== settingsGeneration.value) return null;
            current.saving = false;
            current.saveError = error.message;
            notifySettings(current);
            // A failed user save must not starve a pending locale handoff: the
            // interface language still has to reach the file.
            if (current.localeWanted && (!next || next.locale !== current.localeWanted)) {
              scheduleLocaleRetry(current, current.localeWanted);
            }
            return null;
          });
      };
      // One writer per workspace: a locale sync and a user save must reach the
      // host in call order, and an older response must never replace a newer
      // value on screen or in `persisted`.
      var pending = current.writeChain.then(request, request);
      current.writeChain = pending;
      return pending;
    }
    var SETTINGS_FIELDS = ['pace', 'evidence', 'output'];
    /**
     * The payload a save can send: an empty custom is not a requirement, so it
     * falls back to the last persisted value (or `auto`) instead of blocking the
     * other groups. The draft on screen is untouched.
     */
    function settingsForSave(draft, persisted) {
      if (!draft) return null;
      var next = {};
      for (var key in draft) {
        if (Object.prototype.hasOwnProperty.call(draft, key)) next[key] = draft[key];
      }
      for (var i = 0; i < SETTINGS_FIELDS.length; i += 1) {
        var field = SETTINGS_FIELDS[i];
        if (next[field] !== 'custom' || String(next[field + '_text'] || '').trim() !== '') continue;
        var previous = persisted ? persisted[field] : null;
        var previousText = persisted ? String(persisted[field + '_text'] || '').trim() : '';
        if (previous && !(previous === 'custom' && previousText === '')) {
          next[field] = previous;
          next[field + '_text'] = previous === 'custom' ? previousText : '';
        } else {
          next[field] = 'auto';
          next[field + '_text'] = '';
        }
      }
      return next;
    }
    function saveSettingsDraft(workspace, draft) {
      var current = settingsEntry(workspace);
      if (!current) return Promise.resolve(null);
      return saveSettings(workspace, settingsForSave(draft, current.persisted));
    }
    function updateSettings(workspace, next) {
      var current = settingsEntry(workspace);
      if (!current) return;
      current.settings = next;
      current.saved = false;
      notifySettings(current);
    }
    function subscribeSettings(workspace, listener) {
      var current = settingsEntry(workspace);
      if (!current) return function () {};
      current.listeners.push(listener);
      if (!current.started || (current.error && !current.loading)) {
        current.started = true;
        loadSettings(workspace).then(function () { listener(settingsSnapshot(current)); });
      } else {
        listener(settingsSnapshot(current));
      }
      return function () {
        current.listeners = current.listeners.filter(function (item) { return item !== listener; });
        if (current.listeners.length === 0) {
          current.started = false;
          clearReadRetry(current);
          clearLocaleRetry(current);
          current.localeRetryCount = 0;
          current.localeWanted = null;
        }
      };
    }
    function useSettings(workspace) {
      var state = React.useState({ loading: Boolean(workspace), settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
      var view = state[0];
      var setView = state[1];
      React.useEffect(function () {
        if (!workspace) {
          setView({ loading: false, settings: null, error: 'no-workspace', unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
          return undefined;
        }
        // A session switch is a new workspace: never keep the previous file's
        // values on screen while the new one loads.
        setView({ loading: true, settings: null, error: null, unavailable: null, saving: false, saved: false, saveError: null, localeError: null });
        return subscribeSettings(workspace, function (next) { setView(next); });
      }, [workspace]);
      return view;
    }
    // The delivery language has two values; an interface locale outside `en`
    // reads as `zh`, matching D118 rather than inventing a third language.
    function settingsLocalePatch(settings, locale) {
      if (!settings) return null;
      var want = locale === 'en' ? 'en' : 'zh';
      if (settings.locale === want) return null;
      var next = {};
      for (var key in settings) {
        if (Object.prototype.hasOwnProperty.call(settings, key)) next[key] = settings[key];
      }
      next.locale = want;
      return next;
    }
    function clearLocaleRetry(current) {
      if (!current || !current.localeRetryTimer) return;
      clearTimeout(current.localeRetryTimer);
      current.localeRetryTimer = null;
    }
    function scheduleLocaleRetry(current, locale) {
      if (!current || current.localeRetryTimer || current.localeRetryCount >= 2 || current.listeners.length === 0) return;
      current.localeRetryCount += 1;
      var delay = 500 * current.localeRetryCount;
      current.localeRetryTimer = setTimeout(function () {
        current.localeRetryTimer = null;
        if (current.localeWanted !== locale || current.listeners.length === 0) return;
        syncSettingsLocale(current.workspace, locale);
      }, delay);
      if (current.localeRetryTimer && typeof current.localeRetryTimer.unref === 'function') current.localeRetryTimer.unref();
    }
    function syncSettingsLocale(workspace, locale) {
      var current = settingsEntry(workspace);
      if (!current || current.listeners.length === 0) return;
      if (current.localeWanted !== locale) {
        current.localeWanted = locale;
        current.localeRetryCount = 0;
        if (current.localeError) {
          current.localeError = null;
          notifySettings(current);
        }
        clearLocaleRetry(current);
      }
      if (current.localeSyncing || current.saving || !current.persisted) return;
      // The locale handoff is a metadata patch over the *persisted* snapshot,
      // never over an unsaved draft and never over a newer user save.
      var next = settingsLocalePatch(settingsForSave(current.persisted, current.persisted), locale);
      if (!next) {
        current.localeRetryCount = 0;
        if (current.localeError) {
          current.localeError = null;
          notifySettings(current);
        }
        clearLocaleRetry(current);
        return;
      }
      current.localeSyncing = true;
      saveSettings(workspace, next).then(function (saved) {
        current.localeSyncing = false;
        if (current.localeWanted !== locale) {
          // The human changed the interface language while this write was in
          // flight; the newer locale wins, not the completed older one.
          syncSettingsLocale(current.workspace, current.localeWanted);
          return;
        }
        if (saved) {
          current.localeRetryCount = 0;
          if (current.localeError) {
            current.localeError = null;
            // saveSettings already notified its own success; clear the named
            // locale failure explicitly so the entry returns to the pace.
            notifySettings(current);
          }
          clearLocaleRetry(current);
        } else {
          // The generic saveError is not enough here: H0 will fall back to zh
          // when this file has no locale, so the UI carries a named state.
          current.localeError = locale;
          notifySettings(current);
          scheduleLocaleRetry(current, locale);
        }
      });
    }
    function useRunSettings(workspace, locale) {
      var view = useSettings(workspace);
      React.useEffect(function () {
        if (workspace && locale) syncSettingsLocale(workspace, locale);
      }, [workspace, locale, view.settings, view.loading]);
      return view;
    }
    // A tab and the composer entry are session-scoped; the session cwd is the
    // workspace. Without a session, the startup workspace is the only source.
    function useSessionWorkspace(props) {
      var currentCwd = props && props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId && props.sessionId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var state = React.useState(currentCwd || '');
      var workspace = state[0];
      var setWorkspace = state[1];
      React.useEffect(function () {
        setWorkspace(currentCwd || '');
      }, [currentCwd]);
      React.useEffect(function () {
        if (workspace || typeof fetch !== 'function') return undefined;
        var alive = true;
        fetch('/bizsim/workspace', { cache: 'no-store' })
          .then(function (response) { return response.ok ? response.json() : null; })
          .then(function (data) {
            if (alive && data && data.workspace && data.exists) setWorkspace(data.workspace);
          })
          .catch(function () { /* the page shows no workspace */ });
        return function () { alive = false; };
      }, [workspace]);
      return workspace;
    }

    // The active locale id, not only its translations: the settings handoff and
    // the entry label need the id (`zh` | `en`) and must follow a live switch.
    function useLocaleValue(getter, subscribe) {
      var state = React.useState(function () {
        try { return typeof getter === 'function' ? getter() : 'zh'; } catch (error) { return 'zh'; }
      });
      var locale = state[0];
      var setActiveLocale = state[1];
      React.useEffect(function () {
        if (typeof subscribe !== 'function') return undefined;
        var alive = true;
        var sync = function () {
          if (!alive) return;
          try { setActiveLocale(typeof getter === 'function' ? getter() : 'zh'); } catch (error) { setActiveLocale('zh'); }
        };
        sync();
        return subscribe(sync);
      }, [getter, subscribe]);
      return locale;
    }

    /** Drop every cached settings entry and its retry timer; a fresh client starts empty. */
    function resetSettings() {
      bump(settingsGeneration);
      Object.keys(settingsCache).forEach(function (key) {
        var current = settingsCache[key];
        if (!current) return;
        clearReadRetry(current);
        clearLocaleRetry(current);
      });
      settingsCache = {};
    }

// Client module: primitives.js.


var EVIDENCE_DOCS = [
  { step: 'basis', key: 'doc.basis', rel: 'basis/BASIS.md' },
  { step: 'scenario', key: 'doc.scenarios', rel: 'scenarios/SCENARIOS.md' },
  { step: 'assessment', key: 'doc.assessment', rel: 'assessment/ASSESSMENT.md' },
  { step: 'panel', key: 'doc.panel', rel: 'panel/PANEL.md' },
];

function Tag(props) {
      return React.createElement(DshTag, { tone: props.tone, className: props.className }, props.children);
    }
    function Meter(props) {
      var level = props.level === 'high' ? 3 : (props.level === 'medium' ? 2 : (props.level === 'low' ? 1 : 0));
      var dots = [];
      for (var index = 1; index <= 3; index += 1) {
        dots.push(React.createElement('span', { key: index, className: 'bsim-meter-dot' + (index <= level ? ' bsim-meter-dot--on' : '') }));
      }
      return React.createElement('span', { className: 'bsim-meter', title: props.label || '', 'aria-label': props.label || '' }, dots);
    }
    function Section(props) {
      return React.createElement('section', { className: 'bsim-section' },
        props.title ? React.createElement('div', { className: 'bsim-section-title' }, props.title) : null,
        props.children);
    }
    function Row(props) {
      return React.createElement('div', { className: 'bsim-row' },
        React.createElement('span', { className: 'bsim-row-label' }, props.label),
        React.createElement('strong', { className: 'bsim-row-value' }, text(props.value, '—')));
    }
    function Paragraph(props) {
      return React.createElement('p', { className: 'bsim-note' + (props.muted ? ' bsim-note--muted' : '') }, props.children);
    }
    function FinalLink(props) {
      if (!props || props.finalExists !== true) return null;
      var handleClick = props.openDocument && props.sessionId && props.runPath
        ? function (event) {
          if (props.openDocument(props.sessionId, props.runPath, props.docPath || 'deliverables/FINAL.md')) {
            if (event && typeof event.preventDefault === 'function') event.preventDefault();
          }
        }
        : undefined;
      return React.createElement('a', {
        className: 'bsim-link',
        href: props.sessionId
          ? '/bizsim/final?session=' + encodeURIComponent(props.sessionId)
          : '/bizsim/final?run=' + encodeURIComponent(props.cwd),
        target: '_blank',
        rel: 'noreferrer',
        onClick: handleClick,
      }, props.label);
    }
    function EvidenceFooter(props) {
      var steps = Array.isArray(props.steps) ? props.steps : [];
      var canOpen = Boolean(props.openDocument && props.sessionId && props.runPath);
      var docs = canOpen
        ? EVIDENCE_DOCS.filter(function (doc) {
          return steps.some(function (s) { return s && s.id === doc.step && s.state === 'ran'; });
        })
        : [];
      var finalExists = props.finalExists === true;
      if (!finalExists && !docs.length) return null;
      return React.createElement('div', { className: 'bsim-footer' },
        React.createElement('div', { className: 'bsim-footer-row' },
          React.createElement(FinalLink, {
            cwd: props.cwd,
            sessionId: props.sessionId,
            runPath: props.runPath,
            finalExists: finalExists,
            openDocument: props.openDocument,
            label: props.finalLabel,
          }),
          docs.length
            ? React.createElement('div', { className: 'bsim-doc-actions' }, docs.map(function (doc) {
              var useHost = hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.Button);
              return React.createElement(useHost ? DshButton : 'button', {
                key: doc.step,
                type: 'button',
                variant: 'ghost',
                size: 'sm',
                className: 'bsim-button',
                onClick: function () { props.openDocument(props.sessionId, props.runPath, doc.rel); },
              }, props.t ? tr(props.t, doc.key) : doc.key);
            }))
            : null));
    }
    function StateBox(props) {
      return React.createElement('div', { className: 'bsim-state' + (props.error ? ' bsim-state--error' : '') }, props.children);
    }
    function Skeleton() {
      return React.createElement('div', { className: 'bsim-skeleton', 'aria-hidden': 'true' },
        React.createElement('div', { className: 'bsim-skeleton-line', style: { width: '72%' } }),
        React.createElement('div', { className: 'bsim-skeleton-line', style: { width: '94%' } }),
        React.createElement('div', { className: 'bsim-skeleton-line', style: { width: '58%' } }));
    }
    function SurfaceHeader(props) {
      var asOf = props.asOf ? relativeTime(props.asOf, localeOf(props)) : null;
      return React.createElement('div', { style: SHELL.headerRow },
        React.createElement('div', { className: 'bsim-header-id' },
          React.createElement(BizSimMark, { size: 16 }),
          React.createElement('strong', { className: 'bsim-header-title', style: SHELL.headerTitle }, props.title),
          props.level ? React.createElement('span', { className: 'bsim-header-level' }, props.level) : null,
          props.readiness ? React.createElement(Tag, { tone: props.readiness.tone }, props.readiness.label) : null),
        React.createElement('div', { className: 'bsim-header-meta' },
          asOf ? React.createElement('time', { className: 'bsim-time', dateTime: props.asOf, title: props.asOf }, asOf) : null,
          props.actions || null));
    }
    function chipNode(label) {
      return React.createElement('span', { className: 'bsim-chip' },
        React.createElement(BizSimMark, { size: 16 }),
        React.createElement('span', { className: 'bsim-chip-label' }, label));
    }
    function AskOptions(props) {
      var t = props.t;
      var state = React.useState(!!props.expanded);
      var expanded = state[0];
      var setExpanded = state[1];
      var view = askOptions(props.ask, expanded);
      var nodes = [];
      if (view.total === 0) {
        nodes.push(React.createElement('p', { key: 'none', className: 'bsim-note' }, tr(t, 'view.none')));
      } else {
        nodes.push(React.createElement('ol', { key: 'list', className: 'bsim-options' },
          view.items.map(function (item) {
            var tags = [];
            if (item.recommended) tags.push(React.createElement(Tag, { key: 'rec', tone: 'success' }, tr(t, 'view.recommended')));
            if (item.recorded) tags.push(React.createElement(Tag, { key: 'done', tone: 'neutral' }, '✓ ' + tr(t, 'view.recorded')));
            return React.createElement('li', { key: item.index, className: 'bsim-option' },
              React.createElement('span', { className: 'bsim-option-index' }, item.index),
              React.createElement('div', null,
                React.createElement('div', { className: 'bsim-option-label' }, item.label),
                item.consequence ? React.createElement('div', { className: 'bsim-option-consequence' }, item.consequence) : null,
                tags.length ? React.createElement('div', { className: 'bsim-option-tags' }, tags) : null));
          })));
        var recommendedShown = view.items.some(function (item) { return item.recommended; });
        if (!recommendedShown) {
          nodes.push(React.createElement('p', { key: 'rec', className: 'bsim-note' },
            view.recommended ? tr(t, 'view.recommended') + ': ' + view.recommended : tr(t, 'ask.noRecommendation')));
        }
        if (view.hidden > 0) {
          nodes.push(React.createElement(DshButton, {
            key: 'more',
            variant: 'ghost',
            size: 'sm',
            onClick: function () { setExpanded(true); },
          }, tr(t, 'ask.showAll') + ' (' + view.total + ')'));
        } else if (expanded && view.total > ASK_LIMIT) {
          nodes.push(React.createElement(DshButton, {
            key: 'less',
            variant: 'ghost',
            size: 'sm',
            onClick: function () { setExpanded(false); },
          }, tr(t, 'ask.showLess')));
        }
      }
      if (props.footnote) {
        nodes.push(React.createElement('p', { key: 'note', className: 'bsim-note bsim-note--muted' }, props.footnote));
      }
      return React.createElement('div', null, nodes);
    }

    // The sidebar hands a tab body `.tabBody` (flex column, height 100%,
    // overflow hidden). The body must own its scroll: a plain block child is
    // clipped, not scrollable.

// Client module: shell.js.


var SHELL = {
      root: {
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        fontSize: 13,
        lineHeight: 1.45,
      },
      header: {
        flex: '0 0 38px',
        height: '38px',
        minHeight: '38px',
        display: 'flex',
        alignItems: 'center',
        boxSizing: 'border-box',
        padding: '0 16px',
      },
      headerRow: {
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 8,
        width: '100%',
        minWidth: 0,
      },
      headerTitle: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      headerMeta: { flexShrink: 0, opacity: 0.65, fontSize: 11, whiteSpace: 'nowrap' },
      body: {
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        scrollbarGutter: 'stable',
      },
      content: {
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: 720,
        margin: '0 auto',
        padding: '8px 16px 16px',
        overflowWrap: 'anywhere',
      },
    };

    function CockpitShell(props) {
      return React.createElement(
        'div',
        { style: SHELL.root, 'data-bizsim-shell': props.kind || 'cockpit' },
        props.header ? React.createElement('div', { style: SHELL.header }, props.header) : null,
        React.createElement('div', { style: SHELL.body, 'data-bizsim-body': '' },
          React.createElement('div', { style: SHELL.content }, props.children)),
      );
    }


    // Token-only surface stylesheet. No hex: every color, border, and fill is a
    // DSH alias so light/dark follow the host theme. Layout invariants stay in
    // SHELL (and in the shell contract test); this sheet owns the visual system.
    var SURFACE_CSS = [
      '.bsim-header { border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
      '.bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; }',
      '.bsim-header-id > svg { flex-shrink: 0; }',
      '.bsim-header-title { flex-shrink: 0; white-space: nowrap; color: var(--dsw-alias-label-primary); }',
      '.bsim-header-level { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
      '.bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: 6px; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
      '.bsim-header-id .bsim-tag { min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; }',
      '.bsim-time { font-variant-numeric: tabular-nums; }',
      '.bsim-doc { padding-bottom: 4px; }',
      '.bsim-hero { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 14px 16px; background: var(--dsw-alias-bg-module-platform); }',
      '.bsim-hero--go { border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }',
      '.bsim-hero--conditional_go { border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }',
      '.bsim-hero--no_go { border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }',
      '.bsim-hero-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.bsim-hero-confidence { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; }',
      '.bsim-hero-reason { margin: 8px 0 10px; font-size: 13px; line-height: 1.55; color: var(--dsw-alias-label-primary); }',
      '.bsim-tag { display: inline-flex; align-items: center; gap: 4px; border-radius: var(--dsw-radius-xs); corner-shape: round; padding: 0 7px; font-size: 11px; line-height: 19px; font-weight: 500; border: 0.5px solid transparent; white-space: nowrap; }',
      '.bsim-tag--neutral { color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-module-platform); }',
      '.bsim-tag--success { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); background: var(--dsw-alias-state-success-tertiary); }',
      '.bsim-tag--warn, .bsim-tag--warning { color: var(--dsw-alias-state-warn-label); border-color: var(--dsw-alias-state-warn-primary); background: var(--dsw-alias-state-warn-tertiary); }',
      '.bsim-tag--danger { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }',
      '.bsim-tag--info { color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
      '.bsim-meter { display: inline-flex; gap: 3px; vertical-align: middle; }',
      '.bsim-meter-dot { width: 5px; height: 5px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-border-l3); }',
      '.bsim-meter-dot--on { background: var(--dsw-alias-state-business-primary); }',
      '.bsim-section { border-top: 0.5px solid var(--dsw-alias-border-l2); margin-top: 14px; padding-top: 10px; }',
      '.bsim-section-title { margin-bottom: 6px; font-size: 11px; font-weight: 600; letter-spacing: 0.02em; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-row { display: flex; justify-content: space-between; gap: 12px; padding: 3px 0; font-size: 12px; }',
      '.bsim-row-label { color: var(--dsw-alias-label-tertiary); white-space: nowrap; }',
      '.bsim-row-value { text-align: right; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }',
      '.bsim-crux { padding: 4px 0; }',
      '.bsim-crux-claim { font-size: 12px; font-weight: 500; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
      '.bsim-crux-why { margin: 2px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-against-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 8px; }',
      '.bsim-against-card { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 8px 10px; background: var(--dsw-alias-bg-module-platform); }',
      '.bsim-ask { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); }',
      '.bsim-ask-question { margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }',
      '.bsim-options { list-style: none; margin: 0; padding: 0; }',
      '.bsim-option { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 2px 8px; padding: 8px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }',
      '.bsim-option:first-child { border-top: 0; }',
      '.bsim-option-index { padding-top: 1px; font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }',
      '.bsim-option-label { font-size: 12px; font-weight: 500; line-height: 1.45; color: var(--dsw-alias-label-primary); }',
      '.bsim-option-consequence { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }',
      '.bsim-option-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }',
      '.bsim-note { margin: 8px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }',
      '.bsim-note--muted { color: var(--dsw-alias-label-tertiary); }',
      '.bsim-footer { margin-top: 14px; padding: 8px 0 6px; border-top: 0.5px solid var(--dsw-alias-border-l2); }',
      '.bsim-footer-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
      '.bsim-doc-actions { display: inline-flex; align-items: center; gap: 4px; flex-wrap: wrap; }',
      '.bsim-link { color: var(--dsw-alias-link); font-size: 12px; font-weight: 500; text-decoration: none; }',
      '.bsim-link:hover { text-decoration: underline; }',
      '.bsim-state { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 10px 12px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-module-platform); }',
      '.bsim-state--error { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); }',
      '.bsim-skeleton { display: grid; gap: 8px; padding: 6px 0; }',
      '.bsim-skeleton-line { height: 10px; border-radius: 999px; corner-shape: round; background: var(--dsw-alias-label-shimmer); opacity: 0.45; animation: bsim-pulse 1.4s ease-in-out infinite; }',
      '@keyframes bsim-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.65; } }',
      '.bsim-list { display: grid; gap: 10px; }',
      '.bsim-case { border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); padding: 12px 14px; background: var(--dsw-alias-bg-module-platform); cursor: pointer; }',
      '.bsim-case:hover { background: var(--dsw-alias-bg-layer-2); }',
      '.bsim-case:focus-within { border-color: var(--dsw-alias-state-business-primary); }',
      '.bsim-case:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; border-color: var(--dsw-alias-state-business-primary); }',
      '.bsim-case-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }',
      '.bsim-case-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }',
      '.bsim-case-slug { flex-shrink: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-case-question { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 4px 0 8px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }',
      '.bsim-case-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-dot { width: 6px; height: 6px; border-radius: 50%; corner-shape: round; background: var(--dsw-alias-state-business-primary); }',
      '.bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; white-space: nowrap; flex-shrink: 0; color: var(--dsw-alias-label-primary); background: transparent; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 3px 9px; display: inline-flex; align-items: center; gap: 4px; }',
      '.bsim-button:hover { background: var(--dsw-alias-interactive-bg-hover); }',
      '.bsim-button:disabled { cursor: default; opacity: 0.6; }',
      '.bsim-button--primary { margin-left: auto; color: var(--dsw-alias-link); border-color: var(--dsw-alias-link); }',
      '.bsim-button:focus-visible, .bsim-link:focus-visible, .bsim-chip:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }',
      '.bsim-chip { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }',
      '.bsim-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px 16px 36px; font-size: 13px; line-height: 1.45; }',
      '.bsim-table-wrap { overflow-x: auto; }',
      '.bsim-table { width: 100%; border-collapse: collapse; font-size: 12px; }',
      '.bsim-table th { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); text-align: left; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-table td { padding: 5px 6px; border-bottom: 0.5px solid var(--dsw-alias-border-l1); vertical-align: top; color: var(--dsw-alias-label-secondary); }',
      '.bsim-rail { display: grid; gap: 2px; }',
      '.bsim-phase { display: grid; grid-template-columns: 12px minmax(0, 1fr) auto; align-items: start; gap: 2px 8px; padding: 6px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }',
      '.bsim-phase:first-child { border-top: 0; }',
      '.bsim-phase--current { margin: 0 -8px; padding: 6px 8px; border-radius: var(--dsw-radius-sm); background: var(--dsw-alias-state-business-tertiary); }',
      '.bsim-phase-id { font-size: 12px; font-weight: 500; color: var(--dsw-alias-label-primary); }',
      '.bsim-phase-meta { grid-column: 2 / span 2; display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-phase--blocked { margin: 0 -8px; padding: 6px 8px; background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-radius: var(--dsw-radius-sm); }',
      '.bsim-exception { color: var(--dsw-alias-state-error-primary); }',
      '.bsim-tech { margin: 10px 0 0; padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l2); font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-tech summary { cursor: pointer; color: var(--dsw-alias-label-secondary); }',
      '.bsim-tech summary:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 2px; }',
      '.bsim-tech-phase { margin-top: 6px; }',
      '.bsim-reliability { padding-top: 8px; border-top: 0.5px solid var(--dsw-alias-border-l1); }',
      '.bsim-next { margin: 10px 0 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
      '.bsim-crux-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }',
      '.bsim-dot--done { background: var(--dsw-alias-state-success-primary); }',
      '.bsim-dot--active, .bsim-dot--current { background: var(--dsw-alias-state-business-primary); }',
      '.bsim-dot--rework { background: var(--dsw-alias-state-warn-primary); }',
      '.bsim-dot--pending, .bsim-dot--skipped, .bsim-dot--na { background: var(--dsw-alias-border-l3); }',
      '.bsim-dot--blocked { background: var(--dsw-alias-state-error-primary); }',
      '.bsim-verdict { padding: 6px 0; border-top: 0.5px solid var(--dsw-alias-border-l1); }',
      '.bsim-verdict:first-child { border-top: 0; }',
      '.bsim-form { display: grid; gap: 10px; }',
      '.bsim-field { display: grid; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); padding: 10px 12px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); }',
      '.bsim-choice { display: flex; align-items: baseline; gap: 6px; font-size: 12px; color: var(--dsw-alias-label-primary); cursor: pointer; }',
      '.bsim-field input, .bsim-field textarea, .bsim-field select { font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 8px; }',
      '.bsim-field input:focus-visible, .bsim-field textarea:focus-visible, .bsim-field select:focus-visible { outline: 2px solid var(--dsw-alias-state-business-primary); outline-offset: 1px; }',
      '.bsim-field textarea { min-height: 140px; resize: vertical; }',
      '.bsim-form-actions { display: flex; justify-content: flex-end; }',
      '.bsim-segmented { margin-bottom: 12px; min-width: 0; }',
      '.bsim-segmented [role="tablist"] { display: flex; max-width: 100%; overflow-x: auto; flex-wrap: nowrap; scrollbar-width: none; }',
      '.bsim-segmented [role="tablist"]::-webkit-scrollbar { display: none; }',
      '.bsim-segmented [role="tab"] { white-space: nowrap; flex-shrink: 0; }',
      '.bsim-seg-tabs { display: inline-flex; flex-wrap: nowrap; max-width: 100%; overflow-x: auto; gap: 4px; padding: 3px; border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); box-sizing: border-box; }',
      '.bsim-seg-tab { appearance: none; border: 0; white-space: nowrap; flex-shrink: 0; border-radius: var(--dsw-radius-sm); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 4px 10px; cursor: pointer; }',
      '.bsim-seg-tab--active { background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-weight: 500; border: 0.5px solid var(--dsw-alias-border-l2); }',
      '.bsim-embedded { display: grid; gap: 10px; }',
      '.bsim-cases-page { display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 42%); gap: 16px; height: 100%; min-height: 0; overflow: hidden; padding: 20px clamp(20px, 3vw, 36px); box-sizing: border-box; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }',
      '.bsim-cases-master { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; padding-right: 4px; }',
      '.bsim-cases-detail { min-width: 0; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-lg); background: var(--dsw-alias-bg-module-platform); padding: 14px 16px; }',
      '.bsim-cases-detail-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; padding-bottom: 10px; margin-bottom: 10px; border-bottom: 0.5px solid var(--dsw-alias-border-l2); }',
      '.bsim-cases-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 12px; margin-bottom: 14px; }',
      '.bsim-cases-head h1 { margin: 0; font-size: 20px; line-height: 28px; font-weight: 500; }',
      '.bsim-filter-row { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }',
      '.bsim-filter-pill { appearance: none; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-full); background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 3px 10px; cursor: pointer; }',
      '.bsim-filter-pill--active { background: var(--dsw-alias-state-business-tertiary); color: var(--dsw-alias-state-business-primary); border-color: var(--dsw-alias-state-business-primary); }',
      '.bsim-search-row { margin-bottom: 12px; width: 100%; }',
      '.bsim-search-row > * { width: 100%; box-sizing: border-box; }',
      '.bsim-input { width: 100%; box-sizing: border-box; font: inherit; font-size: 12px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-module-platform); border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-sm); padding: 6px 10px; }',
      '.bsim-case--selected { border-color: var(--dsw-alias-state-business-primary); background: var(--dsw-alias-state-business-tertiary); }',
      '@media (max-width: 820px) { .bsim-cases-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow-x: hidden; overflow-y: auto; padding: 12px; } .bsim-cases-master, .bsim-cases-detail { flex: 0 0 auto; min-height: max-content; overflow: visible; padding-right: 0; } .bsim-cases-page--detail .bsim-cases-master { display: none; } }',
      '.bsim-header-chip { position: relative; display: inline-flex; align-items: center; }',
      '.bsim-header-trigger { display: inline-flex; align-items: center; gap: 6px; }',
      '.bsim-header-popover { position: absolute; right: 0; top: 100%; margin-top: 4px; z-index: 20; min-width: 180px; display: grid; gap: 4px; padding: 8px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
      '.bsim-popover-meta { font-size: 11px; color: var(--dsw-alias-label-tertiary); padding: 2px 4px; }',
      '.bsim-dock { display: grid; gap: 6px; padding: 6px 10px; margin-bottom: 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
      ':where(:has(> .bsim-view), main:has(.bsim-view)) .bsim-dock { display: none; }',
      '.bsim-dock-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }',
      '.bsim-dock-title { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }',
      '.bsim-dock-actions { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
      '.bsim-dock-steps { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; font-size: 11px; color: var(--dsw-alias-label-secondary); }',
      '.bsim-dock-step { display: inline-flex; align-items: center; gap: 4px; }',
      '.bsim-row-mark { display: inline-flex; align-items: center; color: var(--dsw-alias-state-business-primary); }',
      '.bsim-row-hover { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding-top: 4px; border-top: 0.5px solid var(--dsw-alias-border-l1); }',
      '.bsim-turn-card { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; margin-top: 8px; padding: 8px 10px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-alias-bg-module-platform); font-size: 12px; }',
      '.bsim-turn-meta { display: inline-flex; align-items: center; gap: 6px; }',
      '.bsim-entry-split { position: relative; display: inline-flex; align-items: center; gap: 2px; }',
      '.bsim-pace-menu { position: absolute; left: 0; bottom: 100%; margin-bottom: 4px; z-index: 20; min-width: 140px; display: grid; gap: 3px; padding: 6px; border: 0.5px solid var(--dsw-alias-border-l2); border-radius: var(--dsw-radius-md); background: var(--dsw-elevation-panel, var(--dsw-alias-bg-module-platform)); }',
      '.bsim-pace-item--active { border-color: var(--dsw-alias-state-business-primary); color: var(--dsw-alias-state-business-primary); }',
      '@media (prefers-reduced-motion: reduce) { .bsim-skeleton-line { animation: none; } .bsim-case, .bsim-button, .bsim-link { transition: none; } }',
    ].join('\n');

    function injectSurfaceStyles() {
      if (typeof document === 'undefined' || !document.head) return undefined;
      if (document.getElementById('bizsim-surface')) return undefined;
      var style = document.createElement('style');
      style.id = 'bizsim-surface';
      style.textContent = SURFACE_CSS;
      document.head.appendChild(style);
      return function () {
        if (style.parentNode) style.parentNode.removeChild(style);
      };
    }

// Client module: helpers.js.


    // --- Pure helpers: time, ask fold, tone, brand marks ---
    var ASK_LIMIT = 3;

    function localeOf(props) {
      var value = props && props.locale;
      return typeof value === 'function' ? value() : (value || 'zh');
    }

    // Locale-aware relative copy. Returns null for an unparseable value so the
    // caller can fall back to the raw string; the raw ISO always stays on the
    // element's title.
    function relativeTime(iso, locale, now) {
      var time = Date.parse(iso);
      if (!isFinite(time)) return null;
      if (typeof Intl === 'undefined' || typeof Intl.RelativeTimeFormat !== 'function') return null;
      var current = typeof now === 'number' ? now : Date.now();
      var diff = time - current;
      var abs = Math.abs(diff);
      var formatter = new Intl.RelativeTimeFormat(locale || 'zh', { numeric: 'auto' });
      if (abs < 45000) return formatter.format(0, 'second');
      var minutes = Math.round(diff / 60000);
      if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute');
      var hours = Math.round(minutes / 60);
      if (Math.abs(hours) < 24) return formatter.format(hours, 'hour');
      var days = Math.round(hours / 24);
      if (Math.abs(days) < 30) return formatter.format(days, 'day');
      var months = Math.round(days / 30);
      if (Math.abs(months) < 12) return formatter.format(months, 'month');
      return formatter.format(Math.round(months / 12), 'year');
    }

    // Pure fold/marker logic for the ask so the shape is testable without a DOM.
    function askOptions(ask, expanded, limit) {
      var options = ask && Array.isArray(ask.options) ? ask.options : [];
      var recommended = ask && ask.recommended ? String(ask.recommended) : null;
      var recorded = ask && ask.recorded && ask.recorded.option ? String(ask.recorded.option) : null;
      var max = typeof limit === 'number' ? limit : ASK_LIMIT;
      var visible = expanded ? options : options.slice(0, max);
      return {
        total: options.length,
        expanded: !!expanded,
        hidden: Math.max(0, options.length - visible.length),
        recommended: recommended,
        recorded: recorded,
        items: visible.map(function (item, index) {
          var label = text(item && item.label, '');
          var protocol = text(item && item.protocol_option, '');
          return {
            index: index + 1,
            label: label,
            consequence: text(item && item.consequence, ''),
            protocol: protocol,
            recommended: !!recommended && (recommended === label || recommended === protocol),
            recorded: !!recorded && (recorded === label || recorded === protocol),
          };
        }),
      };
    }

    // Which panel a failed read deserves: a session without a case is empty, not
    // broken. Kept pure so both ends of the contract can be tested by name.
    function projectionState(view) {
      if (!view) return { kind: 'empty' };
      var failure = view.failure || null;
      var code = failure && failure.code ? failure.code : null;
      // A refusal about the session is newer than any data it still carries.
      if (code === 'no-run') return { kind: 'no-case' };
      if (code === 'run-set-as-workspace') {
        return { kind: 'run-set', workspace: failure.workspace || null };
      }
      if (view.data) return { kind: 'ready', data: view.data };
      if (view.loading) return { kind: 'loading' };
      return { kind: 'error' };
    }

    // One panel body for "you opened the run set": same shape in every tab.
    function RunSetState(props) {
      var renderPath = function (value) {
        return hasDshPrimitives()
          ? React.createElement(DshPathLabel, { path: value, className: 'bsim-path' })
          : React.createElement('code', { className: 'bsim-path' }, value);
      };
      return React.createElement(StateBox, null,
        React.createElement('div', null, tr(props.t, 'brief.runSet')),
        React.createElement('div', null,
          tr(props.t, 'brief.runSetHint'),
          props.runSet ? renderPath(props.runSet) : null,
          props.workspace ? renderPath(props.workspace) : null));
    }

    function toneForRecommendation(value) {
      if (value === 'go') return 'success';
      if (value === 'conditional_go') return 'warn';
      if (value === 'no_go') return 'danger';
      return 'neutral';
    }

    function toneForReadiness(value) {
      if (value === 'ready') return 'success';
      if (value === 'ready_with_gaps') return 'warn';
      return 'neutral';
    }

    function BizSimMark(props) {
      var size = props && props.size ? props.size : 24;
      return React.createElement(
        'svg',
        {
          width: size,
          height: size,
          className: props && props.className ? props.className : undefined,
          viewBox: '0 0 24 24',
          fill: 'none',
          xmlns: 'http://www.w3.org/2000/svg',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        React.createElement('circle', { cx: 12, cy: 12, r: 8.5, stroke: 'currentColor', strokeWidth: 1.6, opacity: 0.9 }),
        React.createElement('path', { d: 'M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z', fill: 'currentColor' }),
        React.createElement('circle', { cx: 12, cy: 12, r: 1.1, fill: 'currentColor' }),
      );
    }
    function BizSimName() {
      return React.createElement('span', { style: { fontWeight: 600, letterSpacing: '0.01em' } }, 'BizSim');
    }

// Client module: surfaces/brief.js.



/** Against rows are authored JSON; a non-object row is skipped, never dereferenced. */
function objectRows(value) {
  return Array.isArray(value) ? value.filter(function (item) { return item && typeof item === 'object'; }) : [];
}

    // --- Surface renderers: Brief, Decision, Cases, Process ---
    function briefNotReady(props) {
      var t = props.t || function (key) { return key; };
      var p = props.p || {};
      var missing = p.missing || [];
      var completeness = p.readiness && p.readiness.completeness;
      var briefMissing = missing.find(function (item) { return item && item.field === 'brief'; });
      var unreadable = briefMissing && (completeness === 'unreadable:brief'
        || (!completeness && /unreadable|not valid JSON|Unexpected end|parse/i.test(String(briefMissing.why || ''))));
      var runPath = p.run ? p.run.path : null;
      var finalExists = Boolean(p.final && p.final.exists === true);
      if (unreadable) {
        return React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.unreadable')),
          React.createElement('div', null, tr(t, 'brief.unreadableHint')),
          React.createElement('div', { className: 'bsim-note' }, String(briefMissing.why || '')),
          React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      }
      var fields = missing.map(function (item) { return item.field; }).join(', ');
      return React.createElement(StateBox, null,
        React.createElement('div', null, tr(t, 'brief.notReady') + (fields ? ': ' + tr(t, 'brief.missing') + ' ' + fields : '')),
        React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
    }

    function Brief(props) {
      var t = props.t;
      var cwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var key = cwdKey(props, cwd);
      var view = useProjection(key);
      var bindRef = React.useRef(null);
      React.useEffect(function () {
        if (!props.sessionId || !cwd) return undefined;
        if (!view.failure || view.failure.code !== 'no-run') return undefined;
        var alive = true;
        fetch('/bizsim/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paths: [cwd] }),
          cache: 'no-store',
        })
          .then(function (response) { return response.ok ? response.json() : null; })
          .then(function (data) {
            if (!alive || !data) return undefined;
            var rows = data.cases || [];
            var match = null;
            for (var i = 0; i < rows.length; i += 1) {
              var runs = rows[i] && rows[i].runs ? rows[i].runs : [];
              for (var j = 0; j < runs.length; j += 1) {
                if (runs[j].isRun && runs[j].sessionId === props.sessionId) { match = runs[j]; break; }
              }
              if (match) break;
            }
            if (!match) return undefined;
            var token = props.sessionId + '|' + match.path;
            if (bindRef.current === token) return undefined;
            bindRef.current = token;
            return fetch('/bizsim/session/enter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: props.sessionId, run: match.path }),
              cache: 'no-store',
            }).then(function (response) {
              if (!response.ok) {
                // A refused bind is not a successful one; let the next
                // projection poll retry instead of pinning the token forever.
                bindRef.current = null;
                return;
              }
              if (typeof view.reload === 'function') view.reload();
            }).catch(function () { bindRef.current = null; });
          })
          .catch(function () {});
        return function () { alive = false; };
      }, [props.sessionId, cwd, view.failure]);
      var p = view.data;
      var level = null;
      var readiness = null;
      var body = null;
      if (p) {
        level = p.process && p.process.level ? tr(t, 'level.' + p.process.level, p.process.level) : null;
        readiness = p.readiness && p.readiness.state
          ? { label: tr(t, 'readiness.' + p.readiness.state, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
          : null;
      }
      var runPath = p && p.run ? p.run.path : null;
      if (!cwd && !props.sessionId) {
        body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      } else if (view.loading && !p) {
        body = React.createElement(Skeleton, null);
      } else if (projectionState(view).kind === 'run-set') {
        body = React.createElement(RunSetState, { t: t, workspace: projectionState(view).workspace, runSet: cwd });
      } else if (projectionState(view).kind === 'no-case') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.noCase')),
          React.createElement('div', null, tr(t, 'brief.noCaseHint')));
      } else if (!p) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
      } else if (p.legacy) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (p.readiness.state === 'not_ready') {
        body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
      } else {
        body = briefDocument({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
      }
      var caseId = p && p.run ? p.run.id : null;
      var header = React.createElement(SurfaceHeader, {
        t: t,
        title: tr(t, 'brief.title'),
        level: [level, caseId].filter(Boolean).join(' · ') || null,
        readiness: readiness,
        asOf: p && p.run ? p.run.as_of : null,
        locale: props.locale,
      });
      if (props.embedded) {
        return React.createElement('div', { className: 'bsim-embedded' }, header, body);
      }
      return React.createElement(CockpitShell, {
        kind: 'cockpit',
        header: header,
        children: body,
      });
    }

    function briefDocument(props) {
      var t = props.t;
      var p = props.p;
      var cwd = props.cwd;
      var b = p.brief || {};
      var call = b.call || {};
      var crux = b.crux || [];
      var ask = b.ask || {};
      var against = b.against || {};
      var gaps = b.gaps || [];
      var degraded = p.errors && p.errors.length > 0;
      var recommendation = call.recommendation ? tr(t, 'recommendation.' + call.recommendation, call.recommendation) : null;
      var confidence = call.confidence ? tr(t, 'confidence.' + call.confidence, call.confidence) : null;
      var counter = [];
      objectRows(against.dissent).slice(0, 2).forEach(function (item) {
        counter.push({
          label: tr(t, 'brief.againstDissent') + ' ' + text(item.lens, ''),
          body: text(item.claim, '') + (item.what_would_resolve || item.resolved_by ? ' — ' + tr(t, 'view.resolve', 'resolve') + ': ' + text(item.what_would_resolve, item.resolved_by) : ''),
        });
      });
      if (counter.length === 0) {
        objectRows(against.red_team).slice(0, 2).forEach(function (item) {
          counter.push({
            label: tr(t, 'brief.againstRedTeam'),
            body: text(item.failure_mode, '') + (item.kill_criterion ? ' — ' + tr(t, 'view.trigger') + ': ' + text(item.kill_criterion, '') : ''),
          });
        });
      }
      var next = p.ask && p.ask.hitl
        ? (p.ask.hitl.type === 'blocked'
          ? tr(t, 'hitl.blocked') + (p.ask.hitl.reason ? ' — ' + p.ask.hitl.reason : '')
          : trParams(t, 'brief.hitl', { type: tr(t, 'hitl.' + p.ask.hitl.type, p.ask.hitl.type) }))
        : tr(t, 'brief.noHuman');
      var heroTone = call.recommendation ? ' bsim-hero--' + String(call.recommendation).replace(/[^a-z_]/gi, '') : '';
      var runPath = p.run ? p.run.path : null;
      return React.createElement('div', { className: 'bsim-doc' },
        degraded ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'brief.degraded')) : null,
        React.createElement('section', { className: 'bsim-hero' + heroTone },
          React.createElement('div', { className: 'bsim-hero-meta' },
            recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null,
            confidence ? React.createElement('span', { className: 'bsim-hero-confidence' }, confidence, React.createElement(Meter, { level: call.confidence, label: confidence })) : null),
          (hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
            ? React.createElement(DshMarkdown, { className: 'bsim-hero-reason', text: text(call.confidence_reason, '') })
            : React.createElement('p', { className: 'bsim-hero-reason' }, text(call.confidence_reason, ''))),
          React.createElement(Row, { label: tr(t, 'view.owner'), value: call.owner }),
          React.createElement(Row, { label: tr(t, 'view.clock'), value: call.clock }),
          call.reversibility ? React.createElement(Row, { label: tr(t, 'view.reversibility'), value: reversibilityLabel(t, call.reversibility) }) : null,
          call.review_date ? React.createElement(Row, { label: tr(t, 'view.review'), value: call.review_date }) : null,
          call.trigger ? React.createElement(Row, { label: tr(t, 'view.trigger'), value: call.trigger }) : null,
          React.createElement('p', { className: 'bsim-note bsim-reliability' },
            React.createElement('strong', null, tr(t, 'process.reliability') + ': '),
            reliabilityText(t, p.reliability))),
        crux.length ? React.createElement(Section, { title: tr(t, 'brief.crux') },
          crux.slice(0, 3).map(function (item, index) {
            var status = item.status ? tr(t, 'crux.' + item.status, item.status) : null;
            return React.createElement('div', { key: index, className: 'bsim-crux' },
              React.createElement('div', { className: 'bsim-crux-head' },
                React.createElement('span', { className: 'bsim-crux-claim' }, text(item.claim, '')),
                status ? React.createElement(Tag, { tone: item.status === 'verified' ? 'success' : (item.status === 'rejected' ? 'danger' : 'neutral') }, status) : null),
              item.why ? React.createElement('p', { className: 'bsim-crux-why' }, text(item.why, '')) : null,
              item.falsifier ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'brief.falsifier') + ': ' + text(item.falsifier, '')) : null);
          })) : null,
        React.createElement(Section, { title: tr(t, 'brief.against') },
          counter.length
            ? React.createElement('div', null, counter.map(function (item, index) {
              return React.createElement(Paragraph, { key: index, muted: true }, item.label + ': ' + item.body);
            }))
            : React.createElement(Paragraph, { muted: true }, tr(t, 'brief.noAgainst'))),
        React.createElement(Section, { title: tr(t, 'brief.gaps') },
          gaps.length
            ? React.createElement('div', null, gaps.slice(0, 3).map(function (item, index) {
              var impact = text(item.impact, text(item.why, tr(t, 'view.notProvided')));
              return React.createElement(Paragraph, { key: index, muted: true },
                text(item.gap, '') + ' — ' + tr(t, 'brief.impact') + ': ' + impact
                + (item.route ? ' · ' + tr(t, 'view.route') + ': ' + text(item.route, '') : '')
                + (item.owner ? ' · ' + tr(t, 'brief.gapOwner') + ': ' + text(item.owner, '') : '')
                + (item.due ? ' · ' + tr(t, 'brief.gapDue') + ': ' + text(item.due, '') : ''));
            }))
            : React.createElement(Paragraph, { muted: true }, tr(t, 'brief.noGaps'))),
        React.createElement(Section, { title: tr(t, 'brief.ask') },
          React.createElement('div', { className: 'bsim-ask' },
            React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
            React.createElement(AskOptions, { t: t, ask: ask, footnote: tr(t, 'brief.answer') }))),
        React.createElement('p', { className: 'bsim-next' },
          React.createElement('strong', null, tr(t, 'brief.next') + ': '), next),
        EvidenceFooter({
          t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
          finalExists: Boolean(p.final && p.final.exists === true),
          openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
          steps: p.process && p.process.steps,
        }));
    }

    function DecisionView(props) {
      var t = props.t || function (key) { return key; };
      var cwd = props.cwd;
      var key = cwdKey(props, cwd);
      var view = useProjection(key);
      React.useEffect(function () { return retainDecisionView(); }, []);
      var p = view.data;
      var body = null;
      var runPath = p && p.run ? p.run.path : null;
      if (!cwd && !props.sessionId) {
        body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      } else if (view.loading && !p) {
        body = React.createElement(Skeleton, null);
      } else if (projectionState(view).kind === 'run-set') {
        body = React.createElement(RunSetState, { t: t, workspace: projectionState(view).workspace, runSet: cwd });
      } else if (projectionState(view).kind === 'no-case') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.noCase')),
          React.createElement('div', null, tr(t, 'brief.noCaseHint')));
      } else if (!p) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
      } else if (p.legacy) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (p.readiness.state === 'not_ready') {
        body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
      } else {
        body = decisionDocument({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, locale: localeOf(props), openDocument: props.openDocument });
      }
      return React.createElement('div', { className: 'bsim-view' }, body);
    }

    function decisionDocument(props) {
      var t = props.t;
      var p = props.p;
      var cwd = props.cwd;
      var b = p.brief || {};
      var call = b.call || {};
      var ask = b.ask || {};
      var recommendation = call.recommendation ? tr(t, 'recommendation.' + call.recommendation, call.recommendation) : null;
      var confidence = call.confidence ? tr(t, 'confidence.' + call.confidence, call.confidence) : null;
      var rows = function (items, key) {
        if (!items || items.length === 0) return React.createElement(Paragraph, { muted: true }, tr(t, 'view.none'));
        return React.createElement('div', null, items.map(function (item, index) {
          return React.createElement(Paragraph, { key: key + '-' + index }, item);
        }));
      };
      var changeRows = (b.change || []).map(function (item, index) {
        return React.createElement('tr', { key: 'change-' + index },
          React.createElement('td', null, text(item.variable, '')),
          React.createElement('td', null, text(item.current, '')),
          React.createElement('td', null, text(item.threshold, tr(t, 'view.none'))),
          React.createElement('td', null, text(item.effect, '') + ' ' + text(item.unit, '') + ' / ' + text(item.period, '')),
          React.createElement('td', null, text(item.source, text(item.reason, ''))));
      });
      var heroTone = call.recommendation ? ' bsim-hero--' + String(call.recommendation).replace(/[^a-z_]/gi, '') : '';
      var runPath = p.run ? p.run.path : null;
      var asOf = p.run.as_of;
      var asOfText = relativeTime(asOf, props.locale || 'zh') || text(asOf, '—');
      var againstItems = []
        .concat(objectRows(b.against && b.against.dissent).map(function (item) {
          return tr(t, 'brief.againstDissent') + ' ' + text(item.lens, '') + ': ' + text(item.claim, '') + ' — ' + tr(t, 'view.resolve', 'resolve') + ': ' + text(item.what_would_resolve, text(item.resolved_by, tr(t, 'view.none')));
        }))
        .concat(objectRows(b.against && b.against.red_team).map(function (item) {
          return tr(t, 'brief.againstRedTeam') + ': ' + text(item.failure_mode, '') + ' — ' + tr(t, 'view.kill', 'kill') + ': ' + text(item.kill_criterion, '');
        }));
      return React.createElement('div', { className: 'bsim-doc' },
        p.errors && p.errors.length ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'brief.degraded')) : null,
        React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 10 } },
          React.createElement('strong', null, tr(t, 'view.decision') + ' · ' + text(p.run.id, '')),
          React.createElement('time', { className: 'bsim-note', dateTime: asOf || undefined, title: asOf || undefined, style: { margin: 0 } }, tr(t, 'brief.updated') + ' ' + asOfText)),
        React.createElement('section', { className: 'bsim-hero' + heroTone },
          React.createElement('div', { className: 'bsim-hero-meta' },
            recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null,
            confidence ? React.createElement('span', { className: 'bsim-hero-confidence' }, confidence, React.createElement(Meter, { level: call.confidence, label: confidence })) : null),
          (hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
            ? React.createElement(DshMarkdown, { className: 'bsim-hero-reason', text: text(call.confidence_reason, '') })
            : React.createElement('p', { className: 'bsim-hero-reason' }, text(call.confidence_reason, ''))),
          React.createElement(Row, { label: tr(t, 'view.owner'), value: call.owner }),
          React.createElement(Row, { label: tr(t, 'view.clock'), value: call.clock }),
          call.reversibility ? React.createElement(Row, { label: tr(t, 'view.reversibility'), value: reversibilityLabel(t, call.reversibility) }) : null,
          call.review_date ? React.createElement(Row, { label: tr(t, 'view.review'), value: call.review_date }) : null,
          call.trigger ? React.createElement(Row, { label: tr(t, 'view.trigger'), value: call.trigger }) : null),
        React.createElement(Section, { title: tr(t, 'view.crux') },
          rows((b.crux || []).map(function (item) {
            return text(item.claim, '') + ' — ' + text(item.why, '') + ' (' + (item.refs || []).join(', ') + ')';
          }), 'crux')),
        React.createElement(Section, { title: tr(t, 'view.change') },
          React.createElement('div', { className: 'bsim-table-wrap' },
            React.createElement('table', { className: 'bsim-table' },
              React.createElement('thead', null, React.createElement('tr', null,
                React.createElement('th', null, tr(t, 'view.variable', 'variable')),
                React.createElement('th', null, tr(t, 'view.currentValue', 'current')),
                React.createElement('th', null, tr(t, 'view.threshold', 'threshold')),
                React.createElement('th', null, tr(t, 'view.effect', 'effect')),
                React.createElement('th', null, tr(t, 'view.source')))),
              React.createElement('tbody', null, changeRows)))),
        React.createElement(Section, { title: tr(t, 'view.against') },
          againstItems.length
            ? React.createElement('div', { className: 'bsim-against-grid' }, againstItems.map(function (item, index) {
              return React.createElement('div', { key: 'against-' + index, className: 'bsim-against-card' },
                React.createElement(Paragraph, null, item));
            }))
            : React.createElement(Paragraph, { muted: true }, tr(t, 'view.none'))),
        React.createElement(Section, { title: tr(t, 'view.gaps') },
          rows((b.gaps || []).map(function (item) {
            return text(item.gap, '') + (item.critical ? ' (critical)' : '') + ' — ' + text(item.owner, '') + ' / ' + text(item.route, '') + ' / ' + text(item.due, '');
          }), 'gaps')),
        React.createElement(Section, { title: tr(t, 'view.instrument') },
          React.createElement('div', null,
            rows((p.process.steps || []).map(function (step) { return step.id + ': ' + step.state; }), 'step'),
            React.createElement(Paragraph, { muted: true }, text(b.instrument && b.instrument.not_done, '')))),
        React.createElement(Section, { title: tr(t, 'view.ask') },
          React.createElement('div', { className: 'bsim-ask' },
            React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
            React.createElement(AskOptions, { t: t, ask: ask, expanded: true, footnote: tr(t, 'view.answerInComposer') }))),
        React.createElement(Section, { title: tr(t, 'view.evidence') },
          React.createElement('div', null,
            React.createElement(Row, { label: tr(t, 'view.source'), value: (p.provenance.sources || []).join(', ') }),
            React.createElement(Row, { label: 'D-ID', value: p.audit.dids }),
            React.createElement(Row, { label: 'DEC', value: p.audit.decisions }),
            EvidenceFooter({
              t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
              finalExists: Boolean(p.final && p.final.exists === true),
              openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
              steps: p.process && p.process.steps,
            }))));
    }

// Client module: surfaces/cases.js.


function CasesNavIcon(props) {
  return React.createElement(BizSimMark, { size: (props && props.size) || 16 });
}

function CaseCard(props) {
  var t = props.t;
  var row = props.row;
  var workspace = props.workspace;
  var busy = props.busy;
  var phase = row.phase ? tr(t, 'phase.' + row.phase, row.phase) : '—';
  var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
  var cls = 'bsim-case' + (props.selected ? ' bsim-case--selected' : '');
  var select = typeof props.onSelect === 'function' ? function () { props.onSelect(row.path); } : undefined;
  var handleKeyDown = select ? function (event) {
    if (!event) return;
    if (event.target !== undefined && event.currentTarget !== undefined && event.target !== event.currentTarget) return;
    if (event.key === 'Enter' || event.key === ' ') {
      if (typeof event.preventDefault === 'function') event.preventDefault();
      select();
    }
  } : undefined;
  var cardProps = select
    ? { className: cls, role: 'button', tabIndex: 0, 'aria-pressed': Boolean(props.selected), onClick: select, onKeyDown: handleKeyDown }
    : { className: cls };
  if (row.error) {
    var errorHint = /^decisions\/DECISIONS\.md:/i.test(String(row.error))
      ? tr(t, 'cases.unreadableDecisionsHint')
      : tr(t, 'cases.unreadableHint');
    return React.createElement('div', cardProps,
      React.createElement('div', { className: 'bsim-case-head' },
        React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
        React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
      React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, errorHint),
      React.createElement('div', { className: 'bsim-case-meta' },
        React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
        React.createElement(hasDshPrimitives() ? DshButton : 'button', {
          type: 'button',
          disabled: true,
          variant: 'ghost',
          size: 'sm',
          className: 'bsim-button',
        }, tr(t, 'cases.open'))));
  }
  return React.createElement('div', cardProps,
    React.createElement('div', { className: 'bsim-case-head' },
      React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
      React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
    React.createElement('p', { className: 'bsim-case-question' }, caseQuestion(t, row.question)),
    React.createElement('div', { className: 'bsim-case-meta' },
      React.createElement('span', { className: 'bsim-dot' }),
      React.createElement('span', null, phase),
      React.createElement('time', { className: 'bsim-time', dateTime: text(row.updatedAt, ''), title: text(row.updatedAt, '') }, updated),
      row.pending === 'blocked'
        ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.blocked'))
        : row.pending ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.pending')) : null,
      props.current ? React.createElement(Tag, { tone: 'success' }, tr(t, 'cases.current')) : null,
      React.createElement(Tag, { tone: 'neutral' }, caseReadiness(t, row.ready)),
      React.createElement(Tag, { tone: row.session === 'linked' ? 'success' : 'warn' }, tr(t, row.session === 'linked' ? 'cases.linked' : 'cases.unlinked')),
      React.createElement(hasDshPrimitives() ? DshButton : 'button', {
        type: 'button',
        disabled: busy,
        variant: 'primary',
        size: 'sm',
        onClick: function (event) {
          if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
          props.open();
        },
        className: 'bsim-button bsim-button--primary',
      }, busy ? tr(t, 'cases.opening') : tr(t, 'cases.open'))));
}

function CaseDetailPane(props) {
  var t = props.t;
  var selected = props.selected;
  var key = selected ? selected.row.path : null;
  var view = useProjection(key);
  if (!selected) {
    return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': tr(t, 'brief.title') },
      React.createElement(StateBox, null, tr(t, 'cases.selectHint')));
  }
  var p = view.data;
  var body = view.loading && !p
    ? React.createElement(Skeleton, null)
    : view.error && !p
      ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'brief.unreadable'))
      : !p
        ? React.createElement(StateBox, null, caseQuestion(t, selected.row.question))
        : p.readiness && p.readiness.state === 'not_ready'
          ? briefNotReady({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument })
          : briefDocument({ t: t, p: p, cwd: selected.row.path, sessionId: null, openDocument: props.openDocument });
  return React.createElement('aside', { className: 'bsim-cases-detail', 'aria-label': selected.row.slug || tr(t, 'brief.title') },
    React.createElement('div', { className: 'bsim-cases-detail-head' },
      React.createElement('div', { style: { minWidth: 0, overflowWrap: 'anywhere' } },
        React.createElement('strong', null, text(selected.workspace.title, selected.workspace.workspaceId)),
        React.createElement('span', { className: 'bsim-note', style: { marginLeft: 8 } }, text(selected.row.slug, ''))),
      React.createElement('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } },
        React.createElement(hasDshPrimitives() ? DshButton : 'button', {
          type: 'button',
          variant: 'primary',
          size: 'sm',
          disabled: Boolean(selected.row.error) || props.busy,
          className: 'bsim-button bsim-button--primary',
          onClick: props.open,
        }, props.busy ? tr(t, 'cases.opening') : tr(t, 'cases.open')),
        React.createElement(hasDshPrimitives() ? DshButton : 'button', {
          type: 'button',
          variant: 'ghost',
          size: 'sm',
          className: 'bsim-button',
          onClick: props.close,
        }, tr(t, 'cases.closePreview')))),
    body);
}

function filterItems(items, filter, query) {
  var q = String(query || '').trim().toLowerCase();
  return items.filter(function (item) {
    if (filter === 'needsYou' && !item.row.pending) return false;
    if (filter === 'active' && (item.row.phase === 'closed' || item.row.pending)) return false;
    if (filter === 'closed' && item.row.phase !== 'closed') return false;
    if (!q) return true;
    var hay = [item.workspace.title, item.workspace.workspaceId, item.row.slug, item.row.question].join(' ').toLowerCase();
    return hay.indexOf(q) >= 0;
  });
}

function Cases(props) {
  var t = props.t || function (key) { return key; };
  var resolvedSessionId = props.useSessions
    ? props.useSessions(function (state) {
      var byId = state && state.byId ? state.byId : {};
      if (props.sessionId && byId[props.sessionId]) return props.sessionId;
      var keys = Object.keys(byId);
      for (var i = 0; i < keys.length; i += 1) {
        var candidate = byId[keys[i]];
        if (candidate && candidate.retainedBy && (candidate.retainedBy.mainView || 0) > 0) {
          return candidate.id || keys[i];
        }
      }
      return props.sessionId;
    })
    : props.sessionId;
  var currentCwd = props.useSessions
    ? props.useSessions(function (state) {
      var session = state && state.byId && resolvedSessionId ? state.byId[resolvedSessionId] : undefined;
      return session ? session.cwd : undefined;
    })
    : undefined;
  var refreshState = React.useState(0);
  var refresh = refreshState[0];
  var setRefresh = refreshState[1];
  var filterState = React.useState('all');
  var filter = filterState[0];
  var setFilter = filterState[1];
  var searchState = React.useState('');
  var search = searchState[0];
  var setSearch = searchState[1];
  var selectedState = React.useState(null);
  var selectedPath = selectedState[0];
  var setSelectedPath = selectedState[1];
  React.useEffect(function () {
    if (!selectedPath || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
    var onKey = function (event) {
      if (event && event.key === 'Escape') setSelectedPath(null);
    };
    document.addEventListener('keydown', onKey);
    return function () { document.removeEventListener('keydown', onKey); };
  }, [selectedPath]);
  var loaded = useCases(props.workspaces, refresh, resolvedSessionId);
  var view = loaded.view;
  var joined = joinCases(loaded.items, view.rows, loaded.paths);
  var snapshot = loaded.snapshot;
  var workspaceError = snapshot && snapshot.error ? text(snapshot.error.message, String(snapshot.error)) : null;
  var workspacePending = !snapshot || snapshot.phase !== 'ready';
  var openState = React.useState({ id: null, error: null });
  var opening = openState[0];
  var setOpening = openState[1];
  var pickState = React.useState({ busy: false, error: null, canceled: false, workspace: null });
  var picking = pickState[0];
  var setPicking = pickState[1];
  var pickGuardRef = React.useRef({ mounted: true, timer: null, seq: 0 });
  React.useEffect(function () {
    var guard = pickGuardRef.current;
    guard.mounted = true;
    return function () {
      guard.mounted = false;
      if (guard.timer) {
        clearTimeout(guard.timer);
        guard.timer = null;
      }
    };
  }, []);
  var retry = function () { setRefresh(refresh + 1); };
  var retryButton = React.createElement('div', { style: { marginTop: 6 } },
    React.createElement('button', { type: 'button', onClick: retry, className: 'bsim-button' }, tr(t, 'cases.refresh')));
  function openSelected(workspaceId, runPath, options) {
    if (typeof props.openCase !== 'function') {
      setOpening({ id: null, error: tr(t, 'cases.noService') });
      return;
    }
    var token = runPath || workspaceId;
    setOpening({ id: token, error: null });
    props.openCase(workspaceId, runPath, options).then(function () {
      setOpening({ id: null, error: null });
    }).catch(function (error) {
      setOpening({ id: null, error: error && error.message ? error.message : String(error) });
    });
  }
  var count = joined.cases.length;
  var newAction = React.createElement(DshButton, {
    variant: 'primary',
    size: 'sm',
    className: 'bsim-button bsim-button--primary',
    onClick: function () {
      var start = typeof props.onNewSimulation === 'function' ? props.onNewSimulation : null;
      if (!start) return;
      Promise.resolve(start()).catch(function (error) {
        setOpening({ id: null, error: error && error.message ? error.message : String(error) });
      });
    },
  }, tr(t, 'cases.newSession'));
  var headBar = React.createElement('div', { className: 'bsim-cases-head' },
    React.createElement('div', { style: { display: 'flex', alignItems: 'baseline', gap: 10 } },
      React.createElement('h1', null, tr(t, 'cases.title')),
      count ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'cases.found').replace('{n}', String(count))) : null),
    React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center' } },
      newAction,
      React.createElement(hasDshPrimitives() ? DshButton : 'button', {
        type: 'button',
        variant: 'ghost',
        size: 'sm',
        onClick: retry,
        className: 'bsim-button',
      }, tr(t, 'cases.refresh'))));
  var wrapMaster = function (content) {
    return React.createElement('section', {
      className: 'bsim-cases-page' + (selectedPath ? ' bsim-cases-page--detail' : ''),
      'aria-label': tr(t, 'cases.title'),
      onKeyDown: function (event) {
        if (event && event.key === 'Escape' && selectedPath) setSelectedPath(null);
      },
    }, React.createElement('div', { className: 'bsim-cases-master' }, headBar, content));
  };
  if (!props.workspaces) return wrapMaster(React.createElement(StateBox, { error: true }, tr(t, 'cases.noService')));
  if (workspaceError) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error') + ': ' + workspaceError, retryButton)));
  if ((workspacePending || view.loading) && joined.cases.length === 0) return wrapMaster(React.createElement(Skeleton, null));
  if (view.error && joined.cases.length === 0) return wrapMaster(React.createElement('div', null, React.createElement(StateBox, { error: true }, tr(t, 'cases.error') + ': ' + view.error, retryButton)));
  if (joined.cases.length === 0) {
    return wrapMaster(React.createElement('div', null,
      React.createElement(StateBox, null, tr(t, 'cases.empty')),
      React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.entryHint')),
      React.createElement('p', { className: 'bsim-note' }, tr(t, 'new.taskDetail')),
      React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickHint')),
      React.createElement('div', { style: { marginTop: 8 } },
        React.createElement(hasDshPrimitives() ? DshButton : 'button', {
          type: 'button',
          variant: 'primary',
          size: 'sm',
          className: 'bsim-button bsim-button--primary',
          disabled: picking.busy || typeof props.pickProject !== 'function',
          onClick: function () {
            if (picking.busy || typeof props.pickProject !== 'function') return;
            var guard = pickGuardRef.current;
            guard.seq += 1;
            var activeSeq = guard.seq;
            if (guard.timer) {
              clearTimeout(guard.timer);
              guard.timer = null;
            }
            var timeoutMs = typeof props.pickTimeoutMs === 'number' && props.pickTimeoutMs > 0
              ? props.pickTimeoutMs
              : 10000;
            var settled = false;
            setPicking({ busy: true, error: null, canceled: false, workspace: picking.workspace });
            guard.timer = setTimeout(function () {
              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
              settled = true;
              guard.timer = null;
              setPicking(function (prev) {
                return { busy: false, error: tr(t, 'cases.pickUnavailable'), canceled: false, workspace: prev.workspace };
              });
            }, timeoutMs);
            Promise.resolve().then(function () {
              return props.pickProject();
            }).then(function (picked) {
              if (guard.timer && guard.seq === activeSeq) {
                clearTimeout(guard.timer);
                guard.timer = null;
              }
              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
              settled = true;
              setPicking(function (prev) {
                return { busy: false, error: null, canceled: picked === null, workspace: picked || prev.workspace };
              });
              if (picked) retry();
            }).catch(function (error) {
              if (guard.timer && guard.seq === activeSeq) {
                clearTimeout(guard.timer);
                guard.timer = null;
              }
              if (settled || !guard.mounted || guard.seq !== activeSeq) return;
              settled = true;
              setPicking(function (prev) {
                return {
                  busy: false,
                  error: error && error.message ? error.message : String(error),
                  canceled: false,
                  workspace: prev.workspace,
                };
              });
            });
          },
        }, picking.busy ? tr(t, 'cases.picking') : tr(t, 'cases.pickProject'))),
      picking.canceled ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickCanceled')) : null,
      picking.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'cases.pickFailed') + ': ' + picking.error) : null,
      joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null));
  }
  var hostBound = !!view && view.currentRun !== undefined;
  var boundRun = hostBound ? view.currentRun : currentCwd;
  if (!hostBound) {
    for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
      if (resolvedSessionId && joined.cases[boundIndex].row.sessionId === resolvedSessionId) {
        boundRun = joined.cases[boundIndex].row.path;
        break;
      }
    }
  }
  var filtered = filterItems(joined.cases, filter, search);
  var groups = groupCases(filtered, boundRun);
  var selectedItem = selectedPath
    ? joined.cases.find(function (item) { return normalizePath(item.row.path) === normalizePath(selectedPath); }) || null
    : null;
  var openItem = function (item) {
    if (!item || item.row.error) return;
    openSelected(item.workspace.workspaceId, item.row.path, {
      view: item.row.session === 'linked',
      workspacePath: item.workspace.path,
      sessionId: item.row.sessionId || undefined,
    });
  };
  var renderGroup = function (key, label, items) {
    if (!items.length) return null;
    return React.createElement(Section, { key: key, title: label },
      React.createElement('div', { className: 'bsim-list' }, items.map(function (item) {
        return React.createElement(CaseCard, {
          key: item.row.path,
          t: t,
          locale: props.locale,
          workspace: item.workspace,
          row: item.row,
          selected: Boolean(selectedItem) && normalizePath(item.row.path) === normalizePath(selectedItem.row.path),
          current: Boolean(boundRun) && normalizePath(item.row.path) === normalizePath(boundRun),
          busy: opening.id === item.row.path,
          onSelect: function (nextPath) { setSelectedPath(nextPath); },
          open: function () { openItem(item); },
        });
      })));
  };
  var filters = [
    ['all', 'cases.filterAll'],
    ['needsYou', 'cases.filterAttention'],
    ['active', 'cases.filterActive'],
    ['closed', 'cases.filterClosed'],
  ];
  var searchProps = {
    type: 'search',
    'aria-label': tr(t, 'cases.searchPlaceholder'),
    placeholder: tr(t, 'cases.searchPlaceholder'),
    value: search,
    onChange: function (event) { setSearch(event && event.target ? event.target.value : ''); },
  };
  var masterContent = React.createElement('div', { className: 'bsim-cases-master' },
    headBar,
    React.createElement('div', { className: 'bsim-filter-row', role: 'group', 'aria-label': tr(t, 'cases.title') },
      filters.map(function (pair) {
        var active = filter === pair[0];
        return React.createElement('button', {
          key: pair[0],
          type: 'button',
          'aria-pressed': active,
          className: 'bsim-filter-pill' + (active ? ' bsim-filter-pill--active' : ''),
          onClick: function () { setFilter(pair[0]); },
        }, tr(t, pair[1]));
      })),
    React.createElement('div', { className: 'bsim-search-row' },
      React.createElement(hasDshPrimitives() || (PRIMITIVES && isHostPrimitive(PRIMITIVES.Input)) ? DshInput : 'input', searchProps)),
    view.error ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.error') + ': ' + view.error, retryButton) : null,
    opening.error ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.openFailed') + ': ' + opening.error) : null,
    joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null,
    filtered.length === 0 ? React.createElement(StateBox, null, tr(t, 'cases.noMatches')) : null,
    renderGroup('needsYou', tr(t, 'cases.needsYou'), groups.needsYou),
    renderGroup('active', tr(t, 'cases.active'), groups.active),
    renderGroup('closed', tr(t, 'cases.closed'), groups.closed));
  return React.createElement('section', {
    className: 'bsim-cases-page' + (selectedItem ? ' bsim-cases-page--detail' : ''),
    'aria-label': tr(t, 'cases.title'),
    onKeyDown: function (event) {
      if (event && event.key === 'Escape' && selectedItem) setSelectedPath(null);
    },
  },
  masterContent,
  React.createElement(CaseDetailPane, {
    t: t,
    selected: selectedItem,
    openDocument: props.openDocument,
    busy: Boolean(selectedItem && opening.id === selectedItem.row.path),
    open: function () { openItem(selectedItem); },
    close: function () { setSelectedPath(null); },
  }));
}

// Client module: surfaces/actions.js.


var viewSessions = {};

onStoreReset(function () {
  viewSessions = {};
});

function readHttpError(response) {
  return response.json().catch(function () { return null; }).then(function (body) {
    throw new Error(body && body.error ? body.error : 'HTTP ' + response.status);
  });
}

function liveLinkedSessionId(sessions, listed, options) {
  var linkedId = options && options.view && typeof options.sessionId === 'string' ? options.sessionId : '';
  if (!linkedId || !sessions || !sessions.list || typeof sessions.list.getSnapshot !== 'function') return '';
  var snapshot = sessions.list.getSnapshot();
  var summary = snapshot && snapshot.byId ? snapshot.byId[linkedId] : null;
  if (!summary || summary.blank !== false || summary.archived) return '';
  var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
  return archived.indexOf(linkedId) >= 0 ? '' : linkedId;
}

var AUTO_OPEN_DELAYS_MS = [20, 50, 100, 200, 400, 800];

function triggerAutoOpenWhenMounted(sidebarRight, sessionId) {
  if (!sidebarRight || typeof sidebarRight.openTab !== 'function' || hasAutoOpenedSession(sessionId)) return;
  var mounted = sidebarRight.mounted;
  var dispose = null;
  var timer = null;
  var attemptIndex = 0;
  var cleanup = function () {
    if (typeof dispose === 'function') {
      dispose();
      dispose = null;
    }
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  var isMountedForSession = function () {
    return !mounted || typeof mounted.getSnapshot !== 'function' || mounted.getSnapshot() === sessionId;
  };
  var attempt = function () {
    if (hasAutoOpenedSession(sessionId)) {
      cleanup();
      return;
    }
    if (!isMountedForSession()) {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
      return;
    }
    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) {
      cleanup();
      return;
    }
    if (timer === null && attemptIndex < AUTO_OPEN_DELAYS_MS.length && typeof setTimeout === 'function') {
      var delay = AUTO_OPEN_DELAYS_MS[attemptIndex];
      attemptIndex += 1;
      timer = setTimeout(function () {
        timer = null;
        attempt();
      }, delay);
    } else if (attemptIndex >= AUTO_OPEN_DELAYS_MS.length) {
      cleanup();
    }
  };
  if (typeof mounted === 'object' && mounted !== null && typeof mounted.subscribe === 'function') {
    dispose = mounted.subscribe(function () {
      if (isMountedForSession()) attempt();
    });
  }
  attempt();
}

function activateCaseSession(ctx, sessionId, runPath) {
  var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
  if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
    throw new Error('uiWorkspace.openSession is unavailable');
  }
  uiWorkspace.openSession(sessionId);
  var sidebarRight = ctx.sidebarRight || (typeof ctx.get === 'function' ? ctx.get('sidebarRight') : undefined);
  if (runPath) {
    triggerAutoOpenWhenMounted(sidebarRight, sessionId);
  }
  return sessionId;
}

function resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath) {
  if (typeof workspaceId === 'string' && workspaceId.trim() !== '') return workspaceId;
  if (match && (match.workspaceId || match.id)) return match.workspaceId || match.id;
  if (listed && Array.isArray(listed.items) && workspacePath) {
    var byPath = listed.items.find(function (item) { return item && item.path === workspacePath; });
    if (byPath && (byPath.workspaceId || byPath.id)) return byPath.workspaceId || byPath.id;
  }
  return '';
}

function syncRetiredSessions(workspaces, retired) {
  var list = Array.isArray(retired) ? retired : [];
  if (list.length === 0) return Promise.resolve();
  for (var idx = 0; idx < list.length; idx += 1) {
    delete viewSessions[list[idx]];
  }
  if (!workspaces || typeof workspaces.archiveSession !== 'function') return Promise.resolve();
  return Promise.all(list.map(function (id) {
    try {
      return Promise.resolve(workspaces.archiveSession(id)).catch(function (error) {
        console.warn('bizsim: retired viewer archive sync failed', error);
      });
    } catch (error) {
      console.warn('bizsim: retired viewer archive sync failed', error);
      return Promise.resolve();
    }
  })).then(function () { return undefined; });
}

function postSessionEnter(body) {
  return fetch('/bizsim/session/enter', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
}

function retireWorkspaceViewers(ctx, workspaceId) {
  var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
  var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
  var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
    ? workspaces.list.getSnapshot()
    : null;
  var workspace = listed && Array.isArray(listed.items)
    ? listed.items.find(function (item) { return item && (item.workspaceId === workspaceId || item.id === workspaceId); })
    : null;
  if (!workspace || !workspace.path || !sessions) return Promise.resolve();
  var candidates = blankWorkspaceMembers(sessions, listed, workspace, workspace.path, null, null, true);
  if (candidates.length === 0 || typeof fetch !== 'function') return Promise.resolve();
  return postSessionEnter({ mode: 'retire', workspace: workspace.path, candidates: candidates }).then(function (response) {
    if (!response.ok) return undefined;
    return response.json().then(function (body) {
      return syncRetiredSessions(workspaces, body && body.retired);
    }, function () { return undefined; });
  }, function () { return undefined; });
}

function wrapUiWorkspace(ctx, uiWorkspace) {
  if (!uiWorkspace || typeof uiWorkspace.openWorkspace !== 'function') return function () {};
  if (uiWorkspace.__bizsimViewerGuard) return function () {};
  var originalOpenWorkspace = uiWorkspace.openWorkspace;
  var wrappedOpenWorkspace = function (workspaceId, beforeOpen, options) {
    return retireWorkspaceViewers(ctx, workspaceId)
      .catch(function (error) {
        console.warn('bizsim: viewer retire before new session failed', error);
      })
      .then(function () {
        return originalOpenWorkspace.call(uiWorkspace, workspaceId, beforeOpen, options);
      });
  };
  uiWorkspace.openWorkspace = wrappedOpenWorkspace;
  uiWorkspace.__bizsimViewerGuard = wrappedOpenWorkspace;
  return function () {
    if (uiWorkspace.openWorkspace === wrappedOpenWorkspace) {
      uiWorkspace.openWorkspace = originalOpenWorkspace;
    }
    delete uiWorkspace.__bizsimViewerGuard;
  };
}

function installViewerReuseGuard(ctx) {
  var direct = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined) || ctx.uiWorkspace;
  if (direct && typeof direct.openWorkspace === 'function') {
    return wrapUiWorkspace(ctx, direct);
  }
  if (typeof ctx.inject !== 'function') return function () {};
  var restore = null;
  ctx.inject(['uiWorkspace'], function (scope) {
    var target = (scope && typeof scope.get === 'function' ? scope.get('uiWorkspace') : undefined)
      || (scope && scope.uiWorkspace)
      || (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined)
      || ctx.uiWorkspace;
    if (!target || typeof target.openWorkspace !== 'function') return;
    if (scope && typeof scope.effect === 'function') {
      scope.effect(function () { return wrapUiWorkspace(ctx, target); }, 'bizsim: viewer reuse guard');
    } else {
      restore = wrapUiWorkspace(ctx, target);
    }
  });
  return function () {
    if (typeof restore === 'function') restore();
    restore = null;
  };
}

function openCase(ctx, workspaceId, runPath, options) {
      var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
      var mode = options && options.view ? 'view' : 'bind';
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      var listed = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
        ? workspaces.list.getSnapshot()
        : null;
      var linkedId = liveLinkedSessionId(sessions, listed, options);
      if (linkedId) {
        return Promise.resolve().then(function () {
          return activateCaseSession(ctx, linkedId, runPath);
        });
      }
      if (!sessions || typeof sessions.create !== 'function') {
        return Promise.reject(new Error('sessions.create is unavailable'));
      }
      var match = listed && Array.isArray(listed.items)
        ? listed.items.find(function (item) { return item.workspaceId === workspaceId; })
        : null;
      var workspacePath = (options && options.workspacePath) || (match && match.path) || undefined;
      var resolvedWorkspaceId = resolveCaseWorkspaceId(workspaceId, match, listed, workspacePath);
      var request = resolvedWorkspaceId
        ? { workspaceId: resolvedWorkspaceId, agentPreset: 'lead' }
        : { cwd: workspacePath, agentPreset: 'lead' };
      return Promise.resolve()
        .then(function () {
          return sessions.create(request);
        })
        .then(function (sessionId) {
          // Point the session at its run before opening, so the host resolves
          // the projection from the working directory rather than guessing
          // among runs. A case owned by another session opens in view mode:
          // the working directory changes, the owner does not.
          if (!runPath) return sessionId;
          var body = { sessionId: sessionId, run: runPath, mode: mode };
          if (mode === 'view') {
            // The same predicate DSH's blank reuse reads: an unarchived member
            // of this workspace with this project cwd and no turn. The host
            // re-reads each one and retires only a prior blank view binding, so
            // a viewer from before this flow cannot hijack "New session" again.
            body.candidates = blankWorkspaceMembers(sessions, listed, match, workspacePath, sessionId, runPath);
          }
          return postSessionEnter(body).then(function (response) {
            if (!response.ok) {
              return readHttpError(response);
            }
            if (mode === 'view') viewSessions[sessionId] = true;
            // The host archived these to stop blank reuse; the client's own
            // workspace store still holds the old archive set, and DSH's reuse
            // predicate reads that store. Re-issue the idempotent archive
            // through the client controller so the next "New session" sees it.
            return response.json().then(function (body) {
              return syncRetiredSessions(workspaces, body && body.retired).then(function () { return sessionId; });
            }, function () { return sessionId; });
          });
        })
        .then(function (sessionId) {
          return activateCaseSession(ctx, sessionId, runPath);
        });
    }

    /**
     * The workspace members DSH's blank reuse would select: listed, unarchived,
     * blank, and still on the project cwd. A member whose cached effective
     * directory is this run goes first, because DSH picks the first match in
     * list order and a bounded list must not drop the one it would reuse; the
     * rest stay as a fallback for a session whose cached projection is missing.
     * When `onlyViewers` is true (new-session preflight), limit to sessions
     * tracked in `viewSessions` or whose cached `workingDirectory` differs from
     * `workspacePath` so normal blank drafts incur no request.
     * A missing list is a no-op, never an error.
     */
    function blankWorkspaceMembers(sessions, listed, workspace, workspacePath, keepId, runPath, onlyViewers) {
      try {
        if (!workspace || !Array.isArray(workspace.sessionIds) || !workspacePath) return [];
        var snapshot = sessions.list && typeof sessions.list.getSnapshot === 'function'
          ? sessions.list.getSnapshot()
          : null;
        if (!snapshot || !snapshot.byId) return [];
        var ids = Array.isArray(snapshot.ids) ? snapshot.ids : Object.keys(snapshot.byId);
        var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
        var matches = [];
        var rest = [];
        for (var i = 0; i < ids.length; i += 1) {
          var id = ids[i];
          if (id === keepId || archived.indexOf(id) >= 0 || workspace.sessionIds.indexOf(id) < 0) continue;
          var summary = snapshot.byId[id];
          if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
          var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
          var boundElsewhere = typeof workingDirectory === 'string' && workingDirectory !== '' && workingDirectory !== workspacePath;
          if (onlyViewers && !viewSessions[id] && !boundElsewhere) continue;
          if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
          else rest.push(id);
        }
        return matches.concat(rest).slice(0, MAX_VIEW_CANDIDATES);
      } catch (_error) {
        // bizsim-lint-allow no-silent-error-collapse: best-effort client session-store query returns no candidates when store is unavailable
        return [];
      }
    }

    /**
     * First-run onboarding: reuse DSH's directory picker and register the
     * project as a workspace (idempotent). It does not create a session or a
     * run; the new-simulation entry creates both after the user submits.
     * A cancel is a no-op: no workspace, no session, no write.
     */
    function chooseProject(ctx) {
      var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
        return Promise.reject(new Error('directory picker is unavailable'));
      }
      if (!workspaces || typeof workspaces.create !== 'function') {
        return Promise.reject(new Error('workspaces.create is unavailable'));
      }
      return Promise.resolve(uiWorkspace.pickDirectory()).then(function (picked) {
        if (!picked) return null;
        return workspaces.create({ path: picked }).then(function (workspace) {
          var id = workspace && (workspace.workspaceId || workspace.id);
          if (!id) throw new Error('workspace id is unavailable');
          return picked;
        });
      });
    }

    function createNewCase(ctx, input) {
      if (!input || typeof input.workspace !== 'string' || input.workspace.trim() === '') {
        return Promise.reject(new Error('a project workspace is required before creating a run'));
      }
      return fetch('/bizsim/cases/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        cache: 'no-store',
      }).then(function (response) {
        if (!response.ok) return readHttpError(response);
        return response.json();
      }).then(function (created) {
        var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
        var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
        if (!workspaces || typeof workspaces.create !== 'function') {
          throw new Error('workspaces.create is unavailable');
        }
        if (!sessions || typeof sessions.create !== 'function') {
          throw new Error('sessions.create is unavailable');
        }
        // Register the project (idempotent), never the run. The session's
        // header.cwd must be the project; the run is its effective directory.
        return workspaces.create({ path: input.workspace }).then(function (workspace) {
          var workspaceId = workspace && (workspace.workspaceId || workspace.id);
          if (!workspaceId) throw new Error('workspace id is unavailable');
          return sessions.create({ workspaceId: workspaceId, agentPreset: 'lead' }).then(function (sessionId) {
            return fetch('/bizsim/session/enter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: sessionId, run: created.casePath }),
              cache: 'no-store',
            }).then(function (response) {
              if (!response.ok) {
                return readHttpError(response);
              }
              var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
              if (!uiWorkspace || typeof uiWorkspace.openSession !== 'function') {
                throw new Error('uiWorkspace.openSession is unavailable');
              }
              uiWorkspace.openSession(sessionId);
              return Object.assign({}, created, { sessionId: sessionId });
            });
          });
        });
      });
    }

// Client module: surfaces/process.js.


function subagentChatAddress(parentSessionId, childSessionId, mode) {
  var validMode = mode === 'one-shot' || mode === 'continuable' ? mode : 'unknown';
  return 'dsh-resource://subagentchat/session/' + encodeURIComponent(String(childSessionId || ''))
    + '?parent=' + encodeURIComponent(String(parentSessionId || ''))
    + '&mode=' + encodeURIComponent(validMode);
}

function collectSubagents(d) {
  var list = Array.isArray(d && d.subagents) ? d.subagents : [];
  return list.filter(function (item) { return item && item.sessionId; });
}

function ProcessTab(props) {
      var t = props.t;
      var cwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var key = cwdKey(props, cwd);
      var base = useProjection(key);
      var detail = useProcess(key);
      var p = base.data;
      var d = detail.data;
      var level = p && p.run ? p.run.id : null;
      var readiness = p && p.readiness && p.readiness.state
        ? { label: tr(t, 'readiness.' + p.readiness.state, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
        : null;
      var body = null;
      if (!cwd && !props.sessionId) {
        body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      } else if (base.loading && !p) {
        body = React.createElement(Skeleton, null);
      } else if (projectionState(base).kind === 'run-set') {
        body = React.createElement(RunSetState, { t: t, workspace: projectionState(base).workspace, runSet: cwd });
      } else if (projectionState(base).kind === 'no-case') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.noCase')),
          React.createElement('div', null, tr(t, 'brief.noCaseHint')));
      } else if (!p) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
      } else if (p.legacy) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (p.readiness && p.readiness.state === 'not_ready' && !d) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.notReady')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (detail.loading && !d) {
        body = React.createElement(Skeleton, null);
      } else if (!d) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error') + (detail.error ? ': ' + detail.error : ''));
      } else {
        body = processDocument({ t: t, p: p, d: d, cwd: cwd, sessionId: props.sessionId, locale: props.locale, openDocument: props.openDocument, openResource: props.openResource });
      }
      var header = React.createElement(SurfaceHeader, {
        t: t,
        title: tr(t, 'process.title'),
        level: level,
        readiness: readiness,
        asOf: p && p.run ? p.run.as_of : null,
        locale: props.locale,
      });
      if (props.embedded) {
        return React.createElement('div', { className: 'bsim-embedded' }, header, body);
      }
      return React.createElement(CockpitShell, {
        kind: 'process',
        header: header,
        children: body,
      });
    }

    function processDocument(props) {
      var t = props.t;
      var p = props.p;
      var d = props.d;
      var scope = d.scope || { kind: 'unknown', counts: {} };
      var scopeText = scope.kind === 'simulated'
        ? tr(t, 'process.scopeSimulated')
        : scope.kind === 'human'
          ? tr(t, 'process.scopeHuman')
          : scope.kind === 'mixed'
            ? trParams(t, 'process.scopeMixed', { o: (scope.counts && scope.counts.operator) || 0, u: (scope.counts && scope.counts.user) || 0 })
            : tr(t, 'process.scopeUnknown');
      var scopeTone = scope.kind === 'simulated' || scope.kind === 'mixed' ? 'warn' : 'neutral';
      var gaps = (p.brief && p.brief.gaps) || [];
      var trigger = p.brief && p.brief.call ? p.brief.call.trigger : null;
      var exceptions = (d.phases || []).filter(function (phase) { return phase.exception; });
      var attempts = (d.gates || []).reduce(function (sum, gate) { return sum + (gate.attempts || 0); }, 0);
      var fails = (d.gates || []).reduce(function (sum, gate) { return sum + (gate.fails || 0); }, 0);
      var techTitle = tr(t, 'process.techDetail') + ' · ' + trParams(t, 'process.techSummary', { attempts: attempts, fails: fails });
      var subagents = collectSubagents(d);
      return React.createElement('div', { className: 'bsim-doc' },
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 } },
          React.createElement(Tag, { tone: scopeTone }, scopeText),
          React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'process.notBoard'))),
        exceptions.length
          ? React.createElement(Section, { title: tr(t, 'process.exceptionTitle') },
            exceptions.map(function (phase) {
              return React.createElement('p', { key: phase.id, className: 'bsim-exception' },
                tr(t, 'phase.' + phase.id, phase.id) + ': ' + exceptionText(t, phase.exception));
            }))
          : null,
        React.createElement(Section, { title: tr(t, 'process.phases') },
          React.createElement('div', { className: 'bsim-rail' },
            d.phases.map(function (phase) {
              var stage = phase.stage || phase.state;
              var stageLabel = tr(t, 'process.stage.' + stage, stage);
              return React.createElement('div', {
                key: phase.id,
                className: 'bsim-phase' + (stage === 'active' ? ' bsim-phase--current' : '') + (stage === 'blocked' ? ' bsim-phase--blocked' : ''),
              },
              React.createElement(DshStateDot, { state: stage, style: { marginTop: 5 } }),
              React.createElement('span', { className: 'bsim-phase-id' }, tr(t, 'phase.' + phase.id, phase.id)),
              React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, stageLabel),
              React.createElement('div', { className: 'bsim-phase-meta' },
                React.createElement('span', null, summaryText(t, phase.summary)),
                phase.exception
                  ? React.createElement('span', { className: 'bsim-exception' }, exceptionText(t, phase.exception))
                  : null));
            }))),
        React.createElement('details', { className: 'bsim-tech' },
          React.createElement('summary', null, techTitle),
          React.createElement('div', { style: { marginTop: 6 } },
            (d.phases || []).map(function (phase) {
              return React.createElement('div', { key: phase.id, className: 'bsim-tech-phase' },
                React.createElement('strong', null, tr(t, 'phase.' + phase.id, phase.id)),
                (phase.gates || []).map(function (gate) {
                  return React.createElement(Row, {
                    key: gate.gate,
                    label: gate.gate,
                    value: gate.last + ' · ' + gate.attempts + ' / ' + gate.fails,
                  });
                }));
            }),
            React.createElement('div', null,
              React.createElement('span', { className: 'bsim-note' }, d.checks.total + ' → ' + d.checks.shown),
              d.truncated ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'process.truncated')) : null),
            d.checks.rows && d.checks.rows.length
              ? React.createElement('div', { style: { marginTop: 4 } },
                d.checks.rows.slice(-10).reverse().map(function (row) {
                  return React.createElement(Row, {
                    key: row.at + row.gate + row.result,
                    label: row.gate,
                    value: row.result + ' · ' + (relativeTime(row.at, localeOf(props)) || row.at),
                  });
                }))
              : React.createElement(Paragraph, { muted: true }, tr(t, 'process.noChecks')))),
        d.verdicts && d.verdicts.length
          ? React.createElement(Section, { title: tr(t, 'process.verdicts') },
            d.verdicts.map(function (verdict) {
              return React.createElement('div', { key: verdict.lens, className: 'bsim-verdict' },
                React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                  React.createElement('strong', null, verdict.lens),
                  React.createElement(Tag, { tone: verdict.verdict === 'conditional' ? 'warn' : (verdict.verdict === 'oppose' || verdict.verdict === 'strong_oppose' ? 'danger' : 'neutral') }, verdictLabel(t, verdict.verdict)),
                  verdict.confidence !== null && verdict.confidence !== undefined
                    ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, String(verdict.confidence) + ' / 5')
                    : null),
                verdict.dissent
                  ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'process.dissent') + ': ' + verdict.dissent)
                  : null);
            }))
          : null,
        d.pev && d.pev.iteration
          ? React.createElement(Section, { title: tr(t, 'process.pev') },
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              React.createElement(Tag, { tone: d.pev.verdict === 'pass' ? 'success' : 'danger' }, tr(t, 'process.verdict.' + d.pev.verdict, d.pev.verdict || '—')),
              React.createElement('span', { className: 'bsim-note', style: { margin: 0 } },
                d.pev.iteration + ' · ' + tr(t, 'process.findings') + ' ' + d.pev.findings.total
                + ' (' + d.pev.findings.minor + ' minor / ' + d.pev.findings.major + ' major / ' + d.pev.findings.critical + ' critical)')),
            d.pev.items && d.pev.items.length
              ? React.createElement('div', { style: { marginTop: 6 } }, d.pev.items.map(function (item) {
                return React.createElement(Paragraph, { key: item.id, muted: true },
                  item.id + ' ' + item.severity + ' — ' + item.summary);
              }))
              : null)
          : null,
        d.hitl && d.hitl.length
          ? React.createElement(Section, { title: tr(t, 'process.hitl') },
            d.hitl.map(function (row) {
              return React.createElement(Row, {
                key: row.id,
                label: row.id + ' · ' + tr(t, 'hitl.' + row.type, row.type),
                value: tr(t, 'hitl.option.' + row.option, row.option) + ' · ' + tr(t, 'hitl.owner.' + row.owner, row.owner) + ' · ' + tr(t, 'hitl.status.' + row.status, row.status),
              });
            }))
          : null,
        gaps.length
          ? React.createElement(Section, { title: tr(t, 'process.gaps') },
            gaps.map(function (item) {
              var impact = text(item.impact, text(item.why, tr(t, 'view.notProvided')));
              return React.createElement(Paragraph, { key: item.gap, muted: true },
                text(item.gap, '') + (item.critical ? ' (' + tr(t, 'process.critical', 'critical') + ')' : '')
                + ' — ' + tr(t, 'brief.impact') + ': ' + impact
                + (item.route ? ' · ' + tr(t, 'view.route') + ': ' + text(item.route, '') : '')
                + (item.owner ? ' · ' + tr(t, 'brief.gapOwner') + ': ' + text(item.owner, '') : ''));
            }))
          : null,
        trigger
          ? React.createElement(Section, { title: tr(t, 'view.trigger') },
            React.createElement(Paragraph, null, trigger))
          : null,
        subagents.length && props.sessionId && typeof props.openResource === 'function'
          ? React.createElement(Section, { title: tr(t, 'process.subagentSection') },
            React.createElement('div', { className: 'bsim-doc-actions' }, subagents.map(function (sub) {
              var available = sub.available !== false;
              var label = tr(t, 'process.openSubagent') + (sub.role ? ' (' + sub.role + ')' : '');
              return React.createElement(DshButton, {
                key: sub.sessionId,
                variant: 'ghost',
                size: 'sm',
                disabled: !available,
                title: available ? undefined : tr(t, 'process.subagentUnavailable'),
                className: 'bsim-button',
                onClick: available ? function () {
                  props.openResource(subagentChatAddress(props.sessionId, sub.sessionId, sub.mode), { preferNewPane: true });
                } : undefined,
              }, available ? label : label + ' · ' + tr(t, 'process.subagentUnavailable'));
            })))
          : null,
        EvidenceFooter({
          t: t, cwd: props.cwd, sessionId: props.sessionId, runPath: p.run && p.run.path,
          finalExists: Boolean(p && p.final && p.final.exists === true),
          openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
          steps: p.process && p.process.steps,
        }));
    }

// Client module: surfaces/settings.js.


    // --- Run settings surface: workspace defaults for pace, evidence, delivery ---
    var SETTINGS_PACE_VALUES = ['auto', 'fast', 'medium', 'slow', 'custom'];

    // The composer entry names the pace the next H0 will read. A loading or
    // failed read, a failed save, and a missing workspace show the bare entry:
    // the label never claims a value the file does not have.
    function settingsEntryLabel(t, view) {
      var base = tr(t, 'settings.entry');
      if (!view) return base;
      // A failed read outranks the empty snapshot: a first-load failure has no
      // settings object, and the entry must still say the file was not read.
      if (view.error) return tr(t, 'settings.entryUnread', base);
      if (!view.settings) return base;
      // H0 falls back to zh when the locale write never lands; the entry says so
      // instead of pretending the language will follow the interface.
      if (view.localeError) return tr(t, 'settings.entryLocaleLost', base);
      if (view.saveError) return base;
      var pace = view.settings.pace;
      if (SETTINGS_PACE_VALUES.indexOf(pace) < 0) return base;
      return fill(tr(t, 'settings.entryWith'), {
        entry: base,
        pace: tr(t, 'settings.pace.' + pace),
      });
    }

    function SettingsGroup(props) {
      var t = props.t;
      var field = props.field;
      var values = props.values;
      var current = props.settings[field] || 'auto';
      var text = props.settings[field + '_text'] || '';
      var invalid = current === 'custom' && String(text).trim() === '';
      var rows = values.map(function (value) {
        var label = tr(t, 'settings.' + field + '.' + value);
        var hint = field === 'pace' ? tr(t, 'settings.pace.' + value + 'Hint') : '';
        return React.createElement('label', { className: 'bsim-choice', key: value },
          React.createElement('input', {
            type: 'radio',
            name: field,
            checked: current === value,
            onChange: function () { props.change(field, value); },
          }),
          React.createElement('span', null, label),
          hint ? React.createElement('span', { className: 'bsim-note' }, ' — ' + hint) : null);
      });
      var custom = current === 'custom'
        ? React.createElement('input', {
          type: 'text',
          className: 'bsim-input',
          value: text,
          'aria-invalid': invalid,
          placeholder: tr(t, 'settings.customPlaceholder'),
          onChange: function (event) { props.change(field + '_text', event.target.value, true); },
          // An empty custom is not a requirement: wait for real text before the
          // save; another group's save substitutes the persisted value.
          onBlur: function () { if (String(text).trim() !== '') props.save(); },
        })
        : null;
      var problem = invalid
        ? React.createElement('span', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.customRequired'))
        : null;
      return React.createElement('div', { className: 'bsim-field', key: field },
        React.createElement('span', null, tr(t, 'settings.' + field)),
        rows,
        custom,
        problem);
    }

    function SettingsTab(props) {
      var t = props.t;
      var workspace = useSessionWorkspace(props);
      var locale = useLocaleValue(props.locale, props.localeSubscribe);
      // One shared settings cache keeps this page and the composer entry on the
      // same value; the second argument records the interface locale.
      var view = useRunSettings(workspace, locale);
      var settings = view.settings;

      var save = function (next) { saveSettingsDraft(workspace, next); };
      var change = function (field, value, defer) {
        var next = Object.assign({}, settings || {}, {});
        next[field] = value;
        updateSettings(workspace, next);
        if (defer) return;
        // Selecting custom opens the requirement field; nothing is saved until
        // the human writes one (or another group's save substitutes the last
        // persisted value).
        if (value === 'custom') return;
        save(next);
      };

      var body = null;
      if (!workspace || view.unavailable) {
        body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.noWorkspace'));
      } else if (view.loading && !settings) {
        body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'common.loading'));
      } else if (view.error) {
        body = React.createElement('p', { className: 'bsim-state bsim-state--error' }, view.error);
      } else if (!settings) {
        body = React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.entryUnread', tr(t, 'settings.entry')));
      } else {
        body = React.createElement('div', { className: 'bsim-form' },
          React.createElement(SettingsGroup, {
            t: t, field: 'pace', values: ['auto', 'fast', 'medium', 'slow', 'custom'],
            settings: settings, change: change, save: function () { save(settings); },
          }),
          React.createElement(SettingsGroup, {
            t: t, field: 'evidence', values: ['auto', 'bp_only', 'public_research', 'internal_data', 'named_human', 'custom'],
            settings: settings, change: change, save: function () { save(settings); },
          }),
          React.createElement(SettingsGroup, {
            t: t, field: 'output', values: ['auto', 'brief', 'one_pager', 'board_memo', 'custom'],
            settings: settings, change: change, save: function () { save(settings); },
          }),
          React.createElement('p', { className: 'bsim-note' },
            view.saving ? tr(t, 'settings.saving') : view.saveError ? tr(t, 'settings.saveFailed') : view.saved ? tr(t, 'settings.saved') : ''),
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.note')));
      }

      var localeProblem = view.localeError
        ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.localeUnrecorded'))
        : null;

      var content = React.createElement('div', null,
        React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.subtitle')),
        localeProblem,
        body);
      if (props.embedded) {
        return React.createElement('div', { className: 'bsim-embedded' }, content);
      }
      return React.createElement(CockpitShell, {
        kind: 'cockpit',
        header: React.createElement(SurfaceHeader, { t: t, title: tr(t, 'settings.title'), locale: props.locale }),
        children: content,
      });
    }

    function SettingsEntry(props) {
      // Mounting this entry is what hands the interface locale to H0 and what
      // keeps the pace on the button; both read the one shared workspace cache.
      var workspace = useSessionWorkspace(props);
      var locale = useLocaleValue(props.locale, props.localeSubscribe);
      var view = useRunSettings(workspace, locale);
      var menuState = React.useState(false);
      var openMenu = menuState[0];
      var setOpenMenu = menuState[1];
      var containerRef = React.useRef(null);
      var triggerRef = React.useRef(null);
      usePopoverDismiss(openMenu, function () { setOpenMenu(false); }, containerRef, triggerRef);
      var useHost = hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.Button);
      var choosePace = function (pace) {
        setOpenMenu(false);
        if (!workspace || (view && view.unavailable)) {
          if (typeof props.open === 'function') props.open();
          return;
        }
        var next = Object.assign({}, view && view.settings ? view.settings : {}, { pace: pace });
        updateSettings(workspace, next);
        saveSettingsDraft(workspace, next);
      };
      return React.createElement('span', { className: 'bsim-entry-split', ref: containerRef },
        React.createElement(useHost ? DshButton : 'button', {
          type: 'button',
          variant: 'ghost',
          size: 'sm',
          className: 'bsim-button',
          title: props.title,
          onClick: props.open,
        }, settingsEntryLabel(props.t, view)),
        React.createElement('button', {
          type: 'button',
          ref: triggerRef,
          className: 'bsim-button bsim-pace-toggle',
          'aria-label': tr(props.t, 'settings.pace'),
          'aria-haspopup': 'menu',
          'aria-expanded': openMenu,
          onClick: function () { setOpenMenu(!openMenu); },
        }, '▾'),
        openMenu
          ? React.createElement(DshMenuSurface, { className: 'bsim-pace-menu' },
            ['auto', 'fast', 'medium', 'slow'].map(function (pace) {
              var active = view && view.settings && view.settings.pace === pace;
              return React.createElement('button', {
                key: pace,
                type: 'button',
                className: 'bsim-button' + (active ? ' bsim-pace-item--active' : ''),
                onClick: function () { choosePace(pace); },
              }, tr(props.t, 'settings.pace.' + pace));
            }),
            React.createElement('button', {
              key: 'full',
              type: 'button',
              className: 'bsim-button',
              onClick: function () { setOpenMenu(false); if (typeof props.open === 'function') props.open(); },
            }, tr(props.t, 'settings.title')))
          : null);
    }

// Client module: surfaces/cockpit-hub.js.


var HUB_SECTIONS = ['brief', 'process', 'settings'];

function normalizeHubSection(value) {
  var raw = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return HUB_SECTIONS.indexOf(raw) >= 0 ? raw : 'brief';
}

function readNavigation(props, tabInfo) {
  var tabNav = tabInfo && tabInfo.tab && tabInfo.tab.navigation ? tabInfo.tab.navigation : null;
  var directNav = props && props.navigation ? props.navigation : null;
  var params = (tabNav && tabNav.params) || (directNav && directNav.params) || (props && props.params) || null;
  var rawSection = (params && params.section) || (props ? props.section : null);
  var revision = tabNav && tabNav.revision !== undefined
    ? tabNav.revision
    : (directNav && directNav.revision !== undefined ? directNav.revision : undefined);
  return {
    explicit: Boolean(rawSection),
    section: normalizeHubSection(rawSection),
    revision: revision,
  };
}

/**
 * Unified right-sidebar BizSim workbench consolidating Brief, Process, and
 * Settings behind native DSH SegmentedTabs so Start-page card count stays <= 4.
 */
function CockpitHub(props) {
  var t = props.t || function (key) { return key; };
  var tabInfo = typeof props.useTabInfo === 'function' ? props.useTabInfo() : null;
  var nav = readNavigation(props, tabInfo);
  var state = React.useState(nav.section);
  var section = state[0];
  var setSection = state[1];

  React.useEffect(function () {
    if (nav.explicit || nav.revision !== undefined) {
      setSection(nav.section);
    }
  }, [nav.explicit, nav.section, nav.revision]);

  var items = [
    { value: 'brief', label: tr(t, 'hub.brief'), id: 'bsim-hub-tab-brief', panelId: 'bsim-hub-panel-brief' },
    { value: 'process', label: tr(t, 'process.title'), id: 'bsim-hub-tab-process', panelId: 'bsim-hub-panel-process' },
    { value: 'settings', label: tr(t, 'settings.title'), id: 'bsim-hub-tab-settings', panelId: 'bsim-hub-panel-settings' },
  ];

  var childProps = Object.assign({}, props, { embedded: true });
  var activePanel = section === 'process'
    ? React.createElement(ProcessTab, childProps)
    : section === 'settings'
      ? React.createElement(SettingsTab, childProps)
      : React.createElement(Brief, childProps);

  return React.createElement(CockpitShell, {
    kind: 'cockpit',
    header: React.createElement(SurfaceHeader, {
      t: t,
      title: tr(t, 'tab.title'),
      level: section === 'brief' ? tr(t, 'hub.brief') : section === 'process' ? tr(t, 'process.title') : tr(t, 'settings.title'),
      locale: props.locale,
    }),
    children: React.createElement('div', { className: 'bsim-hub' },
      React.createElement('div', { className: 'bsim-segmented' },
        React.createElement(DshSegmentedTabs, {
          items: items,
          value: section,
          onChange: setSection,
          label: tr(t, 'tab.title'),
        })),
      React.createElement('div', {
        role: 'tabpanel',
        id: 'bsim-hub-panel-' + section,
        'aria-labelledby': 'bsim-hub-tab-' + section,
      }, activePanel)),
  });
}

// Client module: surfaces/ambient.js.


var latestTurnBySession = {};
var turnListenersBySession = {};

function resetAmbientState() {
  latestTurnBySession = {};
  turnListenersBySession = {};
}

function subscribeTurnUpdate(sid, fn) {
  if (!sid || typeof fn !== 'function') return function () {};
  if (!turnListenersBySession[sid]) turnListenersBySession[sid] = [];
  turnListenersBySession[sid].push(fn);
  return function () {
    if (!turnListenersBySession[sid]) return;
    turnListenersBySession[sid] = turnListenersBySession[sid].filter(function (item) { return item !== fn; });
  };
}

function stepLabel(t, stepId) {
  var key = 'step.' + stepId;
  var mapped = t ? t(key) : null;
  if (mapped && mapped !== key) return mapped;
  return tr(t, 'phase.' + stepId, stepId);
}

onStoreReset(resetAmbientState);

function isBizSimView(view, props) {
  if (!props || (!props.sessionId && !props.cwd)) return false;
  if (view.failure && (view.failure.code === 'no-run' || view.failure.code === 'no-case' || view.failure.code === 'run-set-as-workspace')) {
    return false;
  }
  var p = view.data;
  return Boolean(p && p.run && !p.error);
}

function useSessionCwd(props) {
  return props.useSessions
    ? props.useSessions(function (state) {
      var session = state && state.byId ? state.byId[props.sessionId] : undefined;
      return session ? session.cwd : undefined;
    })
    : undefined;
}

function shouldAutoOpen(p, view) {
  if (!p || (view && view.failure)) return false;
  var state = p.readiness && p.readiness.state;
  if (state === 'ready' || state === 'ready_with_gaps') return true;
  return Boolean(p.ask && p.ask.hitl && p.ask.hitl.type);
}

function useOneShotAutoOpen(sessionId, view, sidebarRight) {
  var tickState = React.useState(0);
  var tick = tickState[0];
  var setTick = tickState[1];
  React.useEffect(function () {
    var mounted = sidebarRight && sidebarRight.mounted;
    if (!mounted || typeof mounted.subscribe !== 'function') return undefined;
    return mounted.subscribe(function () {
      setTick(function (v) { return v + 1; });
    });
  }, [sidebarRight]);

  React.useEffect(function () {
    if (!sessionId || hasAutoOpenedSession(sessionId)) return undefined;
    var mounted = sidebarRight && sidebarRight.mounted;
    if (!mounted || typeof mounted.getSnapshot !== 'function') return undefined;
    if (mounted.getSnapshot() !== sessionId) return undefined;
    if (!shouldAutoOpen(view.data, view)) return undefined;
    if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return undefined;
    if (typeof setTimeout !== 'function') return undefined;
    var delays = [20, 60, 150, 350, 700];
    var idx = 0;
    var timer = null;
    var cancelled = false;
    var retry = function () {
      if (cancelled || hasAutoOpenedSession(sessionId) || mounted.getSnapshot() !== sessionId) return;
      if (tryAutoOpenCockpitTab(sidebarRight, sessionId)) return;
      if (idx < delays.length) {
        timer = setTimeout(retry, delays[idx]);
        idx += 1;
      }
    };
    timer = setTimeout(retry, delays[idx]);
    idx += 1;
    return function () {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
    };
  }, [sessionId, view.data, view.failure, sidebarRight, tick]);
}

function callSummaryTag(t, p) {
  var call = p && p.brief && p.brief.call ? p.brief.call : null;
  if (call && call.recommendation) {
    return {
      label: tr(t, 'recommendation.' + call.recommendation, call.recommendation),
      tone: toneForRecommendation(call.recommendation),
    };
  }
  var state = p && p.readiness && p.readiness.state ? p.readiness.state : 'not_ready';
  return {
    label: tr(t, 'readiness.' + state, state),
    tone: toneForReadiness(state),
  };
}

function activeDotState(p) {
  if (p && p.ask && p.ask.hitl && p.ask.hitl.type === 'blocked') return 'blocked';
  if (p && p.ask && p.ask.hitl && p.ask.hitl.type) return 'rework';
  var state = p && p.readiness && p.readiness.state;
  return state === 'ready' || state === 'ready_with_gaps' ? 'done' : 'active';
}

function SessionHeaderChip(props) {
  var t = props.t || function (key) { return key; };
  var cwd = useSessionCwd(props);
  var view = useProjection(cwdKey(props, cwd));
  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
  var openState = React.useState(false);
  var menuOpen = openState[0];
  var setMenuOpen = openState[1];
  var containerRef = React.useRef(null);
  var triggerRef = React.useRef(null);
  usePopoverDismiss(menuOpen, function () { setMenuOpen(false); }, containerRef, triggerRef);
  if (!isBizSimView(view, props)) return null;
  var p = view.data;
  var summary = callSummaryTag(t, p);
  var openSection = function (section) {
    setMenuOpen(false);
    if (props.sidebarRight && typeof props.sidebarRight.openTab === 'function') {
      props.sidebarRight.openTab(KIND, { params: { section: section } });
    }
  };
  return React.createElement('div', { className: 'bsim-header-chip', ref: containerRef },
    React.createElement(DshButton, {
      variant: 'ghost',
      size: 'sm',
      className: 'bsim-button bsim-header-trigger',
      buttonRef: triggerRef,
      'aria-expanded': menuOpen,
      onClick: function () { setMenuOpen(!menuOpen); },
    },
    React.createElement(DshStateDot, { state: activeDotState(p), size: 7 }),
    React.createElement('span', null, tr(t, 'tab.title')),
    React.createElement(DshTag, { tone: summary.tone }, summary.label)),
    menuOpen
      ? React.createElement(DshMenuSurface, { className: 'bsim-header-popover' },
        React.createElement('div', { className: 'bsim-popover-meta' }, text(p.run.id, '')),
        React.createElement(DshButton, { variant: 'ghost', size: 'sm', className: 'bsim-button', onClick: function () { openSection('brief'); } }, tr(t, 'ambient.openBrief')),
        React.createElement(DshButton, { variant: 'ghost', size: 'sm', className: 'bsim-button', onClick: function () { openSection('process'); } }, tr(t, 'ambient.openProcess')),
        React.createElement(DshButton, { variant: 'ghost', size: 'sm', className: 'bsim-button', onClick: function () { openSection('settings'); } }, tr(t, 'ambient.openSettings')),
        p.final && p.final.exists && typeof props.openDocument === 'function'
          ? React.createElement(DshButton, {
            variant: 'ghost', size: 'sm', className: 'bsim-button',
            onClick: function () {
              setMenuOpen(false);
              props.openDocument(props.sessionId, p.run.path, 'deliverables/FINAL.md');
            },
          }, tr(t, 'doc.previewFinal'))
          : null,
        typeof props.openCases === 'function'
          ? React.createElement(DshButton, { variant: 'ghost', size: 'sm', className: 'bsim-button', onClick: function () { setMenuOpen(false); props.openCases(); } }, tr(t, 'ambient.openCases'))
          : null)
      : null);
}

function CaseProgressDock(props) {
  var t = props.t || function (key) { return key; };
  var cwd = useSessionCwd(props);
  var view = useProjection(cwdKey(props, cwd));
  useOneShotAutoOpen(props.sessionId, view, props.sidebarRight);
  var decisionActive = useDecisionViewActive();
  var collapsedState = React.useState(false);
  var collapsed = collapsedState[0];
  var setCollapsed = collapsedState[1];
  if (decisionActive || !isBizSimView(view, props)) return null;
  var p = view.data;
  var rawSteps = p.process && Array.isArray(p.process.steps) ? p.process.steps : [];
  var steps = rawSteps.filter(function (step) { return step && step.state !== 'n/a'; });
  var summary = callSummaryTag(t, p);
  var hitl = p.ask && p.ask.hitl && p.ask.hitl.type ? tr(t, 'hitl.' + p.ask.hitl.type, p.ask.hitl.type) : null;
  return React.createElement('div', { className: 'bsim-dock' },
    React.createElement('div', { className: 'bsim-dock-head' },
      React.createElement('span', { className: 'bsim-dock-title' },
        React.createElement(BizSimMark, { size: 14 }),
        React.createElement('strong', null, text(p.run.id, tr(t, 'tab.title'))),
        React.createElement(DshTag, { tone: summary.tone }, summary.label),
        hitl ? React.createElement(DshTag, { tone: 'warn' }, hitl) : null),
      React.createElement('div', { className: 'bsim-dock-actions' },
        props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
          ? React.createElement(DshButton, {
            variant: 'ghost', size: 'sm', className: 'bsim-button',
            onClick: function () { props.sidebarRight.openTab(KIND, { params: { section: 'brief' } }); },
          }, tr(t, 'ambient.openBrief'))
          : null,
        React.createElement(DshButton, {
          variant: 'ghost', size: 'sm', className: 'bsim-button',
          onClick: function () { setCollapsed(!collapsed); },
        }, tr(t, collapsed ? 'ambient.expand' : 'ambient.collapse')))),
    !collapsed && steps.length
      ? React.createElement('div', { className: 'bsim-dock-steps' }, steps.map(function (step) {
        var dotState = step.state === 'ran' ? 'done' : (step.state === 'blocked' || step.state === 'unreadable') ? 'blocked' : 'pending';
        var label = stepLabel(t, step.id);
        return React.createElement('span', { key: step.id, className: 'bsim-dock-step', title: label },
          React.createElement(DshStateDot, { state: dotState, size: 6 }),
          React.createElement('span', null, label));
      }))
      : null);
}

function SessionRowMark(props) {
  var t = props.t || function (key) { return key; };
  var cached = usePassiveProjection(props.sessionId);
  if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
  return React.createElement('span', {
    className: 'bsim-row-mark',
    title: text(cached.data.run.id, tr(t, 'tab.title')),
    'aria-label': tr(t, 'tab.title'),
  }, React.createElement(BizSimMark, { size: 13 }));
}

function SessionRowHover(props) {
  var t = props.t || function (key) { return key; };
  var cached = usePassiveProjection(props.sessionId);
  if (!cached || cached.noCase || !cached.data || !cached.data.run) return null;
  var summary = callSummaryTag(t, cached.data);
  return React.createElement('div', { className: 'bsim-row-hover' },
    React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'tab.title') + ': ' + text(cached.data.run.id, '')),
    React.createElement(DshTag, { tone: summary.tone }, summary.label));
}

function DeliverableTurnCard(props) {
  var t = props.t || function (key) { return key; };
  var cwd = useSessionCwd(props);
  var view = useProjection(cwdKey(props, cwd));
  var sid = props.sessionId || '';
  var seq = typeof props.seq === 'number' ? props.seq : (typeof props.turn === 'number' ? props.turn : 0);
  var tickState = React.useState(0);
  var setTick = tickState[1];
  React.useEffect(function () {
    if (sid && seq > (latestTurnBySession[sid] || 0)) {
      latestTurnBySession[sid] = seq;
      var listeners = (turnListenersBySession[sid] || []).slice();
      listeners.forEach(function (fn) { fn(); });
    }
    return subscribeTurnUpdate(sid, function () { setTick(function (v) { return v + 1; }); });
  }, [sid, seq]);
  if (!isBizSimView(view, props)) return null;
  if (sid && seq < (latestTurnBySession[sid] || 0)) return null;
  var p = view.data;
  var ready = p.readiness && (p.readiness.state === 'ready' || p.readiness.state === 'ready_with_gaps');
  if (!ready && !(p.final && p.final.exists)) return null;
  var summary = callSummaryTag(t, p);
  return React.createElement('div', { className: 'bsim-turn-card' },
    React.createElement('div', { className: 'bsim-turn-meta' },
      React.createElement(BizSimMark, { size: 14 }),
      React.createElement('strong', null, tr(t, 'ambient.deliverable') + ' · ' + text(p.run.id, '')),
      React.createElement(DshTag, { tone: summary.tone }, summary.label)),
    React.createElement('div', { className: 'bsim-dock-actions' },
      props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
        ? React.createElement(DshButton, {
          variant: 'ghost', size: 'sm', className: 'bsim-button',
          onClick: function () { props.sidebarRight.openTab(KIND, { params: { section: 'brief' } }); },
        }, tr(t, 'ambient.openBrief'))
        : null,
      p.final && p.final.exists
        ? React.createElement(DshButton, {
          variant: 'primary', size: 'sm', className: 'bsim-button bsim-button--primary',
          onClick: function () {
            if (typeof props.openDocument === 'function') {
              var ok = props.openDocument(props.sessionId, p.run.path, 'deliverables/FINAL.md');
              if (ok) return;
            }
            if (typeof props.openFile === 'function' && p.run && p.run.path) {
              props.openFile(p.run.path + '/deliverables/FINAL.md');
            }
          },
        }, tr(t, 'doc.previewFinal'))
        : null));
}

// Client module: enhancements.js.


function BizSimCommandIcon(props) {
  var size = props && props.size ? props.size : 14;
  return dshIcon('IconCompassOutlineRegular', { size: size }) || React.createElement(BizSimMark, { size: size });
}

function warnOptional(scope, err) {
  if (typeof console !== 'undefined' && typeof console.warn === 'function') {
    console.warn('bizsim: optional ' + scope + ' unavailable', err);
  }
}

function getService(scope, name) {
  if (!scope) return null;
  return (typeof scope.get === 'function' ? scope.get(name) : null) || scope[name] || null;
}

function sessionCwdOf(ctx, sessionId) {
  var list = ctx && ctx.sessions && ctx.sessions.list && typeof ctx.sessions.list.getSnapshot === 'function'
    ? ctx.sessions.list.getSnapshot()
    : null;
  var rec = list && list.byId && sessionId ? list.byId[sessionId] : null;
  return rec ? rec.cwd : undefined;
}

function registerCommands(ctx, commandUi, t) {
  var regBizSim = commandUi.register({
    name: 'bizsim',
    label: function () { return tr(t, 'tab.title'); },
    description: function () { return tr(t, 'cmd.bizsimDesc'); },
    icon: BizSimCommandIcon,
    available: function (session) {
      return Boolean(session && (session.sessionId || session.cwd));
    },
    ui: {
      kind: 'popupSelect',
      options: function () {
        return Promise.resolve([
          { id: 'brief', label: tr(t, 'hub.brief') },
          { id: 'process', label: tr(t, 'process.title') },
          { id: 'settings', label: tr(t, 'settings.title') },
          { id: 'cases', label: tr(t, 'cases.title') },
        ]);
      },
      onSelect: function (option) {
        if (option && option.id === 'cases') {
          var layout = getService(ctx, 'layout');
          if (layout && typeof layout.openMainPanel === 'function') layout.openMainPanel(CASES_ID);
          return undefined;
        }
        var section = option && option.id ? option.id : 'brief';
        if (ctx.sidebarRight && typeof ctx.sidebarRight.openTab === 'function') {
          ctx.sidebarRight.openTab(KIND, { params: { section: section } });
        }
        return undefined;
      },
    },
  });
  var regPace = commandUi.register({
    name: 'pace',
    label: function () { return tr(t, 'settings.pace'); },
    description: function () { return tr(t, 'cmd.paceDesc'); },
    icon: BizSimCommandIcon,
    available: function (session) {
      return Boolean(session && (session.cwd || sessionCwdOf(ctx, session.sessionId)));
    },
    ui: {
      kind: 'popupSelect',
      options: function () {
        return Promise.resolve(['auto', 'fast', 'medium', 'slow'].map(function (id) {
          return { id: id, label: tr(t, 'settings.pace.' + id) };
        }));
      },
      onSelect: function (option, session) {
        var sid = session && session.sessionId;
        var cwd = sessionCwdOf(ctx, sid);
        if (!cwd) throw new Error(tr(t, 'settings.noWorkspace'));
        var rec = settingsEntry(cwd);
        var base = rec && (rec.persisted || rec.settings)
          ? Object.assign({}, rec.persisted || rec.settings)
          : { pace: 'auto', evidence: 'auto', output: 'auto' };
        var next = Object.assign(base, { pace: option.id });
        updateSettings(cwd, next);
        return Promise.resolve(saveSettingsDraft(cwd, next));
      },
    },
  });
  return function () {
    if (typeof regBizSim === 'function') regBizSim();
    if (typeof regPace === 'function') regPace();
  };
}

function watchWorkspaceFiles(ctx, scope, remote) {
  if (!remote || typeof remote.$stream !== 'function' || !remote.workspaceFiles || typeof remote.workspaceFiles.changes !== 'function') {
    return undefined;
  }
  var streamsByKey = {};
  var attach = function (key) {
    if (!key || !/^session:/.test(key) || streamsByKey[key]) return;
    var sid = key.slice('session:'.length);
    var sessions = getService(scope, 'sessions') || (ctx && ctx.sessions);
    var snap = sessions && sessions.list && typeof sessions.list.getSnapshot === 'function' ? sessions.list.getSnapshot() : null;
    var rec = snap && snap.byId ? snap.byId[sid] : null;
    var dir = rec && rec.cwd;
    if (!dir) return;
    try {
      var stream = remote.$stream({
        name: 'bizsim:' + dir,
        open: function (lifetime) { return remote.workspaceFiles.changes(sid, dir, lifetime); },
        ended: function () { return new Error('bizsim watch ended'); },
      });
      streamsByKey[key] = stream;
      Promise.resolve().then(async function () {
        for await (var item of stream) {
          if (!streamsByKey[key]) break;
          if (item && item.value && item.value.kind === 'ready' && typeof item.accept === 'function') item.accept();
          if (item && item.value && item.value.kind === 'change') refreshProjection(key);
        }
      }).catch(function (err) { warnOptional('workspaceFiles stream', err); });
    } catch (err) {
      warnOptional('workspaceFiles watch', err);
    }
  };
  var detach = function (key) {
    var stream = streamsByKey[key];
    if (!stream) return;
    delete streamsByKey[key];
    if (typeof stream.dispose === 'function') stream.dispose();
  };
  Object.keys(store).forEach(function (key) {
    var current = store[key];
    if (current && (current.started || current.listeners.length > 0)) attach(key);
  });
  var unsubStore = onStoreSubscribe(function (key, active) {
    if (active) attach(key);
    else detach(key);
  });
  return function () {
    unsubStore();
    Object.keys(streamsByKey).forEach(detach);
  };
}

/**
 * Mount optional host capabilities (`commandUi`, `shortcuts`, `remote`) via
 * runtime `ctx.inject` guards so minimal hosts activate cleanly without them.
 */
function mountEnhancements(ctx, t) {
  if (typeof ctx.on === 'function') {
    ctx.effect(function () {
      return ctx.on('connection/reset', function () { refreshAllProjections(); });
    }, 'bizsim: connection reset sync');
  }
  if (typeof ctx.inject !== 'function') return;

  try {
    ctx.inject(['commandUi'], function (scope) {
      var commandUi = getService(scope, 'commandUi');
      if (!commandUi || typeof commandUi.register !== 'function') return;
      scope.effect(function () { return registerCommands(ctx, commandUi, t); }, 'bizsim: commands');
    });
  } catch (err) {
    warnOptional('commandUi', err);
  }

  try {
    ctx.inject(['shortcuts'], function (scope) {
      var shortcuts = getService(scope, 'shortcuts');
      if (!shortcuts || typeof shortcuts.register !== 'function') return;
      scope.effect(function () {
        return shortcuts.register({
          id: 'bizsim.cockpit.open',
          label: function () { return tr(t, 'tab.title'); },
          aliases: ['bizsim', 'cockpit', 'brief'],
          defaults: {
            'desktop:macos': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
            'desktop:windows': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
            'desktop:linux': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
            'web:macos': { code: 'KeyJ', modifiers: ['primary', 'alt', 'shift'] },
            'web:windows': { code: 'KeyJ', modifiers: ['primary', 'alt', 'shift'] },
          },
          regions: ['page', 'editable', 'terminal'],
          modals: [],
          resolve: function (input) {
            if (ctx.sidebarRight && typeof ctx.sidebarRight.commandTarget === 'function' && typeof ctx.sidebarRight.openTabFromTarget === 'function') {
              var target = ctx.sidebarRight.commandTarget(input && input.target);
              if (!target) return { status: 'blocked', reason: tr(t, 'brief.noWorkspace') };
              return { status: 'handled', run: function () { ctx.sidebarRight.openTabFromTarget(KIND, target); } };
            }
            if (ctx.sidebarRight && ctx.sidebarRight.mounted && typeof ctx.sidebarRight.mounted.getSnapshot === 'function' && !ctx.sidebarRight.mounted.getSnapshot()) {
              return { status: 'blocked', reason: tr(t, 'brief.noWorkspace') };
            }
            return {
              status: 'handled',
              run: function () {
                if (ctx.sidebarRight && typeof ctx.sidebarRight.openTab === 'function') {
                  ctx.sidebarRight.openTab(KIND, { params: { section: 'brief' } });
                }
              },
            };
          },
        });
      }, 'bizsim: shortcut');
    });
  } catch (err) {
    warnOptional('shortcuts', err);
  }

  try {
    ctx.inject(['remote'], function (scope) {
      var remote = getService(scope, 'remote');
      if (typeof ctx.on !== 'function' && typeof scope.on === 'function') {
        scope.effect(function () {
          return scope.on('connection/reset', function () { refreshAllProjections(); });
        }, 'bizsim: remote connection reset');
      }
      if (remote) {
        scope.effect(function () { return watchWorkspaceFiles(ctx, scope, remote); }, 'bizsim: remote workspaceFiles');
      }
    });
  } catch (err) {
    warnOptional('remote', err);
  }
}

// Client module: registration.js.


    // --- Slot registration: four sidebar tabs (Cockpit, Cases, Process, one Decision view), brand ---
    function apply(ctx) {
      var t = ctx.locale.bind(NS);
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      // Forward the run path and the view mode: dropping them makes every
      // Cases click a bare session with no `/bizsim/session/enter`, which the
      // projection resolves as "multiple runs" (or the wrong run).
      var openSelected = function (workspaceId, runPath, options) {
        return openCase(ctx, workspaceId, runPath, options);
      };
      var openDocument = function (sessionId, runPath, relPath) {
        return openCaseDocument(ctx.sidebarRight, sessionId, runPath, relPath);
      };
      var openResource = function (address, options) {
        if (ctx.sidebarRight && typeof ctx.sidebarRight.openResource === 'function') {
          ctx.sidebarRight.openResource(address, options || { preferNewPane: true });
          return true;
        }
        return false;
      };
      var openCasesHub = function () {
        var layout = typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout;
        if (layout && typeof layout.openMainPanel === 'function') layout.openMainPanel(CASES_ID);
      };
      var localeId = function () {
        try {
          var snapshot = ctx.locale && typeof ctx.locale.getLocale === 'function' ? ctx.locale.getLocale() : null;
          // DSH's LocaleSnapshot is `{ active, locales, revision }`; `id` is
          // only the older fake shape this client's tests used.
          if (snapshot && snapshot.active) return snapshot.active;
          return snapshot && snapshot.id ? snapshot.id : 'zh';
        } catch (error) {
          return 'zh';
        }
      };
      var localeSubscribe = function (listener) {
        try {
          return ctx.locale && typeof ctx.locale.subscribe === 'function'
            ? ctx.locale.subscribe(listener)
            : function () {};
        } catch (error) {
          return function () {};
        }
      };
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: ZH, en: EN });
      }, 'bizsim: locale');
      ctx.effect(function () {
        var disposeStyles = injectSurfaceStyles();
        var disposeGuard = installViewerReuseGuard(ctx);
        return function () {
          if (typeof disposeGuard === 'function') disposeGuard();
          if (typeof disposeStyles === 'function') disposeStyles();
        };
      }, 'bizsim: surface styles');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.brand.mark', function () {
          return ctx.slots.register({ name: 'sidebar.brand.mark', priority: -1 }, BizSimMark);
        });
      }, 'bizsim: brand mark');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.brand.name', function () {
          return ctx.slots.register({ name: 'sidebar.brand.name', priority: -1 }, BizSimName);
        });
      }, 'bizsim: brand name');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.hero.brand.mark', function () {
          return ctx.slots.register({ name: 'conversation.hero.brand.mark', priority: -1 }, BizSimMark);
        });
      }, 'bizsim: hero brand mark');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: ID,
          kind: KIND,
          title: function () { return t('tab.title'); },
          guide: [{
            id: ID,
            order: 40,
            icon: BizSimMark,
            title: function () { return t('tab.guide'); },
            description: function () { return t('brief.title'); },
          }],
        });
      }, 'bizsim-cockpit: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, function (props) {
            return React.createElement(CockpitHub, Object.assign({}, props, {
              t: t,
              locale: localeId,
              localeSubscribe: localeSubscribe,
              openDocument: openDocument,
              openResource: openResource,
            }));
          });
        });
      }, 'bizsim-cockpit: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: ID }, function () {
            return chipNode(t('tab.title'));
          });
        });
      }, 'bizsim-cockpit: tab title');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: CASES_ID,
            order: 20,
            label: function () { return t('cases.title'); },
          }, CasesNavIcon);
        });
      }, 'bizsim-cases: sidebar panellist');
      ctx.effect(function () {
        var onNewSimulation = function () {
          var uiWorkspace = (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined) || ctx.uiWorkspace;
          if (uiWorkspace && typeof uiWorkspace.startSession === 'function') {
            uiWorkspace.startSession(undefined, { agentPreset: 'lead' });
            return Promise.resolve({ started: true });
          }
          var list = workspaces && workspaces.list && typeof workspaces.list.getSnapshot === 'function'
            ? workspaces.list.getSnapshot()
            : null;
          var items = list && Array.isArray(list.items) ? list.items : [];
          var firstWorkspace = items[0] || null;
          var wsId = firstWorkspace && (firstWorkspace.workspaceId || firstWorkspace.id);
          if (wsId && ctx.sessions && typeof ctx.sessions.create === 'function') {
            return Promise.resolve(ctx.sessions.create({ workspaceId: wsId, agentPreset: 'lead' })).then(function (sessionId) {
              if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(sessionId);
              return sessionId;
            });
          }
          if (uiWorkspace && typeof uiWorkspace.pickDirectory === 'function') {
            return chooseProject(ctx);
          }
          return Promise.reject(new Error(t('cases.noService')));
        };
        return ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: CASES_ID }, function (props) {
            return React.createElement(Cases, Object.assign({}, props, {
              t: t,
              locale: localeId,
              workspaces: workspaces,
              openCase: openSelected,
              openDocument: openDocument,
              onNewSimulation: onNewSimulation,
              onCreate: function (input) { return createNewCase(ctx, input); },
              pickProject: function () { return chooseProject(ctx); },
            }));
          });
        });
      }, 'bizsim-cases: main panel');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.input.left', function () {
          return ctx.slots.register({
            name: 'conversation.input.left',
            id: 'bizsim-settings-entry',
            order: 20,
            label: function () { return t('settings.entry'); },
            locale: NS,
          }, function (props) {
            return React.createElement(SettingsEntry, Object.assign({}, props, {
              t: t,
              label: t('settings.entry'),
              title: t('settings.title'),
              locale: localeId,
              localeSubscribe: localeSubscribe,
              open: function () { ctx.sidebarRight.openTab(KIND, { params: { section: 'settings' } }); },
            }));
          });
        });
      }, 'bizsim-settings: composer entry');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.view', function () {
          return ctx.slots.register({
            name: 'conversation.view',
            id: VIEW_ID,
            order: 20,
            locale: NS,
            label: function () { return t('view.decision'); },
            inject: function (sessionId) {
              var list = ctx.sessions && ctx.sessions.list && ctx.sessions.list.getSnapshot
                ? ctx.sessions.list.getSnapshot()
                : null;
              var summary = list && list.byId ? list.byId[sessionId] : null;
              return { cwd: summary ? summary.cwd : undefined, sessionId: sessionId, t: t, locale: localeId, openDocument: openDocument };
            },
          }, DecisionView);
        });
      }, 'bizsim: decision view');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.session.header.utilities', function () {
          return ctx.slots.register({
            name: 'conversation.session.header.utilities',
            id: 'bizsim-status',
            order: -4,
            locale: NS,
          }, function (props) {
            return React.createElement(SessionHeaderChip, Object.assign({}, props, {
              t: t,
              sidebarRight: ctx.sidebarRight,
              openDocument: openDocument,
              openCases: openCasesHub,
            }));
          });
        });
      }, 'bizsim: header utilities');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.input.dock', function () {
          return ctx.slots.register({
            name: 'conversation.input.dock',
            id: 'bizsim-progress',
            order: 20,
            locale: NS,
          }, function (props) {
            return React.createElement(CaseProgressDock, Object.assign({}, props, {
              t: t,
              sidebarRight: ctx.sidebarRight,
            }));
          });
        });
      }, 'bizsim: input dock');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.session.row.leading', function () {
          return ctx.slots.register({
            name: 'sidebar.session.row.leading',
            id: 'bizsim-mark',
            order: 12,
            locale: NS,
          }, function (props) {
            return React.createElement(SessionRowMark, Object.assign({}, props, { t: t }));
          });
        });
      }, 'bizsim: session row mark');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.session.row.hover', function () {
          return ctx.slots.register({
            name: 'sidebar.session.row.hover',
            id: 'bizsim-hover',
            order: 12,
            locale: NS,
          }, function (props) {
            return React.createElement(SessionRowHover, Object.assign({}, props, { t: t }));
          });
        });
      }, 'bizsim: session row hover');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.chat.turnTail', function () {
          return ctx.slots.register({
            name: 'conversation.chat.turnTail',
            id: 'bizsim-deliverable',
            order: 25,
            locale: NS,
          }, function (props) {
            return React.createElement(DeliverableTurnCard, Object.assign({}, props, {
              t: t,
              sidebarRight: ctx.sidebarRight,
              openDocument: openDocument,
            }));
          });
        });
      }, 'bizsim: turn tail');
      mountEnhancements(ctx, t);
    }

    const inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces'];

// The client entry: one real ES module. Tests import this and call
// `createClient(react)`; the browser bundle calls it with the loader's React.

function createClient(react, primitives) {
  setReact(react);
  setDshPrimitives(primitives || null);
  resetStore();
  resetSettings();
  return {
    apply,
    inject,
    openCase,
    CockpitShell,
    SHELL,
    SURFACE_CSS,
    askOptions,
    projectionState,
    settingsLocalePatch,
    settingsForSave,
    settingsEntryLabel,
    relativeTime,
    groupCases,
    briefDocument,
    briefNotReady,
    decisionDocument,
    processDocument,
    hasDshPrimitives,
    sessionFileAddress,
  };
}
    var _react = require('react');
    var _dshPrimitives = null;
    try { _dshPrimitives = require('@deepseek-ai/dsh-client-ui-primitives'); } catch (_e) { _dshPrimitives = null; }
    return createClient(_react, _dshPrimitives);
  },
});
