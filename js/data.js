/* =========================================================
 * data.js — 模擬資料庫與業務規則（使用者端與管理後台共用）
 *
 * 資料表與欄位名稱對應 ERD（docs/01_系統規格與設計決策.md 第 5 節）
 *   D1 使用者資料庫：users, paymentMethods, notifications
 *   D2 雨傘與站點資料庫：stations, umbrellas, dispatches, admins
 *   D3 租借紀錄資料庫：rentals
 *   D4 付款紀錄資料庫：ratePlans, payments
 *   D5 設備與維護資料庫：equipment, maintenance
 *
 * 所有資料存在瀏覽器的 localStorage，兩個分頁會共用同一份資料。
 * ========================================================= */

const DB_KEY = 'nccu_umbrella_db_v1';
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/* ---------- 業務規則常數（規格 4.5～4.8） ---------- */
const RULES = {
  overdueHours: 72,        // 超過 72 小時 → 逾期提醒
  lostHours: 168,          // 超過 7 天 → 視為遺失
  lowStock: 3,             // 可借 ≤ 3 → 低庫存
  nearFull: 2,             // 空位 ≤ 2 → 即將滿位
  dispatchSourceMin: 15,   // 調度來源站：在站 ≥ 15
  dispatchTarget: 10,      // 目的站補到 10 把
  dispatchKeep: 10         // 來源站至少保留 10 把
};

const LABELS = {
  userType: { STUDENT: '學生', STAFF: '教職員', VISITOR: '訪客' },
  userStatus: { ACTIVE: '正常', SUSPENDED: '停權' },
  umbrellaStatus: { AVAILABLE: '在站可借', RENTED: '借出中', MAINTENANCE: '維修中', LOST: '遺失', SPARE: '倉庫備品' },
  rentalStatus: { ACTIVE: '使用中', RETURNED: '已歸還', LOST: '遺失' },
  stationStatus: { NORMAL: '正常營運', MAINTENANCE: '維護中' },
  paymentType: { PREAUTH: '預授權', CHARGE: '扣款', RELEASE: '釋放授權', LOST_FEE: '遺失賠償' },
  paymentStatus: { SUCCESS: '成功', PENDING: '待付款' },
  maintStatus: { PENDING: '待處理', RESOLVED: '已處理' },
  issueType: ['傘骨斷裂', '無法開合', '傘布破損', '其他']
};

/* ---------- 小工具 ---------- */
function pad(n, len = 2) { return String(n).padStart(len, '0'); }

// 可重現的亂數（讓每次重設的展示資料都一樣）
function makeRandom(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* =========================================================
 * 計費函式（規格 4.3）
 * minutes：使用分鐘數；plan：RATE_PLAN
 * ========================================================= */
function calcFee(minutes, plan) {
  if (minutes <= plan.free_minutes) return 0;
  const days = Math.floor(minutes / 1440);
  const rem = minutes - days * 1440;
  let billable;
  if (days === 0) billable = rem - plan.free_minutes;   // 第 1 天先扣免費時間
  else billable = rem;
  const remFee = billable > 0
    ? Math.min(plan.daily_cap, Math.ceil(billable / 60) * plan.hourly_rate)
    : 0;
  return days * plan.daily_cap + remFee;
}

function durationMinutes(start, end) {
  return Math.max(0, Math.ceil((end - start) / MIN));
}

/* =========================================================
 * 初始展示資料（規格 4.1、4.2）
 * ========================================================= */
const STATION_SEED = [
  { station_id: 'S01', name: '政大正門', area: '山下', location_desc: '正門警衛室旁，指南路公車站對面', map_x: 46, map_y: 214, init: 12 },
  { station_id: 'S02', name: '行政大樓', area: '山下', location_desc: '行政大樓一樓大廳入口', map_x: 112, map_y: 168, init: 9 },
  { station_id: 'S03', name: '中正圖書館', area: '山下', location_desc: '圖書館正門左側騎樓', map_x: 164, map_y: 210, init: 15 },
  { station_id: 'S04', name: '綜合院館', area: '山下', location_desc: '綜合院館北棟一樓', map_x: 218, map_y: 160, init: 13 },
  { station_id: 'S05', name: '商學院', area: '山下', location_desc: '商學院大樓一樓入口', map_x: 176, map_y: 112, init: 2 },
  { station_id: 'S06', name: '達賢圖書館', area: '山下', location_desc: '達賢圖書館一樓入口', map_x: 270, map_y: 214, init: 11 },
  { station_id: 'S07', name: '藝文中心', area: '山下', location_desc: '藝文中心一樓服務台旁', map_x: 92, map_y: 100, init: 8 },
  { station_id: 'S08', name: '自強宿舍區', area: '山上', location_desc: '自強宿舍區公車站旁', map_x: 300, map_y: 62, init: 19 }
];

function createSeed() {
  const rand = makeRandom(20261208);
  const t0 = Date.now();
  const db = {
    meta: { version: 1, timeOffset: 0, seededAt: t0, counters: {} },
    users: [], paymentMethods: [], notifications: [],
    stations: [], umbrellas: [], dispatches: [], admins: [],
    rentals: [], ratePlans: [], payments: [],
    equipment: [], maintenance: []
  };
  const nextId = (prefix, len = 4) => {
    db.meta.counters[prefix] = (db.meta.counters[prefix] || 0) + 1;
    return `${prefix}-${pad(db.meta.counters[prefix], len)}`;
  };

  // D4 費率
  db.ratePlans = [
    { plan_id: 'PLAN-STUDENT', user_type: 'STUDENT', free_minutes: 30, hourly_rate: 5, daily_cap: 20, preauth_amount: 100, lost_fee: 300, version: 1, is_active: true },
    { plan_id: 'PLAN-STAFF', user_type: 'STAFF', free_minutes: 30, hourly_rate: 5, daily_cap: 20, preauth_amount: 100, lost_fee: 300, version: 1, is_active: true },
    { plan_id: 'PLAN-VISITOR', user_type: 'VISITOR', free_minutes: 30, hourly_rate: 10, daily_cap: 40, preauth_amount: 300, lost_fee: 300, version: 1, is_active: true }
  ];

  db.admins = [{ admin_id: 'ADM-01', name: '總務處 營運管理員', role: 'MANAGER', account: 'admin' }];

  // D2 站點與 D5 設備
  STATION_SEED.forEach(s => {
    db.stations.push({
      station_id: s.station_id, name: s.name, area: s.area, location_desc: s.location_desc,
      capacity: 20, status: s.station_id === 'S07' ? 'MAINTENANCE' : 'NORMAL',
      map_x: s.map_x, map_y: s.map_y
    });
    db.equipment.push({
      equipment_id: 'EQ-' + s.station_id, station_id: s.station_id, equipment_type: 'SMART_RACK',
      status: s.station_id === 'S07' ? 'FAULT' : 'NORMAL', last_check_at: t0 - 2 * DAY
    });
  });

  // D2 雨傘（共 120 把）
  let umbNo = 0;
  const newUmbrella = (fields) => {
    umbNo++;
    const u = {
      umbrella_id: 'UMB-' + pad(umbNo, 3), station_id: null, slot_no: null, status: 'SPARE',
      use_count: Math.floor(rand() * 40) + 5, purchased_at: t0 - 60 * DAY, ...fields
    };
    db.umbrellas.push(u);
    return u;
  };
  STATION_SEED.forEach(s => {
    for (let i = 1; i <= s.init; i++) newUmbrella({ station_id: s.station_id, slot_no: i, status: 'AVAILABLE' });
  });
  const rentedUmbs = [1, 2, 3, 4].map(() => newUmbrella({ status: 'RENTED' }));
  const maintUmbs = [1, 2, 3].map(() => newUmbrella({ status: 'MAINTENANCE' }));
  const lostUmb = newUmbrella({ status: 'LOST' });
  while (umbNo < 120) newUmbrella({ status: 'SPARE', use_count: 0, purchased_at: t0 - 30 * DAY });

  // D1 展示用使用者
  const addUser = (u, methods) => {
    const user = { user_id: nextId('USR'), campus_id: null, phone: null, status: 'ACTIVE', created_at: t0 - 90 * DAY, ...u };
    db.users.push(user);
    (methods || []).forEach((m, i) => db.paymentMethods.push({
      method_id: nextId('PM'), user_id: user.user_id, is_default: i === 0, ...m
    }));
    return user;
  };
  const demoStudent = addUser({ user_type: 'STUDENT', campus_id: '114306001', name: '王小雨' }, [
    { method_type: 'CREDIT_CARD', display_name: 'VISA •••• 4242' },
    { method_type: 'MOBILE_PAY', display_name: 'LINE Pay' }
  ]);
  addUser({ user_type: 'STAFF', campus_id: 'T10023', name: '張文華' }, [
    { method_type: 'CREDIT_CARD', display_name: 'Mastercard •••• 8810' }
  ]);
  addUser({ user_type: 'VISITOR', phone: '0912345678', name: '李先生' }, [
    { method_type: 'MOBILE_PAY', display_name: 'Apple Pay' }
  ]);

  // 背景使用者（產生歷史紀錄用）
  const bgUsers = [];
  for (let i = 0; i < 36; i++) {
    const r = rand();
    const type = r < 0.72 ? 'STUDENT' : r < 0.9 ? 'STAFF' : 'VISITOR';
    const u = addUser({
      user_type: type,
      campus_id: type === 'STUDENT' ? String(111000000 + Math.floor(rand() * 3999999)) : type === 'STAFF' ? 'T' + pad(10000 + i * 37, 5) : null,
      phone: type === 'VISITOR' ? '09' + pad(Math.floor(rand() * 99999999), 8) : null,
      name: '使用者' + pad(i + 1, 2)
    }, [{ method_type: rand() < 0.5 ? 'CREDIT_CARD' : 'MOBILE_PAY', display_name: rand() < 0.5 ? 'VISA •••• ' + pad(Math.floor(rand() * 9999), 4) : '街口支付' }]);
    bgUsers.push(u);
  }

  const planOf = (user) => db.ratePlans.find(p => p.user_type === user.user_type && p.is_active);
  const methodOf = (user) => db.paymentMethods.find(m => m.user_id === user.user_id && m.is_default);
  const txnNo = (ts) => {
    const d = new Date(ts);
    return `TXN-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(nextId('TXNSEQ').split('-')[1], 4)}`;
  };

  // D3 過去 7 天的歷史租借（儀表板圖表用）
  const stationIds = STATION_SEED.map(s => s.station_id);
  const weights = { S01: 1.4, S02: 0.9, S03: 1.5, S04: 1.3, S05: 1.1, S06: 1.0, S07: 0.6, S08: 1.2 };
  const pickStation = () => {
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    let x = rand() * total;
    for (const id of stationIds) { x -= weights[id]; if (x <= 0) return id; }
    return 'S01';
  };
  const rainy = [0.55, 1.25, 0.8, 1.45, 0.35, 1.1, 0.9]; // 7 天前 ~ 今天 的「下雨程度」
  const startOfToday = new Date(t0); startOfToday.setHours(0, 0, 0, 0);
  for (let d = 6; d >= 0; d--) {
    const dayStart = startOfToday.getTime() - d * DAY;
    const count = Math.round(32 * rainy[6 - d] + rand() * 6);
    for (let k = 0; k < count; k++) {
      const borrow = dayStart + (7 + rand() * 14) * HOUR;  // 07:00–21:00
      const r = rand();
      const minutes = r < 0.55 ? 5 + rand() * 25 : r < 0.8 ? 31 + rand() * 89 : r < 0.93 ? 120 + rand() * 240 : 360 + rand() * 1200;
      const ret = borrow + minutes * MIN;
      if (ret > t0 - 10 * MIN) continue; // 只保留已完成的
      const user = bgUsers[Math.floor(rand() * bgUsers.length)];
      const plan = planOf(user);
      const from = pickStation();
      const to = rand() < 0.62 ? pickStation() : from;
      const fee = calcFee(durationMinutes(borrow, ret), plan);
      const umb = db.umbrellas[Math.floor(rand() * 89)];
      const rental = {
        rental_id: nextId('RNT'), user_id: user.user_id, umbrella_id: umb.umbrella_id,
        borrow_station_id: from, return_station_id: to, plan_id: plan.plan_id,
        borrow_time: Math.round(borrow), return_time: Math.round(ret), status: 'RETURNED', fee, overdue_notified: false
      };
      db.rentals.push(rental);
      if (fee > 0) {
        db.payments.push({
          payment_id: nextId('PAY'), rental_id: rental.rental_id, user_id: user.user_id, method_id: methodOf(user).method_id,
          payment_type: 'CHARGE', amount: fee, status: 'SUCCESS', transaction_no: txnNo(ret), created_at: Math.round(ret)
        });
      }
    }
  }

  // D3 其他使用者正在借用中的 4 把（其中 1 筆已逾期）
  const activeSpecs = [
    { hoursAgo: 2, from: 'S01' }, { hoursAgo: 5, from: 'S03' },
    { hoursAgo: 96, from: 'S04', overdue: true }, { hoursAgo: 0.5, from: 'S06' }
  ];
  activeSpecs.forEach((a, i) => {
    const user = bgUsers[i];
    const plan = planOf(user);
    const borrow = t0 - a.hoursAgo * HOUR;
    const rental = {
      rental_id: nextId('RNT'), user_id: user.user_id, umbrella_id: rentedUmbs[i].umbrella_id,
      borrow_station_id: a.from, return_station_id: null, plan_id: plan.plan_id,
      borrow_time: borrow, return_time: null, status: 'ACTIVE', fee: 0, overdue_notified: !!a.overdue
    };
    db.rentals.push(rental);
    db.payments.push({
      payment_id: nextId('PAY'), rental_id: rental.rental_id, user_id: user.user_id, method_id: methodOf(user).method_id,
      payment_type: 'PREAUTH', amount: plan.preauth_amount, status: 'SUCCESS', transaction_no: txnNo(borrow), created_at: borrow
    });
  });

  // D3 過去的 1 筆遺失紀錄（已結清）
  {
    const user = bgUsers[5];
    const plan = planOf(user);
    const borrow = t0 - 20 * DAY;
    const rental = {
      rental_id: nextId('RNT'), user_id: user.user_id, umbrella_id: lostUmb.umbrella_id,
      borrow_station_id: 'S02', return_station_id: null, plan_id: plan.plan_id,
      borrow_time: borrow, return_time: null, status: 'LOST', fee: plan.lost_fee, overdue_notified: true
    };
    db.rentals.push(rental);
    db.payments.push({
      payment_id: nextId('PAY'), rental_id: rental.rental_id, user_id: user.user_id, method_id: methodOf(user).method_id,
      payment_type: 'LOST_FEE', amount: plan.lost_fee, status: 'SUCCESS', transaction_no: txnNo(borrow + 8 * DAY), created_at: borrow + 8 * DAY
    });
  }

  // D5 維修紀錄：3 把損壞雨傘＋S07 傘架故障
  const issues = [['傘骨斷裂', '左側兩根傘骨折斷'], ['無法開合', '按鈕卡住，無法自動開傘'], ['傘布破損', '傘面有約 3 公分破洞']];
  maintUmbs.forEach((u, i) => {
    const rental = db.rentals.filter(r => r.status === 'RETURNED')[i * 7 + 3];
    db.maintenance.push({
      maintenance_id: nextId('MNT'), target_type: 'UMBRELLA', umbrella_id: u.umbrella_id, equipment_id: null,
      rental_id: rental ? rental.rental_id : null, issue_type: issues[i][0], description: issues[i][1],
      reported_by: 'USER', status: 'PENDING', reported_at: t0 - (i + 1) * 5 * HOUR, resolved_at: null, admin_id: null
    });
  });
  db.maintenance.push({
    maintenance_id: nextId('MNT'), target_type: 'EQUIPMENT', umbrella_id: null, equipment_id: 'EQ-S07',
    rental_id: null, issue_type: '傘架無法解鎖', description: '第 3～8 號傘位電磁鎖無回應，暫停服務',
    reported_by: 'ADMIN', status: 'PENDING', reported_at: t0 - 3 * HOUR, resolved_at: null, admin_id: 'ADM-01'
  });

  // 過去的 1 筆調度紀錄
  db.dispatches.push({ dispatch_id: nextId('DSP'), from_station_id: 'S08', to_station_id: 'S03', quantity: 5, admin_id: 'ADM-01', created_at: t0 - DAY });

  // D1 歡迎通知
  db.notifications.push({
    notification_id: nextId('NTF'), user_id: demoStudent.user_id, rental_id: null, type: 'SYSTEM',
    title: '歡迎使用傘享政大', content: '校內 8 個站點都可以借傘、還傘，前 30 分鐘免費。', sent_at: t0 - DAY, is_read: false
  });

  return db;
}

/* =========================================================
 * Store：讀寫 localStorage
 * ========================================================= */
let DB = null;
const listeners = [];

const Store = {
  load() {
    try {
      const raw = localStorage.getItem(DB_KEY);
      DB = raw ? JSON.parse(raw) : null;
    } catch (e) { DB = null; }
    if (!DB || !DB.meta || DB.meta.version !== 1) { DB = createSeed(); Store.save(); }
    return DB;
  },
  save() {
    try { localStorage.setItem(DB_KEY, JSON.stringify(DB)); } catch (e) { /* 無法儲存時仍可在記憶體中運作 */ }
  },
  reset() {
    const session = Store.getSession();
    DB = createSeed();
    Store.save();
    return session;
  },
  onChange(fn) { listeners.push(fn); },
  // 登入狀態存在 sessionStorage，每個分頁獨立（使用者端與後台可分開登入）
  getSession() {
    try { return JSON.parse(sessionStorage.getItem('nccu_umbrella_session') || '{}'); } catch (e) { return {}; }
  },
  setSession(s) {
    try { sessionStorage.setItem('nccu_umbrella_session', JSON.stringify(s)); } catch (e) { /* ignore */ }
  }
};

// 另一個分頁修改資料時，同步更新畫面
window.addEventListener('storage', (e) => {
  if (e.key === DB_KEY) {
    Store.load();
    listeners.forEach(fn => fn());
  }
});

function nextId(prefix, len = 4) {
  DB.meta.counters[prefix] = (DB.meta.counters[prefix] || 0) + 1;
  return `${prefix}-${pad(DB.meta.counters[prefix], len)}`;
}

/* =========================================================
 * 時間（含展示用的時間快轉）
 * ========================================================= */
function now() { return Date.now() + (DB ? DB.meta.timeOffset : 0); }
function advanceTime(ms) {
  DB.meta.timeOffset += ms;
  runScheduledChecks();
  Store.save();
}

/* =========================================================
 * 查詢函式
 * ========================================================= */
const Q = {
  station: (id) => DB.stations.find(s => s.station_id === id),
  user: (id) => DB.users.find(u => u.user_id === id),
  umbrella: (id) => DB.umbrellas.find(u => u.umbrella_id === id),
  rental: (id) => DB.rentals.find(r => r.rental_id === id),
  plan: (id) => DB.ratePlans.find(p => p.plan_id === id),
  planForUser: (user) => DB.ratePlans.find(p => p.user_type === user.user_type && p.is_active),
  equipmentOf: (stationId) => DB.equipment.find(e => e.station_id === stationId),
  methodsOf: (userId) => DB.paymentMethods.filter(m => m.user_id === userId),
  defaultMethod: (userId) => DB.paymentMethods.find(m => m.user_id === userId && m.is_default) || DB.paymentMethods.find(m => m.user_id === userId),
  method: (id) => DB.paymentMethods.find(m => m.method_id === id),
  umbrellasAt: (stationId) => DB.umbrellas.filter(u => u.station_id === stationId && u.status === 'AVAILABLE'),
  activeRentalOf: (userId) => DB.rentals.find(r => r.user_id === userId && r.status === 'ACTIVE'),
  rentalsOf: (userId) => DB.rentals.filter(r => r.user_id === userId).sort((a, b) => b.borrow_time - a.borrow_time),
  notificationsOf: (userId) => DB.notifications.filter(n => n.user_id === userId).sort((a, b) => b.sent_at - a.sent_at),
  unreadCount: (userId) => DB.notifications.filter(n => n.user_id === userId && !n.is_read).length,
  pendingLostFee: (userId) => DB.payments.find(p => p.user_id === userId && p.payment_type === 'LOST_FEE' && p.status === 'PENDING'),

  stationStats(stationId) {
    const s = Q.station(stationId);
    const available = Q.umbrellasAt(stationId).length;
    return { station: s, available, free: s.capacity - available, capacity: s.capacity, open: s.status === 'NORMAL' };
  },
  // 依示意圖座標計算距離，用於推薦附近站點
  nearbyStations(stationId, mode) {
    const base = Q.station(stationId);
    return DB.stations
      .filter(s => s.station_id !== stationId && s.status === 'NORMAL')
      .map(s => {
        const st = Q.stationStats(s.station_id);
        const dist = Math.hypot(s.map_x - base.map_x, s.map_y - base.map_y);
        return { ...st, walkMin: Math.max(2, Math.round(dist / 18)) };
      })
      .filter(st => mode === 'borrow' ? st.available > 0 : st.free > 0)
      .sort((a, b) => a.walkMin - b.walkMin)
      .slice(0, 3);
  },
  rentalMinutes(rental) {
    return durationMinutes(rental.borrow_time, rental.return_time || now());
  },
  currentFee(rental) {
    return calcFee(Q.rentalMinutes(rental), Q.plan(rental.plan_id));
  },
  isOverdue(rental) {
    return rental.status === 'ACTIVE' && (now() - rental.borrow_time) >= RULES.overdueHours * HOUR;
  }
};

/* =========================================================
 * 通知服務（E5）
 * ========================================================= */
function notify(userId, type, title, content, rentalId) {
  DB.notifications.push({
    notification_id: nextId('NTF'), user_id: userId, rental_id: rentalId || null, type,
    title, content, sent_at: now(), is_read: false
  });
}

/* =========================================================
 * 第三方付款服務（E3）— 模擬
 * ========================================================= */
function paymentRecord(rental, userId, methodId, type, amount, status = 'SUCCESS') {
  const ts = now();
  const d = new Date(ts);
  const p = {
    payment_id: nextId('PAY'), rental_id: rental ? rental.rental_id : null, user_id: userId, method_id: methodId,
    payment_type: type, amount, status,
    transaction_no: status === 'SUCCESS' ? `TXN-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${nextId('TXNSEQ').split('-')[1]}` : null,
    created_at: ts
  };
  DB.payments.push(p);
  return p;
}

/* =========================================================
 * 1.0 使用者與站點查詢管理：登入（規格 4.9）
 * ========================================================= */
const Auth = {
  validateCampusId(type, id) {
    if (type === 'STUDENT' && !/^\d{9}$/.test(id)) return '學號格式錯誤：請輸入 9 碼數字';
    if (type === 'STAFF' && !/^T\d{5}$/i.test(id)) return '員工編號格式錯誤：請輸入 T 加 5 碼數字（例：T10023）';
    return null;
  },
  // 學生／教職員：模擬政大單一登入
  loginCampus(type, campusId, password) {
    campusId = campusId.trim().toUpperCase();
    const err = Auth.validateCampusId(type, campusId);
    if (err) return { ok: false, error: err };
    if (!password) return { ok: false, error: '請輸入密碼' };
    let user = DB.users.find(u => u.user_type === type && u.campus_id === campusId);
    let isNew = false;
    if (!user) {
      // 首次登入：依單一登入回傳的身分資料自動建立帳號，並綁定預設付款方式
      isNew = true;
      user = { user_id: nextId('USR'), user_type: type, campus_id: campusId, phone: null, name: (type === 'STUDENT' ? '同學 ' : '教職員 ') + campusId.slice(-3), status: 'ACTIVE', created_at: now() };
      DB.users.push(user);
      DB.paymentMethods.push({ method_id: nextId('PM'), user_id: user.user_id, method_type: 'CREDIT_CARD', display_name: 'VISA •••• ' + campusId.slice(-4).padStart(4, '0'), is_default: true });
      notify(user.user_id, 'SYSTEM', '帳號建立完成', '已透過政大單一登入建立帳號，並綁定預設付款方式。');
      Store.save();
    }
    return { ok: true, user, isNew };
  },
  // 訪客：手機＋簡訊驗證碼
  sendOtp(phone) {
    if (!/^09\d{8}$/.test(phone)) return { ok: false, error: '手機號碼格式錯誤：請輸入 09 開頭的 10 碼數字' };
    const code = String(Math.floor(100000 + Math.random() * 900000));
    return { ok: true, code };  // 正式系統會透過通知服務（E5）發送簡訊
  },
  verifyOtp(phone, input, code) {
    if (input !== code) return { ok: false, error: '驗證碼錯誤，請重新輸入' };
    const user = DB.users.find(u => u.user_type === 'VISITOR' && u.phone === phone);
    return { ok: true, user: user || null };
  },
  registerVisitor(phone, name) {
    if (!name.trim()) return { ok: false, error: '請輸入姓名' };
    const user = { user_id: nextId('USR'), user_type: 'VISITOR', campus_id: null, phone, name: name.trim(), status: 'ACTIVE', created_at: now() };
    DB.users.push(user);
    DB.paymentMethods.push({ method_id: nextId('PM'), user_id: user.user_id, method_type: 'MOBILE_PAY', display_name: 'Apple Pay', is_default: true });
    notify(user.user_id, 'SYSTEM', '歡迎使用傘享政大', '訪客借傘時會預先授權 NT$300，歸還後依實際費用扣款並釋放授權。');
    Store.save();
    return { ok: true, user };
  }
};

/* =========================================================
 * 2.0 雨傘租借處理（DFD Level-1：2.1～2.6）
 * ========================================================= */
function validateBorrow(userId, stationId) {
  const user = Q.user(userId);
  const st = Q.stationStats(stationId);
  if (user.status === 'SUSPENDED') return { code: 'SUSPENDED', error: '帳號已停權：您有未結清的遺失賠償，請先至「我的」完成結清。' };
  if (Q.activeRentalOf(userId)) return { code: 'HAS_ACTIVE', error: '您目前已有借用中的雨傘，每人同時只能借 1 把。' };
  if (!Q.defaultMethod(userId)) return { code: 'NO_METHOD', error: '尚未綁定付款方式，請先至「我的」新增。' };
  if (!st.open) return { code: 'STATION_DOWN', error: `${st.station.name}站設備維護中，暫停借還服務。` };
  if (st.available === 0) return { code: 'NO_UMBRELLA', error: `${st.station.name}站目前沒有可借的雨傘。` };
  return null;
}

function borrowUmbrella(userId, stationId, methodId) {
  // 2.2 驗證資格與雨傘狀態
  const invalid = validateBorrow(userId, stationId);
  if (invalid) return { ok: false, ...invalid };
  const user = Q.user(userId);
  const plan = Q.planForUser(user);
  const method = Q.method(methodId) || Q.defaultMethod(userId);

  // 指定傘位：取號碼最小的可借雨傘
  const umb = Q.umbrellasAt(stationId).sort((a, b) => a.slot_no - b.slot_no)[0];
  const slot = umb.slot_no;

  // 4.0 先向第三方付款服務申請預授權（授權失敗就不建立租借紀錄）
  const rental = {
    rental_id: nextId('RNT'), user_id: userId, umbrella_id: umb.umbrella_id,
    borrow_station_id: stationId, return_station_id: null, plan_id: plan.plan_id,
    borrow_time: now(), return_time: null, status: 'ACTIVE', fee: 0, overdue_notified: false
  };
  const preauth = paymentRecord(rental, userId, method.method_id, 'PREAUTH', plan.preauth_amount);

  // 2.3 建立租借紀錄（並記錄預授權交易）
  DB.rentals.push(rental);

  // 2.4 傘架解鎖、2.5 確認取傘與更新雨傘狀態
  umb.status = 'RENTED';
  umb.station_id = null;
  umb.slot_no = null;
  umb.use_count++;

  // 2.6 回傳結果並通知
  notify(userId, 'BORROW', '借傘成功', `已於${Q.station(stationId).name}站借出 ${umb.umbrella_id}（第 ${slot} 號傘位），開始計時。前 ${plan.free_minutes} 分鐘免費。`, rental.rental_id);
  Store.save();
  return { ok: true, rental, umbrella: umb, slot, preauth, plan };
}

/* =========================================================
 * 3.0 雨傘歸還處理 ＋ 4.0 費用與付款處理
 * ========================================================= */
function validateReturn(stationId) {
  const st = Q.stationStats(stationId);
  if (!st.open) return { code: 'STATION_DOWN', error: `${st.station.name}站設備維護中，請選擇其他站點歸還。` };
  if (st.free === 0) return { code: 'FULL', error: `${st.station.name}站傘架已滿，請選擇其他站點歸還。` };
  return null;
}

function freeSlotOf(stationId) {
  const used = new Set(Q.umbrellasAt(stationId).map(u => u.slot_no));
  for (let i = 1; i <= Q.station(stationId).capacity; i++) if (!used.has(i)) return i;
  return null;
}

function returnUmbrella(rentalId, stationId, damage) {
  const rental = Q.rental(rentalId);
  if (!rental || rental.status !== 'ACTIVE') return { ok: false, error: '找不到使用中的租借紀錄。' };
  const invalid = validateReturn(stationId);
  if (invalid) return { ok: false, ...invalid };

  const umb = Q.umbrella(rental.umbrella_id);
  const plan = Q.plan(rental.plan_id);
  const slot = freeSlotOf(stationId);

  // 傘架確認還傘 → 停止計時
  rental.return_time = now();
  rental.return_station_id = stationId;
  const minutes = durationMinutes(rental.borrow_time, rental.return_time);
  const fee = calcFee(minutes, plan);
  rental.fee = fee;
  rental.status = 'RETURNED';

  // 雨傘狀態：有損壞 → 維修中並建立維修單；否則放回傘架
  let maint = null;
  if (damage) {
    umb.status = 'MAINTENANCE';
    umb.station_id = null;
    umb.slot_no = null;
    maint = {
      maintenance_id: nextId('MNT'), target_type: 'UMBRELLA', umbrella_id: umb.umbrella_id, equipment_id: null,
      rental_id: rental.rental_id, issue_type: damage.issue_type, description: damage.description || '',
      reported_by: 'USER', status: 'PENDING', reported_at: now(), resolved_at: null, admin_id: null
    };
    DB.maintenance.push(maint);
  } else {
    umb.status = 'AVAILABLE';
    umb.station_id = stationId;
    umb.slot_no = slot;
  }

  // 第三方付款：扣款（費用 > 0）並釋放預授權
  const preauth = DB.payments.find(p => p.rental_id === rental.rental_id && p.payment_type === 'PREAUTH');
  const methodId = preauth ? preauth.method_id : Q.defaultMethod(rental.user_id).method_id;
  let charge = null;
  if (fee > 0) charge = paymentRecord(rental, rental.user_id, methodId, 'CHARGE', fee);
  const release = paymentRecord(rental, rental.user_id, methodId, 'RELEASE', preauth ? preauth.amount : plan.preauth_amount);

  const cross = stationId !== rental.borrow_station_id;
  notify(rental.user_id, 'RETURN', '還傘完成', `已於${Q.station(stationId).name}站歸還${cross ? '（跨站歸還）' : ''}，使用 ${formatDuration(minutes)}。`, rental.rental_id);
  notify(rental.user_id, 'PAYMENT', fee > 0 ? `付款成功 NT$${fee}` : '本次免費', fee > 0 ? `已從 ${Q.method(methodId).display_name} 扣款 NT$${fee}，預授權已釋放。` : `使用未超過 ${plan.free_minutes} 分鐘，不收費；預授權已釋放。`, rental.rental_id);
  Store.save();
  return { ok: true, rental, minutes, fee, plan, charge, release, slot: damage ? null : slot, maint, cross, method: Q.method(methodId) };
}

/* =========================================================
 * 逾期與遺失（規格 4.6）— 系統定期檢查
 * ========================================================= */
function runScheduledChecks() {
  let changed = false;
  const t = now();
  DB.rentals.filter(r => r.status === 'ACTIVE').forEach(r => {
    const hours = (t - r.borrow_time) / HOUR;
    const station = Q.station(r.borrow_station_id);
    // 依活動圖 AD-05：先判斷逾期（滿 72 小時），再判斷遺失（滿 7 天）
    if (hours >= RULES.overdueHours && !r.overdue_notified) {
      r.overdue_notified = true;
      notify(r.user_id, 'OVERDUE', '借用已逾期', `您於${station.name}站借出的雨傘已超過 72 小時，請盡快歸還。超過 7 天將視為遺失並收取賠償 NT$${Q.plan(r.plan_id).lost_fee}。`, r.rental_id);
      changed = true;
    }
    if (hours >= RULES.lostHours) {
      const plan = Q.plan(r.plan_id);
      const umb = Q.umbrella(r.umbrella_id);
      r.status = 'LOST';
      r.fee = plan.lost_fee;
      umb.status = 'LOST';
      const user = Q.user(r.user_id);
      user.status = 'SUSPENDED';
      const pre = DB.payments.find(p => p.rental_id === r.rental_id && p.payment_type === 'PREAUTH');
      paymentRecord(r, r.user_id, pre ? pre.method_id : Q.defaultMethod(r.user_id).method_id, 'RELEASE', pre ? pre.amount : plan.preauth_amount);
      paymentRecord(r, r.user_id, pre ? pre.method_id : Q.defaultMethod(r.user_id).method_id, 'LOST_FEE', plan.lost_fee, 'PENDING');
      notify(r.user_id, 'LOST', '雨傘已視為遺失', `${umb.umbrella_id} 借出超過 7 天未歸還，已視為遺失，需支付遺失賠償 NT$${plan.lost_fee}。結清前暫停借傘。`, r.rental_id);
      changed = true;
    }
  });
  if (changed) Store.save();
  return changed;
}

function settleLostFee(userId) {
  const p = Q.pendingLostFee(userId);
  if (!p) return { ok: false, error: '沒有待結清的款項。' };
  const d = new Date(now());
  p.status = 'SUCCESS';
  p.created_at = now();
  p.transaction_no = `TXN-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${nextId('TXNSEQ').split('-')[1]}`;
  const user = Q.user(userId);
  if (!DB.payments.some(x => x.user_id === userId && x.payment_type === 'LOST_FEE' && x.status === 'PENDING')) user.status = 'ACTIVE';
  notify(userId, 'PAYMENT', `已結清遺失賠償 NT$${p.amount}`, '帳號已恢復正常，可以再次借傘。', p.rental_id);
  Store.save();
  return { ok: true, payment: p };
}

function addPaymentMethod(userId, type) {
  const isFirst = Q.methodsOf(userId).length === 0;
  const m = {
    method_id: nextId('PM'), user_id: userId, method_type: type,
    display_name: type === 'CREDIT_CARD' ? 'VISA •••• ' + pad(Math.floor(Math.random() * 9999), 4) : '街口支付',
    is_default: isFirst
  };
  DB.paymentMethods.push(m);
  Store.save();
  return m;
}
function setDefaultMethod(userId, methodId) {
  Q.methodsOf(userId).forEach(m => { m.is_default = m.method_id === methodId; });
  Store.save();
}

/* =========================================================
 * 5.0 站點與設備管理（管理後台）
 * ========================================================= */
const Admin = {
  login(account, password) {
    const a = DB.admins.find(x => x.account === account);
    if (!a || password !== 'admin') return { ok: false, error: '帳號或密碼錯誤（展示帳號：admin / admin）' };
    return { ok: true, admin: a };
  },
  stationOverview() {
    return DB.stations.map(s => {
      const st = Q.stationStats(s.station_id);
      const eq = Q.equipmentOf(s.station_id);
      const flags = [];
      if (!st.open) flags.push('MAINTENANCE');
      else {
        if (st.available <= RULES.lowStock) flags.push('LOW');
        if (st.free <= RULES.nearFull) flags.push('FULL');
      }
      return { ...st, equipment: eq, flags };
    });
  },
  dispatchSuggestions() {
    const list = Admin.stationOverview().filter(s => s.open);
    const targets = list.filter(s => s.available <= RULES.lowStock).sort((a, b) => a.available - b.available);
    const sources = list.filter(s => s.available >= RULES.dispatchSourceMin).map(s => ({ ...s, spare: s.available - RULES.dispatchKeep }));
    const out = [];
    targets.forEach(t => {
      let need = Math.min(RULES.dispatchTarget - t.available, t.free);
      sources.sort((a, b) => b.spare - a.spare);
      for (const s of sources) {
        if (need <= 0) break;
        const qty = Math.min(need, s.spare);
        if (qty > 0) {
          out.push({ from: s.station.station_id, to: t.station.station_id, quantity: qty, reason: `${t.station.name}僅剩 ${t.available} 把` });
          s.spare -= qty; need -= qty;
        }
      }
      const spareCount = DB.umbrellas.filter(u => u.status === 'SPARE').length;
      if (need > 0 && spareCount > 0) {
        out.push({ from: null, to: t.station.station_id, quantity: Math.min(need, spareCount), reason: `${t.station.name}僅剩 ${t.available} 把（由倉庫備品補足）` });
      }
    });
    return out;
  },
  dispatch(fromId, toId, qty, adminId) {
    qty = parseInt(qty, 10);
    if (!toId) return { ok: false, error: '請選擇目的站點。' };
    if (!qty || qty < 1) return { ok: false, error: '請輸入正確的調度數量。' };
    if (fromId === toId) return { ok: false, error: '來源與目的站點不能相同。' };
    const to = Q.stationStats(toId);
    if (to.free < qty) return { ok: false, error: `${to.station.name}只剩 ${to.free} 個空位，無法放入 ${qty} 把。` };
    let pool;
    if (fromId) {
      pool = Q.umbrellasAt(fromId).sort((a, b) => b.slot_no - a.slot_no);
      if (pool.length < qty) return { ok: false, error: `${Q.station(fromId).name}只有 ${pool.length} 把雨傘，數量不足。` };
    } else {
      pool = DB.umbrellas.filter(u => u.status === 'SPARE');
      if (pool.length < qty) return { ok: false, error: `倉庫備品只剩 ${pool.length} 把，數量不足。` };
    }
    pool.slice(0, qty).forEach(u => {
      u.status = 'AVAILABLE';
      u.station_id = toId;
      u.slot_no = freeSlotOf(toId);
    });
    const d = { dispatch_id: nextId('DSP'), from_station_id: fromId || null, to_station_id: toId, quantity: qty, admin_id: adminId, created_at: now() };
    DB.dispatches.push(d);
    Store.save();
    return { ok: true, dispatch: d };
  },
  reportEquipmentFault(stationId, issueType, description, adminId) {
    const eq = Q.equipmentOf(stationId);
    if (eq.status === 'FAULT') return { ok: false, error: '此站設備已是故障狀態。' };
    eq.status = 'FAULT';
    Q.station(stationId).status = 'MAINTENANCE';
    const m = {
      maintenance_id: nextId('MNT'), target_type: 'EQUIPMENT', umbrella_id: null, equipment_id: eq.equipment_id,
      rental_id: null, issue_type: issueType || '傘架故障', description: description || '',
      reported_by: 'ADMIN', status: 'PENDING', reported_at: now(), resolved_at: null, admin_id: adminId
    };
    DB.maintenance.push(m);
    Store.save();
    return { ok: true, maintenance: m };
  },
  resolveEquipment(maintenanceId, adminId) {
    const m = DB.maintenance.find(x => x.maintenance_id === maintenanceId);
    const eq = DB.equipment.find(e => e.equipment_id === m.equipment_id);
    m.status = 'RESOLVED'; m.resolved_at = now(); m.admin_id = adminId;
    eq.status = 'NORMAL'; eq.last_check_at = now();
    Q.station(eq.station_id).status = 'NORMAL';
    Store.save();
    return { ok: true };
  },
  // 雨傘維修完成：上架到站點，或報廢
  resolveUmbrella(maintenanceId, action, stationId, adminId) {
    const m = DB.maintenance.find(x => x.maintenance_id === maintenanceId);
    const u = Q.umbrella(m.umbrella_id);
    if (action === 'RESTOCK') {
      if (!stationId) return { ok: false, error: '請選擇上架站點。' };
      const st = Q.stationStats(stationId);
      if (!st.open) return { ok: false, error: `${st.station.name}站維護中，無法上架。` };
      if (st.free < 1) return { ok: false, error: `${st.station.name}站沒有空位。` };
      u.status = 'AVAILABLE'; u.station_id = stationId; u.slot_no = freeSlotOf(stationId);
    } else if (action === 'SPARE') {
      u.status = 'SPARE'; u.station_id = null; u.slot_no = null;
    } else if (action === 'SCRAP') {
      u.status = 'SCRAPPED'; u.station_id = null; u.slot_no = null;
    }
    m.status = 'RESOLVED'; m.resolved_at = now(); m.admin_id = adminId;
    Store.save();
    return { ok: true };
  },
  updatePlan(planId, fields) {
    const p = Q.plan(planId);
    const keys = ['free_minutes', 'hourly_rate', 'daily_cap', 'preauth_amount', 'lost_fee'];
    for (const k of keys) {
      const v = parseInt(fields[k], 10);
      if (isNaN(v) || v < 0) return { ok: false, error: '數值必須是 0 以上的整數。' };
    }
    // 修改費率時建立新版本，已在使用中的租借仍適用原費率
    const inUse = DB.rentals.some(r => r.plan_id === planId && r.status === 'ACTIVE');
    if (inUse) {
      const ver = (p.version || 1) + 1;
      const base = planId.replace(/-V\d+$/, '');
      const newPlan = { ...p, plan_id: `${base}-V${ver}`, version: ver, is_active: true };
      keys.forEach(k => { newPlan[k] = parseInt(fields[k], 10); });
      p.is_active = false;
      DB.ratePlans.push(newPlan);
    } else {
      keys.forEach(k => { p[k] = parseInt(fields[k], 10); });
    }
    Store.save();
    return { ok: true };
  },
  dashboard() {
    const t = now();
    const startToday = new Date(t); startToday.setHours(0, 0, 0, 0);
    const s0 = startToday.getTime();
    const todayRentals = DB.rentals.filter(r => r.borrow_time >= s0 && r.borrow_time <= t);
    const revenueOf = (from, to) => DB.payments
      .filter(p => (p.payment_type === 'CHARGE' || p.payment_type === 'LOST_FEE') && p.status === 'SUCCESS' && p.created_at >= from && p.created_at < to)
      .reduce((sum, p) => sum + p.amount, 0);
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const from = s0 - i * DAY, to = from + DAY;
      const d = new Date(from);
      days.push({
        label: `${d.getMonth() + 1}/${d.getDate()}`,
        rentals: DB.rentals.filter(r => r.borrow_time >= from && r.borrow_time < to && r.borrow_time <= t).length,
        revenue: revenueOf(from, Math.min(to, t + 1))
      });
    }
    const returned7 = DB.rentals.filter(r => r.status === 'RETURNED' && r.return_time >= s0 - 6 * DAY);
    const cross7 = returned7.filter(r => r.return_station_id !== r.borrow_station_id).length;
    const overview = Admin.stationOverview();
    return {
      active: DB.rentals.filter(r => r.status === 'ACTIVE').length,
      overdue: DB.rentals.filter(r => Q.isOverdue(r)).length,
      todayCount: todayRentals.length,
      todayRevenue: revenueOf(s0, t + 1),
      inStation: DB.umbrellas.filter(u => u.status === 'AVAILABLE').length,
      totalUmbrellas: DB.umbrellas.filter(u => u.status !== 'SCRAPPED').length,
      spare: DB.umbrellas.filter(u => u.status === 'SPARE').length,
      lowStations: overview.filter(s => s.flags.includes('LOW')).length,
      pendingIssues: DB.maintenance.filter(m => m.status === 'PENDING').length,
      crossRate: returned7.length ? Math.round(cross7 / returned7.length * 100) : 0,
      days, overview,
      umbrellaStatus: ['AVAILABLE', 'RENTED', 'MAINTENANCE', 'LOST', 'SPARE'].map(k => ({ key: k, count: DB.umbrellas.filter(u => u.status === k).length }))
    };
  }
};

/* =========================================================
 * 格式化
 * ========================================================= */
function formatDuration(minutes) {
  if (minutes < 60) return `${minutes} 分鐘`;
  const d = Math.floor(minutes / 1440);
  const h = Math.floor((minutes % 1440) / 60);
  const m = minutes % 60;
  return [d ? `${d} 天` : '', h ? `${h} 小時` : '', m ? `${m} 分` : ''].filter(Boolean).join(' ');
}
function formatClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return (d ? `${d}天 ` : '') + `${pad(h)}:${pad(m)}:${pad(sec)}`;
}
function formatDateTime(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${d.getFullYear()}/${pad(d.getMonth() + 1)}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function formatShort(ts) {
  if (!ts) return '—';
  const d = new Date(ts);
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function relativeTime(ts) {
  const diff = now() - ts;
  if (diff < MIN) return '剛剛';
  if (diff < HOUR) return `${Math.floor(diff / MIN)} 分鐘前`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} 小時前`;
  return `${Math.floor(diff / DAY)} 天前`;
}
function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

Store.load();
runScheduledChecks();
