/* =========================================================
 * admin.js — 管理後台（A-01 ～ A-08，對應 DFD 5.0 站點與設備管理）
 * ========================================================= */

const main = document.getElementById('main');
const side = document.getElementById('side');
const PAGES = [
  ['dashboard', 'dashboard', '營運儀表板'],
  ['stations', 'station', '站點與庫存'],
  ['umbrellas', 'umbrella', '雨傘管理'],
  ['dispatch', 'truck', '庫存調度'],
  ['issues', 'wrench', '異常處理'],
  ['rentals', 'receipt', '租借與付款紀錄'],
  ['rates', 'settings', '費率設定']
];
let ui = { umbFilter: 'ALL', umbSearch: '', issueTab: 'EQUIPMENT', rentalFilter: 'ALL', rentalSearch: '', rentalTab: 'RENTAL', dispatchTo: '' };

function adminSession() { return Store.getSession().adminId; }
function adminGo(p) { if (location.hash === '#/' + p) renderAdmin(); else location.hash = '/' + p; }
const sName = (id) => id ? Q.station(id).name : '倉庫備品';

function statusTag(type, key) {
  const map = {
    umbrella: { AVAILABLE: 'success', RENTED: 'primary', MAINTENANCE: 'warn', LOST: 'danger', SPARE: 'gray', SCRAPPED: 'gray' },
    rental: { ACTIVE: 'primary', RETURNED: 'success', LOST: 'danger' },
    maint: { PENDING: 'warn', RESOLVED: 'success' }
  };
  const label = type === 'umbrella' ? (LABELS.umbrellaStatus[key] || '報廢') : type === 'rental' ? LABELS.rentalStatus[key] : LABELS.maintStatus[key];
  return `<span class="tag tag-${map[type][key]}">${label}</span>`;
}

/* =========================================================
 * A-01 登入
 * ========================================================= */
function viewAdminLogin() {
  document.body.classList.add('login-mode');
  document.getElementById('shell').innerHTML = `
  <div class="login-wrap">
    <div class="login-panel">
      <div class="lp-brand">${icon('umbrella', 26)}<div><b>傘享政大</b><small>營運管理後台</small></div></div>
      <h1>管理者登入</h1>
      <p class="muted">系統管理人員（DFD E4）專用</p>
      <form id="f" novalidate>
        <div class="field"><label>帳號</label><input class="input" id="acc" placeholder="admin" autocomplete="username"></div>
        <div class="field"><label>密碼</label><input class="input" id="pw" type="password" placeholder="admin" autocomplete="current-password"></div>
        <div class="field-err hidden" id="err"></div>
        <button class="btn btn-primary btn-block">登入後台</button>
      </form>
      <button class="link-btn" id="fill">${icon('sparkle', 14)} 填入展示帳號（admin / admin）</button>
    </div>
    <div class="login-art">
      <div class="la-inner">
        <h2>即時掌握 8 個站點<br>120 把雨傘的狀態</h2>
        <ul><li>${icon('dashboard', 18)} 營運儀表板與報表</li><li>${icon('truck', 18)} 低庫存警示與調度建議</li><li>${icon('wrench', 18)} 設備故障與雨傘維修</li></ul>
      </div>
    </div>
  </div>`;
  const acc = document.getElementById('acc'), pw = document.getElementById('pw'), err = document.getElementById('err');
  document.getElementById('fill').onclick = () => { acc.value = 'admin'; pw.value = 'admin'; };
  document.getElementById('f').onsubmit = (e) => {
    e.preventDefault();
    const r = Admin.login(acc.value.trim(), pw.value);
    if (!r.ok) { err.innerHTML = icon('alert', 15) + r.error; err.classList.remove('hidden'); return; }
    Store.setSession({ ...Store.getSession(), adminId: r.admin.admin_id });
    location.reload();
  };
}

/* =========================================================
 * 版面
 * ========================================================= */
function renderSide(page) {
  const pending = DB.maintenance.filter(m => m.status === 'PENDING').length + DB.rentals.filter(r => Q.isOverdue(r)).length;
  side.querySelector('nav').innerHTML = PAGES.map(([id, ic, label]) => `
    <a class="nav-item ${page === id ? 'on' : ''}" href="#/${id}">${icon(ic, 19)}<span>${label}</span>${id === 'issues' && pending ? `<i class="nav-badge">${pending}</i>` : ''}</a>`).join('');
}
function topbar(title, sub) {
  const a = DB.admins.find(x => x.admin_id === adminSession());
  return `<header class="a-top">
    <div><h1>${title}</h1>${sub ? `<p class="muted">${sub}</p>` : ''}</div>
    <div class="a-top-right">
      <span class="a-clock">${icon('clock', 16)}<span class="num" data-clock>${formatDateTime(now())}</span>${DB.meta.timeOffset ? '<span class="tag tag-accent">已快轉</span>' : ''}</span>
      <span class="a-user"><span class="a-avatar">管</span>${a ? a.name : ''}</span>
      <button class="icon-btn" id="logout" title="登出">${icon('logout', 18)}</button>
    </div>
  </header>`;
}
function bindTop() {
  const b = main.querySelector('#logout');
  if (b) b.onclick = () => { const s = Store.getSession(); delete s.adminId; Store.setSession(s); location.reload(); };
}
function kpi(label, value, sub, ic, tone = 'primary') {
  return `<div class="kpi"><div class="kpi-ic ${tone}">${icon(ic, 20)}</div><div><small>${label}</small><b class="num">${value}</b>${sub ? `<span>${sub}</span>` : ''}</div></div>`;
}

/* =========================================================
 * A-02 營運儀表板
 * ========================================================= */
function viewDashboard() {
  const d = Admin.dashboard();
  const maxR = Math.max(...d.days.map(x => x.rentals), 1);
  const statusColors = { AVAILABLE: 'var(--success)', RENTED: 'var(--primary)', MAINTENANCE: 'var(--warn)', LOST: 'var(--danger)', SPARE: 'var(--gray-300)' };
  const totalU = d.umbrellaStatus.reduce((s, x) => s + x.count, 0) || 1;
  let acc = 0;
  const donut = d.umbrellaStatus.map(x => {
    const len = x.count / totalU * 100;
    const seg = `<circle r="15.915" cx="20" cy="20" fill="none" stroke="${statusColors[x.key]}" stroke-width="6" stroke-dasharray="${len} ${100 - len}" stroke-dashoffset="${25 - acc}"/>`;
    acc += len; return seg;
  }).join('');
  const recent = [...DB.rentals].sort((a, b) => Math.max(b.borrow_time, b.return_time || 0) - Math.max(a.borrow_time, a.return_time || 0)).filter(r => r.borrow_time <= now()).slice(0, 7);
  const alerts = [];
  d.overview.forEach(s => {
    if (s.flags.includes('MAINTENANCE')) alerts.push(['danger', 'wrench', `${s.station.name}：智慧傘架故障，站點維護中`, 'issues']);
    if (s.flags.includes('LOW')) alerts.push(['warn', 'alert', `${s.station.name}：低庫存，僅剩 ${s.available} 把`, 'dispatch']);
    if (s.flags.includes('FULL')) alerts.push(['primary', 'info', `${s.station.name}：即將滿位，空位剩 ${s.free} 格`, 'dispatch']);
  });
  DB.rentals.filter(r => Q.isOverdue(r)).forEach(r => alerts.push(['danger', 'clock', `${r.rental_id}：借用已逾期 ${Math.floor((now() - r.borrow_time) / HOUR)} 小時`, 'issues']));
  const pendU = DB.maintenance.filter(m => m.status === 'PENDING' && m.target_type === 'UMBRELLA').length;
  if (pendU) alerts.push(['warn', 'umbrella', `${pendU} 把雨傘回報損壞，待維修`, 'issues']);

  main.innerHTML = `
  ${topbar('營運儀表板', '即時掌握站點庫存、借用狀況與異常事件')}
  <div class="a-body">
    <div class="kpi-grid">
      ${kpi('使用中租借', d.active, d.overdue ? `其中 ${d.overdue} 筆逾期` : '無逾期', 'umbrella')}
      ${kpi('今日借出', d.todayCount + ' 次', `近 7 日跨站歸還率 ${d.crossRate}%`, 'swap', 'success')}
      ${kpi('今日收入', 'NT$' + d.todayRevenue.toLocaleString(), '租金與賠償', 'receipt', 'accent')}
      ${kpi('在站雨傘', `${d.inStation}<small>/${d.totalUmbrellas}</small>`, `倉庫備品 ${d.spare} 把`, 'station')}
      ${kpi('低庫存站點', d.lowStations, `可借 ≤ ${RULES.lowStock} 把`, 'alert', d.lowStations ? 'warn' : 'success')}
      ${kpi('待處理異常', d.pendingIssues, '設備故障＋雨傘維修', 'wrench', d.pendingIssues ? 'danger' : 'success')}
    </div>

    <div class="grid-2-1">
      <section class="panel">
        <div class="panel-head"><h2>近 7 日借用次數與收入</h2><span class="muted small">含今日（至目前時間）</span></div>
        <div class="bars">
          ${d.days.map((x, i) => `<div class="bar-col ${i === 6 ? 'today' : ''}">
            <span class="bar-val num">${x.rentals}</span>
            <div class="bar" style="height:${Math.max(3, x.rentals / maxR * 100)}%"></div>
            <span class="bar-lab">${i === 6 ? '今日' : x.label}</span>
            <span class="bar-rev num">$${x.revenue}</span>
          </div>`).join('')}
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>雨傘狀態分布</h2><span class="muted small">共 ${totalU} 把</span></div>
        <div class="donut-wrap">
          <svg viewBox="0 0 40 40" class="donut"><circle r="15.915" cx="20" cy="20" fill="none" stroke="var(--gray-100)" stroke-width="6"/>${donut}
            <text x="20" y="19.5" text-anchor="middle" class="donut-num">${d.inStation}</text><text x="20" y="25" text-anchor="middle" class="donut-lab">在站可借</text></svg>
          <ul class="donut-legend">${d.umbrellaStatus.map(x => `<li><i style="background:${statusColors[x.key]}"></i>${LABELS.umbrellaStatus[x.key]}<b class="num">${x.count}</b></li>`).join('')}</ul>
        </div>
      </section>
    </div>

    <div class="grid-2-1">
      <section class="panel">
        <div class="panel-head"><h2>各站即時庫存</h2><a href="#/stations" class="small">站點管理 →</a></div>
        <div class="stock-list">
          ${d.overview.map(s => `<div class="stock-row ${s.open ? '' : 'down'}">
            <span class="sr-name">${s.station.name}</span>
            <div class="sr-bar">${s.open ? `<i class="sr-av" style="width:${s.available / s.capacity * 100}%"></i>` : '<i class="sr-down" style="width:100%"></i>'}</div>
            <span class="sr-num num">${s.available}<small>/${s.capacity}</small></span>
            <span class="sr-flag">${s.flags.includes('MAINTENANCE') ? '<span class="tag tag-gray">維護中</span>' : s.flags.includes('LOW') ? '<span class="tag tag-warn">低庫存</span>' : s.flags.includes('FULL') ? '<span class="tag tag-primary">即將滿位</span>' : '<span class="tag tag-success">正常</span>'}</span>
          </div>`).join('')}
        </div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>待辦提醒</h2><span class="tag ${alerts.length ? 'tag-danger' : 'tag-success'}">${alerts.length}</span></div>
        <div class="alert-list">${alerts.map(([tone, ic, text, link]) => `<a class="al-row" href="#/${link}"><span class="al-ic ${tone}">${icon(ic, 16)}</span><span>${text}</span>${icon('chevronRight', 16)}</a>`).join('') || '<p class="muted">目前沒有待辦事項</p>'}</div>
      </section>
    </div>

    <section class="panel">
      <div class="panel-head"><h2>最新借還動態</h2><a href="#/rentals" class="small">全部紀錄 →</a></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>租借編號</th><th>使用者</th><th>雨傘</th><th>借出 → 歸還</th><th>借出時間</th><th>費用</th><th>狀態</th></tr></thead>
      <tbody>${recent.map(rentalRow).join('')}</tbody></table></div>
    </section>
  </div>`;
  bindTop();
}

function rentalRow(r) {
  const u = Q.user(r.user_id);
  const cross = r.return_station_id && r.return_station_id !== r.borrow_station_id;
  const overdue = Q.isOverdue(r);
  return `<tr>
    <td class="num">${r.rental_id}</td>
    <td>${escapeHtml(u.name)} <span class="muted small">${LABELS.userType[u.user_type]}</span></td>
    <td class="num">${r.umbrella_id}</td>
    <td>${sName(r.borrow_station_id)} → ${r.return_station_id ? sName(r.return_station_id) : '<span class="muted">—</span>'} ${cross ? '<span class="tag tag-accent">跨站</span>' : ''}</td>
    <td class="num">${formatShort(r.borrow_time)}</td>
    <td class="num">NT$${r.status === 'ACTIVE' ? Q.currentFee(r) : r.fee}</td>
    <td>${overdue ? '<span class="tag tag-danger">逾期</span>' : statusTag('rental', r.status)}</td>
  </tr>`;
}

/* =========================================================
 * A-03 站點與庫存
 * ========================================================= */
function viewStations() {
  const list = Admin.stationOverview();
  main.innerHTML = `
  ${topbar('站點與庫存', '各站智慧傘架的庫存、空位與設備狀態')}
  <div class="a-body">
    <div class="station-cards">
      ${list.map(s => `<section class="panel st-panel ${s.open ? '' : 'down'}">
        <div class="stp-head">
          <div><span class="muted small num">${s.station.station_id}・${s.station.area}</span><h3>${s.station.name}</h3></div>
          ${s.open ? (s.flags.includes('LOW') ? '<span class="tag tag-warn">低庫存</span>' : s.flags.includes('FULL') ? '<span class="tag tag-primary">即將滿位</span>' : '<span class="tag tag-success">正常營運</span>') : '<span class="tag tag-danger">設備故障</span>'}
        </div>
        <p class="muted small stp-loc">${s.station.location_desc}</p>
        <div class="stp-nums"><div><b class="num">${s.available}</b><small>在站雨傘</small></div><div><b class="num">${s.free}</b><small>空位</small></div><div><b class="num">${Math.round(s.available / s.capacity * 100)}%</b><small>滿載率</small></div></div>
        <div class="mini-slots">${Array.from({ length: s.capacity }, (_, i) => `<i class="${i < s.available ? 'f' : ''}"></i>`).join('')}</div>
        <div class="stp-eq"><span>${icon('station', 15)} 智慧傘架 ${s.equipment.equipment_id}</span><span class="${s.equipment.status === 'NORMAL' ? 'ok-txt' : 'err-txt'}">${s.equipment.status === 'NORMAL' ? '● 正常' : '● 故障'}</span></div>
        <div class="stp-actions">
          ${s.equipment.status === 'NORMAL'
            ? `<button class="btn btn-sm btn-outline" data-fault="${s.station.station_id}">${icon('wrench', 15)} 回報故障</button>`
            : `<button class="btn btn-sm btn-success" data-fix="${s.station.station_id}">${icon('check', 15)} 標記已修復</button>`}
          <button class="btn btn-sm btn-ghost" data-disp="${s.station.station_id}">${icon('truck', 15)} 調度</button>
        </div>
      </section>`).join('')}
    </div>
  </div>`;
  bindTop();
  main.querySelectorAll('[data-fault]').forEach(b => b.onclick = () => faultModal(b.dataset.fault));
  main.querySelectorAll('[data-fix]').forEach(b => b.onclick = () => {
    const eq = Q.equipmentOf(b.dataset.fix);
    const m = DB.maintenance.find(x => x.equipment_id === eq.equipment_id && x.status === 'PENDING');
    if (m) Admin.resolveEquipment(m.maintenance_id, adminSession());
    else { eq.status = 'NORMAL'; Q.station(b.dataset.fix).status = 'NORMAL'; Store.save(); }
    toast(`${Q.station(b.dataset.fix).name}站已恢復營運`, 'success'); renderAdmin();
  });
  main.querySelectorAll('[data-disp]').forEach(b => b.onclick = () => { ui.dispatchTo = b.dataset.disp; adminGo('dispatch'); });
}

function faultModal(stationId) {
  modal({
    title: `回報設備故障｜${Q.station(stationId).name}`,
    body: `<div class="field"><label>故障類型</label><select class="input" id="ft"><option>傘架無法解鎖</option><option>感應器異常</option><option>網路斷線</option><option>電源異常</option><option>其他</option></select></div>
      <div class="field"><label>說明</label><textarea class="input" id="fd" placeholder="例：第 5 號傘位無法感應雨傘"></textarea></div>
      <div class="info-note">${icon('info', 16)}<span>回報後站點將改為「維護中」，使用者端會顯示灰色且無法借還，直到標記修復。</span></div>`,
    actions: [{ label: '取消' }, { label: '確認回報', cls: 'btn-danger', onClick: (el) => {
      const r = Admin.reportEquipmentFault(stationId, el.querySelector('#ft').value, el.querySelector('#fd').value, adminSession());
      toast(r.ok ? `${Q.station(stationId).name}站已設為維護中` : r.error, r.ok ? 'warn' : 'error'); renderAdmin();
    } }]
  });
}

/* =========================================================
 * A-04 雨傘管理
 * ========================================================= */
function viewUmbrellas() {
  const statuses = ['ALL', 'AVAILABLE', 'RENTED', 'MAINTENANCE', 'LOST', 'SPARE', 'SCRAPPED'];
  const count = (k) => k === 'ALL' ? DB.umbrellas.length : DB.umbrellas.filter(u => u.status === k).length;
  let list = DB.umbrellas.filter(u => ui.umbFilter === 'ALL' || u.status === ui.umbFilter);
  if (ui.umbSearch) list = list.filter(u => u.umbrella_id.toLowerCase().includes(ui.umbSearch.toLowerCase()));
  const lastRental = (id) => DB.rentals.filter(r => r.umbrella_id === id).sort((a, b) => b.borrow_time - a.borrow_time)[0];
  main.innerHTML = `
  ${topbar('雨傘管理', '每一把雨傘的狀態、位置與使用次數')}
  <div class="a-body">
    <section class="panel">
      <div class="toolbar">
        <div class="filter-chips">${statuses.filter(k => k !== 'SCRAPPED' || count(k)).map(k => `<button class="fchip ${ui.umbFilter === k ? 'on' : ''}" data-f="${k}">${k === 'ALL' ? '全部' : LABELS.umbrellaStatus[k] || '報廢'}<b class="num">${count(k)}</b></button>`).join('')}</div>
        <div class="search">${icon('search', 16)}<input id="q" placeholder="搜尋雨傘編號" value="${escapeHtml(ui.umbSearch)}"></div>
      </div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>雨傘編號</th><th>狀態</th><th>所在站點</th><th>傘位</th><th>累計使用</th><th>最近一次借用</th></tr></thead>
      <tbody>${list.map(u => { const lr = lastRental(u.umbrella_id); return `<tr>
        <td class="num"><b>${u.umbrella_id}</b></td><td>${statusTag('umbrella', u.status)}</td>
        <td>${u.station_id ? Q.station(u.station_id).name : u.status === 'RENTED' && lr ? `<span class="muted">${escapeHtml(Q.user(lr.user_id).name)} 借用中</span>` : '<span class="muted">—</span>'}</td>
        <td class="num">${u.slot_no || '—'}</td><td class="num">${u.use_count} 次</td><td class="num muted">${lr ? formatShort(lr.borrow_time) : '—'}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted center">沒有符合的雨傘</td></tr>'}</tbody></table></div>
    </section>
  </div>`;
  bindTop();
  main.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { ui.umbFilter = b.dataset.f; viewUmbrellas(); });
  const q = main.querySelector('#q');
  q.oninput = () => { ui.umbSearch = q.value; const pos = q.selectionStart; viewUmbrellas(); const nq = main.querySelector('#q'); nq.focus(); nq.setSelectionRange(pos, pos); };
}

/* =========================================================
 * A-05 庫存調度
 * ========================================================= */
function viewDispatch() {
  const sug = Admin.dispatchSuggestions();
  const ov = Admin.stationOverview();
  const spare = DB.umbrellas.filter(u => u.status === 'SPARE').length;
  const hist = [...DB.dispatches].sort((a, b) => b.created_at - a.created_at);
  main.innerHTML = `
  ${topbar('庫存調度', `規則：可借 ≤ ${RULES.lowStock} 把為低庫存；從在站 ≥ ${RULES.dispatchSourceMin} 把的站點調出，目的站補到 ${RULES.dispatchTarget} 把，來源站至少保留 ${RULES.dispatchKeep} 把`)}
  <div class="a-body">
    <div class="grid-2-1">
      <section class="panel">
        <div class="panel-head"><h2>${icon('sparkle', 18)} 系統調度建議</h2><span class="muted small">依目前庫存自動產生</span></div>
        ${sug.length ? sug.map((s, i) => `<div class="sug">
          <div class="sug-route"><span class="sug-st">${sName(s.from)}<small>${s.from ? `在站 ${Q.stationStats(s.from).available}` : `備品 ${spare}`}</small></span>
          <span class="sug-arrow">${icon('chevronRight', 18)}<b class="num">${s.quantity} 把</b></span>
          <span class="sug-st">${sName(s.to)}<small>在站 ${Q.stationStats(s.to).available}</small></span></div>
          <p class="muted small">${s.reason}</p>
          <button class="btn btn-sm btn-primary" data-sug="${i}">採用建議並執行</button></div>`).join('')
          : `<div class="empty-a">${icon('checkCircle', 30)}<p>目前各站庫存均衡，沒有調度建議</p></div>`}
      </section>
      <section class="panel">
        <div class="panel-head"><h2>手動調度</h2></div>
        <div class="field"><label>來源</label><select class="input" id="from"><option value="">倉庫備品（${spare} 把）</option>${ov.map(s => `<option value="${s.station.station_id}" ${s.open ? '' : 'disabled'}>${s.station.name}（在站 ${s.available}）${s.open ? '' : '－維護中'}</option>`).join('')}</select></div>
        <div class="field"><label>目的站點</label><select class="input" id="to"><option value="">請選擇</option>${ov.map(s => `<option value="${s.station.station_id}" ${ui.dispatchTo === s.station.station_id ? 'selected' : ''} ${s.open ? '' : 'disabled'}>${s.station.name}（空位 ${s.free}）${s.open ? '' : '－維護中'}</option>`).join('')}</select></div>
        <div class="field"><label>數量</label><input class="input num" id="qty" type="number" min="1" value="5"></div>
        <div class="field-err hidden" id="err"></div>
        <button class="btn btn-primary btn-block" id="go">${icon('truck', 17)} 執行調度</button>
      </section>
    </div>
    <section class="panel">
      <div class="panel-head"><h2>調度紀錄</h2></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>調度編號</th><th>來源</th><th>目的</th><th>數量</th><th>執行人員</th><th>時間</th></tr></thead>
      <tbody>${hist.map(d => `<tr><td class="num">${d.dispatch_id}</td><td>${sName(d.from_station_id)}</td><td>${sName(d.to_station_id)}</td><td class="num">${d.quantity} 把</td><td>${DB.admins.find(a => a.admin_id === d.admin_id).name}</td><td class="num">${formatDateTime(d.created_at)}</td></tr>`).join('')}</tbody></table></div>
    </section>
  </div>`;
  bindTop();
  const run = (from, to, qty) => {
    const r = Admin.dispatch(from, to, qty, adminSession());
    if (!r.ok) { const e = main.querySelector('#err'); e.innerHTML = icon('alert', 15) + r.error; e.classList.remove('hidden'); toast(r.error, 'error'); return; }
    toast(`已從${sName(from)}調度 ${qty} 把至${sName(to)}`, 'success'); ui.dispatchTo = ''; renderAdmin();
  };
  main.querySelectorAll('[data-sug]').forEach(b => b.onclick = () => { const s = sug[b.dataset.sug]; run(s.from, s.to, s.quantity); });
  main.querySelector('#go').onclick = () => run(main.querySelector('#from').value || null, main.querySelector('#to').value, main.querySelector('#qty').value);
}

/* =========================================================
 * A-06 異常處理
 * ========================================================= */
function viewIssues() {
  const eq = DB.maintenance.filter(m => m.target_type === 'EQUIPMENT').sort((a, b) => (a.status > b.status ? 1 : -1) || b.reported_at - a.reported_at);
  const um = DB.maintenance.filter(m => m.target_type === 'UMBRELLA').sort((a, b) => (a.status > b.status ? 1 : -1) || b.reported_at - a.reported_at);
  const overdue = DB.rentals.filter(r => Q.isOverdue(r));
  const lost = DB.rentals.filter(r => r.status === 'LOST');
  const pend = (l) => l.filter(m => m.status === 'PENDING').length;
  const tabs = [['EQUIPMENT', '設備故障', pend(eq)], ['UMBRELLA', '雨傘損壞回報', pend(um)], ['OVERDUE', '逾期與遺失', overdue.length + lost.filter(r => DB.payments.some(p => p.rental_id === r.rental_id && p.status === 'PENDING')).length]];
  let body = '';
  if (ui.issueTab === 'EQUIPMENT') {
    body = `<table class="tbl"><thead><tr><th>維修編號</th><th>站點／設備</th><th>故障類型</th><th>說明</th><th>回報時間</th><th>狀態</th><th></th></tr></thead><tbody>
      ${eq.map(m => { const e = DB.equipment.find(x => x.equipment_id === m.equipment_id); return `<tr><td class="num">${m.maintenance_id}</td><td>${Q.station(e.station_id).name}<br><span class="muted small num">${e.equipment_id}</span></td><td>${m.issue_type}</td><td class="muted">${escapeHtml(m.description) || '—'}</td><td class="num">${formatShort(m.reported_at)}</td><td>${statusTag('maint', m.status)}</td>
      <td>${m.status === 'PENDING' ? `<button class="btn btn-sm btn-success" data-res-eq="${m.maintenance_id}">標記已修復</button>` : `<span class="muted small">${formatShort(m.resolved_at)} 修復</span>`}</td></tr>`; }).join('') || '<tr><td colspan="7" class="muted center">沒有設備故障紀錄</td></tr>'}</tbody></table>
      <div class="hint-row">${icon('info', 15)} 要回報新的設備故障，請到「站點與庫存」頁面點選該站的「回報故障」。</div>`;
  } else if (ui.issueTab === 'UMBRELLA') {
    const opts = Admin.stationOverview().filter(s => s.open && s.free > 0).map(s => `<option value="${s.station.station_id}">${s.station.name}（空位 ${s.free}）</option>`).join('');
    body = `<table class="tbl"><thead><tr><th>維修編號</th><th>雨傘</th><th>問題類型</th><th>說明</th><th>來源</th><th>回報時間</th><th>狀態</th><th>處理</th></tr></thead><tbody>
      ${um.map(m => `<tr><td class="num">${m.maintenance_id}</td><td class="num"><b>${m.umbrella_id}</b></td><td>${m.issue_type}</td><td class="muted">${escapeHtml(m.description) || '—'}</td><td class="small">${m.rental_id ? `使用者還傘回報<br><span class="muted num">${m.rental_id}</span>` : '巡檢發現'}</td><td class="num">${formatShort(m.reported_at)}</td><td>${statusTag('maint', m.status)}</td>
      <td>${m.status === 'PENDING' ? `<div class="res-box"><select class="input input-sm" data-st="${m.maintenance_id}">${opts}</select><button class="btn btn-sm btn-success" data-restock="${m.maintenance_id}">修好上架</button><button class="btn btn-sm btn-ghost" data-spare="${m.maintenance_id}">放回倉庫</button><button class="btn btn-sm btn-ghost danger-txt" data-scrap="${m.maintenance_id}">報廢</button></div>` : `<span class="muted small">${statusTag('umbrella', Q.umbrella(m.umbrella_id).status)} ${formatShort(m.resolved_at)}</span>`}</td></tr>`).join('') || '<tr><td colspan="8" class="muted center">沒有雨傘損壞紀錄</td></tr>'}</tbody></table>`;
  } else {
    body = `<h3 class="sub-title">逾期租借（超過 ${RULES.overdueHours} 小時）</h3>
      <table class="tbl"><thead><tr><th>租借編號</th><th>使用者</th><th>聯絡資訊</th><th>雨傘</th><th>借出站</th><th>已借用</th><th>距離視為遺失</th><th>逾期通知</th></tr></thead><tbody>
      ${overdue.map(r => { const u = Q.user(r.user_id); const h = (now() - r.borrow_time) / HOUR; return `<tr><td class="num">${r.rental_id}</td><td>${escapeHtml(u.name)}</td><td class="num small">${u.campus_id || u.phone}</td><td class="num">${r.umbrella_id}</td><td>${sName(r.borrow_station_id)}</td><td class="num err-txt">${formatDuration(Math.floor(h * 60))}</td><td class="num">${formatDuration(Math.max(0, Math.ceil((RULES.lostHours - h) * 60)))}</td><td>${r.overdue_notified ? '<span class="tag tag-success">已發送</span>' : '<span class="tag tag-gray">未發送</span>'}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted center">目前沒有逾期租借</td></tr>'}</tbody></table>
      <h3 class="sub-title">遺失紀錄（超過 7 天未歸還）</h3>
      <table class="tbl"><thead><tr><th>租借編號</th><th>使用者</th><th>雨傘</th><th>借出時間</th><th>遺失賠償</th><th>付款狀態</th><th>帳號狀態</th></tr></thead><tbody>
      ${lost.map(r => { const u = Q.user(r.user_id); const p = DB.payments.find(x => x.rental_id === r.rental_id && x.payment_type === 'LOST_FEE'); return `<tr><td class="num">${r.rental_id}</td><td>${escapeHtml(u.name)}</td><td class="num">${r.umbrella_id}</td><td class="num">${formatShort(r.borrow_time)}</td><td class="num">NT$${r.fee}</td><td>${p && p.status === 'SUCCESS' ? '<span class="tag tag-success">已結清</span>' : '<span class="tag tag-danger">待付款</span>'}</td><td><span class="tag ${u.status === 'ACTIVE' ? 'tag-success' : 'tag-danger'}">${LABELS.userStatus[u.status]}</span></td></tr>`; }).join('') || '<tr><td colspan="7" class="muted center">沒有遺失紀錄</td></tr>'}</tbody></table>`;
  }
  main.innerHTML = `
  ${topbar('異常處理', '設備故障、雨傘損壞與逾期／遺失租借')}
  <div class="a-body"><section class="panel">
    <div class="tabs">${tabs.map(([k, l, n]) => `<button class="tab-a ${ui.issueTab === k ? 'on' : ''}" data-tab="${k}">${l}${n ? `<i class="nav-badge">${n}</i>` : ''}</button>`).join('')}</div>
    <div class="tbl-wrap">${body}</div>
  </section></div>`;
  bindTop();
  main.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { ui.issueTab = b.dataset.tab; viewIssues(); });
  main.querySelectorAll('[data-res-eq]').forEach(b => b.onclick = () => { Admin.resolveEquipment(b.dataset.resEq, adminSession()); toast('設備已修復，站點恢復營運', 'success'); renderAdmin(); });
  const act = (id, action) => {
    const st = main.querySelector(`[data-st="${id}"]`);
    const r = Admin.resolveUmbrella(id, action, st ? st.value : null, adminSession());
    toast(r.ok ? { RESTOCK: '雨傘已上架', SPARE: '雨傘已放回倉庫備品', SCRAP: '雨傘已報廢' }[action] : r.error, r.ok ? 'success' : 'error'); renderAdmin();
  };
  main.querySelectorAll('[data-restock]').forEach(b => b.onclick = () => act(b.dataset.restock, 'RESTOCK'));
  main.querySelectorAll('[data-spare]').forEach(b => b.onclick = () => act(b.dataset.spare, 'SPARE'));
  main.querySelectorAll('[data-scrap]').forEach(b => b.onclick = () => { if (confirm('確定要報廢這把雨傘嗎？')) act(b.dataset.scrap, 'SCRAP'); });
}

/* =========================================================
 * A-07 租借與付款紀錄
 * ========================================================= */
function viewRentals() {
  let body;
  if (ui.rentalTab === 'RENTAL') {
    let list = [...DB.rentals].filter(r => r.borrow_time <= now()).sort((a, b) => b.borrow_time - a.borrow_time);
    if (ui.rentalFilter !== 'ALL') list = list.filter(r => ui.rentalFilter === 'CROSS' ? r.return_station_id && r.return_station_id !== r.borrow_station_id : r.status === ui.rentalFilter);
    if (ui.rentalSearch) { const q = ui.rentalSearch.toLowerCase(); list = list.filter(r => [r.rental_id, r.umbrella_id, Q.user(r.user_id).name].some(x => x.toLowerCase().includes(q))); }
    const f = [['ALL', '全部'], ['ACTIVE', '使用中'], ['RETURNED', '已歸還'], ['LOST', '遺失'], ['CROSS', '跨站歸還']];
    body = `<div class="toolbar">
        <div class="filter-chips">${f.map(([k, l]) => `<button class="fchip ${ui.rentalFilter === k ? 'on' : ''}" data-rf="${k}">${l}</button>`).join('')}</div>
        <div class="search">${icon('search', 16)}<input id="rq" placeholder="搜尋編號、雨傘或使用者" value="${escapeHtml(ui.rentalSearch)}"></div>
      </div>
      <p class="muted small count-line">共 ${list.length} 筆${list.length > 150 ? '，顯示最新 150 筆' : ''}</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>租借編號</th><th>使用者</th><th>雨傘</th><th>借出 → 歸還</th><th>借出時間</th><th>使用時間</th><th>費用</th><th>狀態</th></tr></thead>
      <tbody>${list.slice(0, 150).map(r => rentalRow(r).replace('</td>\n    <td class="num">NT$', `</td><td class="num">${r.status === 'ACTIVE' ? formatDuration(Q.rentalMinutes(r)) : r.return_time ? formatDuration(durationMinutes(r.borrow_time, r.return_time)) : '—'}</td>\n    <td class="num">NT$`)).join('')}</tbody></table></div>`;
  } else {
    const list = [...DB.payments].filter(p => p.created_at <= now()).sort((a, b) => b.created_at - a.created_at);
    const sum = list.filter(p => (p.payment_type === 'CHARGE' || p.payment_type === 'LOST_FEE') && p.status === 'SUCCESS').reduce((s, p) => s + p.amount, 0);
    body = `<p class="muted small count-line">共 ${list.length} 筆交易｜實收合計 <b class="num">NT$${sum.toLocaleString()}</b>（扣款＋遺失賠償；預授權與釋放不計入收入）</p>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>付款編號</th><th>交易編號</th><th>租借編號</th><th>使用者</th><th>類型</th><th>付款方式</th><th>金額</th><th>狀態</th><th>時間</th></tr></thead>
      <tbody>${list.slice(0, 150).map(p => `<tr><td class="num">${p.payment_id}</td><td class="num small">${p.transaction_no || '—'}</td><td class="num">${p.rental_id || '—'}</td><td>${escapeHtml(Q.user(p.user_id).name)}</td>
        <td><span class="tag ${{ PREAUTH: 'tag-gray', CHARGE: 'tag-primary', RELEASE: 'tag-gray', LOST_FEE: 'tag-danger' }[p.payment_type]}">${LABELS.paymentType[p.payment_type]}</span></td>
        <td class="small">${Q.method(p.method_id) ? Q.method(p.method_id).display_name : '—'}</td><td class="num">NT$${p.amount}</td><td>${p.status === 'SUCCESS' ? '<span class="tag tag-success">成功</span>' : '<span class="tag tag-warn">待付款</span>'}</td><td class="num small">${formatShort(p.created_at)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  main.innerHTML = `
  ${topbar('租借與付款紀錄', '租借紀錄（D3）與付款紀錄（D4）')}
  <div class="a-body"><section class="panel">
    <div class="tabs"><button class="tab-a ${ui.rentalTab === 'RENTAL' ? 'on' : ''}" data-rt="RENTAL">租借紀錄</button><button class="tab-a ${ui.rentalTab === 'PAYMENT' ? 'on' : ''}" data-rt="PAYMENT">付款紀錄</button></div>
    ${body}
  </section></div>`;
  bindTop();
  main.querySelectorAll('[data-rt]').forEach(b => b.onclick = () => { ui.rentalTab = b.dataset.rt; viewRentals(); });
  main.querySelectorAll('[data-rf]').forEach(b => b.onclick = () => { ui.rentalFilter = b.dataset.rf; viewRentals(); });
  const q = main.querySelector('#rq');
  if (q) q.oninput = () => { ui.rentalSearch = q.value; const pos = q.selectionStart; viewRentals(); const n = main.querySelector('#rq'); n.focus(); n.setSelectionRange(pos, pos); };
}

/* =========================================================
 * A-08 費率設定
 * ========================================================= */
function viewRates() {
  const plans = DB.ratePlans.filter(p => p.is_active);
  const fields = [['free_minutes', '免費時間', '分鐘'], ['hourly_rate', '每小時費率', '元'], ['daily_cap', '每 24 小時上限', '元'], ['preauth_amount', '預授權金額', '元'], ['lost_fee', '遺失賠償', '元']];
  main.innerHTML = `
  ${topbar('費率設定', '修改後立即套用到新的租借；使用中的租借仍依借出當下的費率計費')}
  <div class="a-body">
    <div class="rate-cards">
      ${plans.map(p => `<section class="panel">
        <div class="panel-head"><h2>${LABELS.userType[p.user_type]}</h2><span class="tag tag-gray num">${p.plan_id}</span></div>
        ${fields.map(([k, l, u]) => `<div class="field row"><label>${l}</label><div class="unit-input"><input class="input num" type="number" min="0" data-k="${k}" value="${p[k]}"><span>${u}</span></div></div>`).join('')}
        <button class="btn btn-primary btn-block" data-save="${p.plan_id}">儲存${LABELS.userType[p.user_type]}費率</button>
      </section>`).join('')}
    </div>
    <section class="panel">
      <div class="panel-head"><h2>費率版本紀錄</h2></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>費率代號</th><th>身分</th><th>版本</th><th>免費</th><th>每小時</th><th>每日上限</th><th>預授權</th><th>狀態</th></tr></thead>
      <tbody>${DB.ratePlans.map(p => `<tr><td class="num">${p.plan_id}</td><td>${LABELS.userType[p.user_type]}</td><td class="num">v${p.version}</td><td class="num">${p.free_minutes} 分</td><td class="num">$${p.hourly_rate}</td><td class="num">$${p.daily_cap}</td><td class="num">$${p.preauth_amount}</td><td>${p.is_active ? '<span class="tag tag-success">使用中</span>' : '<span class="tag tag-gray">舊版（僅適用既有租借）</span>'}</td></tr>`).join('')}</tbody></table></div>
    </section>
  </div>`;
  bindTop();
  main.querySelectorAll('[data-save]').forEach(b => b.onclick = () => {
    const panel = b.closest('.panel');
    const vals = {}; panel.querySelectorAll('[data-k]').forEach(i => vals[i.dataset.k] = i.value);
    const r = Admin.updatePlan(b.dataset.save, vals);
    toast(r.ok ? '費率已更新，新租借立即套用' : r.error, r.ok ? 'success' : 'error'); if (r.ok) renderAdmin();
  });
}

/* =========================================================
 * 路由
 * ========================================================= */
function renderAdmin() {
  const page = (location.hash.replace('#/', '') || 'dashboard').split('/')[0];
  renderSide(page);
  const views = { dashboard: viewDashboard, stations: viewStations, umbrellas: viewUmbrellas, dispatch: viewDispatch, issues: viewIssues, rentals: viewRentals, rates: viewRates };
  (views[page] || viewDashboard)();
}

if (!adminSession()) viewAdminLogin();
else {
  window.addEventListener('hashchange', () => { renderAdmin(); main.scrollTop = 0; });
  Store.onChange(() => { if (!document.querySelector('.modal-back') && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'SELECT') renderAdmin(); });
  DemoPanel.mount(document.getElementById('demo'), { onChange: () => { runScheduledChecks(); renderAdmin(); }, compact: true });
  setInterval(() => { const c = main.querySelector('[data-clock]'); if (c) c.textContent = formatDateTime(now()); }, 1000);
  setInterval(() => { if (runScheduledChecks()) renderAdmin(); }, 15000);
  renderAdmin();
}
