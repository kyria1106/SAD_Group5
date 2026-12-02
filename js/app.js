/* =========================================================
 * app.js — 使用者端 App（U-01 ～ U-10）
 * 以網址 # 後面的路徑切換畫面，例如 #/home、#/station/S03
 * ========================================================= */

const view = document.getElementById('view');
const tabbar = document.getElementById('tabbar');
const screenEl = document.getElementById('screen');
let busy = false;           // 借還傘處理中，暫停自動重新整理畫面
let flow = {};              // 借還傘流程的暫存狀態

/* ---------- 共用 ---------- */
function session() { return Store.getSession(); }
function currentUser() { const s = session(); return s.userId ? Q.user(s.userId) : null; }
function go(path) { if (location.hash === '#' + path) render(); else location.hash = path; }
function appToast(msg, type) { toast(msg, type, screenEl); }
function appModal(opts) { return modal({ ...opts, host: screenEl }); }

function header(title, { back, right = '' } = {}) {
  return `<header class="topbar">
    ${back ? `<button class="icon-btn" data-back="${back}" aria-label="返回">${icon('chevronLeft', 22)}</button>` : '<span class="topbar-gap"></span>'}
    <h1>${title}</h1>
    <div class="topbar-right">${right || '<span class="topbar-gap"></span>'}</div>
  </header>`;
}
function bindCommon() {
  view.querySelectorAll('[data-back]').forEach(b => b.onclick = () => {
    const t = b.dataset.back; if (t === 'history') history.back(); else go(t);
  });
  view.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
}
function userTypeTag(user) {
  const cls = { STUDENT: 'tag-primary', STAFF: 'tag-accent', VISITOR: 'tag-gray' }[user.user_type];
  return `<span class="tag ${cls}">${LABELS.userType[user.user_type]}</span>`;
}
function availTag(st) {
  if (!st.open) return `<span class="tag tag-gray">${icon('wrench', 12)}維護中</span>`;
  if (st.available === 0) return '<span class="tag tag-danger">無傘可借</span>';
  if (st.available <= RULES.lowStock) return '<span class="tag tag-warn">即將借完</span>';
  return '<span class="tag tag-success">可借</span>';
}
function planText(plan) {
  return `前 ${plan.free_minutes} 分鐘免費，之後每小時 NT$${plan.hourly_rate}，每 24 小時上限 NT$${plan.daily_cap}`;
}
function feeBreakdown(minutes, plan) {
  const rows = [];
  if (minutes <= plan.free_minutes) { rows.push([`前 ${plan.free_minutes} 分鐘免費`, 0]); return rows; }
  const days = Math.floor(minutes / 1440);
  const rem = minutes - days * 1440;
  if (days > 0) rows.push([`完整 ${days} 天 × 每日上限 NT$${plan.daily_cap}`, days * plan.daily_cap]);
  else rows.push([`前 ${plan.free_minutes} 分鐘免費`, 0]);
  const billable = days === 0 ? rem - plan.free_minutes : rem;
  if (billable > 0) {
    const hrs = Math.ceil(billable / 60);
    const raw = hrs * plan.hourly_rate;
    rows.push([`計費 ${hrs} 小時 × NT$${plan.hourly_rate}`, raw]);
    if (raw > plan.daily_cap) rows.push([`單日上限 NT$${plan.daily_cap} 折抵`, plan.daily_cap - raw]);
  }
  return rows;
}

/* =========================================================
 * U-01 歡迎／選擇身分
 * ========================================================= */
function viewWelcome() {
  tabbar.classList.add('hidden');
  view.innerHTML = `
  <section class="welcome">
    <div class="welcome-hero">
      <div class="drops"><i></i><i></i><i></i><i></i><i></i><i></i></div>
      <div class="brand-mark">${icon('umbrella', 44)}</div>
      <h1>傘享政大</h1>
      <p>政大雨傘租借系統</p>
    </div>
    <div class="welcome-body">
      <ul class="feature-list">
        <li><span>${icon('pin', 18)}</span><div><b>校內 8 個站點</b><small>即時查看可借數量與空位</small></div></li>
        <li><span>${icon('clock', 18)}</span><div><b>依時間計費</b><small>前 30 分鐘免費，用多久付多少</small></div></li>
        <li><span>${icon('route', 18)}</span><div><b>跨站歸還</b><small>在任一站點都可以還傘</small></div></li>
      </ul>
      <p class="welcome-ask">請選擇您的身分</p>
      <div class="role-grid">
        <button class="role-btn" data-role="STUDENT">${icon('user', 22)}<b>政大學生</b><small>學號登入</small></button>
        <button class="role-btn" data-role="STAFF">${icon('card', 22)}<b>教職員</b><small>員工編號登入</small></button>
        <button class="role-btn" data-role="VISITOR">${icon('phone', 22)}<b>短期訪客</b><small>手機驗證</small></button>
      </div>
    </div>
  </section>`;
  view.querySelectorAll('[data-role]').forEach(b => b.onclick = () => go('/login/' + b.dataset.role));
}

/* =========================================================
 * U-02 登入（政大單一登入／訪客手機驗證）
 * ========================================================= */
function viewLogin(type) {
  tabbar.classList.add('hidden');
  if (type === 'VISITOR') return viewVisitorLogin();
  const isStudent = type === 'STUDENT';
  const demoId = isStudent ? '114306001' : 'T10023';
  view.innerHTML = `
  ${header('', { back: '/welcome' })}
  <section class="page pad">
    <div class="sso-card">
      <div class="sso-head">
        <div class="sso-logo">NCCU</div>
        <div><b>國立政治大學 單一登入</b><small>（模擬）</small></div>
      </div>
      <h2 class="login-title">${isStudent ? '學生登入' : '教職員登入'}</h2>
      <p class="muted login-sub">登入後即可借傘、還傘與查看紀錄</p>
      <form id="loginForm" novalidate>
        <div class="field">
          <label for="cid">${isStudent ? '學號' : '員工編號'}</label>
          <input class="input num" id="cid" autocomplete="username" placeholder="${isStudent ? '9 碼數字，例：114306001' : 'T 加 5 碼數字，例：T10023'}" inputmode="${isStudent ? 'numeric' : 'text'}">
        </div>
        <div class="field">
          <label for="pwd">密碼</label>
          <input class="input" id="pwd" type="password" autocomplete="current-password" placeholder="請輸入密碼">
        </div>
        <div class="field-err hidden" id="err"></div>
        <button class="btn btn-primary btn-block" type="submit">登入</button>
      </form>
      <button class="link-btn" id="fillDemo">${icon('sparkle', 14)} 填入展示帳號（${demoId}）</button>
    </div>
    <p class="fine">展示用 Prototype：密碼可任意輸入。首次登入的新帳號會自動建立並綁定預設付款方式。</p>
  </section>`;
  bindCommon();
  const cid = view.querySelector('#cid'), pwd = view.querySelector('#pwd'), err = view.querySelector('#err');
  view.querySelector('#fillDemo').onclick = () => { cid.value = demoId; pwd.value = 'demo1234'; cid.classList.remove('err'); err.classList.add('hidden'); };
  view.querySelector('#loginForm').onsubmit = (e) => {
    e.preventDefault();
    const r = Auth.loginCampus(type, cid.value, pwd.value);
    if (!r.ok) {
      err.innerHTML = icon('alert', 15) + r.error; err.classList.remove('hidden');
      cid.classList.toggle('err', r.error.includes('格式'));
      return;
    }
    Store.setSession({ userId: r.user.user_id });
    appToast(r.isNew ? '帳號建立完成，歡迎使用！' : `歡迎回來，${r.user.name}`, 'success');
    go('/home');
  };
}

function viewVisitorLogin() {
  let phone = '', code = '', stage = 'phone';
  const draw = () => {
    view.innerHTML = `
    ${header('', { back: '/welcome' })}
    <section class="page pad">
      <div class="sso-card">
        <div class="visitor-icon">${icon('phone', 26)}</div>
        <h2 class="login-title">訪客登入</h2>
        <p class="muted login-sub">${stage === 'phone' ? '輸入手機號碼，我們會傳送簡訊驗證碼' : stage === 'otp' ? `驗證碼已傳送至 ${phone}` : '第一次使用，請輸入您的姓名'}</p>
        ${stage === 'phone' ? `
          <div class="field"><label for="ph">手機號碼</label><input class="input num" id="ph" inputmode="numeric" maxlength="10" placeholder="09xxxxxxxx" value="${phone}"></div>
          <div class="field-err hidden" id="err"></div>
          <button class="btn btn-primary btn-block" id="send">取得驗證碼</button>
          <button class="link-btn" id="fillDemo">${icon('sparkle', 14)} 填入展示手機（0912345678）</button>`
        : stage === 'otp' ? `
          <div class="field"><label for="otp">6 位數驗證碼</label><input class="input num otp-input" id="otp" inputmode="numeric" maxlength="6" placeholder="••••••"></div>
          <div class="field-err hidden" id="err"></div>
          <button class="btn btn-primary btn-block" id="verify">驗證並登入</button>
          <button class="link-btn" id="resend">重新傳送驗證碼</button>`
        : `
          <div class="field"><label for="nm">姓名</label><input class="input" id="nm" placeholder="例：陳先生"></div>
          <div class="field-err hidden" id="err"></div>
          <div class="info-note">${icon('info', 16)}<span>訪客借傘時會預先授權 NT$300（不會扣款），歸還後依實際費用扣款並釋放授權。</span></div>
          <button class="btn btn-primary btn-block" id="reg">完成註冊</button>`}
      </div>
    </section>`;
    bindCommon();
    const err = view.querySelector('#err');
    const showErr = (m) => { err.innerHTML = icon('alert', 15) + m; err.classList.remove('hidden'); };
    if (stage === 'phone') {
      const ph = view.querySelector('#ph');
      view.querySelector('#fillDemo').onclick = () => { ph.value = '0912345678'; };
      view.querySelector('#send').onclick = () => {
        const r = Auth.sendOtp(ph.value.trim());
        if (!r.ok) { ph.classList.add('err'); return showErr(r.error); }
        phone = ph.value.trim(); code = r.code; stage = 'otp'; draw(); smsBanner(code);
      };
    } else if (stage === 'otp') {
      const otp = view.querySelector('#otp');
      otp.focus();
      view.querySelector('#resend').onclick = () => { code = Auth.sendOtp(phone).code; smsBanner(code); };
      view.querySelector('#verify').onclick = () => {
        const r = Auth.verifyOtp(phone, otp.value.trim(), code);
        if (!r.ok) { otp.classList.add('err'); return showErr(r.error); }
        if (r.user) { Store.setSession({ userId: r.user.user_id }); appToast(`歡迎回來，${r.user.name}`, 'success'); go('/home'); }
        else { stage = 'name'; draw(); }
      };
    } else {
      view.querySelector('#reg').onclick = () => {
        const r = Auth.registerVisitor(phone, view.querySelector('#nm').value);
        if (!r.ok) return showErr(r.error);
        Store.setSession({ userId: r.user.user_id }); appToast('註冊完成，歡迎使用！', 'success'); go('/home');
      };
    }
  };
  draw();
}
// 模擬手機收到簡訊（通知服務 E5）
function smsBanner(code) {
  const el = document.createElement('div');
  el.className = 'sms-banner';
  el.innerHTML = `<div class="sms-app">${icon('bell', 14)} 簡訊・現在</div><b>【傘享政大】</b>您的驗證碼為 <b class="num">${code}</b>，5 分鐘內有效。<button class="sms-fill">自動填入</button>`;
  screenEl.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  el.querySelector('.sms-fill').onclick = () => { const o = view.querySelector('#otp'); if (o) o.value = code; el.classList.remove('show'); };
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 400); }, 9000);
}

/* =========================================================
 * U-03 首頁
 * ========================================================= */
let homeMode = 'borrow';
function viewHome() {
  const user = currentUser();
  const active = Q.activeRentalOf(user.user_id);
  const unread = Q.unreadCount(user.user_id);
  const lost = Q.pendingLostFee(user.user_id);
  const stations = DB.stations.map(s => Q.stationStats(s.station_id));
  const hour = new Date(now()).getHours();
  const greet = hour < 11 ? '早安' : hour < 18 ? '午安' : '晚安';

  view.innerHTML = `
  <section class="home">
    <div class="home-head">
      <div class="home-top">
        <div>
          <p class="home-greet">${greet}，${escapeHtml(user.name)}</p>
          <div class="home-id">${userTypeTag(user)}<span>${user.campus_id || user.phone}</span></div>
        </div>
        <button class="icon-btn bell" data-go="/notifications" aria-label="通知">${icon('bell', 22)}${unread ? `<i class="badge">${unread}</i>` : ''}</button>
      </div>
      <div class="weather">
        <div class="weather-ic">${icon('rain', 28)}</div>
        <div class="weather-txt"><b>文山區・午後陣雨</b><small>降雨機率 80%｜記得借把傘再出門</small></div>
        <span class="weather-tag">模擬天氣</span>
      </div>
    </div>

    <div class="home-body">
      ${lost ? `<div class="alert-card danger" data-go="/me">${icon('alert', 20)}<div><b>帳號已暫停借傘</b><small>有一筆遺失賠償 NT$${lost.amount} 待結清</small></div>${icon('chevronRight', 18)}</div>` : ''}
      ${active ? activeCard(active) : `
        <button class="scan-cta" data-go="/scan">
          <span class="scan-cta-ic">${icon('qr', 26)}</span>
          <span><b>掃碼借傘</b><small>${planText(Q.planForUser(user)).split('，')[0]}</small></span>
          ${icon('chevronRight', 20)}
        </button>`}

      <div class="card map-card">
        <div class="card-head">
          <h2>站點地圖</h2>
          <div class="seg">
            <button class="${homeMode === 'borrow' ? 'on' : ''}" data-mode="borrow">可借雨傘</button>
            <button class="${homeMode === 'return' ? 'on' : ''}" data-mode="return">可還空位</button>
          </div>
        </div>
        <div class="map-wrap">${campusMap({ mode: homeMode })}</div>
        <div class="legend">
          ${homeMode === 'borrow'
            ? '<span><i style="background:var(--success)"></i>充足</span><span><i style="background:var(--warn)"></i>≤ 3 把</span><span><i style="background:var(--danger)"></i>無傘</span><span><i style="background:var(--gray-400)"></i>維護中</span>'
            : '<span><i style="background:var(--primary)"></i>有空位</span><span><i style="background:var(--warn)"></i>≤ 2 格</span><span><i style="background:var(--danger)"></i>已滿</span><span><i style="background:var(--gray-400)"></i>維護中</span>'}
        </div>
      </div>

      <div class="section-head"><h2>全部站點</h2><span class="muted">${stations.filter(s => s.open).length} / ${stations.length} 站營運中</span></div>
      <div class="station-list">
        ${stations.map(st => `
          <button class="station-row ${st.open ? '' : 'down'}" data-station="${st.station.station_id}">
            <span class="st-dot" style="background:${stationColor(st)}"></span>
            <span class="st-main"><b>${st.station.name}</b><small>${st.station.area}・${st.station.location_desc}</small></span>
            <span class="st-nums">
              <span><b class="num">${st.open ? st.available : '–'}</b><small>可借</small></span>
              <span><b class="num">${st.open ? st.free : '–'}</b><small>空位</small></span>
            </span>
          </button>`).join('')}
      </div>
    </div>
  </section>`;
  bindCommon();
  view.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => { homeMode = b.dataset.mode; viewHome(); });
  view.querySelectorAll('[data-station]').forEach(b => {
    b.onclick = () => go('/station/' + b.dataset.station);
    b.onkeydown = (e) => { if (e.key === 'Enter') go('/station/' + b.dataset.station); };
  });
}

function activeCard(r) {
  const plan = Q.plan(r.plan_id);
  const overdue = Q.isOverdue(r);
  return `<div class="active-card ${overdue ? 'overdue' : ''}" data-go="/rental">
    <div class="ac-top">
      <span class="ac-label">${overdue ? icon('alert', 15) + ' 已逾期，請盡快歸還' : '<i class="live-dot"></i> 使用中'}</span>
      <span class="ac-umb">${r.umbrella_id}</span>
    </div>
    <div class="ac-mid">
      <div><small>已使用</small><b class="num" data-live-timer="${r.rental_id}">${formatClock(now() - r.borrow_time)}</b></div>
      <div class="ac-fee"><small>目前費用</small><b class="num" data-live-fee="${r.rental_id}">NT$${Q.currentFee(r)}</b></div>
    </div>
    <div class="ac-bot"><span>${icon('pin', 14)} ${Q.station(r.borrow_station_id).name} 借出</span><span class="ac-go">還傘 ${icon('chevronRight', 16)}</span></div>
  </div>`;
}

/* =========================================================
 * U-04 站點詳情
 * ========================================================= */
function viewStation(id) {
  const user = currentUser();
  const st = Q.stationStats(id);
  if (!st.station) return go('/home');
  const active = Q.activeRentalOf(user.user_id);
  const slots = [];
  const occupied = new Map(Q.umbrellasAt(id).map(u => [u.slot_no, u]));
  for (let i = 1; i <= st.capacity; i++) slots.push({ no: i, umb: occupied.get(i) });
  const needRec = !st.open || (active ? st.free === 0 : st.available === 0);
  const rec = needRec ? Q.nearbyStations(id, active ? 'return' : 'borrow') : [];

  view.innerHTML = `
  ${header(st.station.name, { back: '/home' })}
  <section class="page">
    <div class="station-hero">
      <div class="sh-map">${campusMap({ selected: id, mode: active ? 'return' : 'borrow', interactive: false })}</div>
    </div>
    <div class="pad">
      <div class="card st-card">
        <div class="st-card-top">
          <div><h2>${st.station.name}</h2><p class="muted">${icon('pin', 14)} ${st.station.area}・${st.station.location_desc}</p></div>
          ${availTag(st)}
        </div>
        <div class="big-nums">
          <div><b class="num">${st.open ? st.available : '–'}</b><small>可借雨傘</small></div>
          <div><b class="num">${st.open ? st.free : '–'}</b><small>可還空位</small></div>
          <div><b class="num">${st.capacity}</b><small>傘位總數</small></div>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><h2>智慧傘架即時狀態</h2><span class="muted small">站點代號 ${id}</span></div>
        ${!st.open ? `<div class="alert-card gray">${icon('wrench', 18)}<div><b>設備維護中</b><small>傘架故障維修中，暫停借還服務</small></div></div>` : ''}
        <div class="rack ${st.open ? '' : 'rack-down'}">
          ${slots.map(s => `<div class="slot ${s.umb ? 'full' : ''}" title="第 ${s.no} 號傘位"><span>${s.umb ? icon('umbrella', 16) : ''}</span><small>${s.no}</small></div>`).join('')}
        </div>
        <div class="legend"><span><i style="background:var(--primary)"></i>有傘</span><span><i style="background:var(--gray-200)"></i>空位</span></div>
      </div>

      ${rec.length ? `
      <div class="card rec-card">
        <div class="card-head"><h2>${icon('route', 18)} 推薦附近站點</h2></div>
        <p class="muted small rec-why">${!st.open ? '此站維護中' : active ? '此站傘架已滿' : '此站目前沒有雨傘'}，以下站點${active ? '有空位可還' : '有傘可借'}：</p>
        ${rec.map(r => `<button class="rec-row" data-go="/station/${r.station.station_id}">
          <span><b>${r.station.name}</b><small>步行約 ${r.walkMin} 分鐘</small></span>
          <span class="tag ${active ? 'tag-primary' : 'tag-success'}">${active ? `空位 ${r.free}` : `可借 ${r.available}`}</span>
          ${icon('chevronRight', 18)}</button>`).join('')}
      </div>` : ''}

      <div class="sticky-cta">
        ${active
          ? `<button class="btn btn-primary btn-block" id="cta" ${!st.open || st.free === 0 ? 'disabled' : ''}>${icon('umbrella', 18)} 在此站還傘</button>`
          : `<button class="btn btn-primary btn-block" id="cta" ${!st.open || st.available === 0 ? 'disabled' : ''}>${icon('qr', 18)} 掃碼借傘</button>`}
      </div>
    </div>
  </section>`;
  bindCommon();
  view.querySelector('#cta').onclick = () => active ? go('/return/' + id) : go('/scan/' + id);
}

/* =========================================================
 * 掃描 QR Code（模擬）
 * ========================================================= */
function viewScan(preset) {
  const user = currentUser();
  const active = Q.activeRentalOf(user.user_id);
  const mode = active ? 'return' : 'borrow';
  tabbar.classList.add('hidden');
  view.innerHTML = `
  <section class="scan">
    <header class="topbar dark">
      <button class="icon-btn" data-back="/home" aria-label="關閉">${icon('x', 22)}</button>
      <h1>${mode === 'borrow' ? '掃碼借傘' : '掃碼還傘'}</h1><span class="topbar-gap"></span>
    </header>
    <div class="viewfinder">
      <div class="vf-box"><i></i><i></i><i></i><i></i><div class="vf-line"></div>
        <div class="vf-qr">${icon('qr', 64)}</div>
      </div>
      <p class="vf-tip" id="vfTip">${preset ? `正在掃描 ${Q.station(preset).name} 站 QR Code…` : '請對準傘架上的 QR Code'}</p>
    </div>
    <div class="scan-sheet">
      <p class="sheet-title">${icon('info', 15)} 模擬掃描：請選擇要掃描的站點</p>
      <div class="chip-grid">
        ${DB.stations.map(s => {
          const st = Q.stationStats(s.station_id);
          return `<button class="chip ${preset === s.station_id ? 'on' : ''}" data-scan="${s.station_id}">${s.name}<small>${!st.open ? '維護中' : mode === 'borrow' ? `可借 ${st.available}` : `空位 ${st.free}`}</small></button>`;
        }).join('')}
      </div>
    </div>
  </section>`;
  bindCommon();
  const doScan = (id) => {
    view.querySelector('#vfTip').textContent = `已辨識：${Q.station(id).name}（${id}）`;
    view.querySelector('.vf-box').classList.add('done');
    setTimeout(() => go(mode === 'borrow' ? '/borrow/' + id : '/return/' + id), 650);
  };
  view.querySelectorAll('[data-scan]').forEach(b => b.onclick = () => {
    view.querySelectorAll('.chip').forEach(c => c.classList.remove('on')); b.classList.add('on'); doScan(b.dataset.scan);
  });
  if (preset) setTimeout(() => { if (location.hash === '#/scan/' + preset) doScan(preset); }, 1300);
}

/* =========================================================
 * U-05 借傘（DFD 2.1 ～ 2.6）
 * ========================================================= */
function viewBorrow(stationId) {
  const user = currentUser();
  const st = Q.stationStats(stationId);
  const plan = Q.planForUser(user);
  tabbar.classList.add('hidden');

  // 2.2 驗證資格與雨傘狀態（先檢查，失敗時顯示原因）
  const invalid = validateBorrow(user.user_id, stationId);
  if (invalid) {
    const actions = {
      SUSPENDED: ['前往結清', '/me'], HAS_ACTIVE: ['查看使用中的雨傘', '/rental'], NO_METHOD: ['新增付款方式', '/me'],
      STATION_DOWN: ['查看其他站點', '/home'], NO_UMBRELLA: ['查看其他站點', '/home']
    }[invalid.code];
    const rec = (invalid.code === 'NO_UMBRELLA' || invalid.code === 'STATION_DOWN') ? Q.nearbyStations(stationId, 'borrow') : [];
    view.innerHTML = `
    ${header('無法借傘', { back: '/home' })}
    <section class="page pad">
      <div class="result-card fail">
        <div class="result-ic">${icon('alert', 34)}</div>
        <h2>無法在${st.station.name}站借傘</h2>
        <p>${invalid.error}</p>
      </div>
      ${rec.length ? `<div class="card rec-card"><div class="card-head"><h2>${icon('route', 18)} 附近有傘的站點</h2></div>
        ${rec.map(r => `<button class="rec-row" data-go="/station/${r.station.station_id}"><span><b>${r.station.name}</b><small>步行約 ${r.walkMin} 分鐘</small></span><span class="tag tag-success">可借 ${r.available}</span>${icon('chevronRight', 18)}</button>`).join('')}</div>` : ''}
      <button class="btn btn-primary btn-block" data-go="${actions[1]}">${actions[0]}</button>
    </section>`;
    return bindCommon();
  }

  const methods = Q.methodsOf(user.user_id);
  const def = Q.defaultMethod(user.user_id);
  view.innerHTML = `
  ${header('確認借傘', { back: '/station/' + stationId })}
  <section class="page pad">
    <div class="card confirm-station">
      <div class="cs-ic">${icon('pin', 22)}</div>
      <div><small class="muted">借傘站點</small><b>${st.station.name}</b><small class="muted">${st.station.location_desc}</small></div>
      <span class="tag tag-success">可借 ${st.available}</span>
    </div>

    <div class="card">
      <div class="card-head"><h2>計費方式</h2>${userTypeTag(user)}</div>
      <div class="rate-grid">
        <div><b class="num">${plan.free_minutes}<small>分鐘</small></b><span>免費</span></div>
        <div><b class="num">$${plan.hourly_rate}<small>/小時</small></b><span>超過後</span></div>
        <div><b class="num">$${plan.daily_cap}<small>/日</small></b><span>每 24 小時上限</span></div>
      </div>
      <p class="muted small">超過 72 小時會發送逾期提醒；超過 7 天未歸還視為遺失，收取賠償 NT$${plan.lost_fee}。</p>
    </div>

    <div class="card">
      <div class="card-head"><h2>付款方式</h2></div>
      <div class="method-list">
        ${methods.map(m => `<label class="method ${m.method_id === def.method_id ? 'on' : ''}">
          <input type="radio" name="pm" value="${m.method_id}" ${m.method_id === def.method_id ? 'checked' : ''}>
          <span class="m-ic">${icon(m.method_type === 'CREDIT_CARD' ? 'card' : 'wallet', 18)}</span>
          <span class="m-name">${m.display_name}</span><span class="m-check">${icon('check', 16)}</span></label>`).join('')}
      </div>
      <div class="info-note">${icon('shield', 16)}<span>借傘時將向付款服務<b>預先授權 NT$${plan.preauth_amount}</b>（只凍結額度、不扣款），還傘後依實際費用扣款並釋放授權。</span></div>
    </div>

    <label class="agree"><input type="checkbox" id="agree"> 我已閱讀並同意<a href="javascript:void(0)" id="terms">租借服務條款</a></label>
    <div class="sticky-cta"><button class="btn btn-primary btn-block" id="confirm" disabled>確認借傘</button></div>
  </section>`;
  bindCommon();
  const agree = view.querySelector('#agree'), btn = view.querySelector('#confirm');
  agree.onchange = () => btn.disabled = !agree.checked;
  view.querySelectorAll('.method input').forEach(r => r.onchange = () => {
    view.querySelectorAll('.method').forEach(l => l.classList.toggle('on', l.querySelector('input').checked));
  });
  view.querySelector('#terms').onclick = () => appModal({
    title: '租借服務條款（摘要）',
    body: `<ol class="terms"><li>每人同時限借 1 把雨傘。</li><li>${planText(plan)}。</li><li>可在校內任一營運中的站點歸還。</li><li>借用超過 72 小時將發送逾期提醒；超過 7 天未歸還視為遺失，需支付遺失賠償 NT$${plan.lost_fee}，結清前暫停借傘。</li><li>雨傘損壞請於還傘時回報，不另外收費。</li></ol>`,
    actions: [{ label: '我知道了', cls: 'btn-primary' }]
  });
  btn.onclick = () => {
    const methodId = view.querySelector('.method input:checked').value;
    runBorrow(stationId, methodId);
  };
}

function runBorrow(stationId, methodId) {
  const user = currentUser();
  const plan = Q.planForUser(user);
  busy = true;
  const steps = [
    ['驗證身分與借用資格', 'DFD 2.2'],
    [`付款服務預授權 NT$${plan.preauth_amount}`, 'DFD 4.0'],
    ['建立租借紀錄', 'DFD 2.3'],
    ['傳送解鎖指令至智慧傘架', 'DFD 2.4']
  ];
  view.innerHTML = `
  <section class="page pad processing">
    <div class="proc-ic">${icon('umbrella', 40)}</div>
    <h2>正在處理借傘…</h2>
    <ul class="steps">${steps.map((s, i) => `<li data-step="${i}"><span class="st-ic"></span><span>${s[0]}</span><small>${s[1]}</small></li>`).join('')}</ul>
  </section>`;
  const result = borrowUmbrella(user.user_id, stationId, methodId);
  animateSteps(result.ok ? steps.length : 1, result.ok, () => {
    busy = false;
    if (!result.ok) { appToast(result.error, 'error'); return go('/borrow/' + stationId); }
    viewUnlocked(result);
  });
}

function animateSteps(count, success, done) {
  let i = 0;
  const tick = () => {
    const li = view.querySelector(`[data-step="${i}"]`);
    if (!li) return done();
    li.classList.add('doing');
    setTimeout(() => {
      li.classList.remove('doing');
      li.classList.add(success || i < count - 1 ? 'done' : 'fail');
      i++;
      if (i < count) tick(); else setTimeout(done, 450);
    }, 620);
  };
  tick();
}

function viewUnlocked(res) {
  const st = Q.station(res.rental.borrow_station_id);
  view.innerHTML = `
  <section class="page pad unlocked">
    <div class="unlock-ic">${icon('unlock', 34)}</div>
    <h2>傘架已解鎖</h2>
    <p class="muted">請在 30 秒內取出雨傘</p>
    <div class="slot-callout">
      <small>${st.name}站</small>
      <div class="slot-big"><span>第</span><b class="num">${pad(res.slot)}</b><span>號傘位</span></div>
      <div class="mini-rack">${Array.from({ length: 20 }, (_, k) => `<i class="${k + 1 === res.slot ? 'hit' : ''}"></i>`).join('')}</div>
    </div>
    <div class="kv-list card">
      <div><span>雨傘編號</span><b>${res.umbrella.umbrella_id}</b></div>
      <div><span>預授權</span><b>NT$${res.preauth.amount}（${Q.method(res.preauth.method_id).display_name}）</b></div>
      <div><span>交易編號</span><b class="num small">${res.preauth.transaction_no}</b></div>
    </div>
    <button class="btn btn-primary btn-block" id="took">${icon('check', 18)} 我已取傘，開始計時</button>
  </section>`;
  view.querySelector('#took').onclick = () => {
    appToast('借傘成功！計時開始，前 30 分鐘免費', 'success');
    go('/rental');
  };
}

/* =========================================================
 * U-06 使用中
 * ========================================================= */
function viewRental() {
  const user = currentUser();
  const r = Q.activeRentalOf(user.user_id);
  if (!r) {
    view.innerHTML = `${header('使用中', { back: '/home' })}
    <section class="page pad"><div class="empty">${icon('umbrella', 40)}<h3>目前沒有借用中的雨傘</h3><p>到附近站點掃碼就能借傘</p><button class="btn btn-primary" data-go="/scan">掃碼借傘</button></div></section>`;
    return bindCommon();
  }
  const plan = Q.plan(r.plan_id);
  const overdue = Q.isOverdue(r);
  const elapsed = now() - r.borrow_time;
  view.innerHTML = `
  ${header('使用中', { back: '/home' })}
  <section class="page pad">
    ${overdue ? `<div class="alert-card danger">${icon('alert', 20)}<div><b>借用已超過 72 小時</b><small>請盡快歸還；${formatShort(r.borrow_time + RULES.lostHours * HOUR)} 前未歸還將視為遺失（賠償 NT$${plan.lost_fee}）</small></div></div>` : ''}
    <div class="timer-card ${overdue ? 'overdue' : ''}">
      <div class="ring">
        <svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="52" class="ring-bg"/><circle cx="60" cy="60" r="52" class="ring-fg" data-live-ring="${r.rental_id}" stroke-dasharray="326.7" stroke-dashoffset="${326.7 * (1 - Math.min(1, elapsed / (plan.free_minutes * MIN)))}"/></svg>
        <div class="ring-txt"><small>已使用</small><b class="num" data-live-timer="${r.rental_id}">${formatClock(elapsed)}</b><span data-live-free="${r.rental_id}"></span></div>
      </div>
      <div class="fee-now"><small>目前費用</small><b class="num" data-live-fee="${r.rental_id}">NT$${Q.currentFee(r)}</b></div>
    </div>
    <div class="kv-list card">
      <div><span>雨傘編號</span><b>${r.umbrella_id}</b></div>
      <div><span>借出站點</span><b>${Q.station(r.borrow_station_id).name}</b></div>
      <div><span>借出時間</span><b>${formatDateTime(r.borrow_time)}</b></div>
      <div><span>計費方式</span><b class="small">${planText(plan)}</b></div>
      <div><span>逾期提醒</span><b>${formatShort(r.borrow_time + RULES.overdueHours * HOUR)}</b></div>
    </div>
    <div class="sticky-cta"><button class="btn btn-primary btn-block" data-go="/return">${icon('umbrella', 18)} 我要還傘</button></div>
  </section>`;
  bindCommon();
  updateLive();
}

/* =========================================================
 * U-07 還傘（DFD 3.0 ＋ 4.0）
 * ========================================================= */
function viewReturn(stationId) {
  const user = currentUser();
  const r = Q.activeRentalOf(user.user_id);
  tabbar.classList.add('hidden');
  if (!r) return go('/rental');

  if (!stationId) {
    // 選擇歸還站點（可跨站）
    const list = DB.stations.map(s => {
      const st = Q.stationStats(s.station_id);
      const base = Q.station(r.borrow_station_id);
      return { ...st, walk: Math.max(2, Math.round(Math.hypot(s.map_x - base.map_x, s.map_y - base.map_y) / 18)) };
    });
    view.innerHTML = `
    ${header('選擇歸還站點', { back: '/rental' })}
    <section class="page">
      <div class="map-wrap pad-x">${campusMap({ mode: 'return' })}</div>
      <div class="pad">
        <div class="info-note">${icon('route', 16)}<span>支援<b>跨站歸還</b>：可在任一營運中且有空位的站點還傘。</span></div>
        <div class="station-list">
          ${list.map(st => {
            const ok = st.open && st.free > 0;
            return `<button class="station-row ${ok ? '' : 'down'}" data-ret="${st.station.station_id}">
              <span class="st-dot" style="background:${!st.open ? 'var(--gray-400)' : st.free === 0 ? 'var(--danger)' : 'var(--primary)'}"></span>
              <span class="st-main"><b>${st.station.name} ${st.station.station_id === r.borrow_station_id ? '<span class="tag tag-gray">借出站</span>' : ''}</b><small>${!st.open ? '設備維護中' : st.free === 0 ? '傘架已滿' : `空位 ${st.free} 格`}</small></span>
              ${icon('chevronRight', 18)}</button>`;
          }).join('')}
        </div>
      </div>
    </section>`;
    bindCommon();
    view.querySelectorAll('[data-ret]').forEach(b => b.onclick = () => go('/return/' + b.dataset.ret));
    view.querySelectorAll('.map-pin').forEach(p => p.onclick = () => go('/return/' + p.dataset.station));
    return;
  }

  const st = Q.stationStats(stationId);
  const invalid = validateReturn(stationId);
  if (invalid) {
    const rec = Q.nearbyStations(stationId, 'return');
    view.innerHTML = `
    ${header('無法在此站還傘', { back: '/return' })}
    <section class="page pad">
      <div class="result-card fail"><div class="result-ic">${icon('alert', 34)}</div><h2>${st.station.name}站無法還傘</h2><p>${invalid.error}</p></div>
      <div class="card rec-card"><div class="card-head"><h2>${icon('route', 18)} 附近有空位的站點</h2></div>
        ${rec.map(x => `<button class="rec-row" data-go="/return/${x.station.station_id}"><span><b>${x.station.name}</b><small>步行約 ${x.walkMin} 分鐘</small></span><span class="tag tag-primary">空位 ${x.free}</span>${icon('chevronRight', 18)}</button>`).join('')}
      </div>
    </section>`;
    return bindCommon();
  }

  const plan = Q.plan(r.plan_id);
  const mins = Q.rentalMinutes(r);
  const cross = stationId !== r.borrow_station_id;
  view.innerHTML = `
  ${header('確認還傘', { back: '/return' })}
  <section class="page pad">
    <div class="route-card card">
      <div class="rc-pt"><small>借出</small><b>${Q.station(r.borrow_station_id).name}</b></div>
      <div class="rc-line">${icon('chevronRight', 18)}${cross ? '<span class="tag tag-accent">跨站歸還</span>' : ''}</div>
      <div class="rc-pt"><small>歸還</small><b>${st.station.name}</b></div>
    </div>
    <div class="card est">
      <div><small class="muted">使用時間</small><b class="num">${formatDuration(mins)}</b></div>
      <div><small class="muted">預估費用</small><b class="num price">NT$${calcFee(mins, plan)}</b></div>
    </div>
    <div class="card">
      <label class="toggle-row"><span><b>雨傘有損壞嗎？</b><small>回報損壞不另外收費</small></span><input type="checkbox" id="dmg" class="switch"></label>
      <div id="dmgBox" class="hidden dmg-box">
        <div class="chip-grid small">${LABELS.issueType.map((t, i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-issue="${t}">${t}</button>`).join('')}</div>
        <textarea class="input" id="dmgDesc" placeholder="補充說明（選填）"></textarea>
      </div>
    </div>
    <div class="info-note">${icon('info', 16)}<span>請將雨傘插入${st.station.name}站任一空傘位，傘架感應後即完成歸還。</span></div>
    <div class="sticky-cta"><button class="btn btn-primary btn-block" id="doReturn">${icon('check', 18)} 已插入傘架，確認還傘</button></div>
  </section>`;
  bindCommon();
  let issue = LABELS.issueType[0];
  const dmg = view.querySelector('#dmg');
  dmg.onchange = () => view.querySelector('#dmgBox').classList.toggle('hidden', !dmg.checked);
  view.querySelectorAll('[data-issue]').forEach(b => b.onclick = () => {
    issue = b.dataset.issue; view.querySelectorAll('[data-issue]').forEach(c => c.classList.toggle('on', c === b));
  });
  view.querySelector('#doReturn').onclick = () => {
    const damage = dmg.checked ? { issue_type: issue, description: view.querySelector('#dmgDesc').value.trim() } : null;
    runReturn(r.rental_id, stationId, damage);
  };
}

function runReturn(rentalId, stationId, damage) {
  busy = true;
  const r = Q.rental(rentalId);
  const fee = Q.currentFee(r);
  const steps = [
    ['智慧傘架確認歸還', 'DFD 3.0'],
    ['停止計時並計算費用', 'DFD 4.0'],
    [fee > 0 ? `付款服務扣款 NT$${fee}` : '本次免費，不需扣款', 'DFD 4.0'],
    ['釋放預授權額度', 'DFD 4.0'],
    ['更新租借紀錄與雨傘狀態', 'D2・D3']
  ];
  view.innerHTML = `
  <section class="page pad processing">
    <div class="proc-ic">${icon('receipt', 40)}</div>
    <h2>正在處理還傘…</h2>
    <ul class="steps">${steps.map((s, i) => `<li data-step="${i}"><span class="st-ic"></span><span>${s[0]}</span><small>${s[1]}</small></li>`).join('')}</ul>
  </section>`;
  const res = returnUmbrella(rentalId, stationId, damage);
  animateSteps(res.ok ? steps.length : 1, res.ok, () => {
    busy = false;
    if (!res.ok) { appToast(res.error, 'error'); return go('/return'); }
    viewReceipt(res);
  });
}

function viewReceipt(res) {
  const r = res.rental;
  const rows = feeBreakdown(res.minutes, res.plan);
  view.innerHTML = `
  <section class="page pad receipt">
    <div class="ok-ic">${icon('check', 40)}</div>
    <h2>還傘完成</h2>
    <p class="muted">${res.cross ? '跨站歸還成功，' : ''}感謝您使用傘享政大</p>
    <div class="receipt-card">
      <div class="rc-amount"><small>本次費用</small><b class="num">NT$${res.fee}</b>${res.fee === 0 ? '<span class="tag tag-success">免費</span>' : ''}</div>
      <div class="rc-sec">
        ${rows.map(([k, v]) => `<div class="rc-row"><span>${k}</span><b class="num">${v < 0 ? '−' : ''}NT$${Math.abs(v)}</b></div>`).join('')}
      </div>
      <div class="rc-sec">
        <div class="rc-row"><span>使用時間</span><b>${formatDuration(res.minutes)}</b></div>
        <div class="rc-row"><span>借出</span><b>${Q.station(r.borrow_station_id).name}・${formatShort(r.borrow_time)}</b></div>
        <div class="rc-row"><span>歸還</span><b>${Q.station(r.return_station_id).name}・${formatShort(r.return_time)}</b></div>
        <div class="rc-row"><span>雨傘</span><b>${r.umbrella_id}${res.slot ? `（第 ${res.slot} 號傘位）` : ''}</b></div>
      </div>
      <div class="rc-sec">
        <div class="rc-row"><span>付款方式</span><b>${res.method.display_name}</b></div>
        ${res.charge ? `<div class="rc-row"><span>扣款交易</span><b class="num small">${res.charge.transaction_no}</b></div>` : ''}
        <div class="rc-row"><span>預授權</span><b class="ok-txt">NT$${res.release.amount} 已釋放</b></div>
      </div>
      ${res.maint ? `<div class="info-note">${icon('wrench', 16)}<span>已收到損壞回報（${res.maint.issue_type}），維修單 ${res.maint.maintenance_id} 已送交管理人員，謝謝您！</span></div>` : ''}
    </div>
    <div class="btn-row">
      <button class="btn btn-ghost" data-go="/history">查看紀錄</button>
      <button class="btn btn-primary" data-go="/home">回首頁</button>
    </div>
  </section>`;
  bindCommon();
}

/* =========================================================
 * U-08 租借紀錄
 * ========================================================= */
function viewHistory() {
  const user = currentUser();
  const list = Q.rentalsOf(user.user_id);
  const total = list.reduce((s, r) => s + (r.status === 'RETURNED' ? r.fee : 0), 0);
  view.innerHTML = `
  ${header('租借紀錄')}
  <section class="page pad">
    <div class="stats-row">
      <div class="card"><small>累計借用</small><b class="num">${list.length}<span> 次</span></b></div>
      <div class="card"><small>跨站歸還</small><b class="num">${list.filter(r => r.return_station_id && r.return_station_id !== r.borrow_station_id).length}<span> 次</span></b></div>
      <div class="card"><small>累計租金</small><b class="num"><span>NT$</span>${total}</b></div>
    </div>
    ${list.length ? `<div class="history-list">${list.map(r => {
      const tag = r.status === 'ACTIVE' ? (Q.isOverdue(r) ? '<span class="tag tag-danger">逾期</span>' : '<span class="tag tag-primary">使用中</span>')
        : r.status === 'LOST' ? '<span class="tag tag-danger">遺失</span>' : '<span class="tag tag-success">已歸還</span>';
      return `<button class="h-row card" data-rental="${r.rental_id}">
        <div class="h-top"><span class="muted small">${formatDateTime(r.borrow_time)}</span>${tag}</div>
        <div class="h-route"><b>${Q.station(r.borrow_station_id).name}</b>${icon('chevronRight', 14)}<b>${r.return_station_id ? Q.station(r.return_station_id).name : '—'}</b></div>
        <div class="h-bot"><span class="muted small">${r.status === 'ACTIVE' ? '使用中' : r.return_time ? formatDuration(durationMinutes(r.borrow_time, r.return_time)) : '未歸還'}</span><b class="num">NT$${r.status === 'ACTIVE' ? Q.currentFee(r) : r.fee}</b></div>
      </button>`;
    }).join('')}</div>` : `<div class="empty">${icon('list', 40)}<h3>還沒有租借紀錄</h3><p>第一次借傘後，紀錄會顯示在這裡</p></div>`}
  </section>`;
  bindCommon();
  view.querySelectorAll('[data-rental]').forEach(b => b.onclick = () => rentalDetail(b.dataset.rental));
}

function rentalDetail(id) {
  const r = Q.rental(id);
  const pays = DB.payments.filter(p => p.rental_id === id).sort((a, b) => a.created_at - b.created_at);
  appModal({
    title: '租借明細',
    body: `<div class="kv-list plain">
      <div><span>租借編號</span><b class="num">${r.rental_id}</b></div>
      <div><span>雨傘</span><b>${r.umbrella_id}</b></div>
      <div><span>借出</span><b>${Q.station(r.borrow_station_id).name}・${formatShort(r.borrow_time)}</b></div>
      <div><span>歸還</span><b>${r.return_station_id ? Q.station(r.return_station_id).name + '・' + formatShort(r.return_time) : '—'}</b></div>
      <div><span>狀態</span><b>${LABELS.rentalStatus[r.status]}</b></div>
      <div><span>費用</span><b>NT$${r.status === 'ACTIVE' ? Q.currentFee(r) : r.fee}</b></div>
    </div>
    <h4 class="sub-h">付款紀錄</h4>
    <div class="pay-list">${pays.map(p => `<div><span>${LABELS.paymentType[p.payment_type]}<small>${p.transaction_no || '待付款'}</small></span><b class="num">NT$${p.amount}</b></div>`).join('') || '<p class="muted">無</p>'}</div>`,
    actions: [{ label: '關閉', cls: 'btn-primary' }]
  });
}

/* =========================================================
 * U-09 通知
 * ========================================================= */
function viewNotifications() {
  const user = currentUser();
  const list = Q.notificationsOf(user.user_id);
  const icMap = { BORROW: ['umbrella', 'primary'], RETURN: ['checkCircle', 'success'], PAYMENT: ['receipt', 'success'], OVERDUE: ['clock', 'warn'], LOST: ['alert', 'danger'], SYSTEM: ['info', 'primary'] };
  view.innerHTML = `
  ${header('通知')}
  <section class="page pad">
    ${list.length ? `<div class="noti-list">${list.map(n => `
      <div class="noti ${n.is_read ? '' : 'unread'}">
        <span class="n-ic ${icMap[n.type][1]}">${icon(icMap[n.type][0], 18)}</span>
        <div><b>${n.title}</b><p>${n.content}</p><small>${relativeTime(n.sent_at)}</small></div>
      </div>`).join('')}</div>` : `<div class="empty">${icon('bell', 40)}<h3>目前沒有通知</h3></div>`}
  </section>`;
  bindCommon();
  let changed = false;
  list.forEach(n => { if (!n.is_read) { n.is_read = true; changed = true; } });
  if (changed) { Store.save(); renderTabbar(); }
}

/* =========================================================
 * U-10 我的
 * ========================================================= */
function viewMe() {
  const user = currentUser();
  const lost = Q.pendingLostFee(user.user_id);
  const methods = Q.methodsOf(user.user_id);
  const myPlan = Q.planForUser(user);
  view.innerHTML = `
  ${header('我的')}
  <section class="page pad">
    <div class="profile card">
      <div class="avatar">${escapeHtml(user.name.slice(0, 1))}</div>
      <div><b>${escapeHtml(user.name)}</b><div class="p-meta">${userTypeTag(user)}<span class="num">${user.campus_id || user.phone}</span></div></div>
      <span class="tag ${user.status === 'ACTIVE' ? 'tag-success' : 'tag-danger'}">${LABELS.userStatus[user.status]}</span>
    </div>

    ${lost ? `<div class="card lost-card">
      <div class="card-head"><h2>${icon('alert', 18)} 待結清款項</h2></div>
      <p>雨傘借出超過 7 天未歸還，已視為遺失。結清遺失賠償後即可恢復借傘。</p>
      <div class="lost-amt"><span>遺失賠償</span><b class="num">NT$${lost.amount}</b></div>
      <button class="btn btn-danger btn-block" id="settle">立即結清</button>
    </div>` : ''}

    <div class="card">
      <div class="card-head"><h2>付款方式</h2><button class="link-btn inline" id="addPm">${icon('plus', 14)} 新增</button></div>
      <div class="method-list">${methods.map(m => `
        <div class="method static ${m.is_default ? 'on' : ''}">
          <span class="m-ic">${icon(m.method_type === 'CREDIT_CARD' ? 'card' : 'wallet', 18)}</span>
          <span class="m-name">${m.display_name}</span>
          ${m.is_default ? '<span class="tag tag-primary">預設</span>' : `<button class="link-btn inline" data-default="${m.method_id}">設為預設</button>`}
        </div>`).join('') || '<p class="muted">尚未綁定付款方式</p>'}</div>
    </div>

    <div class="card">
      <div class="card-head"><h2>計費說明</h2></div>
      <table class="rate-table">
        <thead><tr><th>身分</th><th>免費</th><th>每小時</th><th>每日上限</th><th>預授權</th></tr></thead>
        <tbody>${DB.ratePlans.filter(p => p.is_active).map(p => `<tr class="${p.plan_id === myPlan.plan_id ? 'me' : ''}"><td>${LABELS.userType[p.user_type]}</td><td>${p.free_minutes} 分</td><td>$${p.hourly_rate}</td><td>$${p.daily_cap}</td><td>$${p.preauth_amount}</td></tr>`).join('')}</tbody>
      </table>
      <ul class="rule-list">
        <li>每人同時限借 1 把，可在任一站點歸還</li>
        <li>超過 72 小時發送逾期提醒</li>
        <li>超過 7 天視為遺失，賠償 NT$${myPlan.lost_fee}</li>
      </ul>
    </div>

    <button class="btn btn-outline btn-block" id="logout">${icon('logout', 18)} 登出</button>
    <p class="fine center">傘享政大 v1.0・系統分析與設計 第五組 Prototype</p>
  </section>`;
  bindCommon();
  const s = view.querySelector('#settle');
  if (s) s.onclick = () => appModal({
    title: '結清遺失賠償',
    body: `<p>將從預設付款方式 <b>${Q.defaultMethod(user.user_id).display_name}</b> 扣款 <b>NT$${lost.amount}</b>。</p>`,
    actions: [{ label: '取消' }, { label: '確認付款', cls: 'btn-danger', onClick: () => { const r = settleLostFee(user.user_id); appToast(r.ok ? '已結清，帳號恢復正常' : r.error, r.ok ? 'success' : 'error'); render(); } }]
  });
  view.querySelector('#addPm').onclick = () => appModal({
    title: '新增付款方式',
    body: '<p class="muted">（模擬）選擇要綁定的付款方式：</p>',
    actions: [
      { label: '信用卡', cls: 'btn-outline', onClick: () => { addPaymentMethod(user.user_id, 'CREDIT_CARD'); appToast('已綁定信用卡', 'success'); render(); } },
      { label: '街口支付', cls: 'btn-outline', onClick: () => { addPaymentMethod(user.user_id, 'MOBILE_PAY'); appToast('已綁定街口支付', 'success'); render(); } }
    ]
  });
  view.querySelectorAll('[data-default]').forEach(b => b.onclick = () => { setDefaultMethod(user.user_id, b.dataset.default); render(); });
  view.querySelector('#logout').onclick = () => { Store.setSession({}); appToast('已登出', 'info'); go('/welcome'); };
}

/* =========================================================
 * 底部導覽列
 * ========================================================= */
function renderTabbar() {
  const user = currentUser();
  if (!user) return;
  const path = location.hash.replace('#', '') || '/home';
  const unread = Q.unreadCount(user.user_id);
  const active = Q.activeRentalOf(user.user_id);
  const tab = (p, ic, label, extra = '') => `<button class="tab ${path.startsWith(p) ? 'on' : ''}" data-go="${p}">${icon(ic, 22)}<span>${label}</span>${extra}</button>`;
  tabbar.innerHTML = `
    ${tab('/home', 'home', '首頁')}
    ${tab('/history', 'list', '紀錄')}
    <button class="tab-center ${active ? 'returning' : ''}" data-go="${active ? '/return' : '/scan'}">${icon(active ? 'umbrella' : 'qr', 26)}<span>${active ? '還傘' : '借傘'}</span></button>
    ${tab('/notifications', 'bell', '通知', unread ? `<i class="badge">${unread}</i>` : '')}
    ${tab('/me', 'user', '我的')}`;
  tabbar.querySelectorAll('[data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
}

/* =========================================================
 * 即時更新（計時器、費用）
 * ========================================================= */
function updateLive() {
  document.querySelectorAll('[data-live-timer]').forEach(el => {
    const r = Q.rental(el.dataset.liveTimer); if (r) el.textContent = formatClock(now() - r.borrow_time);
  });
  document.querySelectorAll('[data-live-fee]').forEach(el => {
    const r = Q.rental(el.dataset.liveFee); if (r) el.textContent = 'NT$' + Q.currentFee(r);
  });
  document.querySelectorAll('[data-live-free]').forEach(el => {
    const r = Q.rental(el.dataset.liveFree); if (!r) return;
    const plan = Q.plan(r.plan_id);
    const left = plan.free_minutes * MIN - (now() - r.borrow_time);
    el.textContent = left > 0 ? `免費剩 ${Math.ceil(left / MIN)} 分鐘` : '計費中';
    el.className = left > 0 ? 'free-left' : 'free-left billing';
  });
  document.querySelectorAll('[data-live-ring]').forEach(el => {
    const r = Q.rental(el.dataset.liveRing); if (!r) return;
    const plan = Q.plan(r.plan_id);
    el.setAttribute('stroke-dashoffset', 326.7 * (1 - Math.min(1, (now() - r.borrow_time) / (plan.free_minutes * MIN))));
    el.classList.toggle('billing', now() - r.borrow_time > plan.free_minutes * MIN);
  });
}

/* =========================================================
 * 路由
 * ========================================================= */
function render() {
  const path = (location.hash.replace('#', '') || '/home').split('/').filter(Boolean);
  const user = currentUser();
  const page = path[0] || 'home';
  if (!user && page !== 'welcome' && page !== 'login') { go('/welcome'); return; }
  if (user && (page === 'welcome' || page === 'login')) { go('/home'); return; }
  view.scrollTop = 0;
  const full = ['welcome', 'login', 'scan', 'borrow', 'return'];
  tabbar.classList.toggle('hidden', full.includes(page));
  screenEl.classList.toggle('dark-top', ['welcome', 'home', 'scan'].includes(page));
  switch (page) {
    case 'welcome': viewWelcome(); break;
    case 'login': viewLogin(path[1]); break;
    case 'home': viewHome(); break;
    case 'station': viewStation(path[1]); break;
    case 'scan': viewScan(path[1]); break;
    case 'borrow': viewBorrow(path[1]); break;
    case 'rental': viewRental(); break;
    case 'return': viewReturn(path[1]); break;
    case 'history': viewHistory(); break;
    case 'notifications': viewNotifications(); break;
    case 'me': viewMe(); break;
    default: go('/home'); return;
  }
  renderTabbar();
}

window.addEventListener('hashchange', render);
Store.onChange(() => { if (!busy) render(); });
setInterval(updateLive, 1000);
setInterval(() => { if (!busy && runScheduledChecks()) render(); }, 15000);

// 展示控制面板（電腦版顯示在右側；手機版由右上角按鈕開啟）
const demoEl = document.getElementById('demo');
const afterDemoChange = () => { if (!busy) { runScheduledChecks(); render(); } };
if (demoEl) DemoPanel.mount(demoEl, { onChange: afterDemoChange });
const demoFab = document.getElementById('demoFab');
if (demoFab) demoFab.onclick = () => {
  const m = modal({ title: '展示控制面板', body: '<div id="demoModal"></div>', actions: [{ label: '關閉', cls: 'btn-primary' }] });
  DemoPanel.mount(m.el.querySelector('#demoModal'), { onChange: afterDemoChange, compact: true });
};

render();
