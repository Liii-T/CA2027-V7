
    let MEMBERS = [];

    let MEMBER_AVATARS = {};
    const fileDownloadIcon = '<svg class="ui-icon file-download-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3v12m-5-5 5 5 5-5"/><path d="M5 20h14"/></svg>';

    const TAB_CONFIG = {
      itinerary: { label: '總行程', keywords: ['👍 行程表', '行程表', '行程'] },
      tickets:   { label: '訂票夾' },
      exp:       { label: '體驗',   keywords: ['🎟️體驗', '體驗'], unit: '項' },
      food:      { label: '食物',   keywords: ['🍔食物', '食物'], unit: '家' },
      hotel:     { label: '住宿',   keywords: ['🏨飯店', '飯店', '住宿'], unit: '間' },
      todo:      { label: '待辦',   keywords: ['✅待辦清單', '待辦清單', '待辦', '代辦'] },
      expenses:  { label: '已消費', keywords: ['💰', '花費', '消費', '記帳', '分帳', 'sheet'] },
      wardrobe:  { label: '共享衣櫥' },
      packing:   { label: '我的行李清單' }
    };

    const REGION_STYLES = {
      yvr_airport: { label: '溫哥華機場', bg: '#eef2f5', text: '#475569', dot: '#64748b' },
      banff:       { label: '班夫',       bg: '#e0f2fe', text: '#0369a1', dot: '#0284c7' },
      calgary:     { label: '卡加利',     bg: '#fef3c7', text: '#b45309', dot: '#d97706' },
      yellowknife: { label: '黃刀鎮',     bg: '#ede9fe', text: '#6d28d9', dot: '#7c3aed' },
      vancouver:   { label: '溫哥華市區', bg: '#fce7f3', text: '#be185d', dot: '#db2777' },
      flight:      { label: '返程航班',   bg: '#f1f5f9', text: '#64748b', dot: '#94a3b8' }
    };

    let DAY_REGION_MAP = {};
    let tripStart = "";

    const CAT_COLORS = {
      '交通接駁': { bg: '#eef2f5', text: '#475569', activeBg: '#475569' },
      '交通':     { bg: '#eef2f5', text: '#475569', activeBg: '#475569' },
      '景點體驗': { bg: '#fce7f3', text: '#be185d', activeBg: '#db2777' },
      '景點門票': { bg: '#f3e8ff', text: '#7e22ce', activeBg: '#9333ea' },
      '冬季戶外': { bg: '#e4f0f7', text: '#24658d', activeBg: '#24658d' },
      '景點套票': { bg: '#fef3c7', text: '#b45309', activeBg: '#d97706' },
      '觀光餐飲': { bg: '#ffedd5', text: '#c2410c', activeBg: '#ea580c' },
      '節慶體驗': { bg: '#e0e7ff', text: '#4338ca', activeBg: '#4f46e5' },
      '裝備租借': { bg: '#ccfbf1', text: '#0f766e', activeBg: '#0d9488' },
      '市集體驗': { bg: '#d1fae5', text: '#047857', activeBg: '#059669' },
      '行程休整': { bg: '#f5f5f4', text: '#57534e', activeBg: '#57534e' },
      '住宿':     { bg: '#fef3c7', text: '#b45309', activeBg: '#d97706' },
      '保險':     { bg: '#d1fae5', text: '#047857', activeBg: '#059669' },
      '外套':     { bg: '#e4f0f7', text: '#24658d', activeBg: '#24658d' },
      '上衣':     { bg: '#fce7f3', text: '#be185d', activeBg: '#db2777' },
      '下著':     { bg: '#eef2f5', text: '#475569', activeBg: '#475569' },
      '洋裝':     { bg: '#f3e8ff', text: '#7e22ce', activeBg: '#9333ea' },
      '配件':     { bg: '#fef3c7', text: '#b45309', activeBg: '#d97706' },
      '鞋靴':     { bg: '#ffedd5', text: '#c2410c', activeBg: '#ea580c' },
      '✈️ 機票':  { bg: '#e0f2fe', text: '#0369a1', activeBg: '#0284c7' },
      '🏨 住宿':  { bg: '#fef3c7', text: '#b45309', activeBg: '#d97706' },
      '🚅 交通':  { bg: '#eef2f5', text: '#475569', activeBg: '#475569' },
      '🎟️ 門票':  { bg: '#f3e8ff', text: '#7e22ce', activeBg: '#9333ea' },
      '🛡️ 保險':  { bg: '#d1fae5', text: '#047857', activeBg: '#059669' },
      '📄 其他':  { bg: '#f1f5f9', text: '#64748b', activeBg: '#64748b' }
    };

    const FALLBACK_PALETTE = [
      { bg: '#e4f0f7', text: '#24658d', activeBg: '#24658d' },
      { bg: '#fce7f3', text: '#be185d', activeBg: '#db2777' },
      { bg: '#fef3c7', text: '#b45309', activeBg: '#d97706' },
      { bg: '#d1fae5', text: '#047857', activeBg: '#059669' },
      { bg: '#f3e8ff', text: '#7e22ce', activeBg: '#9333ea' },
      { bg: '#ffedd5', text: '#c2410c', activeBg: '#ea580c' }
    ];

    function getCatStyle(cat) {
      if (CAT_COLORS[cat]) return CAT_COLORS[cat];
      let hash = 0;
      const str = String(cat || '');
      for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
      return FALLBACK_PALETTE[Math.abs(hash) % FALLBACK_PALETTE.length];
    }

    function normalizeRegionKey(text) {
      const s = String(text || '').toLowerCase();
      if (s.includes('班夫') || s.includes('banff')) return 'banff';
      if (s.includes('卡加利') || s.includes('calgary')) return 'calgary';
      if (s.includes('黃刀') || s.includes('yellowknife')) return 'yellowknife';
      if (s.includes('機場')) return 'yvr_airport';
      if (s.includes('溫哥華') || s.includes('vancouver')) return 'vancouver';
      return 'other';
    }

    let currentTab = 'itinerary';
    const cache = {};
    let plannerMap = {};
    let selectedDayKey = 'Day1';
    let loadToken = 0;

    // Action Sheet 狀態
    let addSheetState = { slot: '早', mode: 'pool', source: 'ALL', showAllRegions: false };
    let editSheetState = null;

    const newTripFilter=()=>({region:'ALL',category:'ALL',onlyChecked:false,vote:'ALL',schedule:'ALL'});
    let tripFilter=newTripFilter();
    let todoFilter = { section: 'ALL', priority: 'ALL', onlyPending: false, mine: false };
    let expFilter = { type: 'ALL', payer: 'ALL' };
    let wFilter = { owner: 'ALL', cat: 'ALL', onlyBorrowed: false };
    let ticketFilter = { cat: 'ALL' };

    let currentUser = '';
    let hasPickedIdentity = false;
    let pendingUploadBase64 = '';
    let modalContext = null;
    let modalImgPos = 0;
    let touchStartX = 0;

    // 五個主要入口；子頁切換保留各群組上次選取的分頁。
    const groupTabs = {plan:'exp', prep:'todo'};
    const reviewPages = ['tickets', 'exp', 'food', 'hotel', 'todo', 'wardrobe', 'packing', 'expenses'];
    const reviewNarrow = window.matchMedia('(max-width:760px)');
    const reviewLayouts = ['list', 'grid'];
    const reviewModes = {};
    for (const page of reviewPages) {
      try {
        let mode = localStorage.getItem('ca2027.layout.' + page);
        if (mode === 'mixed') {
          mode = 'grid';
          localStorage.setItem('ca2027.layout.' + page, mode);
        }
        if (reviewLayouts.includes(mode)) reviewModes[page] = mode;
      } catch {}
    }
    function defaultReviewLayout() {
      if (currentTab === 'wardrobe') return 'grid';
      return !reviewNarrow.matches && ['tickets','exp','food','hotel'].includes(currentTab) ? 'grid' : 'list';
    }
    // Keep common filters in reach. The sheet exposes one list of all options,
    // including the currently selected value if its last matching row was removed.
    function filterGroup(key,label,all,options){
      return {key,label,options:[['ALL',all],...options.map(value=>Array.isArray(value)?value:[value,value])]};
    }
    function reviewTools(state,render,groups,primary,toggles=[]){
      const panel=document.getElementById('filters');
      const quick=groups.find(g=>g.key===primary);
      const activeGroups=groups.filter(g=>state[g.key]&&state[g.key]!=='ALL');
      const activeToggles=toggles.filter(([key])=>state[key]);
      const count=activeGroups.length+activeToggles.length;
      const selected=g=>state[g.key]||'ALL';
      const label=g=>g.options.find(([value])=>value===selected(g))?.[1]||selected(g);
      for(const g of activeGroups)if(!g.options.some(([v])=>v===selected(g)))g.options.push([selected(g),selected(g)]);
      const primarySelect=quick?`<label class="quick-select ${selected(quick)!=='ALL'?'is-filtered':''}">
        <span>${esc(label(quick))}</span>
        <select aria-label="${esc(quick.label)}">${quick.options.map(([v,t])=>`<option value="${esc(v)}" ${v===selected(quick)?'selected':''}>${esc(t)}</option>`).join('')}</select>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6 8 10 12 6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
      </label>`:'';
      const planning=state===tripFilter;
      const moreFilters=planning&&activeGroups.some(group=>group!==quick);
      const filterBtn=`<button type="button" class="open-filters${moreFilters?' is-filtered':''}" aria-label="篩選${count?'，已套用 '+count+' 項':''}" aria-haspopup="dialog">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 7h3m6 0h9M3 17h9m6 0h3"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/></svg><span>篩選</span></button>`;
      const tick=planning?'<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="m6.5 10 2.4 2.4 4.6-4.8"/></svg>':'';
      const buttons=toggles.map(([key,title])=>`<button type="button" class="quick-toggle" aria-pressed="${!!state[key]}" data-toggle="${key}">${tick}${esc(title)}</button>`).join('');
      const summary=[...activeGroups.map(label),...activeToggles.map(([,title])=>title)].map(esc).join(' · ');
      panel.innerHTML=`<div class="review-tools${planning?' trip-filters':''}">${primarySelect}${buttons}${filterBtn}</div>`+
        (count?`<div class="review-scope"><span>${summary}</span><button type="button" aria-label="清除全部篩選">清除</button></div>`:'');
      panel.querySelector('.quick-select select')?.addEventListener('change',e=>{state[primary]=e.target.value;render()});
      for(const button of panel.querySelectorAll('[data-toggle]'))button.onclick=()=>{
        const key=button.dataset.toggle;state[key]=!state[key];render();
        panel.querySelector('[data-toggle="'+key+'"]')?.focus({preventScroll:true});
      };
      panel.querySelector('.open-filters').onclick=()=>{
        const fields=groups.map(g=>`<fieldset class="review-options"><legend>${esc(g.label)}</legend>
          ${g.options.map(([value,text])=>`<label><input type="radio" name="${g.key}" value="${esc(value)}" ${value===selected(g)?'checked':''}><span>${esc(text)}</span></label>`).join('')}
          </fieldset>`).join('');
        const checks=toggles.map(([key,title])=>`<label class="v7-check"><input type="checkbox" name="${key}" ${state[key]?'checked':''}>${esc(title)}</label>`).join('');
        const form=editor('篩選',fields+checks+'<button type="button" class="sheet-btn-sec clear-review">重設篩選</button>',data=>{
          for(const group of groups)state[group.key]=data.get(group.key)||'ALL';
          for(const [key] of toggles)state[key]=data.has(key);
        },'套用篩選',()=>{render();panel.querySelector('.open-filters')?.focus({preventScroll:true})});
        if(form)form.querySelector('.clear-review').onclick=()=>{
          for(const item of form.querySelectorAll('input'))item.checked=item.type==='radio'&&item.value==='ALL';
        };
      };
      const clear=panel.querySelector('.review-scope button');
      if(clear)clear.onclick=()=>{
        for(const {key} of groups)state[key]='ALL';
        for(const [key] of toggles)state[key]=false;
        render();panel.querySelector('.open-filters')?.focus({preventScroll:true});
      };
    }
    function updateReviewLayout() {
      const main = document.querySelector('.main');
      const control = document.getElementById('review-layout');
      control.hidden = !reviewPages.includes(currentTab);
      const preference = reviewModes[currentTab];
      const mode = preference || defaultReviewLayout();
      if (!control.hidden) main.dataset.cardLayout = mode;
      else delete main.dataset.cardLayout;
      control.querySelectorAll('[data-layout]').forEach(button => {
        button.setAttribute('aria-pressed', String(button.dataset.layout === mode));
      });
    }
    function selectReviewLayout(mode) {
      if (!reviewPages.includes(currentTab) || !reviewLayouts.includes(mode)) return;
      CardActions.close();
      reviewModes[currentTab] = mode;
      try { localStorage.setItem('ca2027.layout.' + currentTab, mode); } catch {}
      updateReviewLayout();
    }
    reviewNarrow.addEventListener('change', updateReviewLayout);
    function groupFor(tab) { return ['exp','food','hotel'].includes(tab) ? 'plan' : ['todo','wardrobe','packing'].includes(tab) ? 'prep' : tab; }
    function openGroup(group) { switchTab(groupTabs[group] || group); }
    // Keep the primary action separate from the filters and results: both
    // can refresh in place while the add button retains keyboard focus.
    function updatePageAdd(tab) {
      const slot = document.getElementById('page-add');
      slot.replaceChildren();
      slot.classList.toggle('wardrobe-heading', tab === 'wardrobe');
      let label, action;
      if (['exp', 'food', 'hotel'].includes(tab)) {
        label = '新增' + TAB_CONFIG[tab].label;
        action = () => editTrip(tab);
      } else if (tab === 'todo') {
        label = '新增待辦';
        action = () => editTodo();
      } else if (tab === 'wardrobe') {
        label = '上傳我的衣服';
        action = () => openUploadModal();
      } else if (tab === 'packing') {
        label = '新增行李項目';
        action = () => addPacking();
      } else return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'upload-cta';
      button.textContent = '＋ ' + label;
      if (tab === 'packing') {
        button.id = 'packing-add';
        button.setAttribute('aria-label', label);
      }
      button.addEventListener('click', action);
      slot.appendChild(button);
    }
    function updatePageChrome() {
      const group = groupFor(currentTab);
      if (group === 'plan' || group === 'prep') groupTabs[group] = currentTab;
      document.querySelector('.main').dataset.view = currentTab;
      updatePageAdd(currentTab);
      updateReviewLayout();
      document.getElementById('subnav-plan').hidden = group !== 'plan';
      document.getElementById('subnav-todo').hidden = group !== 'prep';
      document.querySelectorAll('.tab-btn').forEach(b => {
        const on = b.dataset.group ? b.dataset.group === group : b.dataset.tab === currentTab;
        b.classList.toggle('active',on);
        if(on) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
        if(on){const parent=b.parentElement;parent.style.setProperty('--selection',Array.from(parent.querySelectorAll('.tab-btn')).indexOf(b));}
      });
    }
    // V7 pilot boot is handled by the access gate.


    function renderHeaderAvatar() {
      const avEl = document.getElementById('global-user-avatar');
      if (avEl) {
        avEl.innerHTML = typeof V7 !== 'undefined' && !V7.readOnly && V7.memberAvatar
          ? V7.memberAvatar('header')
          : '<span class="v7-avatar v7-header-avatar" aria-hidden="true">🐷</span>';
      }
    }

    function renderMemberPills() {
      const nameEl = document.getElementById('global-user-name');
      if (nameEl) nameEl.textContent = currentUser;
      renderHeaderAvatar();
    }

    function openIdentityModal(){V7.openSettings();}
    function setCurrentUser(name){if(name!==currentUser)V7.openSettings();}
    const tabY=new Map(), tripFilters=new Map();
    function resetTabState(){
      tabY.clear();tripFilters.clear();
      tripFilter=newTripFilter();
      todoFilter={section:'ALL',priority:'ALL',onlyPending:false,mine:false};
      expFilter={type:'ALL',payer:'ALL'};
      wFilter={owner:'ALL',cat:'ALL',onlyBorrowed:false};
      ticketFilter={cat:'ALL'};
    }
    function switchTab(tabKey, btnEl) {
      CardActions.close();
      if(planDrag)finishPlanDrag(null,true);
      if (currentTab === tabKey) {window.scrollTo({top:0,behavior:'instant'});return}
      tabY.set(currentTab,window.scrollY);
      if(['exp','food','hotel'].includes(currentTab))tripFilters.set(currentTab,tripFilter);
      if(['exp','food','hotel'].includes(tabKey))tripFilter=tripFilters.get(tabKey)||newTripFilter();
      ++loadToken;
      currentTab = tabKey;
      updatePageChrome();
      window.scrollTo({top: 0, behavior: 'auto'});
      document.getElementById('top-panel').innerHTML = '';
      document.getElementById('filters').innerHTML = '';

      loadTab(tabKey);
      window.scrollTo({top:tabY.get(tabKey)||0,behavior:'instant'});
      renderClocks();
    }

    function reloadCurrentTab(){V7.sync(true);}
    function renderCurrentTab() {
      if (currentTab === 'itinerary') renderItinerary();
      else if (currentTab === 'tickets') renderTickets();
      else if (currentTab === 'todo') renderTodo();
      else if (currentTab === 'expenses') renderExpenses();
      else if (currentTab === 'wardrobe') renderWardrobe();
      else if (currentTab === 'packing') renderPacking();
      else renderTripTab();
    }

    function setTicketFilter(cat) {
      ticketFilter.cat = cat;
      renderTickets();
    }

    async function toggleTicketCopy(id,button) {
      if (V7.busy) {showToast('正在處理檔案，請稍後再試');return}
      button.disabled=true;
      button.setAttribute('aria-busy','true');
      try {await V7.toggleTicket(id)}
      finally {button.disabled=false;button.removeAttribute('aria-busy')}
    }
    function linkedStatus(label, detail) {
      return `<span class="link-status"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" fill="#218547"/><path d="m4.2 8.1 2.5 2.5 5.1-5.2" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>${esc(label)} ${esc(detail)}</span></span>`;
    }

    function renderTickets() {
      const items = cache.tickets || [];
      document.getElementById('top-panel').innerHTML = `
        <section class="wardrobe-bar ticket-summary">
          <div>
            <h2>機票與訂票憑證夾</h2>
            <div class="ticket-summary-note"><p>已收錄 ${items.length} 份憑證．${items.filter(t=>V7.hasTicket(t.id)).length} 份已離線保存</p><p>直接把 PDF 或圖片丟進 Drive 共用資料夾也會自動同步</p></div>
          </div>
          <div class="ticket-summary-actions"><button class="ticket-btn v7-bulk" aria-label="全部憑證離線保存" title="全部憑證離線保存" onclick="V7.downloadAll()">${fileDownloadIcon}</button><button class="upload-cta" onclick="editTicket()">＋ 上傳憑證</button></div>
        </section>`;

      const cats = ['ALL', '✈️ 機票', '🏨 住宿', '🚅 交通', '🎟️ 門票', '🛡️ 保險', '📄 其他'];
      document.getElementById('filters').innerHTML = `
        <div class="filter-row">
          ${cats.map(c => {
            const cnt = c === 'ALL' ? items.length : items.filter(i => i.category === c).length;
            return `<button class="chip ${ticketFilter.cat === c ? 'active' : ''}" onclick="setTicketFilter('${escAttr(c)}')">${c === 'ALL' ? '全部憑證' : c} (${cnt})</button>`;
          }).join('')}
        </div>`;

      const list = items.filter(t => ticketFilter.cat === 'ALL' || t.category === ticketFilter.cat);
      if (!list.length) {
        document.getElementById('app').innerHTML = '<div class="state-box">這個類別尚無憑證，可新增紀錄並上傳檔案。</div>';
        return;
      }

      document.getElementById('app').innerHTML = `<div class="ticket-grid">${list.map(t => {
        const catSt = getCatStyle(t.category);
        const saved=V7.hasTicket(t.id);
        const binding=ticketDays(t.id);
        const pending=V7.pendingAttachment('tickets',t.id);
        const status=!t.offlineFile?'尚無附件':saved?'已離線保存，點擊可移除本機副本':'離線保存';
        const mark=!t.offlineFile?'M12 8h.01M12 12v4M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0':saved?'M5 12l4 4L19 6':'M7 17a5 5 0 0 1 .3-10A6.5 6.5 0 0 1 20 9a4.5 4.5 0 0 1-3 8M12 11v10m-3-3 3 3 3-3';
        const date=String(t.date||'').replace(/^\d{4}[-\/]0?(\d{1,2})[-\/]0?(\d{1,2})$/,'$1/$2');
        const category=t.category.replace(/^\S+\s+/,'');
        const originalUrl = V7.ticketOriginalUrl?.(t.id) || '';
        return `
          <article class="ticket-card" data-record-id="${esc(t.id)}">
            <div class="ticket-head">
              <div>
                <div class="tags">
                  <span class="tag" style="background:${catSt.bg};color:${catSt.text};"><span class="ticket-full">${esc(t.category)}</span><span class="ticket-short">${esc(category)}</span></span>
                  ${t.date ? `<span class="tag ticket-date" title="${esc(t.date)}"><span class="ticket-full">📅 ${esc(t.date)}</span><span class="ticket-short">${esc(date)}</span></span>` : ''}
                </div>
                <h3 class="card-title" style="margin-bottom:0;">${esc(t.title)}</h3>
              </div>
              <div class="ticket-tools">
                <button type="button" class="ticket-status${saved?' saved':''}" title="${status}" aria-label="${status}" onclick="${t.offlineFile?`toggleTicketCopy('${escAttr(t.id)}',this)`:'showToast(this.title)'}">
                  <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${mark}"/></svg>
                </button>
                ${cardMenuButton('tickets',t.id,t.title)}
              </div>
            </div>
            ${t.bookingCode ? `<div><button type="button" class="ticket-pnr" aria-label="複製訂位代號 ${esc(t.bookingCode)}" onclick="copyBookingCode('${escAttr(t.bookingCode)}')">
              <span>${esc(t.bookingCode)}</span><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h1"/></svg>
            </button></div>` : ''}
            ${t.note ? `<div class="meta-list"><div class="meta-item"><span class="meta-icon">📝</span><span style="white-space:pre-line;">${esc(t.note)}</span></div></div>` : ''}
            <div class="ticket-hints">
              ${binding?linkedStatus('已綁定',binding):'<span>尚未綁定行程或住宿</span>'}
            </div>
            ${pending?attachmentStatus('tickets',t.id):''}
            ${t.offlineFile?`<div class="ticket-actions">
              ${originalUrl ? `<a class="ticket-btn" href="${esc(originalUrl)}" target="_blank" rel="noopener noreferrer">開啟原檔</a>` : `<button class="ticket-btn" onclick="V7.openTicketOriginal('${escAttr(t.id)}')">開啟原檔</button>`}
              <button class="ticket-btn primary" onclick="V7.previewTicket('${escAttr(t.id)}')">預覽憑證</button>
            </div>`:pending?'':`<div class="ticket-actions"><button class="ticket-btn primary" onclick="manageFiles('tickets','${escAttr(t.id)}')">＋ 補上附件</button></div>`}
          </article>`;
      }).join('')}</div>`;
    }

    function copyBookingCode(code) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => showToast('✓ 已複製訂單編號')).catch(() => showToast('訂單編號：' + code));
      } else {
        showToast('訂單編號：' + code);
      }
    }

    function fixedItineraryDate(dayKey){const n=Number(String(dayKey).replace(/^Day/,''));if(!tripStart||!Number.isInteger(n)||n<1)return '';const d=new Date(tripStart+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n-1);return Number.isNaN(d.getTime())?'':d.toISOString().slice(0,10);}
    function matchesItineraryDate(value, dayKey) {
      const expected = fixedItineraryDate(dayKey);
      if (!expected) return false;
      const raw = String(value ?? '').trim();
      const match = raw.match(/^(?:(\d{4})[-/])?(\d{1,2})[-/](\d{1,2})$/);
      if (!match) return false;
      const [, year, month, day] = match;
      return `${year || expected.slice(0,4)}-${month.padStart(2, '0')}-${day.padStart(2, '0')}` === expected;
    }

    function parseItinerary(payload) {
      const rows = payload.rows || [];
      let dayHeaderIdx = -1;
      const dayCols = [];
      for (let i = 0; i < rows.length; i++) {
        const found = [];
        rows[i].cells.forEach((v, cIdx) => {
          const s = String(v || '').replace(/\s+/g, '');
          if (s.toLowerCase().startsWith('day') && s.length <= 6) found.push({ colIdx: cIdx, label: s });
        });
        if (found.length >= 3) { dayHeaderIdx = i; found.forEach(f => dayCols.push(f)); break; }
      }
      if (dayHeaderIdx === -1) return { days: [], byKey: {} };

      const days = dayCols.map(d => ({ dayKey: d.label, date: fixedItineraryDate(d.label), extra: [], stay: '', cost: '' }));
      let passedStay = false;
      let dateRowSeen = false;
      let passedSchedule = false;
      for (let i = dayHeaderIdx + 1; i < rows.length; i++) {
        const cells = rows[i].cells;
        const rowTag = String(cells[0] || '').trim();
        if (rowTag === '早' || rowTag === '午' || rowTag === '晚') { passedSchedule = true; continue; }
        // 日期列只辨識一次，且必須在行程內容之前；混入的備註不會被丟棄。
        const dateMatches = (!dateRowSeen && !passedSchedule && !passedStay && (!rowTag || rowTag === '日期'))
          ? dayCols.map(d => matchesItineraryDate(cells[d.colIdx], d.label)) : [];
        const matchCount = dateMatches.filter(Boolean).length;
        const isDateRow = matchCount >= 2 || (matchCount === 1 && (rowTag === '日期' || i === dayHeaderIdx + 1));
        if (isDateRow) dateRowSeen = true;
        if (rowTag === '住') {
          passedStay = true;
          dayCols.forEach((d, idx) => { days[idx].stay = String(cells[d.colIdx] || '').trim(); });
        } else {
          dayCols.forEach((d, idx) => {
            const val = String(cells[d.colIdx] || '').trim();
            if (!val || (isDateRow && dateMatches[idx])) return;
            if (passedStay || val.includes('💰')) days[idx].cost = days[idx].cost ? days[idx].cost + '\n' + val : val;
            else days[idx].extra.push(val);
          });
        }
      }
      const byKey = {};
      days.forEach(d => { byKey[d.dayKey] = d; });
      return { days, byKey };
    }

    // Start each visit with the full calendar. A manual collapse survives re-renders.
    let calendarExpanded = true;
    function centerCalendarDay() {
      const strip = document.getElementById('trip-dates');
      const day = strip?.querySelector('.selected');
      if (!day || !reviewNarrow.matches || calendarExpanded) return;
      strip.scrollLeft += day.getBoundingClientRect().left - strip.getBoundingClientRect().left - (strip.clientWidth - day.offsetWidth)/2;
    }
    reviewNarrow.addEventListener('change',centerCalendarDay);
    function toggleCalendar(button) {
      calendarExpanded = !calendarExpanded;
      button.closest('.cal-card').classList.toggle('is-compact',!calendarExpanded);
      button.setAttribute('aria-expanded',String(calendarExpanded));
      button.querySelector('span').textContent=calendarExpanded?'收合月曆':'展開月曆';
      centerCalendarDay();
    }
    function releaseDayFloor() {
      if (window.scrollY > 0 && currentTab === 'itinerary') return;
      document.getElementById('app').style.removeProperty('--day-scroll-floor');
      window.removeEventListener('scroll',releaseDayFloor);
    }
    function selectCalendarDay(dayKey) {
      if (!cache.itinerary?.byKey[dayKey]) return;
      if (planDrag) finishPlanDrag(null,true);
      if (!guardPlanWrite()) return;
      const strip = document.getElementById('trip-dates');
      const next = Array.from(strip?.querySelectorAll('.trip-day') || []).find(cell => cell.dataset.day === dayKey);
      selectedDayKey = dayKey;
      if (!next) return renderItinerary();

      // Keep the calendar DOM (including keyboard focus and horizontal scroll) in place.
      const previous = strip.querySelector('.selected');
      if (previous !== next) {
        previous?.classList.remove('selected');
        previous?.setAttribute('aria-pressed','false');
        next.classList.add('selected');
        next.setAttribute('aria-pressed','true');
        // A shorter day can otherwise move the bottom of the page above the
        // current viewport, forcing the browser to scroll up on its own.
        if (window.scrollY > 0) {
          const pane = document.getElementById('app');
          const padding = parseFloat(getComputedStyle(pane.parentElement).paddingBottom);
          const floor = document.documentElement.clientHeight - pane.getBoundingClientRect().top - padding;
          pane.style.setProperty('--day-scroll-floor', Math.ceil(Math.max(0,floor)) + 'px');
          window.addEventListener('scroll',releaseDayFloor,{passive:true});
        }
        renderClocks();
        renderDayBoard(cache.itinerary);
      }
      if (reviewNarrow.matches && !calendarExpanded) {
        const cell = next.getBoundingClientRect(), view = strip.getBoundingClientRect();
        // The Today shortcut can target a date outside the visible strip.
        if (cell.right <= view.left || cell.left >= view.right) centerCalendarDay();
      }
    }

    function getSourceIcon(src, title) {
      if (title && (title.startsWith('✈️') || title.startsWith('🚅') || title.startsWith('🚃') || title.startsWith('💤'))) return '';
      if (src === '體驗') return '🎟️ ';
      if (src === '食物') return '🍔 ';
      if (src === '交通') return '✈️ ';
      if (src === '自訂') return '📌 ';
      return '📍 ';
    }

    // Read thumbnails from the already-loaded source record. No extra fetch or file copy.
    function renderPlanThumbnail(plan) {
      const photo = planSourcePhoto(plan);
      if (!photo) return '';
      const fallback = photo.kind==='food'?'🍽️':photo.kind==='hotel'?'🏠':'✧';
      return `<button type="button" class="plan-thumb-btn" aria-label="查看${esc(photo.name)}的照片" onclick="openPlanPhoto('${escAttr(plan.id)}',this)"><span class="plan-thumb-fallback" aria-hidden="true">${fallback}</span><img class="plan-thumb" src="${esc(photo.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" onerror="this.hidden=true"></button>`;
    }

    const itinerarySlots = [
      {slot:'早', label:'早上', period:'morning', icon:'<path d="M2.5 16h19M5.5 20h13M6 16a6 6 0 0 1 12 0M12 3v3m-8 2 2 2m14-2-2 2"/>'},
      {slot:'午', label:'中午', period:'afternoon', icon:'<circle cx="12" cy="12" r="4.5"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.5 4.5l1.8 1.8m11.4 11.4 1.8 1.8M4.5 19.5l1.8-1.8M17.7 6.3l1.8-1.8"/>'},
      {slot:'晚', label:'晚上', period:'evening', icon:'<path d="M20.8 14.5A9.2 9.2 0 0 1 9.5 3.2a9.2 9.2 0 1 0 11.3 11.3ZM17.5 3v5M15 5.5h5"/>'}
    ];

    function renderItinerary() {
      const data = cache.itinerary;
      if (!data || !data.days.length) {
        document.getElementById('app').innerHTML = '<div class="state-box">找不到 Day1～Day13 的行程資料。</div>';
        return;
      }
      if (!data.byKey[selectedDayKey]) selectedDayKey = data.days[0].dayKey;

      const calDates=[];const first=new Date(tripStart+'T00:00:00Z');const num=data.days.length;const lead=first.getUTCDay();const total=Math.ceil((lead+num)/7)*7;for(let i=0;i<total;i++){const d=new Date(first);d.setUTCDate(first.getUTCDate()+i-lead);const dayIndex=i-lead;calDates.push({d:(d.getUTCMonth()+1)+'/'+d.getUTCDate(),...(dayIndex>=0&&dayIndex<num?{key:data.days[dayIndex].dayKey}:{})});}
      let calGridHtml = '';
      calDates.forEach((cell,index) => {
        if (!cell.key) {
          calGridHtml += `<div class="cal-cell empty"><div class="cal-cell-top"><span>${cell.d}</span></div></div>`;
          return;
        }
        const info = DAY_REGION_MAP[cell.key] || { main: 'flight', display: cell.key };
        const st = REGION_STYLES[info.main] || REGION_STYLES.flight;
        const planCnt = (plannerMap[cell.key] || []).length;
        const isSel = selectedDayKey === cell.key;

        calGridHtml += `
          <div class="cal-cell trip-day ${isSel ? 'selected' : ''}" data-day="${escAttr(cell.key)}"
               style="background:${st.bg};--day-tone:${st.text};color:var(--day-tone);" aria-label="${cell.d} 週${'日一二三四五六'[index%7]} ${esc(info.display)}"
               role="button" tabindex="0" aria-pressed="${isSel}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();selectCalendarDay('${cell.key}')}" onclick="selectCalendarDay('${cell.key}')">
            <div class="cal-short-day" aria-hidden="true">
              <span>${'日一二三四五六'[index%7]}</span><strong>${cell.d}</strong>
              <span class="cal-destination">${esc(String(info.display||cell.key).replace(/➜/g,'→'))}</span>
            </div>
            <div class="cal-cell-top"><span>${cell.d}</span><span class="cal-day-num">${cell.key}</span><span class="cal-week-label" aria-hidden="true">週${'日一二三四五六'[index%7]}</span></div>
            <div class="cal-city">${esc(info.display)}</div>
            <div class="cal-count" aria-label="${planCnt} 項行程">${planCnt} 項</div>
          </div>`;
      });

      document.getElementById('top-panel').innerHTML = `
        <section class="cal-card ${calendarExpanded?'':'is-compact'}"><div class="v7-clock" id="travel-clocks"></div>
          <div class="cal-top">
            <h2 class="cal-title">2027 年 2–3 月</h2>
            <button type="button" class="month-toggle" aria-controls="trip-dates" aria-expanded="${calendarExpanded}" onclick="toggleCalendar(this)">
              <span>${calendarExpanded?'收合月曆':'展開月曆'}</span>
              <svg aria-hidden="true" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 7 5 5 5-5"/></svg>
            </button>
            <button type="button" class="mini-btn today-btn" onclick="goToday()"><span>今天</span></button>
          </div>
          <div class="cal-weekdays"><span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span></div>
          <div class="cal-grid" id="trip-dates">${calGridHtml}</div>
        </section>`;
      document.getElementById('filters').innerHTML = '';

      renderClocks();
      centerCalendarDay();
      renderDayBoard(data);
    }

    function renderDayBoard(data) {
      const dayObj = data.byKey[selectedDayKey];
      const dayRegion = DAY_REGION_MAP[selectedDayKey] || { main: 'flight', match: [], display: '' };
      const dayStyle = REGION_STYLES[dayRegion.main] || REGION_STYLES.flight;
      const dayPlan = plannerMap[selectedDayKey] || [];
      const focusId = autoCurrentPlan(selectedDayKey);

      const slotsHtml = itinerarySlots.map(({slot,label,period,icon}) => {
        const slotItems = dayPlan.map((it, idx) => ({ ...it, idx })).filter(it => it.slot === slot);
        const cardsHtml = slotItems.length
          ? slotItems.map(it => `
              <div class="it-card ${it.state==='cancelled'?'plan-cancelled':it.state==='done'?'plan-completed':it.id===focusId?'plan-current':''}" data-plan-index="${it.idx}" data-plan-id="${esc(it.id)}">
                <div class="plan-card-tools">
                  <button class="drag-handle" aria-label="拖曳排序 ${esc(it.title)}；點擊可編輯" onclick="onDragHandleClick(event,'${selectedDayKey}',${it.idx})">${DRAG_GRIP}</button>
                </div>
                <div class="it-card-body"><div class="plan-card-heading">
                 <button class="it-card-content" title="編輯行程" onclick="openEditSheet('${selectedDayKey}', ${it.idx})"><span class="edit-action-label">編輯行程：</span><span class="it-card-main">
                  <span class="it-card-title" style="display:block">${getSourceIcon(it.source, it.title)}${esc(it.title)}</span>
                 </span></button>
                 <div class="plan-card-menu">${cardMenuButton('plans',it.id,it.title)}</div>
                </div><div class="plan-card-detail">${renderPlanThumbnail(it)}<div class="plan-detail-copy">
                 ${it.state==='done'?'<span class="plan-done">✓ 已完成</span>':it.state==='cancelled'?'<span class="plan-cancel-label">已取消</span>':''}
                 ${it.meta ? `<span class="it-card-meta" style="display:block">${esc(it.meta)}</span>` : ''}${it.state==='cancelled'?`<span class="plan-reason">取消原因：${esc(it.reason)}</span>`:''}
                 <div class="plan-quick"><div class="plan-resource-actions">${it.ticketIds.length?`<button class="mini-btn plan-ticket-btn" onclick="showPlanTickets('${escAttr(it.id)}')">查看憑證${it.ticketIds.length>1?'（'+it.ticketIds.length+'）':''}</button>`:''}${it.address?`<button class="mini-btn plan-nav-btn" onclick="navigateTo('${escAttr(it.address)}')">導航</button>`:''}</div></div>
                </div></div></div>
              </div>`).join('')
          : `<div class="slot-empty">尚未安排行程</div>`;

        return `
          <section class="slot-block" data-slot="${slot}" aria-labelledby="day-${period}">
            <div class="slot-block-head">
              <h3 id="day-${period}" class="slot-pill slot-${period}">
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>
                ${label}
              </h3>
              <button type="button" class="slot-add-btn" aria-label="新增${label}行程" onclick="openAddSheet('${slot}')">
                <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 3v10M3 8h10"/></svg>新增
              </button>
            </div>
            <div class="slot-drop-list">${cardsHtml}</div>
          </section>`;
      }).join('');

      document.getElementById('app').innerHTML = `
        <section tabindex="-1" aria-label="${esc(dayObj.dayKey)} ${esc(dayRegion.display)} 行程" class="day-board ${dragSaving?'is-saving':''}">
          <div class="day-board-head">
            <div class="day-head-main"><div class="day-title-line">
              <span class="day-badge">${esc(dayObj.dayKey)}</span>
              <strong class="day-date">${esc(fixedItineraryDate(selectedDayKey))}</strong>
              <span class="tag" style="background:${dayStyle.bg};color:${dayStyle.text};">📍 ${esc(dayRegion.display)}</span>
              </div>${dayObj.stay && dayObj.stay !== 'X' ? `<div class="day-stay"><span>🏨</span> ${esc(dayObj.stay.replace(/\n/g, ' · '))}</div>` : ''}
            </div>
            <div class="day-edit-tools">${selectedDayKey===todayDay()?'<span class="tag today-tag">今天</span>':''}</div>
          </div>

          ${slotsHtml}

          ${dayObj.extra.length ? `<div class="day-extra-box">✨ 宵夜／備註：\n${esc(dayObj.extra.join('\n'))}</div>` : ''}
          ${dayObj.cost ? `<div class="day-extra-box" style="color:var(--text-sub);font-weight:600;">${esc(dayObj.cost)}</div>` : ''}

          <button class="add-main-cta" onclick="openAddSheet('早')">＋ 新增 ${esc(dayObj.dayKey)} 行程</button>
        </section>`;
    }

    function setTodoFilter(key, val) { todoFilter[key] = val; renderTodo(); }
    function renderTodoSummary(data) {
      const total = data.items.length, doneCnt = data.items.filter(i => i.done).length;
      const pct = total ? Math.round((doneCnt / total) * 100) : 0;
      const daysLeft = Math.max(0, Math.ceil((new Date(tripStart+'T00:00:00') - new Date()) / 86400000));

      document.getElementById('top-panel').innerHTML = `
        <section class="packing-summary todo-progress" aria-label="待辦進度">
          <div><span>${daysLeft?'距離出發 <strong>'+daysLeft+'</strong> 天':'出發日已到'}</span><span>完成 <strong>${doneCnt} / ${total}</strong></span></div>
          <div><progress aria-label="待辦完成率" value="${doneCnt}" max="${total||1}"></progress><strong>${pct}%</strong></div>
        </section>`;
    }

    function renderTodo() {
      const data=cache.todo;
      if(!data)return;
      renderTodoSummary(data);
      const sections=[...new Set(data.items.map(i=>i.section))];
      reviewTools(todoFilter,renderTodo,[
        filterGroup('section','待辦分類','全部分類',sections),
        filterGroup('priority','優先度','全部優先度',[['高','高優先'],['中','中優先'],['低','低優先']])
      ],null,[['mine','我的'],['onlyPending','未完成']]);

      const filtered = data.items.map((item, idx) => ({ ...item, idx })).filter(i =>
        (todoFilter.section === 'ALL' || i.section === todoFilter.section) &&
        (todoFilter.priority === 'ALL' || i.priority.includes(todoFilter.priority)) &&
        (!todoFilter.onlyPending || !i.done) && (!todoFilter.mine||i.ownerId===V7.memberId())
      );
      if (!filtered.length) { document.getElementById('app').innerHTML = '<div class="state-box">這個條件下沒有待辦事項 🎉</div>'; return; }

      const grouped = {};
      filtered.forEach(i => { if (!grouped[i.section]) grouped[i.section] = []; grouped[i.section].push(i); });
      let html = '';
      for (const [sec, list] of Object.entries(grouped)) {
        html += `<div class="region-section"><div class="region-header"><h2 class="region-title"><span class="region-dot"></span>${esc(sec)}</h2><span class="region-count">已完成 ${list.filter(i => i.done).length} / ${list.length}</span></div><div class="todo-list">`;
        list.forEach(item => {
          const priColor = item.priority.includes('高') ? 'background:#fee2e2;color:#dc2626;' : (item.priority.includes('中') ? 'background:#fef3c7;color:#b45309;' : 'background:#d1fae5;color:#047857;');
          html += `
            <article class="todo-card swipe-card ${item.done ? 'done' : ''}" data-swipe-kind="todo" data-record-id="${esc(item.id)}">
              ${cardSwipeActions('todo',item.id,item.title)}<div class="swipe-content todo-surface">
              <button class="todo-check ${item.done ? 'checked' : ''}" aria-label="切換完成狀態" aria-pressed="${item.done}" onclick="onToggleTodo(${item.idx})">${item.done ? '✓' : ''}</button>
              <div class="todo-body">
                <div class="tags">${item.priority ? `<span class="tag" style="${priColor}">${esc(item.priority)}</span>` : ''}${item.owner ? `<span class="tag">👤 ${esc(item.owner)}</span>` : ''}${item.due ? `<span class="tag">📅 ${esc(item.due)}</span>` : ''}${item.budget ? `<span class="tag">💵 ${esc(item.budget)}</span>` : ''}</div>
                <h3 class="todo-title">${esc(item.title)}</h3>${isOverdue(item)?'<span class="tag overdue">已逾期</span>':''}
                ${item.note ? `<div class="meta-list"><div class="meta-item"><span class="meta-icon">📝</span><span>${esc(item.note)}</span></div></div>` : ''}
                ${item.linkUrl ? `<a class="todo-link" href="${esc(item.linkUrl)}" target="_blank" rel="noopener">🔗 ${esc(item.linkText || '開啟連結')}</a>` : ''}
              </div>
              ${cardMenuButton('todo',item.id,item.title)}
              </div>
            </article>`;
        });
        html += '</div></div>';
      }
      document.getElementById('app').innerHTML = html;
    }

    function setExpFilter(key, val) { expFilter[key] = val; renderExpenses(); }
    function renderExpenses() {
      const data = cache.expenses;
      if (!data) return;
      const totalTwd = data.items.reduce((s, i) => s + i.twd, 0);
      const totalText = money(totalTwd);
      const averageText = money(totalTwd / 4);
      const previousDetails = document.getElementById('expense-members');
      const refocusSummary = previousDetails?.querySelector('summary') === document.activeElement;
      const memberRows = MEMBERS.map(m => {
        const st = data.memberStats[m] || { spent: 0, settle: 0 };
        const sr = st.settle;
        const bc = sr > 0 ? 'settle-pos' : (sr < 0 ? 'settle-neg' : 'settle-zero');
        const bt = sr > 0 ? `應收 +${money(sr)}` : (sr < 0 ? `應付 ${money(sr)}` : '已結清');
        return `<li>
          <span class="member-name">${memberAvatarHtml(m)}${esc(m)}</span>
          <div class="expense-member-amounts"><strong>NT$ ${money(st.spent)}</strong><span class="settle-badge ${bc}">${bt}</span></div>
        </li>`;
      }).join('');
      const topHtml = `<section class="money-summary expense-summary${Math.max(totalText.length, averageText.length) > 12 ? ' has-long-amount' : ''}" aria-labelledby="expense-total-label">
        <div class="money-summary-primary">
          <h2 id="expense-total-label">全團實付總額</h2>
          <p><span class="money-summary-unit">NT$</span> <strong>${totalText}</strong></p>
          <button class="mini-btn expense-settlement" onclick="showSettlement()">分帳結算 ›</button>
        </div>
        <div class="money-summary-breakdown">
          <table aria-labelledby="expense-total-label"><tbody>
            <tr><th scope="row">已記帳<span>筆數</span></th><td>${data.items.length} 筆</td></tr>
            <tr><th scope="row"><span>全團</span>人均</th><td>NT$ ${averageText}</td></tr>
          </tbody></table>
          <details class="expense-members" id="expense-members"${previousDetails?.open ? ' open' : ''}>
            <summary>個人已花費</summary><ul role="list">${memberRows}</ul>
          </details>
        </div>
      </section>`;
      document.getElementById('top-panel').innerHTML = `<div class="wardrobe-heading"><h2>已消費</h2><button type="button" class="upload-cta" onclick="editExpense()">＋ 快速記帳</button></div>` + topHtml;
      if (refocusSummary) document.querySelector('#expense-members > summary').focus({preventScroll: true});

      const types=[...new Set(data.items.map(i=>i.type).filter(Boolean))];
      reviewTools(expFilter,renderExpenses,[
        filterGroup('payer','付款人','全部付款人',MEMBERS.map(m=>[m,m+' 付款'])),
        filterGroup('type','消費類型','全部類型',types)
      ],'payer');

      const filtered = data.items.filter(i => (expFilter.payer === 'ALL' || i.payer === expFilter.payer) && (expFilter.type === 'ALL' || i.type === expFilter.type));
      if(expFilter.payer!=='ALL'||expFilter.type!=='ALL')document.getElementById('filters').insertAdjacentHTML('beforeend',`<div class="v7-note">篩選小計 · ${filtered.length} 筆 · NT$ ${money(filtered.reduce((s,i)=>s+i.twd,0))}</div>`);
      if (!filtered.length) {
        document.getElementById('app').innerHTML = '<div class="state-box">沒有符合篩選的消費紀錄。</div>';
        return;
      }
      const byDate = new Map();
      for (const item of filtered) {
        const date = item.date || '';
        if (!byDate.has(date)) byDate.set(date, []);
        byDate.get(date).push(item);
      }
      const dates = [...byDate.keys()].sort((a,b) => b.localeCompare(a));
      document.getElementById('app').innerHTML = dates.map(date => `<section class="expense-date-group" aria-label="${esc(date || '未填日期')}的消費">
        <div class="region-header"><h2 class="region-title">${date ? `<time datetime="${esc(date)}">${esc(date)}</time>` : '未填日期'}</h2><span class="region-count">${byDate.get(date).length} 筆</span></div><div class="exp-list">` + byDate.get(date).map(i => {
        const st = getCatStyle(i.type);
        return `
          <article class="exp-card" data-record-id="${esc(i.id)}">
            <div class="exp-left">
              <div class="tags"><span class="tag" style="background:${st.bg};color:${st.text};">${esc(i.type)}</span>${i.card ? `<span class="tag">💳 ${esc(i.card)}</span>` : ''}</div>
              <h3 class="card-title" style="margin-bottom:4px;">${esc(i.title)}</h3>
              <div class="exp-meta">付款：<strong>${esc(i.payer || '—')}</strong> · 分攤：${esc(i.split || '—')}</div>
            </div>
            <div class="exp-actions">${cardMenuButton('expenses',i.id,i.title)}</div>
            ${attachmentStatus('expenses',i.id)}
            <div class="exp-money"><div class="price-main">NT$ ${money(i.twd)}</div>${i.cad > 0 ? `<div class="price-sub">$${i.cad.toLocaleString()} CAD</div>` : ''}</div>
          </article>`;
      }).join('') + '</div></section>').join('');
    }

    function shortRegionName(full) {
      let s = String(full || '');
      const ci = s.indexOf('：'); if (ci !== -1) s = s.slice(ci + 1);
      const pi = s.indexOf('｜'); if (pi !== -1) s = s.slice(0, pi);
      return s.trim() || full;
    }

    function getLinkLabel(url, tabKey) {
      const u = String(url || '').toLowerCase();
      if (u.includes('booking.com')) return 'Booking.com';
      if (u.includes('agoda.com')) return 'Agoda';
      if (u.includes('airbnb.')) return 'Airbnb';
      if (u.includes('expedia.') || u.includes('hotels.com')) return '訂房網';
      if (u.includes('klook.com')) return 'Klook';
      if (u.includes('kkday.com')) return 'KKday';
      if (u.includes('google.com/maps') || u.includes('maps.app.goo.gl')) return 'Google 地圖';
      return tabKey === 'hotel' ? '前往訂房／官網' : '開啟連結';
    }

    function setTripFilter(key, val) { tripFilter[key] = val; renderTripTab(); }
    function tripMatchesStatus(id) {
      if(tripFilter.schedule==='planned'&&!scheduledDays(id))return false;
      if(tripFilter.schedule==='unplanned'&&scheduledDays(id))return false;
      const vote=tripFilter.vote;
      if(!vote||vote==='ALL')return true;
      const choice=rec('votes',id+'-'+V7.memberId());
      if(vote==='unvoted')return !choice||choice.deleted;
      if(vote==='mine')return !choice?.deleted&&choice?.choice==='yes';
      return vote==='everyone'&&voteCounts(id).yes===M.members.length;
    }
    function getFilteredTripItems() {
      const data = cache[currentTab];
      if (!data) return [];
      return data.items.map((item, idx) => ({ ...item, idx })).filter(item =>
        (tripFilter.region === 'ALL' || item.regionShort === tripFilter.region) &&
        (tripFilter.category === 'ALL' || item.category === tripFilter.category) &&
        (!tripFilter.onlyChecked || item.checked) && tripMatchesStatus(item.id)
      );
    }

    function buildPriceHtml(item) {
      if (item.cad > 0) return `<span class="price-main">$${item.cad.toLocaleString()} CAD</span><span class="price-sub">${item.twd>0?'約 NT$ '+money(item.twd):'台幣待換算'}</span>`;
      if (item.twd > 0) return `<span class="price-main">NT$ ${money(item.twd)}</span><span class="price-sub">台幣報價</span>`;
      return tripMode(item)==='free'?'<span class="price-free">免費</span>':'<span class="price-sub">價格待確認</span>';
    }

    function buildMetaHtml(item) {
      const m = [];
      if (item.time) m.push(`<div class="meta-item"><span class="meta-icon">🕒</span><span>${esc(item.time)}</span></div>`);
      if (item.address) m.push(`<div class="meta-item"><span class="meta-icon">📍</span><span>${esc(item.address)}</span></div>`);
      if (item.feature) m.push(`<div class="meta-item"><span class="meta-icon">✨</span><span>${esc(item.feature)}</span></div>`);
      if (tripNote(item.note,item.priceMode)) m.push(`<div class="meta-item"><span class="meta-icon">📝</span><span>${esc(tripNote(item.note,item.priceMode))}</span></div>`);
      return m.length ? `<div class="meta-list">${m.join('')}</div>` : '';
    }

    function tripCardReactions(id) {
      const counts = voteCounts(id), choices = VOTE_OPTIONS.filter(([choice]) => counts[choice] > 0);
      if (!choices.length) return '';
      return `<span class="trip-reaction-stack" role="img" aria-label="旅伴意願：${choices.map(([,emoji,label])=>label).join('、')}">${choices.map(([,emoji,label])=>`<span class="trip-reaction-bubble" aria-hidden="true" title="${label}">${emoji}</span>`).join('')}</span>`;
    }

    // The heading and its amount share one disclosure button and one keyboard stop.
    function showAmountNote(open) {
      const note = document.getElementById('amount-note');
      if (!note) return;
      if (open === undefined) open = note.hidden;
      note.hidden = !open;
      document.getElementById('amount-trigger').setAttribute('aria-expanded',String(open));
    }
    function dismissAmountNote(event) {
      if (!event.target.closest('.amount-help, #amount-note')) showAmountNote(false);
    }
    document.addEventListener('pointerdown',dismissAmountNote,true);
    document.addEventListener('focusin',dismissAmountNote);
    document.addEventListener('keydown',event => {
      if (event.key === 'Escape') showAmountNote(false);
    });

    function renderTripTab() {
      const data = cache[currentTab];
      if (!data) return;
      const focusedMenu = document.activeElement?.dataset.cardMenu === currentTab ? document.activeElement.dataset.recordId : '';
      if(tripFilter.region!=='ALL'&&!data.items.some(i=>i.regionShort===tripFilter.region))tripFilter.region='ALL';
      if(tripFilter.category!=='ALL'&&!data.items.some(i=>i.category===tripFilter.category&&(tripFilter.region==='ALL'||i.regionShort===tripFilter.region)))tripFilter.category='ALL';
      const filtered = getFilteredTripItems();
      const selected = filtered.filter(i => i.checked);
      const waiting=selected.filter(i=>!i.twd&&tripMode(i)!=='free').length;
      const totalTwd = selected.reduce((s, i) => s + i.twd, 0);
      const unit = TAB_CONFIG[currentTab].unit || '項';
      // Direct click handlers keep taps on the numeric table cell reliable on iOS.
      const amountControl = waiting ? ' class="amount-help" onclick="showAmountNote()"' : '';
      const amountCell = value => `<small>NT$</small> <span>${money(value).replace(/,/g, ',<wbr>')}</span>`;
      document.getElementById('top-panel').innerHTML = `
        <div class="planning-costs">
        <table class="planning-summary" aria-label="${esc(TAB_CONFIG[currentTab].label)}規劃統計">
          <colgroup><col><col><col></colgroup>
          <thead><tr>
            <th scope="col">已預排</th>
            <th scope="col"${amountControl}>${waiting?
              '<button type="button" id="amount-trigger" aria-expanded="false" aria-controls="amount-note" aria-describedby="amount-note">總金額<span class="amount-asterisk" aria-hidden="true">*</span></button>':'總金額'}</th>
            <th scope="col">平均每人</th>
          </tr></thead>
          <tbody><tr>
            <td>${selected.length} <small>${esc(unit)}</small></td>
            <td${amountControl}>${amountCell(totalTwd)}</td>
            <td>${amountCell(totalTwd / 4)}</td>
          </tr></tbody>
        </table>
        ${waiting?`<div role="tooltip" id="amount-note" hidden>${waiting} 項價格待確認或換算，尚未計入總金額。</div>`:''}
        </div>`;

      const regions=[...new Set(data.items.map(i=>i.regionShort).filter(Boolean))];
      const categories=[...new Set(data.items.map(i=>i.category).filter(Boolean))];
      reviewTools(tripFilter,renderTripTab,[
        filterGroup('region','地區','全部地區',regions),
        filterGroup('category','類別','全部類別',categories),
        filterGroup('vote','旅伴意願','不限意願',[['everyone','大家都想去'],['mine','我想去'],['unvoted','我尚未投票']]),
        filterGroup('schedule','總行程','不限安排',[['planned','已安排'],['unplanned','尚未安排']])
      ],'region',[['onlyChecked','已預排']]);

      if (!filtered.length) { document.getElementById('app').innerHTML = '<div class="state-box">這個篩選條件下目前沒有項目</div>'; return; }

      const grouped = {};
      filtered.forEach(i => { if (!grouped[i.region]) grouped[i.region] = []; grouped[i.region].push(i); });
      let html = '';
      for (const [region, list] of Object.entries(grouped)) {
        html += `<div class="region-section"><div class="region-header"><h2 class="region-title"><span class="region-dot"></span>${esc(shortRegionName(region))}</h2><span class="region-count">已預排 ${list.filter(i => i.checked).length} / ${list.length}</span></div><div class="card-grid">`;
        list.forEach(item => {
          const hasImg = item.images.length > 0;
          const catSt = item.category ? getCatStyle(item.category) : null;
          const scheduled = scheduledDays(item.id);
          html += `
            <article class="card trip-list-card swipe-card ${item.checked ? 'is-checked' : 'is-unchecked'} ${hasImg ? 'has-gallery' : ''}" data-swipe-kind="${currentTab}" data-record-id="${esc(item.id)}">
              ${cardSwipeActions(currentTab,item.id,item.name)}<div class="swipe-content trip-list-surface">
              ${cardMenuButton(currentTab,item.id,item.name)}
              <div class="trip-list-main">
                ${hasImg ? `<button type="button" class="thumb-wrap trip-photo-trigger" aria-label="查看${esc(item.name)}的照片" onclick="openTripPhotos('${currentTab}','${escAttr(item.id)}',0,this)"><img class="thumb" src="${esc(item.images[0])}" loading="lazy" referrerpolicy="no-referrer" alt="" onerror="this.style.display='none';this.parentElement.classList.add('thumb-missing')">${item.images.length > 1 ? `<span class="thumb-badge">${item.images.length} 張</span>` : ''}${tripCardReactions(item.id)}</button>` : `<div class="thumb-wrap thumb-missing"><span>${currentTab==='food'?'🍽️':currentTab==='hotel'?'🏠':'✧'}</span>${tripCardReactions(item.id)}</div>`}
                <div class="card-content trip-detail-trigger" role="button" tabindex="0" aria-label="查看${esc(item.name)}的詳細資訊" onclick="openTripLightbox(${item.idx})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();openTripLightbox(${item.idx})}">
                  ${scheduled?`<div class="scheduled-label">${linkedStatus('已排',scheduled)}</div>`:''}
                  <div class="tags">${item.category ? `<span class="tag" style="background:${catSt.bg};color:${catSt.text};">${esc(item.category)}</span>` : ''}${item.nights ? `<span class="tag tag-night">${esc(item.nights)} 晚</span>` : ''}</div>
                  <h3 class="card-title">${esc(item.name)}</h3>
                  <div class="trip-preview-meta">${esc(item.time || item.address || item.feature || '')}</div>
                  <div class="trip-card-bottom"><div class="trip-inline-price">${buildPriceHtml(item)}</div></div>
                </div>
              </div>
              <div class="trip-list-actions"><button class="select-btn ${item.checked ? 'checked' : ''}" aria-pressed="${item.checked}" onclick="onToggleTrip(${item.idx})">${item.checked ? '✓ 已預排' : '＋ 預排'}</button></div>
              </div>
            </article>`;
        });
        html += '</div></div>';
      }
      document.getElementById('app').innerHTML = html;
      // Keep the keyboard on the same menu trigger when it still exists.
      if (focusedMenu) [...document.querySelectorAll('#app [data-card-menu]')].find(button => button.dataset.recordId === focusedMenu)?.focus({preventScroll:true});
    }

    function setWFilter(key, val) { wFilter[key] = val; renderWardrobe(); }
    function wardrobeCreatedLabel(value) {
      const text = String(value || '').trim();
      const parts = /^(?:\d{4}[-/])?(\d{1,2})[-/](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/.exec(text);
      if (!parts) return text.replace(/(\d{1,2}:\d{2}):\d{2}(?:\.\d+)?/g,'$1');
      return `${parts[1].padStart(2,'0')}/${parts[2].padStart(2,'0')}${parts[3]?` ${parts[3].padStart(2,'0')}:${parts[4]}`:''}`;
    }

    function wardrobeUploadStatus(item, upload) {
      const labels = {waiting:'照片待上傳', uploading:'照片上傳中', retry:'照片等待重試', failed:'照片上傳失敗'};
      const canRetry = upload.state === 'retry' || upload.state === 'failed';
      const canCancel = upload.state === 'failed' && upload.canCancel === true;
      const detail = canRetry && upload.message ? `<small>${esc(upload.message)}</small>` : '';
      return `<div class="w-upload-status" data-upload-state="${esc(upload.state)}">
        <span role="status">${labels[upload.state] || labels.waiting}${detail}</span>
        ${canRetry ? `<div class="w-upload-actions">
          <button type="button" class="w-upload-retry" aria-label="重試上傳${esc(item.name)}的照片" onclick="V7.retryWardrobePhoto('${escAttr(item.id)}')">重試</button>
          ${canCancel ? `<button type="button" class="w-upload-cancel" aria-label="取消上傳${esc(item.name)}的照片" onclick="V7.cancelWardrobePhoto('${escAttr(item.id)}')">取消上傳</button>` : ''}
        </div>` : ''}
      </div>`;
    }

    function renderWardrobe() {
      const items = cache.wardrobe || [];
      document.getElementById('top-panel').replaceChildren();
      const cats=[...new Set(items.map(i=>i.category).filter(Boolean))];
      const owners=MEMBERS.map(m=>[m,m+' 帶的 ('+items.filter(i=>i.owner===m).length+')']);
      reviewTools(wFilter,renderWardrobe,[
        filterGroup('owner','衣物擁有者','全部衣服 ('+items.length+')',owners),
        filterGroup('cat','衣物類別','全部類別',cats)
      ],'owner',[['onlyBorrowed','我有借穿']]);

      const list = items.filter(item => (wFilter.owner === 'ALL' || item.owner === wFilter.owner) && (wFilter.cat === 'ALL' || item.category === wFilter.cat) && (!wFilter.onlyBorrowed || (item.borrowers || []).includes(currentUser)));
      if (!list.length) { document.getElementById('app').innerHTML = items.length?`<div class="state-box">沒有符合條件的衣物。<button class="mini-btn" onclick="wFilter={owner:'ALL',cat:'ALL',onlyBorrowed:false};renderWardrobe()">清除篩選</button></div>`:'<div class="state-box">目前還沒有衣物，點上方「＋ 上傳我的衣服」來分享第一件吧！</div>'; return; }

      const inBag = new Set(active('packing').filter(row=>row.owner===V7.memberId()&&row.clothingId).map(row=>row.clothingId));
      document.getElementById('app').innerHTML = '<div class="wardrobe-grid">' + list.map(item => {
        const catSt = getCatStyle(item.category);
        const isOwner = item.owner === currentUser;
        const isBorrowed = (item.borrowers || []).includes(currentUser);
        const pending = isOwner ? V7.wardrobePhoto(item.id) : null;
        const photo = tripPhotoSources('wardrobe',item)[0];
        const borrowersHtml = (item.borrowers && item.borrowers.length) ? `<span>一起穿：</span>` + item.borrowers.map(b => `<span class="borrower-tag">${esc(b)}</span>`).join('') : `<span>目前還沒人登記一起穿</span>`;
        const footerHtml = isOwner
          ? pending ? wardrobeUploadStatus(item,pending) : `<span class="w-mine-tag">👑 ${esc(currentUser)} 帶的</span>`
          : `<button class="select-btn full ${isBorrowed ? 'checked' : ''}" onclick="onToggleWear('${escAttr(item.id)}')">${isBorrowed ? '✓ 我也要穿（已登記）' : '🤝 我要一起穿'}</button>`;
        return `
          <article class="w-card" data-record-id="${esc(item.id)}">
            ${photo || item.fileId ? `<button type="button" class="w-photo-trigger" aria-label="查看${esc(item.name)}的照片" onclick="openWardrobeLightbox('${escAttr(item.id)}',this)"></button>` : ''}
            ${isOwner ? `<div class="w-card-menu">${cardMenuButton('wardrobe',item.id,item.name)}</div>` : ''}
            <div class="w-photo-box">
              ${photo ? `<img class="w-photo" src="${esc(photo)}" alt="${esc(item.name)}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'"><div class="w-photo-empty" style="display:none" aria-label="照片暫時無法載入">🧥</div>` : `<div class="w-photo-empty">🧥</div>`}
              <span class="w-owner-badge">${esc(item.owner)} 帶的</span>
            </div>
            <div class="w-body">
              <div>
                <div class="tags"><span class="tag" style="background:${catSt.bg};color:${catSt.text};">${esc(item.category)}</span>${item.createdAt ? `<span class="tag w-created-at">${esc(wardrobeCreatedLabel(item.createdAt))}</span>` : ''}</div>
                <h3 class="card-title">${esc(item.name)}</h3>
                ${item.note ? `<div class="meta-list"><div class="meta-item"><span class="meta-icon">📝</span><span>${esc(item.note)}</span></div></div>` : ''}
              </div>
              <div><div class="w-borrowers">${borrowersHtml}</div>
                ${inBag.has(item.id)?'<span class="in-my-packing">✓ 已加入行李</span>':''}
                <div class="w-footer">${footerHtml}</div></div>
            </div>
          </article>`;
      }).join('') + '</div>';
    }

    function showToast(msg,undoDelete,duration) { const t = document.getElementById('toast'); const message=String(msg);const kind=/失敗|錯誤|無法|未儲存|請重新/.test(message)?'error':/正在|同步保存中|刪除中|處理中|上傳中|匯入中/.test(message)?'busy':/✓|成功|已保存|已更新|已同步|已儲存|已刪除|已移除/.test(message)?'success':'info';
      const paths={error:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3h.01"/>',busy:'<path d="M21 12a9 9 0 1 1-9-9"/>',success:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10h.01"/>'};
      t.dataset.kind=kind;t.innerHTML='<span class="toast-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[kind]+'</svg></span><span class="toast-message"></span>';t.querySelector('.toast-message').textContent=message.replace(/^✓\s*/, '');t.classList.add('show');clearTimeout(window._toastTimer);if(undoDelete){
        const button=document.createElement('button');button.className='mini-btn';button.textContent='復原';
        button.onclick=()=>{
          if(button.disabled)return;
          button.disabled=true;t.classList.remove('show');clearTimeout(window._toastTimer);
          undoDelete();
        };t.append(button);
      }
      window._toastTimer=setTimeout(()=>t.classList.remove('show'),duration??(undoDelete?6500:kind==='error'?4000:2200)); }
    function showError(err) { document.getElementById('app').innerHTML = `<div class="state-box error">⚠️ ${esc(err.message || err)}</div>`; }
    function esc(str) { return String(str).replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }
    function escAttr(str) { return esc(String(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\r/g, '\\r').replace(/\n/g, '\\n').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')); }

    const DRAG_GRIP = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="5" r="1.7"/><circle cx="15" cy="5" r="1.7"/><circle cx="9" cy="12" r="1.7"/><circle cx="15" cy="12" r="1.7"/><circle cx="9" cy="19" r="1.7"/><circle cx="15" cy="19" r="1.7"/></svg>';
    let planDrag = null, dragSaving = false, planWriteCount = 0, dragClickBlock = 0;
    function guardPlanWrite(){if(dragSaving){showToast('行程正在同步，請稍後再操作');return false;}return true;}
    function clearPlanDrop(){document.querySelectorAll('.drop-before,.drop-after,.drop-empty').forEach(el=>el.classList.remove('drop-before','drop-after','drop-empty'));}
    function planDragTarget(d){
      clearPlanDrop();
      const el=document.elementFromPoint(d.x,d.y),block=el?.closest('.slot-block[data-slot]');
      if(!block){d.target=null;return;}
      const slot=block.dataset.slot, cards=[...block.querySelectorAll('.it-card[data-plan-index]')].filter(c=>c!==d.card);
      const next=cards.find(c=>d.y<c.getBoundingClientRect().top+c.getBoundingClientRect().height/2);
      d.target={slot,before:next?Number(next.dataset.planIndex):null};
      if(next)next.classList.add('drop-before');else if(cards.length)cards[cards.length-1].classList.add('drop-after');else block.querySelector('.slot-drop-list').classList.add('drop-empty');
    }
    function planDragFrame(){const d=planDrag;if(!d?.started)return;
      const top=(document.querySelector('.topbar')?.getBoundingClientRect().bottom||0)+12;
      const bottom=(document.querySelector('.bottom-nav')?.getBoundingClientRect().top||innerHeight)-12;
      let speed=0;if(d.y<top+46)speed=-Math.min(15,(top+46-d.y)*.3);else if(d.y>bottom-46)speed=Math.min(15,(d.y-bottom+46)*.3);
      if(speed){window.scrollBy(0,speed);planDragTarget(d);}d.raf=requestAnimationFrame(planDragFrame);
    }
    function planDragDown(e){ if(V7.readOnly)return;const handle=e.target.closest('.drag-handle');if(!handle||e.button!==0||planDrag||currentTab!=='itinerary')return;
      if(dragSaving||planWriteCount){e.preventDefault();showToast('行程正在同步，請稍後再拖曳');return;}
      const card=handle.closest('.it-card'),rect=card.getBoundingClientRect();
      planDrag={handle,card,initialOrder:planOrderStamp(plannerMap[selectedDayKey]),idx:Number(card.dataset.planIndex),day:selectedDayKey,id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,rect,started:false,target:null,raf:0};
      handle.setPointerCapture(e.pointerId);
    }
    function planDragMove(e){const d=planDrag;if(!d||e.pointerId!==d.id)return;d.x=e.clientX;d.y=e.clientY;
      if(!d.started){if(Math.hypot(d.x-d.startX,d.y-d.startY)<6)return;d.started=true;d.ghost=d.card.cloneNode(true);d.ghost.classList.add('drag-ghost');d.ghost.setAttribute('aria-hidden','true');d.ghost.inert=true;d.ghost.style.width=d.rect.width+'px';document.body.append(d.ghost);d.card.classList.add('drag-source');document.body.classList.add('dragging-plan');d.raf=requestAnimationFrame(planDragFrame);}
      e.preventDefault();d.ghost.style.left=Math.max(8,Math.min(innerWidth-d.rect.width-8,d.rect.left+d.x-d.startX))+'px';d.ghost.style.top=(d.rect.top+d.y-d.startY)+'px';planDragTarget(d);
    }
    function finishPlanDrag(e,cancel=false){const d=planDrag;if(!d||(e&&e.pointerId!==d.id))return;planDrag=null;try{if(d.handle.hasPointerCapture(d.id))d.handle.releasePointerCapture(d.id);}catch(_){}
      cancelAnimationFrame(d.raf);clearPlanDrop();d.ghost?.remove();d.card.classList.remove('drag-source');document.body.classList.remove('dragging-plan');
      if(!d.started)return;dragClickBlock=Date.now()+350;if(!cancel&&d.target&&d.day===selectedDayKey&&currentTab==='itinerary')applyPlanDrop(d);
    }
    function onDragHandleClick(e,day,idx){e.stopPropagation();if(Date.now()<dragClickBlock)return;openEditSheet(day,idx);}

    document.addEventListener('pointerdown',planDragDown);document.addEventListener('pointermove',planDragMove,{passive:false});document.addEventListener('pointerup',e=>finishPlanDrag(e));document.addEventListener('pointercancel',e=>finishPlanDrag(e,true));document.addEventListener('lostpointercapture',e=>finishPlanDrag(e,true));window.addEventListener('blur',()=>finishPlanDrag(null,true));


    const EDIT_PENCIL_ICON='<svg class="ui-icon edit-pencil-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m4 16 13-13a2.83 2.83 0 0 1 4 4L8 20l-5 1z"/><path d="m14.5 5.5 4 4"/></svg>';
    const ATTACH_ICON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.4 11.6-8.9 8.9a6 6 0 0 1-8.5-8.5l9.4-9.4a4 4 0 0 1 5.7 5.7l-9.4 9.4a2 2 0 0 1-2.8-2.8l8.5-8.5"/></svg>';

// Keep overflow cues tied to the actual scroll range after filtering or resize.
function filterEdges(row){
 row.classList.toggle('more-left',row.scrollLeft>1);
 row.classList.toggle('more-right',row.scrollWidth>row.clientWidth+row.scrollLeft+1);
}
const filterBar=document.getElementById('filters');
function updateFilterEdges(){
 filterBar.querySelectorAll('.filter-row').forEach(row=>{
  // A refreshed ticket category rail should still show the active chip.
  const activeChip=row.querySelector('.chip.active');
  if(activeChip){
   const chip=activeChip.getBoundingClientRect(),box=row.getBoundingClientRect();
   if(chip.left<box.left||chip.right>box.right)row.scrollLeft+=chip.left-box.left-(box.width-chip.width)/2;
  }
  filterEdges(row);
 });
}
filterBar.addEventListener('scroll',e=>{if(e.target.matches('.filter-row'))filterEdges(e.target)},true);
new MutationObserver(updateFilterEdges).observe(filterBar,{childList:true,subtree:true});
window.addEventListener('resize',updateFilterEdges);

/* Keep the calendar and navigation responsive to text-only zoom. */
(() => {
  const probe = document.createElement('span');
  probe.className = 'ca-font-probe';
  probe.setAttribute('aria-hidden', 'true');
  probe.textContent = 'M';
  document.body.append(probe);
  const root = document.documentElement;
  const measure = () => {
    const size = Math.max(probe.getBoundingClientRect().height, parseFloat(getComputedStyle(probe).fontSize));
    root.classList.toggle('large-type', size >= 20);
    root.classList.toggle('xl-type', size >= 26.4);
    centerCalendarDay();
  };
  measure();
  if (window.ResizeObserver) new ResizeObserver(measure).observe(probe);
  else window.addEventListener('resize', measure);
})();
