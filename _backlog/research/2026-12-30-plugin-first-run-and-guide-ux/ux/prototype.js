/* BizSim GuidePage interaction prototype — no network, no persistence. */
(function () {
  'use strict'

  // ---------- specimen data (illustrative; values come from bundled specimens, lever sensitivity is mock) ----------
  var SPECIMENS = {
    chain: {
      label: '连锁扩张',
      kicker: '新消费连锁',
      title: '新消费连锁跨城扩张',
      question: '账上有 450 万、已有 3 家成熟门店：4 个月铺满 10 家，还是先开 3 家试点？',
      lever: {
        label: '成熟单店月营收',
        min: 14, max: 26, step: 0.5, value: 20, unit: '万',
        hint: 'BP 假设 20 万'
      },
      sensitivity: 18, // 示意：每 +1 万月营收，最低现金水位 +18 万
      coach: '把下面的「成熟单店月营收」从 20 万拖到 18 万，看最低现金水位怎么变。',
      scenarios: [
        {
          name: '4 个月铺满 10 家',
          minCash: -20.46,
          metric2: { label: '第 24 月末现金', value: '632.72 万' },
          metric3: { label: '回本月数', value: '19 个月' }
        },
        {
          name: '先开 3 家试点',
          minCash: 91.36,
          metric2: { label: '第 24 月末现金', value: '506.72 万' },
          metric3: { label: '回本月数', value: '23 个月' }
        }
      ],
      redteam: [
        '跨城选址的人流还没实测过（缺失 B-10）。',
        '异地冷链的正式报价单还没拿到（缺失 B-11）。'
      ]
    },
    saas: {
      label: 'AI SaaS',
      kicker: 'AI / B2B SaaS 0→1',
      title: 'AI / B2B SaaS 0→1 立项',
      question: '账上 600 万、前 6 个月纯研发零收入：上线后走自助增长，还是先签大客户？',
      lever: {
        label: '月新增付费客户',
        min: 4, max: 24, step: 1, value: 16, unit: '家',
        hint: 'BP 假设 16 家'
      },
      sensitivity: 22, // 示意：每 +1 家月新增客户，最低现金水位 +22 万
      coach: '把「月新增付费客户」从 16 家拖到 22 家，看最低现金水位怎么变。',
      scenarios: [
        {
          name: '自助增长 PLG',
          minCash: -111.67,
          metric2: { label: '第 24 月末 MRR', value: '69.44 万' },
          metric3: { label: '现金转正', value: '未转正' }
        },
        {
          name: '高客单大客户',
          minCash: 224.31,
          metric2: { label: '第 24 月末 MRR', value: '84.14 万' },
          metric3: { label: '现金转正', value: '第 18 个月' }
        }
      ],
      redteam: [
        '真实付费转化率还没试点数据（缺失 B-11）。',
        '大客户的年度签约周期还没实测（缺失 B-12）。'
      ]
    },
    hardtech: {
      label: '硬科技产线',
      kicker: '硬科技制造转型',
      title: '硬科技智能产线投资',
      question: '可用资本金 800 万：先投 550 万自建智能产线，还是先找成熟线外包试产？',
      lever: {
        label: '重投建线金额',
        min: 400, max: 650, step: 10, value: 550, unit: '万',
        hint: 'BP 计划 550 万'
      },
      sensitivity: -1, // 示意：每多投 1 万建线，最低现金水位 −1 万
      coach: '把「重投建线金额」从 550 万拖到 450 万，看最低现金水位怎么变。',
      scenarios: [
        {
          name: '重投 550 万自建',
          minCash: -109.40,
          metric2: { label: '第 18 月末现金', value: '418.24 万' },
          metric3: { label: '总良品产出', value: '7.99 万件' }
        },
        {
          name: '先外包试产',
          minCash: 466.00,
          metric2: { label: '第 18 月末现金', value: '1,030.67 万' },
          metric3: { label: '总良品产出', value: '8.56 万件' }
        }
      ],
      redteam: [
        '头部客户的验收付款条款还没拿到书面版（缺失 B-11）。',
        '外包厂的产能锁定还没有正式报价（缺失 B-12）。'
      ]
    }
  }
  var SPECIMEN_ORDER = ['chain', 'saas', 'hardtech']
  var VIEWS = ['guide', 'example', 'conversation']
  var VIEW_HEADINGS = { guide: 'guideHeading', example: 'exampleHeading', conversation: 'conversationHeading' }

  var state = {
    view: 'guide',
    specimen: 'chain',
    scenario: { chain: 0, saas: 0, hardtech: 0 },
    lever: { chain: SPECIMENS.chain.lever.value, saas: SPECIMENS.saas.lever.value, hardtech: SPECIMENS.hardtech.lever.value },
    coachDismissed: false
  }

  function $(id) { return document.getElementById(id) }
  function all(selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)) }
  function closestButton(target) {
    if (!(target instanceof Element)) return null
    var el = target.closest('button')
    return el && !el.disabled ? el : null
  }

  // ---------- formatting ----------
  function money(value) {
    var n = Math.round(value * 100) / 100
    var sign = n < 0 ? '−' : ''
    return sign + Math.abs(n).toFixed(2) + ' 万'
  }
  function leverValueText(spec, value) {
    var text = String(value)
    if (Math.round(value) === value) text = String(Math.round(value))
    return text + ' ' + spec.lever.unit
  }

  // ---------- DOM refs ----------
  var mainPanel = $('mainPanel')
  var viewEls = { guide: $('view-guide'), example: $('view-example'), conversation: $('view-conversation') }
  var notesDrawer = $('notesDrawer')
  var toggleNotes = $('toggleNotes')
  var toast = $('toast')
  var coach = $('coach')

  // ---------- view switching ----------
  function showView(view, options) {
    if (VIEWS.indexOf(view) < 0) return
    var changed = state.view !== view || Boolean(options && options.force)
    state.view = view
    VIEWS.forEach(function (name) { viewEls[name].hidden = name !== view })
    all('[data-lab-view]').forEach(function (button) {
      var current = button.getAttribute('data-lab-view') === view
      button.classList.toggle('is-current', current)
      button.setAttribute('aria-current', current ? 'step' : 'false')
    })
    all('.side-guide').forEach(function (button) {
      button.classList.toggle('is-active', view === 'guide')
    })
    if (changed || (options && options.resetScroll)) {
      mainPanel.scrollTop = 0
      var heading = $(VIEW_HEADINGS[view])
      if (heading) {
        window.requestAnimationFrame(function () { heading.focus({ preventScroll: true }) })
      }
    }
  }

  function renderSpecimenSwitch() {
    all('[data-specimen-switch]').forEach(function (button) {
      button.setAttribute('aria-pressed', button.getAttribute('data-specimen-switch') === state.specimen ? 'true' : 'false')
    })
  }

  function renderExample() {
    var spec = SPECIMENS[state.specimen]
    $('exCategory').textContent = '只读示例 · ' + spec.kicker
    $('exampleHeading').textContent = spec.title
    $('exQuestion').textContent = spec.question

    renderSpecimenSwitch()
    coach.hidden = state.coachDismissed
    $('coachText').textContent = '：' + spec.coach

    var scenariosEl = $('scenarioButtons')
    scenariosEl.textContent = ''
    spec.scenarios.forEach(function (scenario, index) {
      var button = document.createElement('button')
      button.type = 'button'
      button.setAttribute('data-scenario-index', String(index))
      button.setAttribute('aria-pressed', index === state.scenario[state.specimen] ? 'true' : 'false')
      button.textContent = scenario.name
      scenariosEl.appendChild(button)
    })

    var list = $('redteamList')
    list.textContent = ''
    spec.redteam.forEach(function (line) {
      var item = document.createElement('li')
      item.textContent = line
      list.appendChild(item)
    })

    var lever = $('lever')
    lever.min = String(spec.lever.min)
    lever.max = String(spec.lever.max)
    lever.step = String(spec.lever.step)
    lever.value = String(state.lever[state.specimen])
    lever.setAttribute('aria-label', spec.lever.label)

    $('leverLabel').textContent = spec.lever.label
    $('leverMin').textContent = leverValueText(spec, spec.lever.min)
    $('leverMax').textContent = leverValueText(spec, spec.lever.max)
    $('leverHint').textContent = spec.lever.hint

    renderNumbers()
  }

  function renderScenarioButtons() {
    all('#scenarioButtons [data-scenario-index]').forEach(function (button) {
      var index = Number(button.getAttribute('data-scenario-index'))
      button.setAttribute('aria-pressed', index === state.scenario[state.specimen] ? 'true' : 'false')
    })
  }

  function renderNumbers() {
    var spec = SPECIMENS[state.specimen]
    var scenario = spec.scenarios[state.scenario[state.specimen]]
    var value = state.lever[state.specimen]
    var minCash = scenario.minCash + (value - spec.lever.value) * spec.sensitivity

    $('leverValue').textContent = leverValueText(spec, value)
    var minEl = $('metricMin')
    var minNote = $('metricMinNote')
    var minCard = $('metricMinCard')
    minEl.textContent = money(minCash)
    minNote.textContent = minCash < 0 ? '最低点低于 0：现金会断流' : '最低点高于 0：还有缓冲'
    minCard.setAttribute('data-tone', minCash < 0 ? 'negative' : 'positive')

    $('metric2Label').textContent = scenario.metric2.label
    $('metric2').textContent = scenario.metric2.value
    $('metric3Label').textContent = scenario.metric3.label
    $('metric3').textContent = scenario.metric3.value
  }

  function openExample(id) {
    if (!SPECIMENS[id]) return
    state.specimen = id
    state.view = 'example'
    renderExample()
    showView('example')
  }

  function goGuide() { showView('guide') }
  function goConversation() {
    showView('conversation')
    showToast('原型：这里演示回到原对话的落点（草稿与附件仍在）。')
  }

  // ---------- toast (prototype feedback only) ----------
  var toastTimer = 0
  function showToast(message) {
    if (!toast) return
    toast.textContent = message
    toast.classList.add('is-on')
    window.clearTimeout(toastTimer)
    toastTimer = window.setTimeout(function () { toast.classList.remove('is-on') }, 2600)
  }

  // ---------- notes drawer ----------
  function setNotes(open) {
    notesDrawer.hidden = !open
    toggleNotes.setAttribute('aria-expanded', open ? 'true' : 'false')
    toggleNotes.textContent = open ? '收起交互说明' : '交互说明 & 敲打点'
    if (open) {
      var close = $('closeNotes')
      if (close) close.focus({ preventScroll: true })
    } else {
      toggleNotes.focus({ preventScroll: true })
    }
  }

  function resetPrototype() {
    state.view = 'guide'
    state.specimen = 'chain'
    state.scenario = { chain: 0, saas: 0, hardtech: 0 }
    state.lever = { chain: SPECIMENS.chain.lever.value, saas: SPECIMENS.saas.lever.value, hardtech: SPECIMENS.hardtech.lever.value }
    state.coachDismissed = false
    toast.classList.remove('is-on')
    renderExample()
    showView('guide', { force: true, resetScroll: true })
  }

  // ---------- wiring ----------
  document.addEventListener('click', function (event) {
    var button = closestButton(event.target)
    if (!button) return

    var openExampleId = button.getAttribute('data-open-example')
    if (openExampleId) { openExample(openExampleId); return }

    var switchId = button.getAttribute('data-specimen-switch')
    if (switchId) {
      if (!SPECIMENS[switchId] || switchId === state.specimen) return
      state.specimen = switchId
      renderExample()
      showView('example', { resetScroll: true })
      return
    }

    var scenarioIndex = button.getAttribute('data-scenario-index')
    if (scenarioIndex !== null) {
      state.scenario[state.specimen] = Number(scenarioIndex)
      renderScenarioButtons()
      renderNumbers()
      return
    }

    var labView = button.getAttribute('data-lab-view')
    if (labView) {
      if (labView === 'example') { renderExample() }
      showView(labView)
      return
    }

    if (button.id === 'resetPrototype') { resetPrototype(); return }
    if (button.id === 'toggleNotes') { setNotes(notesDrawer.hidden); return }
    if (button.id === 'closeNotes') { setNotes(false); return }

    switch (button.getAttribute('data-action')) {
      case 'go-guide':
        goGuide()
        return
      case 'go-conversation':
        goConversation()
        return
      case 'dismiss-coach':
        state.coachDismissed = true
        coach.hidden = true
        return
      case 'mock-cases':
        showToast('原型：案件页保留原样，不是这次改的对象。')
        return
      case 'mock-new':
        goConversation()
        return
      case 'mock-session':
        goConversation()
        return
    }
  })

  var lever = $('lever')
  lever.addEventListener('input', function () {
    state.lever[state.specimen] = Number(lever.value)
    renderNumbers()
  })

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
    if (!notesDrawer.hidden) {
      event.preventDefault()
      setNotes(false)
      return
    }
    if (state.view === 'example') {
      event.preventDefault()
      goGuide()
    } else if (state.view === 'guide') {
      event.preventDefault()
      goConversation()
    }
  })

  renderExample()
  showView('guide')
})()
