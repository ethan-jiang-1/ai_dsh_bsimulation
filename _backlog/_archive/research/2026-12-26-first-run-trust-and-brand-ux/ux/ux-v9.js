(() => {
  const state = {
    draft: '',
    userType: 'first',   // 'first' | 'visited' | 'returning'
    viewport: 'desktop', // 'desktop' | 'narrow'
    theme: 'light',      // 'light' | 'dark'
    locale: 'zh',        // 'zh' | 'en'
    xray: false,
    sidebarCollapsed: false,
    page: 'hero',        // 'hero' | 'guide' | 'cases' | 'specimen'
    prevPage: 'hero',
    anatomyStep: 1,      // 0: basis, 1: calc (default wow!), 2: panel, 3: hitl
    cupsPerDay: 240,
    asp: 26,
    fixedCostWan: 7.5,
  }

  const COPY = {
    zh: {
      newSession: '新对话',
      casesNav: '案件',
      guideFooterNav: '推演原理与示例',
      recentTitle: '最近推演',
      settings: '设置',
      heroHeadline: '商业推演工作台',
      heroBadge: 'BizSim',
      subtitleClean: '把计划书或想法交给我 — 理清依据、算清账、找出风险，由你拍板',
      intakeTitle: '商业推演幕僚接待台',
      singleHint: '一份计划书（Word / PDF / PPT / MD / TXT）：直接拖入下方输入框，或点左下角 + 选文件',
      composerPlaceholder: '把商业计划粘贴到这里，或先拖一份 PDF / Word / PPT 进来…',
      casesLink: '历史案件 (3) ↗',
      paceBtn: '推演节奏：智能',
      howLink: '怎么推演的？',
      cardsV9: [
        { title: '提交计划书 / 资料文件夹', desc: '先拆出关键数字与缺口清单，你确认路线后再开工', action: 'folder', primary: true },
        { title: '只有一个商业想法', desc: '3 个问题帮你理成方案；缺的数字直接标缺，绝不瞎填', action: 'idea' },
        { title: '先看推演成品示例', desc: '咖啡店要不要一次开 10 家？拖动滑块，看看多久能回本', action: 'specimen', specimen: true, tag: '示意数据 · 可交互试算' },
      ],
    },
    en: {
      newSession: 'New session',
      casesNav: 'Cases',
      guideFooterNav: 'How it works & demo',
      recentTitle: 'Recent runs',
      settings: 'Settings',
      heroHeadline: 'Business Simulation',
      heroBadge: 'BizSim',
      subtitleClean: 'Hand over a plan or idea — explicit evidence, code-checked math, adversarial review, your call',
      intakeTitle: 'Executive Intake Desk',
      singleHint: 'Single plan (Word / PDF / PPT / MD / TXT): drop below or click + to attach',
      composerPlaceholder: 'Paste your business plan here, or drop a PDF / Word / PPT file…',
      casesLink: 'Cases (3) ↗',
      paceBtn: 'Pace: Smart',
      howLink: 'How it works',
      cardsV9: [
        { title: 'Import plan / folder', desc: 'Extracts figures & gaps first; starts modeling only after you confirm', action: 'folder', primary: true },
        { title: 'Just a business idea', desc: '3 questions to structure your idea; missing numbers stay flagged', action: 'idea' },
        { title: 'Preview a sample brief', desc: 'Should a café open ten stores at once? Test the payback period.', action: 'specimen', specimen: true, tag: 'Illustrative · Interactive' },
      ],
    },
  }

  const ANATOMY_STEPS = [
    {
      tab: '① 拆账本 · 标缺口',
      quoteHtml: `我们计划在华东二线城市新开 <span class="bp-hl bp-hl--num">10 家</span>社区咖啡直营店，单店投入 <span class="bp-hl bp-hl--num">85 万</span>，预计日均 <span class="bp-hl bp-hl--warn">240 杯</span>、客单价 <span class="bp-hl bp-hl--num">26 元</span>、毛利率 <span class="bp-hl bp-hl--num">64%</span>、月固定成本 <span class="bp-hl bp-hl--num">7.5 万</span>，目标 14 个月回本。`,
      midTitle: '先把 BP 拆成结构化依据账本（BASIS）',
      midBody: `
        <div class="calc-proof">
          B-01 单店投入 = 85 万 &nbsp;&nbsp;&nbsp;[可用 · 原文]<br/>
          B-02 日均杯数 = 240 杯 &nbsp;[假设 · 待验证]<br/>
          B-05 60天复购率 = — &nbsp;&nbsp;&nbsp;&nbsp;[缺失 · 未补齐]<br/>
          B-06 爬坡现金垫 = — &nbsp;&nbsp;&nbsp;&nbsp;[缺失 · 阻塞拍板]
        </div>
        <div class="anatomy-vs"><strong>怎么核对：</strong>拿试营业的订单和收银记录，看看促销结束后每天还能卖多少杯。</div>
      `,
      outTitle: '你先看到的',
      outBody: '开工前先给你看一张「已给数字 vs 缺失项清单」，缺的数让你决定是补充、设条件假设，还是先做试点。',
    },
    {
      tab: '② 算回本 · 看差距',
      quoteHtml: `单店投入 <span class="bp-hl bp-hl--num">85 万</span>，日均 <span class="bp-hl bp-hl--num">240 杯</span> × 客单 <span class="bp-hl bp-hl--num">26 元</span> × 毛利 <span class="bp-hl bp-hl--num">64%</span>，月固定成本 <span class="bp-hl bp-hl--num">7.5 万</span>，计划 <span class="bp-hl bp-hl--bug">14 个月回本</span>。`,
      midTitle: '按每月营业 30 天计算',
      midBody: `
        <div class="calc-proof">
          月营收 = 240 × 26 × 30 = 187,200 元<br/>
          月毛利 = 187,200 × 64% = 119,808 元<br/>
          扣固定成本：119,808 − 75,000 = 44,808 元<br/>
          <strong>静态回本：850,000 ÷ 44,808 ≈ 19 个月</strong>
        </div>
        <div class="anatomy-catch">要在 14 个月内回本，日均至少卖出 272 杯，比计划多 32 杯。</div>
        <div class="anatomy-vs"><strong>怎么算：</strong>（850,000 ÷ 14 + 75,000）÷（26 × 30 × 64%），杯数向上取整。</div>
      `,
      outTitle: '你最终拿到的',
      outBody: '打开示例决策台，把日均杯数从 240 调到 272，再少卖 1 杯，看看回本期会不会超过 14 个月。',
    },
    {
      tab: '③ 看分歧 · 找风险',
      quoteHtml: `核心决策问题：按当前资金与单店模型，是<span class="bp-hl bp-hl--warn">立即铺开 10 家店</span>，还是<span class="bp-hl bp-hl--num">先开 3 家试点</span>验证复购？`,
      midTitle: '多角色独立评审（绝不平均掉反对票）',
      midBody: `
        <div class="calc-proof">
          财务席 CFO：<strong>反对直接 10 店</strong>（缺爬坡垫资）<br/>
          运营席 Ops：<strong>有条件支持 3 店</strong>（控选址失误）<br/>
          市场席 CMO：<strong>支持试点</strong>（验证 60 天复购）<br/>
          按基准假设：<strong>日均至少 151 杯才能覆盖固定成本</strong>
        </div>
        <div class="anatomy-vs"><strong>还要追问：</strong>即使单店能覆盖成本，同时开 10 家店，开业头几个月的周转资金够吗？</div>
      `,
      outTitle: '你最终拿到的',
      outBody: '保留真实分歧的专家评审团结论 + 明确的「什么信号出现就必须停手/改道」红队止损清单。',
    },
    {
      tab: '④ 关键处你拍板 · 全溯源',
      quoteHtml: `全程你只需要在 3 个关键分岔口做决定，其余拆账、算模型、背靠背评审全部后台自动推进并留痕。`,
      midTitle: '老板始终握着方向盘',
      midBody: `
        <div class="calc-proof">
          节点 1 [立项确认]：先确认你要答哪个商业问题<br/>
          节点 2 [依据授权]：缺失的复购率按什么假设走<br/>
          节点 3 [最终定案]：看完反方意见后你拍板采纳
        </div>
        <div class="anatomy-vs"><strong>你来决定：</strong>先补复购记录，还是用试点验证销量？</div>
      `,
      outTitle: '你最终拿到的',
      outBody: '一页纸可执行决策简报（含 90 天行动与止损触发条件）+ 可复盘的完整证据档案。',
    },
  ]

  let toastTimer = null
  function showToast(msg) {
    const el = document.getElementById('proto-toast')
    if (!el) return
    el.textContent = msg
    el.classList.add('is-show')
    clearTimeout(toastTimer)
    toastTimer = setTimeout(() => el.classList.remove('is-show'), 4500)
  }

  function renderBrandHtml() {
    if (state.locale === 'en') {
      return '<span class="bsim-brand-en--primary">BizSim</span>'
    }
    return '<span class="bsim-brand-zh">商业推演</span><span class="bsim-brand-sep-dot">·</span><span class="bsim-brand-en">BizSim</span>'
  }

  function computeCoffeeModel() {
    const capexPerStoreWan = 85
    const grossMargin = 0.64
    const monthlyRevWan = (state.cupsPerDay * state.asp * 30) / 10000
    const monthlyGpWan = monthlyRevWan * grossMargin
    const monthlyNetWan = monthlyGpWan - state.fixedCostWan
    const paybackMonths = monthlyNetWan > 0 ? capexPerStoreWan / monthlyNetWan : Infinity
    const dailyUnit = 30 * state.asp * grossMargin
    const breakevenCups = Math.ceil(state.fixedCostWan * 10000 / dailyUnit)
    const targetCups = Math.ceil((state.fixedCostWan + capexPerStoreWan / 14) * 10000 / dailyUnit)
    return { monthlyGpWan, monthlyNetWan, paybackMonths, breakevenCups, targetCups }
  }

  function renderHero(c) {
    const isReturning = state.userType === 'returning'
    const cards = c.cardsV9

    return `
      <div class="hero-scroll">
        <div class="hero-stack">
          <div class="bsim-hero-brand-stack" data-dsh-slot="conversation.hero.brand.mark">
            <div class="bsim-hero-brand-row">
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.6" opacity="0.9"/>
                <path d="M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z" fill="currentColor"/>
                <circle cx="12" cy="12" r="1.1" fill="currentColor"/>
              </svg>
              <span class="bsim-hero-headline">${c.heroHeadline}</span>
              <span class="bsim-hero-brand-badge">${c.heroBadge}</span>
            </div>
            <div class="bsim-hero-subtitle">${c.subtitleClean}</div>
          </div>

          <div class="hero-meta-row">
            <button type="button" class="ws-chip">
              <span>📁</span><span>BizSim</span><span style="opacity:.5">▾</span>
            </button>
            <div class="bsim-hero-options" data-dsh-slot="conversation.hero.options">
              ${isReturning ? `<button type="button" class="hero-opt-btn" data-action="go-cases">${c.casesLink}</button>` : ''}
              <button type="button" class="hero-opt-btn hero-opt-btn--calm" data-action="go-guide">${c.howLink} ↗</button>
              <button type="button" class="hero-opt-btn">${c.paceBtn}</button>
            </div>
          </div>

          <div class="composer-block">
            <section class="bsim-intake-strip" data-dsh-slot="conversation.input.dock">
              <div class="bsim-v7-head">
                <span class="bsim-v7-title">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="1.6"/>
                    <path d="M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z" fill="currentColor"/>
                  </svg>
                  <span>${c.intakeTitle}</span>
                </span>
              </div>
              <div class="bsim-v7-cards">
                ${cards.map(card => `
                  <button type="button" class="bsim-v7-card ${card.primary ? 'bsim-v7-card--primary' : ''} ${card.specimen ? 'bsim-v7-card--specimen' : ''}" data-action="card-${card.action}">
                    <span class="bsim-v7-card-title">${card.title}</span>
                    <span class="bsim-v7-card-desc">${card.desc}</span>
                    ${card.tag ? `<span class="bsim-v7-card-tag">${card.tag}</span>` : ''}
                  </button>
                `).join('')}
              </div>
              <div class="bsim-intake-formats">${c.singleHint}</div>
            </section>

            <div class="dsh-composer-card" data-dsh-slot="conversation.composer (native)">
              <textarea id="composer-input" class="dsh-composer-textarea" placeholder="${c.composerPlaceholder}"></textarea>
              <div class="dsh-composer-toolbar">
                <button type="button" class="dsh-icon-btn" data-action="card-folder" title="Attach">+</button>
                <button type="button" class="dsh-send-btn" data-action="send-draft" title="Send">↑</button>
              </div>
            </div>
          </div>
        </div>
      </div>
    `
  }

  function renderGuidePage() {
    const step = ANATOMY_STEPS[state.anatomyStep]
    return `
      <div class="page-scroll" data-dsh-slot="main (key: bizsim-guide)">
        <div class="page-inner">
          <div class="guide-hero">
            <div>
              <h1>推演原理与示例：这家咖啡店能在 14 个月内回本吗？</h1>
              <p>先看计划书给了哪些数字，再核对怎么算、哪里有分歧，最后由你决定要不要扩店。</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button type="button" class="dsh-ghost-btn" data-action="go-specimen">打开示例试算台 ↗</button>
              <button type="button" class="dsh-ghost-btn dsh-ghost-btn--primary" data-action="go-hero">开始我的推演 →</button>
            </div>
          </div>

          <!-- KILLER FEATURE: Interactive 3-Column BP Dissection Anatomy -->
          <section class="anatomy-box" aria-label="一份计划书的透明解剖">
            <div class="anatomy-head">
              <span class="anatomy-title">社区咖啡店扩张计划 · 示意数据</span>
              <div class="anatomy-tabs" role="group" aria-label="推演步骤">
                ${ANATOMY_STEPS.map((s, idx) => `
                  <button type="button" class="anatomy-tab ${state.anatomyStep === idx ? 'is-active' : ''}" aria-pressed="${state.anatomyStep === idx}" data-action="anatomy-step" data-idx="${idx}">${s.tab}</button>
                `).join('')}
              </div>
            </div>

            <div class="anatomy-3col">
              <div class="anatomy-col">
                <div class="anatomy-col-label"><span>你交进来的计划书原文</span><span>输入</span></div>
                <div class="bp-quote">${step.quoteHtml}</div>
              </div>

              <div class="anatomy-col anatomy-col--active">
                <div class="anatomy-col-label"><span>${step.midTitle}</span><span style="color:var(--dsw-alias-label-primary-bluish)">后台实干</span></div>
                ${step.midBody}
              </div>

              <div class="anatomy-col">
                <div class="anatomy-col-label"><span>${step.outTitle}</span><span>交付</span></div>
                <div style="font-size:12.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)">${step.outBody}</div>
                <div style="margin-top:auto;padding-top:10px">
                  <button type="button" class="dsh-ghost-btn dsh-ghost-btn--primary" style="width:100%;justify-content:center" data-action="go-specimen">打开示例决策台 ↗</button>
                </div>
              </div>
            </div>
          </section>

          <!-- 4 Hard Mechanisms Summary -->
          <div>
            <div style="font-size:12px;font-weight:600;color:var(--dsw-alias-label-tertiary);margin-bottom:8px">为什么结论敢拿来做决策参考？（4 条硬约束）</div>
            <div class="method-grid">
              <div class="method-card">
                <div class="method-card-head"><span class="method-num">1</span><span>缺数明说缺，不静默补齐</span></div>
                <div class="method-what">计划书里没写的复购率、资金垫一律标红为「缺失」；只有已核实的依据才能进基准模型。</div>
              </div>
              <div class="method-card">
                <div class="method-card-head"><span class="method-num">2</span><span>程序公式重算，不做大模型心算</span></div>
                <div class="method-what">正式推演中，已支持的公式由程序计算和复核。这里展示的是简化的单店回本算法。</div>
              </div>
              <div class="method-card">
                <div class="method-card-head"><span class="method-num">3</span><span>多席专家背靠背 + 红队找翻车线</span></div>
                <div class="method-what">财务、运营、市场独立给判断，反对票原样保留不平均；红队明确列出止损条件。</div>
              </div>
              <div class="method-card">
                <div class="method-card-head"><span class="method-num">4</span><span>关键处你拍板，每句结论可溯源</span></div>
                <div class="method-what">中途只在关键分岔口停下问你；最终简报每条判断都能点回原始依据，并支持拖滑块自己试算。</div>
              </div>
            </div>
          </div>

          <!-- Privacy, Local Ownership & Honest Latency -->
          <div class="trust-boundary-bar">
            <div class="boundary-item">
              <span class="boundary-title">无需上传材料</span>
              <span class="boundary-desc">这里使用示意数据。看示例不提交草稿，也不会创建案件。</span>
            </div>
            <div class="boundary-item">
              <span class="boundary-title">能验算，不等于能卖到</span>
              <span class="boundary-desc">日均销量仍是假设，需要用实际客流和复购记录验证。</span>
            </div>
            <div class="boundary-item">
              <span class="boundary-title">静态回本的局限</span>
              <span class="boundary-desc">未计开业爬坡、税费和融资成本。毛利扣固定费用不等于净现金流。</span>
            </div>
          </div>
        </div>
      </div>
    `
  }

  function renderCasesPage() {
    const isReturning = state.userType === 'returning'
    return `
      <div class="page-scroll" data-dsh-slot="main (key: bizsim-cases)">
        <div class="page-inner">
          <div class="guide-hero">
            <div>
              <h1>案件</h1>
              <p>${isReturning ? '共 3 个历史推演案件（按需你处理 / 进行中 / 已定案分组）。' : '还没有你的商业推演案件。'}</p>
            </div>
            <div style="display:flex;gap:8px">
              <button type="button" class="dsh-ghost-btn" data-action="go-specimen">看成品标本 ↗</button>
              <button type="button" class="dsh-ghost-btn dsh-ghost-btn--primary" data-action="go-hero">开始新推演</button>
            </div>
          </div>
          ${!isReturning ? `
            <div class="dossier-card">
              <div style="font-size:13px;color:var(--dsw-alias-label-secondary)">这里存放你完成和进行中的所有商业推演档案。还不确定它怎么工作？先去左下角「推演原理与示例」查看示例。</div>
            </div>
          ` : `
            <div class="dossier-card">
              <div class="dossier-section-title"><span>华东二线城市新开 10 家精品社区咖啡直营店</span><span class="bsim-tag bsim-tag--warn">有条件进入</span></div>
              <div style="font-size:12px;color:var(--dsw-alias-label-secondary)">阶段：定案交付 · 2 天前</div>
            </div>
            <div class="dossier-card">
              <div class="dossier-section-title"><span>华南预制菜从直销转区域经销现金流压力测试</span><span class="bsim-tag bsim-tag--success">已定案</span></div>
              <div style="font-size:12px;color:var(--dsw-alias-label-secondary)">阶段：已归档 · 5 天前</div>
            </div>
          `}
        </div>
      </div>
    `
  }

  function renderSpecimenPage() {
    return `
      <div class="page-scroll" data-dsh-slot="conversation.view (prototype)">
        <div class="page-inner" style="max-width:780px">
          <div class="specimen-banner">
            <div>
              <div style="font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary-bluish)">★ 示例成品（只读体验）· 示意数据，本地试算</div>
              <div style="font-size:11.5px;color:var(--dsw-alias-label-secondary)">把日均杯数调到 272 杯，再试试 271 杯。滑块只改变试算结果，不改写原计划。</div>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
              <button type="button" class="dsh-ghost-btn" data-action="go-guide">← 看推演原理</button>
              <button type="button" class="dsh-ghost-btn" data-action="run-live-sample">将示例填入草稿</button>
              <button type="button" class="dsh-ghost-btn dsh-ghost-btn--primary" data-action="go-hero">用我的计划书开始</button>
            </div>
          </div>

          <div class="dossier-card dossier-card--warn">
            <div class="dossier-section-title">
              <span>一、综合评估结论（按原计划）</span>
              <span class="code-id">SPECIMEN · 只读样本</span>
            </div>
            <div class="dossier-question">华东二线城市新开 10 家精品社区咖啡直营店：立即铺开 10 店，还是先开 3 家试点验证复购？</div>
            <div class="tag-row">
              <span class="bsim-tag bsim-tag--warn">有条件进入：先开 3 家试点，暂缓直接铺 10 店</span>
              <span class="bsim-tag bsim-tag--neutral">待核实：复购率、爬坡期资金</span>
              <span class="bsim-tag bsim-tag--danger">专家分歧：CFO 反对直接 10 店</span>
            </div>
            <div style="font-size:12.5px;line-height:1.55">
              按原计划，单店日均卖出 240 杯，每杯 26 元，毛利率 64%。按每月营业 30 天、固定成本 7.5 万元算，月毛利扣固定费用后剩 <strong>44,808 元</strong>，静态回本约 <strong>19 个月</strong>。未计开业爬坡和税费，不代表实际现金流。
            </div>
          </div>

          <div class="dossier-card">
            <div class="dossier-section-title">
              <span>二、单店试算 · 拖动滑块，看看什么条件会改变判断</span>
              <button type="button" class="dsh-ghost-btn" data-action="reset-whatif">重置基准</button>
            </div>
            <div class="whatif-grid">
              <div>
                <div class="slider-row">
                  <div class="slider-head"><span>日均出杯量（基准 240 杯）</span><span class="slider-val">${state.cupsPerDay} 杯/日</span></div>
                  <input class="slider-input" type="range" aria-label="日均出杯量" min="120" max="480" step="1" value="${state.cupsPerDay}" data-slider="cupsPerDay" />
                </div>
                <div class="slider-row">
                  <div class="slider-head"><span>每杯售价（基准 26 元）</span><span class="slider-val">${state.asp} 元</span></div>
                  <input class="slider-input" type="range" aria-label="每杯售价" min="18" max="36" step="1" value="${state.asp}" data-slider="asp" />
                </div>
                <div class="slider-row" style="margin-bottom:0">
                  <div class="slider-head"><span>单店月固定成本（基准 7.5 万）</span><span class="slider-val">${state.fixedCostWan.toFixed(1)} 万元</span></div>
                  <input class="slider-input" type="range" aria-label="单店月固定成本" min="5.5" max="10.5" step="0.5" value="${state.fixedCostWan}" data-slider="fixedCostWan" />
                </div>
              </div>
              <div class="kpi-grid" aria-live="polite"></div>
            </div>
          </div>

          <div class="dossier-card">
            <div class="dossier-section-title"><span>三、独立专家评审团（绝不平均掉反对票）</span><span class="code-id">3 席独立评审 + 红队</span></div>
            <div class="panel-grid">
              <div class="panel-seat">
                <div class="tag-row"><strong style="font-size:12.5px">财务席 CFO</strong><span class="bsim-tag bsim-tag--danger">反对直接 10 店</span></div>
                <div style="font-size:11.5px;color:var(--dsw-alias-label-secondary)">按基准算回本需 19 个月，BP 里写的「14 个月回本」与给定成本不自洽，缺爬坡期现金垫。</div>
              </div>
              <div class="panel-seat">
                <div class="tag-row"><strong style="font-size:12.5px">运营席 Ops</strong><span class="bsim-tag bsim-tag--warn">有条件支持 3 店</span></div>
                <div style="font-size:11.5px;color:var(--dsw-alias-label-secondary)">同时找 10 个社区好点位会拉高租金和店长失误率；先开 3 店跑通选址模板。</div>
              </div>
              <div class="panel-seat">
                <div class="tag-row"><strong style="font-size:12.5px">市场席 CMO</strong><span class="bsim-tag bsim-tag--success">支持试点</span></div>
                <div style="font-size:11.5px;color:var(--dsw-alias-label-secondary)">26 元客单需强复购支撑，BP 未给出 60 天复购率证据（<span class="code-id">B-05 缺失</span>）。</div>
              </div>
            </div>
          </div>

          <div class="dossier-card">
            <div class="dossier-section-title"><span>四、推演依据账本（缺数明说缺，不编造）</span><span class="code-id">BASIS.md</span></div>
            <table class="basis-table">
              <thead><tr><th>编号</th><th>依据项</th><th>数值</th><th>状态</th></tr></thead>
              <tbody>
                <tr><td class="code-id">B-01</td><td>单店初始投入</td><td>85 万元</td><td><span class="bsim-tag bsim-tag--success">可用（BP 原文）</span></td></tr>
                <tr><td class="code-id">B-02</td><td>预计日均出杯量</td><td>240 杯/日</td><td><span class="bsim-tag bsim-tag--warn">待验证假设</span></td></tr>
                <tr><td class="code-id">B-05</td><td>60 天老客复购率</td><td>未提供</td><td><span class="bsim-tag bsim-tag--danger">缺失（未静默补全）</span></td></tr>
                <tr><td class="code-id">B-06</td><td>前 3 个月爬坡期现金准备金</td><td>未提供</td><td><span class="bsim-tag bsim-tag--danger">缺失（阻塞 10 店拍板）</span></td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `
  }

  // Keep the original three sliders mounted while the user is dragging.
  function updateTrial() {
    const m = computeCoffeeModel()
    const gap = m.targetCups - state.cupsPerDay
    const payback = Number.isFinite(m.paybackMonths) ? `${m.paybackMonths.toFixed(2)} 个月` : '无法回本'
    const labels = { cupsPerDay: `${state.cupsPerDay} 杯/日`, asp: `${state.asp} 元`, fixedCostWan: `${state.fixedCostWan.toFixed(1)} 万元` }
    document.querySelectorAll('[data-slider]').forEach(input => {
      const key = input.dataset.slider
      input.value = state[key]
      input.setAttribute('aria-valuetext', labels[key])
      input.closest('.slider-row').querySelector('.slider-val').textContent = labels[key]
    })
    const metrics = [
      ['月毛利扣固定成本', `${Number((m.monthlyNetWan * 10000).toFixed(2)).toLocaleString('zh-CN')} 元`, `毛利 ${m.monthlyGpWan.toFixed(2)} 万 − 固费 ${state.fixedCostWan.toFixed(1)} 万`, m.monthlyNetWan > 0 ? 'is-good' : 'is-bad'],
      ['单店静态回本期', payback, '目标 ≤ 14 个月（投入 85 万）', gap > 0 ? 'is-warn' : 'is-good'],
      ['覆盖固定成本', `${m.breakevenCups} 杯/日`, state.cupsPerDay >= m.breakevenCups ? '已覆盖固定成本' : '尚未覆盖固定成本', ''],
      ['14 个月回本所需销量', `${m.targetCups} 杯/日`, gap > 0 ? `每天还差 ${gap} 杯` : '按当前假设可达标', gap > 0 ? 'is-warn' : 'is-good'],
    ]
    document.querySelector('.kpi-grid').innerHTML = metrics.map(([label, value, note, color]) => `
      <div class="kpi-box">
        <span class="kpi-label">${label}</span>
        <span class="kpi-num ${color}">${value}</span>
        <span class="kpi-sub">${note}</span>
      </div>`).join('')
  }

  function render() {
    const c = COPY[state.locale]
    document.body.dataset.dsDarkTheme = state.theme === 'dark' ? 'true' : 'false'
    document.body.classList.toggle('is-xray', state.xray)
    document.getElementById('stage-wrap').classList.toggle('is-narrow', state.viewport === 'narrow')

    // Lab bar sync
    document.querySelectorAll('[data-set-user]').forEach(b => b.classList.toggle('is-active', b.dataset.setUser === state.userType))
    document.querySelectorAll('[data-set-viewport]').forEach(b => b.classList.toggle('is-active', b.dataset.setViewport === state.viewport))
    document.querySelectorAll('[data-set-theme]').forEach(b => b.classList.toggle('is-active', b.dataset.setTheme === state.theme))
    document.querySelectorAll('[data-set-locale]').forEach(b => b.classList.toggle('is-active', b.dataset.setLocale === state.locale))
    document.getElementById('btn-xray').classList.toggle('is-active', state.xray)

    // Sidebar
    const sidebar = document.getElementById('dsh-sidebar')
    sidebar.classList.toggle('is-collapsed', state.sidebarCollapsed)
    document.getElementById('sidebar-brand-name').innerHTML = renderBrandHtml()
    document.getElementById('mobile-brand-name').innerHTML = renderBrandHtml()

    document.getElementById('nav-new-text').textContent = c.newSession
    document.getElementById('nav-cases-text').textContent = c.casesNav
    document.getElementById('nav-guide-footer-text').textContent = c.guideFooterNav
    document.getElementById('nav-recent-title').textContent = c.recentTitle
    document.getElementById('nav-settings-text').textContent = c.settings

    const showUnreadCue = state.userType === 'first'
    const footerGuideBtn = document.getElementById('nav-guide-footer-btn')
    footerGuideBtn.title = c.guideFooterNav
    footerGuideBtn.setAttribute('aria-label', c.guideFooterNav)
    footerGuideBtn.classList.toggle('is-highlight', showUnreadCue && state.page !== 'guide')
    document.getElementById('nav-guide-footer-dot').style.display = showUnreadCue ? 'inline-block' : 'none'

    document.getElementById('nav-new-btn').classList.toggle('is-active', state.page === 'hero' || state.page === 'specimen')
    document.getElementById('nav-cases-btn').classList.toggle('is-active', state.page === 'cases')
    footerGuideBtn.classList.toggle('is-active', state.page === 'guide')

    const sessionsEl = document.getElementById('sidebar-sessions')
    if (state.userType !== 'returning') {
      sessionsEl.innerHTML = `<div style="padding:8px 10px;font-size:11.5px;color:var(--dsw-alias-label-caption)">${state.locale === 'zh' ? '暂无历史推演' : 'No runs yet'}</div>`
    } else {
      sessionsEl.innerHTML = `
        <button type="button" class="dsh-session-row" data-action="go-specimen"><span style="color:var(--dsw-alias-state-business-primary)">●</span><span class="dsh-session-row-label">华东咖啡 10 店 vs 3 店试点</span></button>
        <button type="button" class="dsh-session-row" data-action="go-cases"><span style="color:var(--dsw-alias-state-success-primary)">●</span><span class="dsh-session-row-label">华南预制菜冷链渠道转型</span></button>
        <button type="button" class="dsh-session-row" data-action="go-cases"><span style="color:var(--dsw-alias-state-warn-primary)">●</span><span class="dsh-session-row-label">SaaS 年费提价 20% 测算</span></button>
      `
    }

    const pageTitles = {
      hero: state.locale === 'zh' ? '新对话' : 'New session',
      guide: state.locale === 'zh' ? '推演原理与示例' : 'How BizSim works & demo',
      cases: state.locale === 'zh' ? '案件' : 'Cases',
      specimen: state.locale === 'zh' ? '示例成品 · 决策台（只读）' : 'Specimen · Decision Desk',
    }
    document.getElementById('topbar-page-title').textContent = pageTitles[state.page]
    const topActions = document.getElementById('topbar-actions')
    if (state.page === 'hero') {
      topActions.innerHTML = ''
    } else {
      topActions.innerHTML = `<button type="button" class="dsh-ghost-btn" data-action="go-hero">← ${state.locale === 'zh' ? (state.draft ? '继续写草稿' : '返回对话') : 'Back to chat'}</button>`
    }

    const mainBody = document.getElementById('main-body')
    if (state.page === 'hero') {
      mainBody.innerHTML = renderHero(c)
      document.getElementById('composer-input').value = state.draft
    }
    else if (state.page === 'guide') mainBody.innerHTML = renderGuidePage()
    else if (state.page === 'cases') mainBody.innerHTML = renderCasesPage()
    else {
      mainBody.innerHTML = renderSpecimenPage()
      updateTrial()
    }
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button')
    if (!btn) return

    if (btn.dataset.setUser) { state.userType = btn.dataset.setUser; render(); return }
    if (btn.dataset.setViewport) { state.viewport = btn.dataset.setViewport; render(); return }
    if (btn.dataset.setTheme) { state.theme = btn.dataset.setTheme; render(); return }
    if (btn.dataset.setLocale) { state.locale = btn.dataset.setLocale; render(); return }
    if (btn.id === 'btn-xray') { state.xray = !state.xray; render(); return }
    if (btn.id === 'btn-collapse-sidebar' || btn.id === 'btn-brand-click') {
      if (btn.id === 'btn-brand-click' && !state.sidebarCollapsed) { state.page = 'hero'; render(); return }
      state.sidebarCollapsed = !state.sidebarCollapsed
      render()
      return
    }

    const act = btn.dataset.action
    if (!act) return
    if (act === 'go-hero') {
      state.page = 'hero'
      render()
      if (state.draft) document.getElementById('composer-input').focus()
    }
    else if (act === 'go-guide') {
      state.prevPage = state.page
      state.page = 'guide'
      if (state.userType === 'first') state.userType = 'visited'
      render()
    }
    else if (act === 'go-cases') { state.page = 'cases'; render() }
    else if (act === 'go-specimen' || act === 'card-specimen') { state.prevPage = state.page; state.page = 'specimen'; render() }
    else if (act === 'anatomy-step') {
      const scroll = document.querySelector('.page-scroll').scrollTop
      state.anatomyStep = Number(btn.dataset.idx)
      render()
      document.querySelector('.page-scroll').scrollTop = scroll
      document.querySelector('.anatomy-tab.is-active').focus({ preventScroll: true })
    }
    else if (act === 'reset-whatif') { state.cupsPerDay = 240; state.asp = 26; state.fixedCostWan = 7.5; updateTrial() }
    else if (act === 'run-live-sample') {
      if (state.draft) return showToast('已有未发送的草稿，未覆盖。可返回对话继续编辑。')
      state.page = 'hero'
      render()
      const ta = document.getElementById('composer-input')
      if (ta) {
        ta.value = '请帮我推演以下商业计划：我们计划在华东二线城市新开 10 家精品社区咖啡直营店，单店初始投入 85 万元，预计日均 240 杯、客单价 26 元、毛利率 64%、单店月固定成本 7.5 万元，目标 14 个月内回本。核心决策问题：立即铺开 10 家店，还是先开 3 家试点验证复购？'
        state.draft = ta.value
        ta.focus()
      }
      showToast('示例已填入输入框。此原型不会发送资料。')
    } else if (act === 'card-idea') {
      const ta = document.getElementById('composer-input')
      if (!state.draft) state.draft = state.locale === 'zh' ? '我有一个商业想法，还没有正式商业计划书。我想评估：' : 'I would like to evaluate: '
      ta.value = state.draft
      ta.focus()
    } else if (act === 'card-folder') {
      showToast('原型仅展示资料入口，不读取文件。可以直接输入一段示意计划。')
    } else if (act === 'send-draft') {
      showToast('仅供预览，草稿未发送。')
    }
  })

  document.addEventListener('input', (e) => {
    if (e.target.id === 'composer-input') state.draft = e.target.value
    const key = e.target.dataset.slider
    if (!key) return
    state[key] = Number(e.target.value)
    updateTrial()
  })

  render()
})()
