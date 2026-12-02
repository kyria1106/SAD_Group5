/* =========================================================
 * ui.js — 共用介面元件：圖示、提示訊息、對話框、展示控制面板
 * ========================================================= */

/* ---------- 圖示（線條風格 SVG） ---------- */
const ICON_PATHS = {
  umbrella: '<path d="M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9Z"/><path d="M12 12v6.5a2.5 2.5 0 0 1-5 0"/><path d="M12 2v1"/>',
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  chevronLeft: '<path d="m15 6-6 6 6 6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/>',
  alert: '<path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  card: '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M2.5 10h19M6 15h4"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-3"/><path d="M21 12h-5a2 2 0 0 0 0 4h5v-4Z"/>',
  wrench: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4 2.5-2.5Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  rain: '<path d="M7 15a4 4 0 0 1-.6-8A6 6 0 0 1 18 8a3.5 3.5 0 0 1 0 7"/><path d="M8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5"/>',
  route: '<circle cx="6" cy="19" r="2.5"/><circle cx="18" cy="5" r="2.5"/><path d="M8.5 19H17a3.5 3.5 0 0 0 0-7H7a3.5 3.5 0 0 1 0-7h8.5"/>',
  shield: '<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z"/><path d="m9 12 2 2 4-4"/>',
  phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
  receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2V3Z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  swap: '<path d="M7 4 3 8l4 4"/><path d="M3 8h14"/><path d="m17 20 4-4-4-4"/><path d="M21 16H7"/>',
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/><rect x="3" y="16" width="7" height="5" rx="1"/>',
  station: '<rect x="4" y="3" width="16" height="12" rx="2"/><path d="M8 15v6M16 15v6M8 8h8"/>',
  truck: '<path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  fast: '<path d="m13 19 9-7-9-7v14ZM2 19l9-7-9-7v14Z"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.8-1.3"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M5.6 18.4l2.8-2.8M15.6 8.4l2.8-2.8"/>'
};
function icon(name, size = 20, cls = '') {
  return `<svg class="icon ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

/* ---------- 提示訊息 ---------- */
function toast(message, type = 'info', host) {
  host = host || document.querySelector('.toast-host') || document.body;
  let wrap = host.querySelector(':scope > .toasts');
  if (!wrap) { wrap = document.createElement('div'); wrap.className = 'toasts'; host.appendChild(wrap); }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  const ic = { success: 'checkCircle', error: 'alert', warn: 'alert', info: 'info' }[type] || 'info';
  el.innerHTML = `${icon(ic, 18)}<span>${message}</span>`;
  wrap.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3200);
}

/* ---------- 對話框 ---------- */
function modal({ title, body, actions = [], host, onMount }) {
  host = host || document.querySelector('.modal-host') || document.body;
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true">
      <div class="modal-head"><h3>${title}</h3><button class="icon-btn modal-x" aria-label="關閉">${icon('x', 18)}</button></div>
      <div class="modal-body">${body}</div>
      <div class="modal-actions"></div></div>`;
  const close = () => { back.classList.remove('show'); setTimeout(() => back.remove(), 200); };
  const actWrap = back.querySelector('.modal-actions');
  actions.forEach(a => {
    const b = document.createElement('button');
    b.className = `btn ${a.cls || 'btn-ghost'}`;
    b.textContent = a.label;
    b.onclick = () => { const r = a.onClick ? a.onClick(back) : undefined; if (r !== false) close(); };
    actWrap.appendChild(b);
  });
  back.querySelector('.modal-x').onclick = close;
  back.addEventListener('click', e => { if (e.target === back) close(); });
  host.appendChild(back);
  requestAnimationFrame(() => back.classList.add('show'));
  if (onMount) onMount(back);
  return { close, el: back };
}

/* ---------- 展示控制面板（時間快轉、重設資料） ---------- */
const DemoPanel = {
  mount(el, { onChange, compact } = {}) {
    const render = () => {
      const offset = DB.meta.timeOffset;
      const offTxt = offset > 0 ? `已快轉 ${formatDuration(Math.round(offset / MIN))}` : '目前為實際時間';
      el.innerHTML = `
        <div class="demo-panel ${compact ? 'compact' : ''}">
          <div class="demo-title">${icon('sparkle', 16)}<span>展示控制面板</span></div>
          <div class="demo-time">
            <div class="demo-clock" data-demo-clock>${formatDateTime(now())}</div>
            <div class="demo-offset">${offTxt}</div>
          </div>
          <div class="demo-label">時間快轉（模擬時間經過）</div>
          <div class="demo-grid">
            <button class="demo-btn" data-ff="${HOUR}">+1 小時</button>
            <button class="demo-btn" data-ff="${DAY}">+1 天</button>
            <button class="demo-btn" data-ff="${3 * DAY}">+3 天</button>
            <button class="demo-btn" data-ff="${7 * DAY}">+7 天</button>
          </div>
          <button class="demo-btn wide danger" data-reset>${icon('reset', 15)} 重設展示資料</button>
        </div>`;
      el.querySelectorAll('[data-ff]').forEach(b => b.onclick = () => {
        advanceTime(Number(b.dataset.ff));
        toast(`時間已快轉 ${b.textContent.trim()}`, 'info');
        render(); onChange && onChange();
      });
      el.querySelector('[data-reset]').onclick = () => {
        if (!confirm('確定要把所有展示資料恢復成初始狀態嗎？')) return;
        Store.reset();
        toast('展示資料已重設', 'success');
        render(); onChange && onChange();
      };
    };
    render();
    setInterval(() => {
      const c = el.querySelector('[data-demo-clock]');
      if (c) c.textContent = formatDateTime(now());
    }, 1000);
    return { render };
  }
};

/* ---------- 校園示意地圖（SVG） ---------- */
function stationColor(st) {
  if (!st.open) return 'var(--gray-400)';
  if (st.available === 0) return 'var(--danger)';
  if (st.available <= RULES.lowStock) return 'var(--warn)';
  return 'var(--success)';
}
function campusMap({ selected, mode = 'borrow', interactive = true } = {}) {
  const pins = DB.stations.map(s => {
    const st = Q.stationStats(s.station_id);
    const num = mode === 'return' ? st.free : st.available;
    const color = mode === 'return'
      ? (!st.open ? 'var(--gray-400)' : st.free === 0 ? 'var(--danger)' : st.free <= RULES.nearFull ? 'var(--warn)' : 'var(--primary)')
      : stationColor(st);
    const sel = selected === s.station_id;
    return `<g class="map-pin ${sel ? 'selected' : ''}" ${interactive ? `data-station="${s.station_id}" tabindex="0" role="button" aria-label="${s.name}"` : ''} transform="translate(${s.map_x},${s.map_y})">
      ${sel ? '<circle r="22" class="pin-pulse"/>' : ''}
      <path d="M0 0c-9-11-14-17-14-24a14 14 0 0 1 28 0c0 7-5 13-14 24Z" fill="${color}" stroke="#fff" stroke-width="2.5"/>
      <text y="-20" text-anchor="middle" class="pin-num">${st.open ? num : '!'}</text>
      <text y="13" text-anchor="middle" class="pin-label">${s.name}</text>
    </g>`;
  }).join('');
  return `<svg class="campus-map" viewBox="0 0 340 250" role="img" aria-label="政大校園示意地圖">
    <defs>
      <linearGradient id="hill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe6cf"/><stop offset="1" stop-color="#e4f1e1"/></linearGradient>
    </defs>
    <rect width="340" height="250" fill="#eef4ef"/>
    <path d="M200 0h140v120c-30 4-62-6-86-24-22-17-40-46-54-96Z" fill="url(#hill)"/>
    <text x="296" y="108" class="map-area">山上</text>
    <path d="M0 236c60-16 120-6 180-14s110-30 160-22v50H0Z" fill="#dbe9f6"/>
    <path d="M-5 232c55-14 115-4 175-12s115-30 175-22" fill="none" stroke="#9cc3e6" stroke-width="5" stroke-linecap="round"/>
    <text x="250" y="246" class="map-water">醉夢溪</text>
    <path d="M20 226 C80 196 120 214 180 196 S 260 176 320 190" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/>
    <path d="M110 186 C 120 150 150 120 176 104 S 240 70 300 50" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="1 0"/>
    <path d="M60 120 C 80 110 130 108 170 112" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round"/>
    <text x="14" y="246" class="map-road">指南路</text>
    ${pins}
    <text x="8" y="14" class="map-note">校園示意圖（非實際比例）</text>
  </svg>`;
}
