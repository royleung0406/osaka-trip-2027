// 旅行手帳 — 多旅程共享 planner 主程式
// 兩種模式：
// 1. 示範模式（firebase-config.js 未填）：資料存喺瀏覽器 localStorage，唔會同步。
// 2. 正式模式：Google 登入＋Firestore 即時同步。每個旅程有自己嘅
//    成員名單同邀請碼；旅程擁有人（同全域管理員）可以產生／更換
//    邀請碼、移除成員、封存旅程。舊大阪旅程（osaka2027）資料原封不動。
import { firebaseConfig, ADMIN_EMAILS } from "./firebase-config.js";
import {
  DAYS, SEED_ITEMS, SEED_BOOKINGS, SEED_PLACES, CHECKLIST, CHECKLIST_TEMPLATE,
  ALTERNATIVES, SAKURA_NOTE, OSAKA_TRIP_META,
  ITEM_CATEGORIES, ITEM_STATUSES, EXPENSE_CATEGORIES, CURRENCIES,
  BOOKING_TYPES, BOOKING_STATUSES, PLACE_CATEGORIES, PLACE_PRIORITIES,
  CHECKLIST_CATEGORIES, COVER_THEMES,
} from "./seed-data.js";

const LEGACY_TRIP_ID = "osaka2027";
const DEMO_MEMBERS = [
  { uid: "demo-ho", email: "", displayName: "Ho" },
  { uid: "demo-girlfriend", email: "", displayName: "女朋友" },
];

const $ = (sel) => document.querySelector(sel);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const configured =
  firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YOUR_") &&
  firebaseConfig.projectId && !firebaseConfig.projectId.includes("YOUR_");

const state = {
  mode: configured ? "firebase" : "demo",
  user: null,            // { uid, email, displayName }
  isGlobalAdmin: false,
  view: "gate",          // gate | home | trip
  trips: [],             // 我嘅旅程 metadata 列表
  trip: null,            // 目前旅程 metadata（含 id）
  members: [],
  inviteCode: undefined, // undefined 未載入；null 未設定；string 現行碼
  items: [],
  expenses: [],
  places: [],
  bookings: [],
  checklistItems: [],    // [{ id, label, category, done }]
  checklistLoaded: false,
  selectedDay: "all",
  tab: "overview",
};

let db = null;
let fb = null;
let unsubscribers = [];
let demoDB = null;

function isAdminEmail(email) {
  return ADMIN_EMAILS.map((e) => e.toLowerCase()).includes((email || "").toLowerCase());
}
function isTripOwner() {
  return !!(state.trip && state.user && state.trip.ownerUid === state.user.uid);
}
function canManageTrip() {
  return state.isGlobalAdmin || isTripOwner();
}
function whoAmI() {
  if (state.mode === "demo") return "Ho";
  return state.user?.displayName || state.user?.email || "";
}

function memberLabel(member) {
  const base = (member.displayName || "").trim() ||
    (member.email ? member.email.split("@")[0] : "成員");
  const dupes = state.members.filter((m) =>
    ((m.displayName || "").trim() || (m.email ? m.email.split("@")[0] : "成員")) === base);
  if (dupes.length > 1 && member.email) return `${base}（${member.email.split("@")[0]}）`;
  return base;
}
function memberNames() {
  const names = state.members.map(memberLabel);
  return names.length > 0 ? names : DEMO_MEMBERS.map((m) => m.displayName);
}

// ---------- 通用小工具 ----------
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { t.hidden = true; }, 2800);
}

const CURRENCY_SYMBOLS = {
  JPY: "¥", HKD: "HK$", TWD: "NT$", KRW: "₩", THB: "฿", SGD: "S$",
  CNY: "CN¥", USD: "US$", EUR: "€", GBP: "£", AUD: "A$",
};
function fmtMoney(amount, currency) {
  const digits = ["JPY", "KRW"].includes(currency) ? 0 : 2;
  const num = Number(amount || 0).toLocaleString("zh-Hant", {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
  return (CURRENCY_SYMBOLS[currency] || currency + " ") + num;
}

function fmtEdited(item) {
  if (!item.updatedAt) return "";
  const d = new Date(item.updatedAt);
  const when = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return item.updatedBy ? `最後由 ${item.updatedBy} 改 · ${when}` : `最後更新 ${when}`;
}

const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
function parseDate(dateStr) {
  return new Date(dateStr + "T00:00:00");
}
function fmtDateShort(dateStr) {
  if (!dateStr) return "";
  const d = parseDate(dateStr);
  return `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAYS[d.getDay()]}`;
}
function fmtDateRange(trip) {
  if (!trip?.startDate) return "";
  const s = parseDate(trip.startDate);
  const e = trip.endDate ? parseDate(trip.endDate) : s;
  const sameYear = s.getFullYear() === e.getFullYear();
  const left = `${s.getFullYear()} 年 ${s.getMonth() + 1} 月 ${s.getDate()} 日`;
  const right = sameYear
    ? `${e.getMonth() + 1} 月 ${e.getDate()} 日`
    : `${e.getFullYear()} 年 ${e.getMonth() + 1} 月 ${e.getDate()} 日`;
  return trip.endDate && trip.endDate !== trip.startDate ? `${left} – ${right}` : left;
}
function tripDays(trip) {
  if (!trip?.startDate) return [];
  const days = [];
  const cur = parseDate(trip.startDate);
  const end = parseDate(trip.endDate || trip.startDate);
  while (cur <= end && days.length < 62) {
    const iso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, "0")}-${String(cur.getDate()).padStart(2, "0")}`;
    days.push(iso);
    cur.setDate(cur.getDate() + 1);
  }
  return days;
}
function countdownText(trip) {
  if (!trip?.startDate) return "—";
  const start = parseDate(trip.startDate);
  const end = parseDate(trip.endDate || trip.startDate);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((start - today) / 86400000);
  if (diff > 0) return `仲有 ${diff} 日`;
  if (today <= end) return "旅程進行中";
  return "已完結";
}
function fmtDateTime(value) {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return `${d.getMonth() + 1}/${d.getDate()} ${WEEKDAYS[d.getDay()]} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function sortBy(list, keyFn) {
  return [...list].sort((a, b) => keyFn(a).localeCompare(keyFn(b)));
}
function generateInviteCode() {
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}
function newId(prefix) {
  return prefix + "-" + Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2, 8);
}
function inviteLink(tripId) {
  const url = new URL(window.location.href);
  url.search = "?trip=" + encodeURIComponent(tripId);
  url.hash = "";
  return url.toString();
}
function parseTripRef(text) {
  const raw = (text || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    return url.searchParams.get("trip") || "";
  } catch {
    return raw.replace(/^.*[?&]trip=/, "").split(/[&#\s]/)[0];
  }
}

// ---------- 示範模式資料 ----------
const demoStore = {
  key: "travel-planner-demo-v2",
  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    const osaka = {
      id: LEGACY_TRIP_ID,
      ...OSAKA_TRIP_META,
      ownerUid: "demo-ho", ownerEmail: "",
      createdAt: Date.now(),
      members: DEMO_MEMBERS.map((m) => ({ ...m, joinedAt: Date.now() })),
      inviteCode: "DEMO2027",
      items: SEED_ITEMS.map((s, i) => ({ ...s, id: "demo-item-" + i })),
      expenses: [],
      places: SEED_PLACES.map((p, i) => ({ ...p, id: "demo-place-" + i })),
      bookings: SEED_BOOKINGS.map((b, i) => ({ ...b, id: "demo-booking-" + i })),
      checklistItems: osakaChecklistItems(),
    };
    const fresh = { trips: [osaka] };
    this.save(fresh);
    return fresh;
  },
  save(data) {
    try { localStorage.setItem(this.key, JSON.stringify(data)); } catch { /* ignore */ }
  },
  reset() { localStorage.removeItem(this.key); },
};

function osakaChecklistItems() {
  const categoryById = {
    flights: "出發前", usj: "出發前", arima: "出發前", garner: "出發前",
    sakura: "出發前", outlet: "行李", "transport-card": "出發前", insurance: "證件",
  };
  return CHECKLIST.map((c) => ({
    id: c.id, label: c.label, category: categoryById[c.id] || "其他", done: false,
  }));
}
function demoTrip() {
  return demoDB.trips.find((t) => t.id === state.trip?.id) || null;
}
function persistDemo() {
  const t = demoTrip();
  if (!t) return;
  Object.assign(t, {
    members: state.members, items: state.items, expenses: state.expenses,
    places: state.places, bookings: state.bookings,
    checklistItems: state.checklistItems,
  });
  demoStore.save(demoDB);
}
function syncDemoTripMeta() {
  const t = demoTrip();
  if (t && state.trip) Object.assign(t, state.trip);
  demoStore.save(demoDB);
  state.trips = demoDB.trips.map(stripTripData);
}
function stripTripData(t) {
  const { members, items, expenses, places, bookings, checklistItems, inviteCode, ...meta } = t;
  return meta;
}

// ---------- 資料層（demo / firebase 共用） ----------
function tripCol(name) {
  return fb.collection(db, "trips", state.trip.id, name);
}
function tripDocRef(...path) {
  return fb.doc(db, "trips", state.trip.id, ...path);
}

const store = {
  async addDoc(collectionName, data) {
    const payload = { ...data, updatedBy: whoAmI(), updatedAt: Date.now() };
    if (state.mode === "demo") {
      const record = { ...payload, id: newId("demo") };
      state[collectionName].push(record);
      persistDemo(); renderTripBody();
      return record.id;
    }
    const ref = await fb.addDoc(tripCol(collectionName), payload);
    return ref.id;
  },
  async updateDoc(collectionName, id, data) {
    const payload = { ...data, updatedBy: whoAmI(), updatedAt: Date.now() };
    if (state.mode === "demo") {
      state[collectionName] = state[collectionName].map((r) => {
        if (r.id !== id) return r;
        const merged = { ...r, ...payload };
        if (collectionName === "expenses") { delete merged.payer; delete merged.split; }
        return merged;
      });
      persistDemo(); renderTripBody();
    } else {
      if (collectionName === "expenses") {
        payload.payer = fb.deleteField();
        payload.split = fb.deleteField();
      }
      await fb.updateDoc(tripDocRef(collectionName, id), payload);
    }
  },
  async deleteDoc(collectionName, id) {
    if (state.mode === "demo") {
      state[collectionName] = state[collectionName].filter((r) => r.id !== id);
      persistDemo(); renderTripBody();
    } else {
      await fb.deleteDoc(tripDocRef(collectionName, id));
    }
  },
  async saveChecklist() {
    if (state.mode === "demo") { persistDemo(); return; }
    await fb.setDoc(tripDocRef("meta", "checklist"), {
      items: state.checklistItems, updatedBy: whoAmI(), updatedAt: Date.now(),
    });
  },
  async seedOsaka() {
    const stamp = { updatedBy: whoAmI(), updatedAt: Date.now() };
    if (state.mode === "demo") {
      if (state.items.length === 0) {
        state.items = SEED_ITEMS.map((s, i) => ({ ...s, ...stamp, id: "demo-item-" + i }));
      }
      if (state.bookings.length === 0) {
        state.bookings = SEED_BOOKINGS.map((b, i) => ({ ...b, ...stamp, id: "demo-booking-" + i }));
      }
      if (state.places.length === 0) {
        state.places = SEED_PLACES.map((p, i) => ({ ...p, ...stamp, id: "demo-place-" + i }));
      }
      if (state.checklistItems.length === 0) state.checklistItems = osakaChecklistItems();
      persistDemo(); renderTripBody();
      return;
    }
    const batch = fb.writeBatch(db);
    if (state.items.length === 0) {
      for (const s of SEED_ITEMS) batch.set(fb.doc(tripCol("items")), { ...s, ...stamp });
    }
    if (state.bookings.length === 0) {
      for (const b of SEED_BOOKINGS) batch.set(fb.doc(tripCol("bookings")), { ...b, ...stamp });
    }
    if (state.places.length === 0) {
      for (const p of SEED_PLACES) batch.set(fb.doc(tripCol("places")), { ...p, ...stamp });
    }
    if (state.checklistItems.length === 0) {
      batch.set(tripDocRef("meta", "checklist"), {
        items: osakaChecklistItems(), ...stamp,
      });
    }
    await batch.commit();
  },
};

// ---------- Hero ----------
const THEME_CLASS = {
  wine: "theme-wine", sakura: "theme-sakura", sky: "theme-sky",
  matcha: "theme-matcha", mustard: "theme-mustard", indigo: "theme-indigo",
};

function renderHero() {
  const hero = $("#hero");
  hero.replaceChildren();
  const isTrip = state.view === "trip" && state.trip;
  hero.className = "hero " + (isTrip
    ? (THEME_CLASS[state.trip.coverTheme] || "theme-wine")
    : "theme-wine");

  const inner = el("div", "hero-inner");
  if (isTrip) {
    const trip = state.trip;
    inner.append(el("p", "hero-eyebrow",
      (trip.destinationEn || "TRAVEL JOURNAL").toUpperCase()));
    inner.append(el("h1", "hero-title", trip.title));
    const route = [trip.destination, trip.country].filter(Boolean).join(" · ");
    inner.append(el("p", "hero-sub",
      [fmtDateRange(trip), route].filter(Boolean).join("　·　")));
    inner.append(el("p", "hero-countdown", countdownText(trip)));

    const nav = el("nav", "hero-nav");
    nav.setAttribute("aria-label", "旅程分頁");
    const back = el("button", "nav-chip nav-chip-back", "← 我的旅程");
    back.type = "button";
    back.addEventListener("click", () => goHome());
    nav.append(back);
    for (const [tab, label] of [
      ["overview", "總覽"], ["itinerary", "行程"], ["places", "景點手帳"],
      ["expenses", "記帳"], ["checklist", "清單"], ["members", "成員"],
    ]) {
      const chip = el("button",
        "nav-chip" + (state.tab === tab ? " is-active" : ""), label);
      chip.type = "button";
      chip.addEventListener("click", () => {
        state.tab = tab;
        renderHero(); renderTripBody();
      });
      nav.append(chip);
    }
    inner.append(nav);
  } else {
    inner.append(el("p", "hero-eyebrow", "TRAVEL JOURNAL"));
    inner.append(el("h1", "hero-title", "旅行手帳"));
    inner.append(el("p", "hero-sub", "同朋友一齊編行程 · 記低每個地方 · 記帳分帳"));
    if (state.view === "home") {
      const nav = el("nav", "hero-nav");
      nav.setAttribute("aria-label", "主要操作");
      const create = el("button", "nav-chip is-active", "＋ 新增旅程");
      create.type = "button";
      create.addEventListener("click", () => openTripDialog());
      const join = el("button", "nav-chip", "加入旅程");
      join.type = "button";
      join.addEventListener("click", () => {
        $("#join-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
        $("#join-ref")?.focus();
      });
      nav.append(create, join);
      inner.append(nav);
    }
  }
  inner.append(renderSyncBar());
  hero.append(inner);

  const wave = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  wave.setAttribute("class", "hero-wave");
  wave.setAttribute("viewBox", "0 0 1440 70");
  wave.setAttribute("preserveAspectRatio", "none");
  wave.setAttribute("aria-hidden", "true");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("d", "M0,40 C240,80 480,0 720,35 C960,70 1200,10 1440,45 L1440,70 L0,70 Z");
  wave.append(path);
  hero.append(wave);
}

function renderSyncBar() {
  const bar = el("div", "sync-bar");
  bar.setAttribute("role", "status");
  if (state.mode === "demo") {
    bar.append(el("span", "sync-pill warn", "示範模式：資料只存喺呢部機，未同步"));
    const reset = el("button", "btn btn-small btn-ghost-light", "重設示範資料");
    reset.type = "button";
    reset.addEventListener("click", () => {
      if (!confirm("重設示範資料？會回復做大阪示範旅程。")) return;
      demoStore.reset();
      demoDB = demoStore.load();
      state.trips = demoDB.trips.map(stripTripData);
      goHome();
      toast("示範資料已重設");
    });
    bar.append(reset);
  } else if (state.user) {
    bar.append(el("span", "sync-pill ok",
      `${state.user.displayName || state.user.email}${state.isGlobalAdmin ? "（管理員）" : ""} · 即時同步中`));
    const out = el("button", "btn btn-small btn-ghost-light", "登出");
    out.type = "button";
    out.addEventListener("click", async () => { await fb.signOut(fb.auth); });
    bar.append(out);
  }
  return bar;
}

// ---------- 首頁：我的旅程 ----------
function tripStatus(trip) {
  if (trip.archived) return "已封存";
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (trip.startDate && parseDate(trip.startDate) > today) return countdownText(trip);
  if (trip.endDate && parseDate(trip.endDate) < today) return "已完結";
  return "進行中";
}

function tripCard(trip) {
  const card = el("article",
    "trip-card " + (THEME_CLASS[trip.coverTheme] || "theme-wine"));
  const cover = el("div", "trip-cover");
  cover.append(el("span", "trip-cover-symbol",
    trip.symbol || (trip.destination || trip.title || "旅").slice(0, 1)));
  cover.append(el("span", "trip-cover-eyebrow",
    (trip.destinationEn || trip.country || "TRAVEL").toUpperCase()));
  card.append(cover);

  const body = el("div", "trip-card-body");
  body.append(el("h3", "trip-card-title", trip.title));
  body.append(el("p", "trip-card-meta",
    [trip.destination, trip.country].filter(Boolean).join(" · ")));
  body.append(el("p", "trip-card-meta", fmtDateRange(trip)));
  const foot = el("div", "trip-card-foot");
  foot.append(el("span", "status-capsule", tripStatus(trip)));
  const open = el("button", "btn btn-primary btn-small", "打開手帳");
  open.type = "button";
  open.addEventListener("click", () => openTrip(trip.id));
  foot.append(open);
  body.append(foot);
  card.append(body);
  return card;
}

function renderHome() {
  state.view = "home";
  state.trip = null;
  renderHero();
  const app = $("#app");
  app.hidden = false;
  $("#gate").hidden = true;
  app.replaceChildren();

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const active = state.trips.filter((t) => !t.archived);
  const archived = state.trips.filter((t) => t.archived);
  const upcoming = active
    .filter((t) => !t.endDate || parseDate(t.endDate) >= today)
    .sort((a, b) => (a.startDate || "").localeCompare(b.startDate || ""));
  const past = active
    .filter((t) => t.endDate && parseDate(t.endDate) < today)
    .sort((a, b) => (b.startDate || "").localeCompare(a.startDate || ""));

  const head = el("div", "panel-head");
  head.append(el("h2", "section-title", "我的旅程"));
  const createBtn = el("button", "btn btn-primary", "＋ 新增旅程");
  createBtn.type = "button";
  createBtn.addEventListener("click", () => openTripDialog());
  head.append(createBtn);
  app.append(head);

  if (state.trips.length === 0) {
    app.append(el("p", "empty-note",
      "未有旅程。㩒「新增旅程」開第一本手帳，或者用朋友俾嘅連結＋邀請碼加入。"));
  }
  for (const [label, list] of [["即將出發／進行中", upcoming], ["去過嘅地方", past]]) {
    if (list.length === 0) continue;
    app.append(el("p", "eyebrow", label));
    const grid = el("div", "trip-grid");
    for (const trip of list) grid.append(tripCard(trip));
    app.append(grid);
  }
  if (archived.length > 0) {
    app.append(el("p", "eyebrow", "已封存"));
    const grid = el("div", "trip-grid");
    for (const trip of archived) grid.append(tripCard(trip));
    app.append(grid);
  }

  // 加入旅程
  const joinCard = el("article", "card join-card");
  joinCard.id = "join-card";
  joinCard.append(el("p", "eyebrow", "JOIN A TRIP"));
  joinCard.append(el("h2", null, "用邀請碼加入朋友嘅旅程"));
  joinCard.append(el("p", "muted",
    "貼上朋友俾你嘅旅程連結（或者旅程 ID），再入邀請碼同你嘅顯示名。"));
  const form = el("form", "join-form");
  const refLabel = el("label", null, "旅程連結／ID");
  const refInput = document.createElement("input");
  refInput.id = "join-ref";
  refInput.type = "text";
  refInput.placeholder = "貼上連結，或者旅程 ID";
  refLabel.append(refInput);
  const nameLabel = el("label", null, "你嘅顯示名（記帳分帳會用）");
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.maxLength = 50;
  nameInput.value = state.user?.displayName || (state.mode === "demo" ? "Ho" : "");
  nameLabel.append(nameInput);
  const codeLabel = el("label", null, "邀請碼");
  const codeInput = document.createElement("input");
  codeInput.type = "text";
  codeInput.maxLength = 16;
  codeInput.autocomplete = "off";
  codeInput.autocapitalize = "characters";
  codeInput.className = "invite-input";
  codeInput.placeholder = "8 個英文字母／數字";
  codeLabel.append(codeInput);
  const error = el("p", "gate-error");
  error.hidden = true;
  const actions = el("div", "gate-actions");
  const joinBtn = el("button", "btn btn-primary", "加入旅程");
  joinBtn.type = "submit";
  actions.append(joinBtn);
  form.append(refLabel, nameLabel, codeLabel, error, actions);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const tripId = parseTripRef(refInput.value);
    const code = codeInput.value.trim().toUpperCase();
    const displayName = nameInput.value.trim() ||
      state.user?.displayName || "成員";
    if (!tripId || !code) {
      error.textContent = "請填旅程連結／ID 同邀請碼。";
      error.hidden = false;
      return;
    }
    joinBtn.disabled = true;
    error.hidden = true;
    try {
      await joinTrip(tripId, code, displayName);
    } catch {
      error.textContent = "加入唔到：連結或者邀請碼可能唔啱，請同朋友核對。";
      error.hidden = false;
      joinBtn.disabled = false;
    }
  });
  joinCard.append(form);
  app.append(joinCard);
}

// ---------- Gate 畫面 ----------
function showGate(build) {
  state.view = "gate";
  renderHero();
  $("#app").hidden = true;
  const gate = $("#gate");
  gate.hidden = false;
  gate.replaceChildren();
  const card = el("article", "card gate-card");
  build(card);
  gate.append(card);
}

function setupGate() {
  showGate((card) => {
    card.append(el("p", "eyebrow", "DEMO MODE"));
    card.append(el("h2", null, "仲差少少設定，先可以同朋友同步"));
    card.append(el("p", null,
      "而家係示範模式：可以即刻試晒多旅程、行程、景點手帳同記帳，但資料只存喺呢部機，唔會同步俾其他人。"));
    const steps = el("ol");
    for (const text of [
      "跟 README.md 開 GitHub repo 同 Firebase project",
      "將 Firebase web config 同管理員 email 填入 js/firebase-config.js",
      "喺 Firebase 將 GitHub Pages 網域加入 Authorised domains，並發布 firestore.rules",
      "推上 GitHub 開 Pages；登入後建立旅程，產生邀請碼俾朋友",
    ]) steps.append(el("li", null, text));
    card.append(steps);
    const actions = el("div", "gate-actions");
    const demoBtn = el("button", "btn btn-primary", "入示範模式預覽");
    demoBtn.type = "button";
    demoBtn.addEventListener("click", () => renderHome());
    actions.append(demoBtn);
    card.append(actions);
  });
}

function loginGate() {
  showGate((card) => {
    card.append(el("p", "eyebrow", "TRAVEL JOURNAL"));
    card.append(el("h2", null, "旅行手帳"));
    card.append(el("p", null,
      "用 Google 帳戶登入之後，就可以建立自己嘅旅程，或者用朋友俾嘅連結＋邀請碼加入，一齊改行程同記帳，改動即時同步。"));
    const actions = el("div", "gate-actions");
    const loginBtn = el("button", "btn btn-primary", "用 Google 登入");
    loginBtn.type = "button";
    loginBtn.addEventListener("click", async () => {
      loginBtn.disabled = true;
      try {
        await fb.signInWithPopup(fb.auth, new fb.GoogleAuthProvider());
      } catch (err) {
        toast("登入失敗：" + (err?.code || "請再試"));
        loginBtn.disabled = false;
      }
    });
    actions.append(loginBtn);
    card.append(actions);
  });
}

function joinGate(tripId, message = "") {
  showGate((card) => {
    card.append(el("p", "eyebrow", "JOIN A TRIP"));
    card.append(el("h2", null, "入邀請碼加入呢個旅程"));
    card.append(el("p", null,
      `你而家登入緊 ${state.user.email}。呢個帳戶未加入呢個旅程，入返朋友俾你嘅邀請碼就可以一齊睇同改，之後唔使再入。`));
    if (message) card.append(el("p", "gate-error", message));
    const form = el("form", "join-form");
    const nameLabel = el("label", null, "你嘅顯示名（記帳分帳會用）");
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 50;
    nameInput.value = state.user.displayName || "";
    nameInput.placeholder = "例如：阿明";
    nameLabel.append(nameInput);
    const codeLabel = el("label", null, "邀請碼");
    const codeInput = document.createElement("input");
    codeInput.type = "text";
    codeInput.maxLength = 16;
    codeInput.autocomplete = "off";
    codeInput.autocapitalize = "characters";
    codeInput.placeholder = "8 個英文字母／數字";
    codeInput.className = "invite-input";
    codeLabel.append(codeInput);
    const error = el("p", "gate-error");
    error.hidden = true;
    const actions = el("div", "gate-actions");
    const joinBtn = el("button", "btn btn-primary", "加入");
    joinBtn.type = "submit";
    const homeBtn = el("button", "btn", "返我的旅程");
    homeBtn.type = "button";
    homeBtn.addEventListener("click", () => goHome());
    const outBtn = el("button", "btn", "登出");
    outBtn.type = "button";
    outBtn.addEventListener("click", async () => { await fb.signOut(fb.auth); });
    actions.append(joinBtn, homeBtn, outBtn);
    form.append(nameLabel, codeLabel, error, actions);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const code = codeInput.value.trim().toUpperCase();
      const displayName = nameInput.value.trim() ||
        state.user.displayName || state.user.email.split("@")[0];
      if (!code) {
        error.textContent = "請入邀請碼。";
        error.hidden = false;
        return;
      }
      joinBtn.disabled = true;
      error.hidden = true;
      try {
        await joinTrip(tripId, code, displayName);
        toast("歡迎加入！");
      } catch {
        error.textContent =
          "加入唔到：邀請碼可能唔啱，或者旅程擁有人未設定邀請碼。請核對邀請碼，或者叫佢喺旅程「成員」頁產生新碼俾你。";
        error.hidden = false;
        joinBtn.disabled = false;
      }
    });
    card.append(form);
    codeInput.focus();
  });
}

// ---------- 旅程頁 ----------
function renderTripBody() {
  if (state.view !== "trip" || !state.trip) return;
  const app = $("#app");
  app.hidden = false;
  $("#gate").hidden = true;
  app.replaceChildren();
  const renderers = {
    overview: renderOverview, itinerary: renderItinerary, places: renderPlaces,
    expenses: renderExpenses, checklist: renderChecklist, members: renderMembers,
  };
  (renderers[state.tab] || renderOverview)(app);
}

function panelHead(title, eyebrow, actionLabel, onAction) {
  const head = el("div", "panel-head");
  const left = el("div");
  if (eyebrow) left.append(el("p", "eyebrow", eyebrow));
  left.append(el("h2", "section-title", title));
  head.append(left);
  if (actionLabel) {
    const btn = el("button", "btn btn-primary", actionLabel);
    btn.type = "button";
    btn.addEventListener("click", onAction);
    head.append(btn);
  }
  return head;
}

function mapButton(query, label = "地圖") {
  const btn = el("button", "btn btn-small btn-map", label);
  btn.type = "button";
  btn.addEventListener("click", () => openMap(query));
  return btn;
}
function openMap(query) {
  const destination = [state.trip?.destination, state.trip?.country]
    .filter(Boolean).join(" ");
  const fullQuery = query.includes(destination) || !destination
    ? query : `${query} ${destination}`;
  $("#map-dialog-title").textContent = query;
  const wrap = $("#map-frame-wrap");
  wrap.replaceChildren();
  const iframe = document.createElement("iframe");
  iframe.className = "map-frame";
  iframe.loading = "lazy";
  iframe.title = query + " 地圖";
  iframe.src = "https://maps.google.com/maps?q=" +
    encodeURIComponent(fullQuery) + "&output=embed";
  wrap.append(iframe);
  const link = $("#map-open-link");
  link.href = "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(fullQuery);
  $("#map-dialog").showModal();
}

function actionButtons(onEdit, onDelete, editedRecord) {
  const actions = el("div", "item-actions");
  const editBtn = el("button", "btn btn-small", "編輯");
  editBtn.type = "button";
  editBtn.addEventListener("click", onEdit);
  const delBtn = el("button", "btn btn-small btn-danger", "刪除");
  delBtn.type = "button";
  delBtn.addEventListener("click", onDelete);
  actions.append(editBtn, delBtn);
  const edited = editedRecord ? fmtEdited(editedRecord) : "";
  if (edited) actions.append(el("span", "edited-by", edited));
  return actions;
}

// ---------- 總覽 ----------
function bookingCard(booking) {
  const card = el("article", "booking-card ticket-card");
  const top = el("div", "booking-top");
  top.append(el("span", "eyebrow", (booking.type || "預訂").toUpperCase()));
  top.append(el("span",
    "status-capsule status-" + (booking.status || "建議"), booking.status || "建議"));
  card.append(top);
  card.append(el("h3", "booking-title", booking.title));
  const when = [fmtDateTime(booking.startAt),
    booking.endAt ? "→ " + fmtDateTime(booking.endAt) : ""]
    .filter(Boolean).join(" ");
  if (when) card.append(el("p", "booking-meta", when));
  if (booking.from || booking.to) {
    card.append(el("p", "booking-route",
      [booking.from, booking.to].filter(Boolean).join("  →  ")));
  }
  if (booking.location) card.append(el("p", "booking-meta", booking.location));
  if (booking.details) card.append(el("p", "booking-note", booking.details));
  const foot = el("div", "booking-foot");
  if (booking.price !== "" && booking.price != null && Number(booking.price) > 0) {
    foot.append(el("span", "booking-price",
      fmtMoney(booking.price, booking.currency || state.trip.defaultCurrency || "JPY")));
  }
  const mapQuery = booking.location || booking.to || booking.title;
  if (mapQuery) foot.append(mapButton(mapQuery));
  card.append(foot);
  card.append(actionButtons(
    () => openBookingDialog(booking),
    async () => {
      if (!confirm(`刪除預訂「${booking.title}」？`)) return;
      try { await store.deleteDoc("bookings", booking.id); toast("已刪除"); }
      catch { toast("刪除失敗，請再試"); }
    },
    booking));
  return card;
}

function renderOverview(app) {
  const trip = state.trip;
  app.append(panelHead("總覽", "OVERVIEW", "＋ 新增預訂", () => openBookingDialog()));

  const stats = el("div", "stat-grid");
  const stat = (label, value, sub) => {
    const card = el("article", "stat-card");
    card.append(el("span", "stat-label", label));
    card.append(el("strong", "stat-value", value));
    if (sub) card.append(el("small", "muted", sub));
    return card;
  };
  stats.append(stat("距離出發", countdownText(trip), fmtDateRange(trip)));
  stats.append(stat("同行成員", `${state.members.length} 人`,
    state.members.map(memberLabel).join("、") || "未有成員"));
  const doneCount = state.checklistItems.filter((c) => c.done).length;
  stats.append(stat("出發清單",
    state.checklistItems.length ? `${doneCount}/${state.checklistItems.length}` : "未建立",
    "去「清單」頁逐項剔"));
  stats.append(stat("景點手帳", `${state.places.length} 個`,
    `${state.places.filter((p) => p.visited).length} 個去咗`));
  app.append(stats);

  if (trip.id === LEGACY_TRIP_ID && state.items.length === 0 &&
      state.bookings.length === 0) {
    const seedBox = el("div", "seed-box");
    seedBox.append(el("p", null,
      "呢個旅程仲係空嘅，要唔要載入大阪建議行程、預訂同景點做底稿？之後可以逐項改。"));
    const seedBtn = el("button", "btn btn-primary", "載入大阪底稿");
    seedBtn.type = "button";
    seedBtn.addEventListener("click", async () => {
      try { await store.seedOsaka(); toast("大阪底稿已載入"); }
      catch { toast("載入失敗，請再試"); }
    });
    seedBox.append(seedBtn);
    app.append(seedBox);
  }

  app.append(el("p", "eyebrow", "BOOKINGS"));
  app.append(el("h2", "section-title", "航班・酒店・預訂"));
  if (state.bookings.length === 0) {
    app.append(el("p", "empty-note", "未有預訂紀錄，㩒「新增預訂」記低航班、酒店同門票啦。"));
  } else {
    const grid = el("div", "booking-grid");
    for (const booking of sortBy(state.bookings, (b) => b.startAt || "9999")) {
      grid.append(bookingCard(booking));
    }
    app.append(grid);
  }

  // 每日主題（大阪用種子主題；其他旅程由行程推導）
  app.append(el("p", "eyebrow", "DAY BY DAY"));
  app.append(el("h2", "section-title", "每日一覽"));
  const days = tripDays(trip);
  const themes = el("div", "day-themes");
  days.forEach((date, index) => {
    const seedDay = trip.id === LEGACY_TRIP_ID
      ? DAYS.find((d) => d.date === date) : null;
    const dayItems = state.items.filter((i) => i.date === date);
    const card = el("button", "day-theme");
    card.type = "button";
    card.append(el("span", "eyebrow", `DAY ${index + 1}`));
    card.append(el("strong", null, fmtDateShort(date)));
    card.append(el("span", null,
      seedDay?.theme || (dayItems[0]?.title || "未有安排")));
    card.append(el("small", "muted", `${dayItems.length} 項行程`));
    card.addEventListener("click", () => {
      state.selectedDay = date;
      state.tab = "itinerary";
      renderHero(); renderTripBody();
    });
    themes.append(card);
  });
  app.append(themes);

  if (trip.id === LEGACY_TRIP_ID) {
    const sakura = el("article", "card tip-card");
    sakura.append(el("p", "eyebrow", "SAKURA FORECAST"));
    sakura.append(el("h2", null, "櫻花預報"));
    sakura.append(el("p", null, SAKURA_NOTE));
    app.append(sakura);

    const altCard = el("article", "card");
    altCard.append(el("p", "eyebrow", "PLAN B"));
    altCard.append(el("h2", null, "備選方案"));
    for (const alt of ALTERNATIVES) {
      const wrap = el("div", "alt");
      wrap.append(el("h3", null, alt.title), el("p", null, alt.body));
      altCard.append(wrap);
    }
    app.append(altCard);
  } else {
    const tip = el("article", "card tip-card");
    tip.append(el("p", "eyebrow", "TRAVEL TIP"));
    tip.append(el("h2", null, "手帳小貼士"));
    tip.append(el("p", null,
      "喺「景點手帳」記低想去嘅地方，排好之後先搬入「行程」；航班酒店訂好就入「預訂」，狀態改做「已訂」。"));
    app.append(tip);
  }
}

// ---------- 行程 ----------
function renderDayTabs(app) {
  const wrap = el("div", "day-tabs");
  wrap.setAttribute("role", "tablist");
  wrap.setAttribute("aria-label", "揀日子");
  const days = tripDays(state.trip);
  const makeTab = (value, label, sub) => {
    const btn = el("button",
      "day-tab" + (state.selectedDay === value ? " is-active" : ""));
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.append(document.createTextNode(label));
    if (sub) btn.append(el("small", null, sub));
    btn.addEventListener("click", () => {
      state.selectedDay = value;
      renderTripBody();
    });
    return btn;
  };
  wrap.append(makeTab("all", "全部",
    state.trip.startDate && state.trip.endDate
      ? `${fmtDateShort(state.trip.startDate)}–${fmtDateShort(state.trip.endDate)}`
      : ""));
  days.forEach((date, index) => {
    const seedDay = state.trip.id === LEGACY_TRIP_ID
      ? DAYS.find((d) => d.date === date) : null;
    wrap.append(makeTab(date, `DAY ${index + 1}`,
      `${fmtDateShort(date)}${seedDay ? " · " + seedDay.theme : ""}`));
  });
  app.append(wrap);
}

function periodOf(time) {
  const hour = Number((time || "12:00").slice(0, 2));
  if (hour < 12) return "上午";
  if (hour < 18) return "下午";
  return "晚上";
}

function itemCard(itemData) {
  const card = el("article", "item-card" + (itemData.done ? " is-done" : ""));
  card.append(el("span", "timeline-dot"));
  card.append(el("div", "item-time", itemData.time || "--:--"));
  const body = el("div", "item-body");
  body.append(el("h3", "item-title", itemData.title));
  const badges = el("div", "badges");
  badges.append(el("span", "badge badge-cat", itemData.category || "其他"));
  badges.append(el("span",
    "badge badge-status-" + (itemData.status || "建議"), itemData.status || "建議"));
  if (itemData.transport) {
    badges.append(el("span", "badge badge-transport", itemData.transport));
  }
  body.append(badges);
  if (itemData.location) body.append(el("p", "item-meta", itemData.location));
  if (itemData.note) body.append(el("p", "item-note", itemData.note));

  const actions = el("div", "item-actions");
  const doneLabel = el("label", "done-toggle");
  const doneBox = document.createElement("input");
  doneBox.type = "checkbox";
  doneBox.checked = !!itemData.done;
  doneBox.addEventListener("change", async () => {
    try { await store.updateDoc("items", itemData.id, { done: doneBox.checked }); }
    catch { toast("儲存失敗，請再試"); doneBox.checked = !doneBox.checked; }
  });
  doneLabel.append(doneBox, document.createTextNode("完成"));
  actions.append(doneLabel);
  if (itemData.location) actions.append(mapButton(itemData.location));
  const editBtn = el("button", "btn btn-small", "編輯");
  editBtn.type = "button";
  editBtn.addEventListener("click", () => openItemDialog(itemData));
  const delBtn = el("button", "btn btn-small btn-danger", "刪除");
  delBtn.type = "button";
  delBtn.addEventListener("click", async () => {
    if (!confirm(`刪除「${itemData.title}」？`)) return;
    try { await store.deleteDoc("items", itemData.id); toast("已刪除"); }
    catch { toast("刪除失敗，請再試"); }
  });
  actions.append(editBtn, delBtn);
  const edited = fmtEdited(itemData);
  if (edited) actions.append(el("span", "edited-by", edited));
  body.append(actions);
  card.append(body);
  return card;
}

function renderItinerary(app) {
  app.append(panelHead("行程", "ITINERARY", "＋ 新增行程", () => openItemDialog()));
  renderDayTabs(app);

  if (state.trip.id === LEGACY_TRIP_ID && state.items.length === 0) {
    const seedBox = el("div", "seed-box");
    seedBox.append(el("p", null, "行程仲係空嘅，要唔要載入大阪建議行程做底稿？之後可以逐項改。"));
    const seedBtn = el("button", "btn btn-primary", "載入建議行程");
    seedBtn.type = "button";
    seedBtn.addEventListener("click", async () => {
      if (!confirm("載入建議行程？載入後可以逐項編輯或刪除。")) return;
      try { await store.seedOsaka(); toast("建議行程已載入"); }
      catch { toast("載入失敗，請再試"); }
    });
    seedBox.append(seedBtn);
    app.append(seedBox);
  }

  const visible = sortBy(state.items, (i) => (i.date || "") + (i.time || ""))
    .filter((i) => state.selectedDay === "all" || i.date === state.selectedDay);
  if (visible.length === 0) {
    app.append(el("p", "empty-note",
      state.items.length === 0
        ? "未有行程，㩒「新增行程」開始編啦。"
        : "呢日未有安排，㩒「新增行程」加啦。"));
    return;
  }

  const days = tripDays(state.trip);
  const timeline = el("div", "timeline");
  let currentDate = null;
  let currentPeriod = null;
  for (const itemData of visible) {
    if (itemData.date !== currentDate) {
      currentDate = itemData.date;
      currentPeriod = null;
      const dayIndex = days.indexOf(currentDate);
      const seedDay = state.trip.id === LEGACY_TRIP_ID
        ? DAYS.find((d) => d.date === currentDate) : null;
      const heading = el("div", "day-heading");
      heading.append(el("span", "eyebrow",
        dayIndex >= 0 ? `DAY ${dayIndex + 1}` : "DAY"));
      heading.append(el("h3", null,
        `${fmtDateShort(currentDate)}${seedDay ? " · " + seedDay.theme : ""}`));
      timeline.append(heading);
    }
    const period = periodOf(itemData.time);
    if (period !== currentPeriod) {
      currentPeriod = period;
      timeline.append(el("p", "period-label", period));
    }
    timeline.append(itemCard(itemData));
  }
  app.append(timeline);
}

// ---------- 景點手帳 ----------
const PLACE_SYMBOL = {
  "景點": "景", "美食": "食", "購物": "買", "住宿": "宿",
  "自然": "櫻", "文化": "文", "其他": "旅",
};
function renderPlaces(app) {
  app.append(panelHead("景點手帳", "PLACE JOURNAL", "＋ 新增景點",
    () => openPlaceDialog()));
  if (state.places.length === 0) {
    app.append(el("p", "empty-note",
      "未有景點。見到想去嘅地方就記低喺度，之後再排入行程。"));
    return;
  }
  const grid = el("div", "place-grid");
  const sorted = [...state.places].sort((a, b) =>
    (PLACE_PRIORITIES.indexOf(a.priority) - PLACE_PRIORITIES.indexOf(b.priority)) ||
    (a.name || "").localeCompare(b.name || ""));
  for (const place of sorted) {
    const card = el("article",
      "place-card " + (THEME_CLASS[state.trip.coverTheme] || "theme-wine") +
      (place.visited ? " is-visited" : ""));
    const cover = el("div", "place-cover");
    cover.append(el("span", "place-symbol",
      PLACE_SYMBOL[place.category] || "旅"));
    cover.append(el("span", "status-capsule",
      place.visited ? "去咗" : (place.priority || "想去")));
    card.append(cover);
    const body = el("div", "place-body");
    body.append(el("h3", "place-name", place.name));
    body.append(el("p", "place-meta",
      [place.area, place.category].filter(Boolean).join(" · ")));
    if (place.note) body.append(el("p", "place-note", place.note));
    const actions = el("div", "item-actions");
    const visitedLabel = el("label", "done-toggle");
    const visitedBox = document.createElement("input");
    visitedBox.type = "checkbox";
    visitedBox.checked = !!place.visited;
    visitedBox.addEventListener("change", async () => {
      try {
        await store.updateDoc("places", place.id, { visited: visitedBox.checked });
      } catch { toast("儲存失敗，請再試"); visitedBox.checked = !visitedBox.checked; }
    });
    visitedLabel.append(visitedBox, document.createTextNode("去咗"));
    actions.append(visitedLabel);
    actions.append(mapButton(place.area ? `${place.name} ${place.area}` : place.name));
    const editBtn = el("button", "btn btn-small", "編輯");
    editBtn.type = "button";
    editBtn.addEventListener("click", () => openPlaceDialog(place));
    const delBtn = el("button", "btn btn-small btn-danger", "刪除");
    delBtn.type = "button";
    delBtn.addEventListener("click", async () => {
      if (!confirm(`刪除景點「${place.name}」？`)) return;
      try { await store.deleteDoc("places", place.id); toast("已刪除"); }
      catch { toast("刪除失敗，請再試"); }
    });
    actions.append(editBtn, delBtn);
    body.append(actions);
    card.append(body);
    grid.append(card);
  }
  app.append(grid);
}

// ---------- 記帳（冇預算預覽，只有實際開支） ----------
function expensePayerName(exp) {
  return exp.payerName || exp.payer || "Ho";
}
function expenseParticipants(exp) {
  if (Array.isArray(exp.participants) && exp.participants.length > 0) {
    return exp.participants;
  }
  if (exp.split === "Ho全付") return ["Ho"];
  if (exp.split === "女朋友全付") return ["女朋友"];
  return ["Ho", "女朋友"];
}
function balancesFor(expenses, currency) {
  const balances = new Map();
  const add = (name, delta) => balances.set(name, (balances.get(name) || 0) + delta);
  for (const e of expenses) {
    if (e.currency !== currency) continue;
    const amount = Number(e.amount) || 0;
    const participants = expenseParticipants(e);
    add(expensePayerName(e), amount);
    for (const name of participants) add(name, -amount / participants.length);
  }
  for (const [name, value] of balances) {
    balances.set(name, Math.round(value * 100) / 100);
  }
  return balances;
}
function settlementSuggestions(expenses, currency) {
  const balances = balancesFor(expenses, currency);
  const creditors = [...balances.entries()]
    .filter(([, v]) => v > 0.005).map(([name, v]) => ({ name, v }))
    .sort((a, b) => b.v - a.v);
  const debtors = [...balances.entries()]
    .filter(([, v]) => v < -0.005).map(([name, v]) => ({ name, v: -v }))
    .sort((a, b) => b.v - a.v);
  const suggestions = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].v, creditors[j].v);
    if (pay > 0.005) {
      suggestions.push({
        from: debtors[i].name, to: creditors[j].name,
        amount: Math.round(pay * 100) / 100,
      });
    }
    debtors[i].v -= pay;
    creditors[j].v -= pay;
    if (debtors[i].v <= 0.005) i++;
    if (creditors[j].v <= 0.005) j++;
  }
  return suggestions;
}

function renderExpenses(app) {
  app.append(panelHead("記帳", "EXPENSES", "＋ 新增開支",
    () => openExpenseDialog()));

  if (state.expenses.length === 0) {
    app.append(el("p", "empty-note", "未有開支紀錄，㩒「新增開支」開始記帳啦。"));
  } else {
    const currenciesPresent = CURRENCIES.filter((currency) =>
      state.expenses.some((e) => e.currency === currency));
    const grid = el("div", "summary-grid");
    for (const currency of currenciesPresent) {
      const inCurrency = state.expenses.filter((e) => e.currency === currency);
      const total = inCurrency.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const card = el("article", "summary-card ticket-card");
      card.append(el("p", "eyebrow", currency + " TOTAL"));
      card.append(el("div", "summary-total", fmtMoney(total, currency)));
      const suggestions = settlementSuggestions(state.expenses, currency);
      const settleBox = el("div", "settle");
      settleBox.append(el("strong", null, "結算建議"));
      if (suggestions.length === 0) {
        settleBox.append(el("div", null, "啱啱好，唔使俾返"));
      } else {
        for (const s of suggestions) {
          settleBox.append(el("div", null,
            `${s.from} 俾返 ${s.to} ${fmtMoney(s.amount, currency)}`));
        }
      }
      card.append(settleBox);
      const rows = el("div", "cat-rows");
      for (const cat of EXPENSE_CATEGORIES) {
        const catTotal = inCurrency
          .filter((e) => e.category === cat)
          .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        if (catTotal === 0) continue;
        const row = el("div", "cat-row");
        row.append(el("span", null, cat),
          el("strong", null, fmtMoney(catTotal, currency)));
        rows.append(row);
      }
      card.append(rows);
      grid.append(card);
    }
    app.append(grid);
  }

  const list = el("div", "expense-list");
  const sorted = [...state.expenses].sort((a, b) =>
    ((b.date || "") + (b.updatedAt || 0)).localeCompare((a.date || "") + (a.updatedAt || 0)));
  for (const exp of sorted) {
    const card = el("article", "expense-card");
    const body = el("div", "expense-body");
    body.append(el("div", "expense-title", exp.title));
    const participants = expenseParticipants(exp);
    const splitText = participants.length === 1
      ? `${participants[0]}全付`
      : `${participants.join("、")}平均分`;
    body.append(el("div", "expense-meta",
      `${fmtDateShort(exp.date) || exp.date} · ${exp.category} · ${expensePayerName(exp)}俾 · ${splitText}` +
      (exp.note ? ` · ${exp.note}` : "")));
    body.append(actionButtons(
      () => openExpenseDialog(exp),
      async () => {
        if (!confirm(`刪除開支「${exp.title}」？`)) return;
        try { await store.deleteDoc("expenses", exp.id); toast("已刪除"); }
        catch { toast("刪除失敗，請再試"); }
      },
      exp));
    card.append(body, el("div", "expense-amount", fmtMoney(exp.amount, exp.currency)));
    list.append(card);
  }
  app.append(list);
}

// ---------- 清單 ----------
function renderChecklist(app) {
  app.append(panelHead("出發清單", "CHECKLIST", "＋ 新增項目",
    () => openChecklistDialog()));

  if (state.checklistItems.length === 0) {
    const box = el("div", "seed-box");
    box.append(el("p", null, "清單仲係空嘅。要唔要載入範本（證件、保險、行李…），之後逐項改？"));
    const btn = el("button", "btn btn-primary", "載入清單範本");
    btn.type = "button";
    btn.addEventListener("click", async () => {
      state.checklistItems = (state.trip.id === LEGACY_TRIP_ID
        ? osakaChecklistItems()
        : CHECKLIST_TEMPLATE.map((c, i) => ({
            id: "tpl-" + i, label: c.label, category: c.category, done: false,
          })));
      try { await store.saveChecklist(); renderTripBody(); toast("清單範本已載入"); }
      catch { toast("載入失敗，請再試"); }
    });
    box.append(btn);
    app.append(box);
    return;
  }

  const doneCount = state.checklistItems.filter((c) => c.done).length;
  const progress = el("article", "card tip-card");
  progress.append(el("p", "eyebrow", "PROGRESS"));
  progress.append(el("h2", null, `完成 ${doneCount} / ${state.checklistItems.length}`));
  const barOuter = el("div", "progress-bar");
  const barInner = el("div", "progress-fill");
  barInner.style.width =
    Math.round((doneCount / state.checklistItems.length) * 100) + "%";
  barOuter.append(barInner);
  progress.append(barOuter);
  app.append(progress);

  for (const category of CHECKLIST_CATEGORIES) {
    const itemsInCat = state.checklistItems.filter(
      (c) => (c.category || "其他") === category);
    if (itemsInCat.length === 0) continue;
    const card = el("article", "card");
    card.append(el("h2", null, category));
    const list = el("ul", "checklist");
    for (const entry of itemsInCat) {
      const li = el("li", entry.done ? "done" : "");
      const label = el("label");
      const box = document.createElement("input");
      box.type = "checkbox";
      box.checked = !!entry.done;
      box.addEventListener("change", async () => {
        entry.done = box.checked;
        li.classList.toggle("done", box.checked);
        try { await store.saveChecklist(); renderTripBody(); }
        catch {
          toast("儲存失敗，請再試");
          entry.done = !box.checked;
          box.checked = entry.done;
        }
      });
      label.append(box, el("span", null, entry.label));
      li.append(label);
      const editBtn = el("button", "btn btn-small", "編輯");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => openChecklistDialog(entry));
      const delBtn = el("button", "btn btn-small btn-danger", "刪除");
      delBtn.type = "button";
      delBtn.addEventListener("click", async () => {
        if (!confirm(`刪除清單項目「${entry.label}」？`)) return;
        state.checklistItems = state.checklistItems.filter((c) => c.id !== entry.id);
        try { await store.saveChecklist(); renderTripBody(); toast("已刪除"); }
        catch { toast("刪除失敗，請再試"); }
      });
      const rowActions = el("span", "checklist-actions");
      rowActions.append(editBtn, delBtn);
      li.append(rowActions);
      list.append(li);
    }
    card.append(list);
    app.append(card);
  }
}

// ---------- 成員 ----------
function fmtJoined(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} 加入`;
}

function renderMembers(app) {
  app.append(panelHead("成員", "MEMBERS"));

  // 邀請卡
  const inviteCard = el("article", "card");
  inviteCard.append(el("p", "eyebrow", "INVITE"));
  inviteCard.append(el("h2", null, "邀請朋友加入呢個旅程"));
  const linkRow = el("div", "invite-link-row");
  const linkInput = document.createElement("input");
  linkInput.type = "text";
  linkInput.readOnly = true;
  linkInput.value = inviteLink(state.trip.id);
  linkInput.setAttribute("aria-label", "旅程邀請連結");
  const copyLink = el("button", "btn btn-small", "複製連結");
  copyLink.type = "button";
  copyLink.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(linkInput.value);
      toast("邀請連結已複製");
    } catch { linkInput.select(); toast("複製唔到，請手動抄低"); }
  });
  linkRow.append(linkInput, copyLink);
  inviteCard.append(linkRow);

  if (canManageTrip()) {
    if (state.mode === "demo") {
      inviteCard.append(el("p", "muted",
        "示範模式邀請碼：" + (demoTrip()?.inviteCode || "—") +
        "（正式模式會由你喺度產生）"));
    } else if (state.inviteCode === undefined) {
      inviteCard.append(el("p", "muted", "載入邀請碼中…"));
    } else if (!state.inviteCode) {
      inviteCard.append(el("p", null,
        "未設定邀請碼。㩒下面個掣產生一個，之後將連結＋邀請碼俾朋友，佢哋用 Google 登入入碼一次就加入到。"));
    } else {
      inviteCard.append(el("p", "muted", "現行邀請碼（俾朋友加入用）："));
      const codeRow = el("div", "invite-code-row");
      codeRow.append(el("span", "invite-code", state.inviteCode));
      const copy = el("button", "btn btn-small", "複製");
      copy.type = "button";
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(state.inviteCode);
          toast("邀請碼已複製");
        } catch { toast("複製唔到，請手動抄低"); }
      });
      codeRow.append(copy);
      inviteCard.append(codeRow);
      inviteCard.append(el("p", "muted",
        "更換邀請碼之後舊碼即刻失效，唔可以再用嚟加入；已經加入嘅成員唔受影響。"));
    }
    if (state.mode === "firebase") {
      const genBtn = el("button", "btn btn-primary",
        state.inviteCode ? "更換邀請碼" : "產生邀請碼");
      genBtn.type = "button";
      genBtn.addEventListener("click", async () => {
        if (state.inviteCode &&
            !confirm("更換邀請碼？舊碼會即刻失效，未加入嘅人要用新碼；已加入嘅成員唔受影響。")) return;
        const code = generateInviteCode();
        try {
          await fb.setDoc(tripDocRef("meta", "access"), {
            inviteCode: code, updatedBy: whoAmI(), updatedAt: Date.now(),
          });
          state.inviteCode = code;
          renderTripBody();
          toast("邀請碼已更新：" + code);
        } catch { toast("產生邀請碼失敗，請再試"); }
      });
      const actions = el("div", "gate-actions");
      actions.append(genBtn);
      inviteCard.append(actions);
    }
  } else {
    inviteCard.append(el("p", "muted",
      "將上面連結俾朋友，邀請碼要問旅程擁有人攞。"));
  }
  app.append(inviteCard);

  // 成員名單
  const listCard = el("article", "card");
  listCard.append(el("h2", null, "同行成員"));
  if (state.members.length === 0) {
    listCard.append(el("p", "empty-note", "未有成員紀錄。"));
  }
  for (const member of state.members) {
    const row = el("div", "member-row");
    const left = el("div", "member-info");
    const nameLine = el("div", "member-name", memberLabel(member));
    if (state.trip.ownerUid === member.uid) {
      nameLine.append(el("span", "badge badge-cat", "擁有人"));
    }
    if (isAdminEmail(member.email)) {
      nameLine.append(el("span", "badge", "管理員"));
    }
    if (state.user && member.uid === state.user.uid) {
      nameLine.append(el("span", "badge", "你"));
    }
    left.append(nameLine);
    const sub = [canManageTrip() ? member.email : "", fmtJoined(member.joinedAt)]
      .filter(Boolean).join(" · ");
    if (sub) left.append(el("small", "muted", sub));
    row.append(left);

    if (canManageTrip() && state.mode === "firebase" &&
        member.uid !== state.trip.ownerUid &&
        !(state.user && member.uid === state.user.uid)) {
      const kick = el("button", "btn btn-small btn-danger", "移除");
      kick.type = "button";
      kick.addEventListener("click", async () => {
        if (!confirm(`移除「${memberLabel(member)}」？佢會即刻冇得再入嚟睇同改呢個旅程。`)) return;
        try {
          await fb.deleteDoc(tripDocRef("members", member.uid));
          toast("已移除成員");
        } catch { toast("移除失敗，請再試"); }
      });
      row.append(kick);
    }
    listCard.append(row);
  }

  const footerActions = el("div", "gate-actions");
  if (state.mode === "firebase" && state.user && !isTripOwner() &&
      state.members.some((m) => m.uid === state.user.uid)) {
    const leave = el("button", "btn btn-small", "退出呢個旅程");
    leave.type = "button";
    leave.addEventListener("click", async () => {
      if (!confirm("退出旅程？你會冇得再入嚟，要再入就要問擁有人攞邀請碼。")) return;
      try {
        await fb.deleteDoc(tripDocRef("members", state.user.uid));
        toast("已退出旅程");
        await loadMyTrips();
        goHome();
      } catch { toast("退出失敗，請再試"); }
    });
    footerActions.append(leave);
  }
  if (canManageTrip()) {
    const editBtn = el("button", "btn btn-small", "編輯旅程資料");
    editBtn.type = "button";
    editBtn.addEventListener("click", () => openTripDialog(state.trip));
    footerActions.append(editBtn);
    const archiveBtn = el("button", "btn btn-small",
      state.trip.archived ? "取消封存" : "封存旅程");
    archiveBtn.type = "button";
    archiveBtn.addEventListener("click", async () => {
      const next = !state.trip.archived;
      if (!confirm(next
        ? "封存呢個旅程？資料唔會刪，會搬去首頁「已封存」區。"
        : "取消封存，搬返去「我的旅程」？")) return;
      try {
        await updateTripMeta({ archived: next });
        toast(next ? "已封存" : "已取消封存");
        renderTripBody();
      } catch { toast("操作失敗，請再試"); }
    });
    footerActions.append(archiveBtn);
  }
  if (footerActions.children.length > 0) listCard.append(footerActions);
  app.append(listCard);
}

// ---------- 表單 ----------
function fillSelect(select, options, value) {
  select.replaceChildren();
  for (const opt of options) {
    const o = document.createElement("option");
    if (typeof opt === "object") { o.value = opt.id; o.textContent = opt.label; }
    else { o.value = opt; o.textContent = opt; }
    select.append(o);
  }
  const values = options.map((o) => (typeof o === "object" ? o.id : o));
  if (value && values.includes(value)) select.value = value;
}

let editingTripId = null;
function openTripDialog(existing = null) {
  editingTripId = existing?.id || null;
  const form = $("#trip-form");
  $("#trip-dialog-title").textContent = existing ? "編輯旅程" : "新增旅程";
  form.title.value = existing?.title || "";
  form.destination.value = existing?.destination || "";
  form.country.value = existing?.country || "";
  form.destinationEn.value = existing?.destinationEn || "";
  form.startDate.value = existing?.startDate || "";
  form.endDate.value = existing?.endDate || "";
  fillSelect(form.defaultCurrency, CURRENCIES, existing?.defaultCurrency || "JPY");
  fillSelect(form.coverTheme, COVER_THEMES, existing?.coverTheme || "wine");
  form.symbol.value = existing?.symbol || "";
  $("#trip-dialog").showModal();
  form.title.focus();
}

let editingItemId = null;
function openItemDialog(existing = null) {
  editingItemId = existing?.id || null;
  const form = $("#item-form");
  $("#item-dialog-title").textContent = existing ? "編輯行程" : "新增行程";
  form.date.min = state.trip.startDate || "";
  form.date.max = state.trip.endDate || "";
  form.date.value = existing?.date ||
    (state.selectedDay !== "all" ? state.selectedDay : state.trip.startDate || "");
  form.time.value = existing?.time || "10:00";
  form.title.value = existing?.title || "";
  form.location.value = existing?.location || "";
  form.transport.value = existing?.transport || "";
  fillSelect(form.category, ITEM_CATEGORIES, existing?.category || "景點");
  fillSelect(form.status, ITEM_STATUSES, existing?.status || "建議");
  form.note.value = existing?.note || "";
  $("#item-dialog").showModal();
  form.title.focus();
}

let editingBookingId = null;
function openBookingDialog(existing = null) {
  editingBookingId = existing?.id || null;
  const form = $("#booking-form");
  $("#booking-dialog-title").textContent = existing ? "編輯預訂" : "新增預訂";
  fillSelect(form.type, BOOKING_TYPES, existing?.type || "酒店");
  fillSelect(form.status, BOOKING_STATUSES, existing?.status || "建議");
  form.title.value = existing?.title || "";
  form.startAt.value = existing?.startAt || "";
  form.endAt.value = existing?.endAt || "";
  form.from.value = existing?.from || "";
  form.to.value = existing?.to || "";
  form.location.value = existing?.location || "";
  form.price.value = existing?.price ?? "";
  fillSelect(form.currency, CURRENCIES,
    existing?.currency || state.trip.defaultCurrency || "JPY");
  form.details.value = existing?.details || "";
  $("#booking-dialog").showModal();
  form.title.focus();
}

let editingPlaceId = null;
function openPlaceDialog(existing = null) {
  editingPlaceId = existing?.id || null;
  const form = $("#place-form");
  $("#place-dialog-title").textContent = existing ? "編輯景點" : "新增景點";
  form.name.value = existing?.name || "";
  form.area.value = existing?.area || "";
  fillSelect(form.category, PLACE_CATEGORIES, existing?.category || "景點");
  fillSelect(form.priority, PLACE_PRIORITIES, existing?.priority || "想去");
  form.note.value = existing?.note || "";
  $("#place-dialog").showModal();
  form.name.focus();
}

let editingChecklistId = null;
function openChecklistDialog(existing = null) {
  editingChecklistId = existing?.id || null;
  const form = $("#checklist-form");
  $("#checklist-dialog-title").textContent = existing ? "編輯清單項目" : "新增清單項目";
  form.label.value = existing?.label || "";
  fillSelect(form.category, CHECKLIST_CATEGORIES, existing?.category || "出發前");
  $("#checklist-dialog").showModal();
  form.label.focus();
}

let editingExpenseId = null;
function openExpenseDialog(existing = null) {
  editingExpenseId = existing?.id || null;
  const form = $("#expense-form");
  $("#expense-dialog-title").textContent = existing ? "編輯開支" : "新增開支";
  form.date.value = existing?.date || state.trip.startDate || "";
  form.title.value = existing?.title || "";
  form.amount.value = existing?.amount ?? "";
  fillSelect(form.currency, CURRENCIES,
    existing?.currency || state.trip.defaultCurrency || "JPY");
  fillSelect(form.category, EXPENSE_CATEGORIES, existing?.category || "餐飲");
  const names = memberNames();
  const payerName = existing ? expensePayerName(existing) : names[0];
  const payerOptions = names.includes(payerName) ? names : [...names, payerName];
  fillSelect(form.payer, payerOptions, payerName);
  const selected = existing ? expenseParticipants(existing) : names;
  const participantOptions = [...new Set([...names, ...selected])];
  const box = $("#participant-options");
  box.replaceChildren();
  for (const name of participantOptions) {
    const label = el("label", "participant-chip");
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.name = "participants";
    checkbox.value = name;
    checkbox.checked = selected.includes(name);
    label.append(checkbox, document.createTextNode(name));
    box.append(label);
  }
  form.note.value = existing?.note || "";
  $("#expense-dialog").showModal();
  form.title.focus();
}

function bindForms() {
  for (const dialog of document.querySelectorAll(".dialog")) {
    dialog.querySelector("[data-close]")?.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  $("#trip-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = {
      title: f.title.value.trim(),
      destination: f.destination.value.trim(),
      country: f.country.value.trim(),
      destinationEn: f.destinationEn.value.trim(),
      startDate: f.startDate.value,
      endDate: f.endDate.value || f.startDate.value,
      defaultCurrency: f.defaultCurrency.value,
      coverTheme: f.coverTheme.value,
      symbol: f.symbol.value.trim().slice(0, 2),
    };
    if (!data.title || !data.destination || !data.startDate) return;
    if (data.endDate < data.startDate) { toast("回程日期唔可以早過出發日期"); return; }
    try {
      if (editingTripId) {
        await updateTripMeta(data);
        $("#trip-dialog").close();
        renderHero(); renderTripBody();
        toast("旅程資料已更新");
      } else {
        const tripId = await createTrip(data);
        $("#trip-dialog").close();
        toast("旅程已建立");
        await openTrip(tripId);
      }
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#item-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = {
      date: f.date.value, time: f.time.value, title: f.title.value.trim(),
      location: f.location.value.trim(), transport: f.transport.value.trim(),
      category: f.category.value, status: f.status.value, note: f.note.value.trim(),
    };
    if (!data.title) return;
    try {
      if (editingItemId) await store.updateDoc("items", editingItemId, data);
      else await store.addDoc("items", { ...data, done: false });
      $("#item-dialog").close();
      toast("行程已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#booking-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = {
      type: f.type.value, status: f.status.value, title: f.title.value.trim(),
      startAt: f.startAt.value, endAt: f.endAt.value,
      from: f.from.value.trim(), to: f.to.value.trim(),
      location: f.location.value.trim(),
      price: f.price.value === "" ? "" : Number(f.price.value),
      currency: f.currency.value, details: f.details.value.trim(),
    };
    if (!data.title) return;
    try {
      if (editingBookingId) await store.updateDoc("bookings", editingBookingId, data);
      else await store.addDoc("bookings", data);
      $("#booking-dialog").close();
      toast("預訂已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#place-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = {
      name: f.name.value.trim(), area: f.area.value.trim(),
      category: f.category.value, priority: f.priority.value,
      note: f.note.value.trim(),
    };
    if (!data.name) return;
    try {
      if (editingPlaceId) await store.updateDoc("places", editingPlaceId, data);
      else await store.addDoc("places", { ...data, visited: false });
      $("#place-dialog").close();
      toast("景點已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#checklist-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const label = f.label.value.trim();
    if (!label) return;
    if (editingChecklistId) {
      state.checklistItems = state.checklistItems.map((c) =>
        c.id === editingChecklistId
          ? { ...c, label, category: f.category.value } : c);
    } else {
      state.checklistItems.push({
        id: newId("chk"), label, category: f.category.value, done: false,
      });
    }
    try {
      await store.saveChecklist();
      $("#checklist-dialog").close();
      renderTripBody();
      toast("清單已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#expense-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const participants = [...f.querySelectorAll('input[name="participants"]:checked')]
      .map((input) => input.value);
    if (participants.length === 0) { toast("至少揀一個人分帳"); return; }
    const data = {
      date: f.date.value, title: f.title.value.trim(),
      amount: Number(f.amount.value), currency: f.currency.value,
      category: f.category.value, payerName: f.payer.value,
      participants, note: f.note.value.trim(),
    };
    if (!data.title || !(data.amount >= 0)) return;
    try {
      if (editingExpenseId) await store.updateDoc("expenses", editingExpenseId, data);
      else await store.addDoc("expenses", data);
      $("#expense-dialog").close();
      toast("開支已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });
}

// ---------- 旅程建立／加入／開啟 ----------
async function createTrip(data) {
  if (state.mode === "demo") {
    const trip = {
      id: newId("trip"), ...data, archived: false,
      ownerUid: "demo-ho", ownerEmail: "", createdAt: Date.now(),
      members: [{ uid: "demo-ho", email: "", displayName: "Ho", joinedAt: Date.now() }],
      inviteCode: generateInviteCode(),
      items: [], expenses: [], places: [], bookings: [],
      checklistItems: CHECKLIST_TEMPLATE.map((c, i) => ({
        id: "tpl-" + i, label: c.label, category: c.category, done: false,
      })),
    };
    demoDB.trips.push(trip);
    demoStore.save(demoDB);
    state.trips = demoDB.trips.map(stripTripData);
    return trip.id;
  }
  const tripRef = fb.doc(fb.collection(db, "trips"));
  const meta = {
    ...data, archived: false,
    ownerUid: state.user.uid, ownerEmail: state.user.email,
    createdAt: Date.now(),
  };
  await fb.setDoc(tripRef, meta);
  await fb.setDoc(fb.doc(db, "trips", tripRef.id, "members", state.user.uid), {
    uid: state.user.uid, email: state.user.email,
    displayName: state.user.displayName || state.user.email.split("@")[0],
    inviteCode: "", joinedAt: Date.now(),
  });
  await fb.setDoc(fb.doc(db, "trips", tripRef.id, "meta", "access"), {
    inviteCode: generateInviteCode(), updatedBy: whoAmI(), updatedAt: Date.now(),
  });
  await fb.setDoc(fb.doc(db, "trips", tripRef.id, "meta", "checklist"), {
    items: CHECKLIST_TEMPLATE.map((c, i) => ({
      id: "tpl-" + i, label: c.label, category: c.category, done: false,
    })),
    updatedBy: whoAmI(), updatedAt: Date.now(),
  });
  await loadMyTrips();
  return tripRef.id;
}

async function updateTripMeta(data) {
  Object.assign(state.trip, data);
  if (state.mode === "demo") {
    syncDemoTripMeta();
    return;
  }
  const { id, ...meta } = state.trip;
  await fb.setDoc(fb.doc(db, "trips", id), meta, { merge: true });
  state.trips = state.trips.map((t) => (t.id === id ? { ...state.trip } : t));
}

async function joinTrip(tripId, code, displayName) {
  if (state.mode === "demo") {
    const trip = demoDB.trips.find((t) => t.id === tripId);
    if (!trip || (trip.inviteCode || "").toUpperCase() !== code) {
      throw new Error("invalid invite");
    }
    if (!trip.members.some((m) => m.displayName === displayName)) {
      trip.members.push({
        uid: newId("demo-member"), email: "", displayName, joinedAt: Date.now(),
      });
      demoStore.save(demoDB);
    }
    state.trips = demoDB.trips.map(stripTripData);
    await openTrip(tripId);
    return;
  }
  await fb.setDoc(fb.doc(db, "trips", tripId, "members", state.user.uid), {
    uid: state.user.uid, email: state.user.email,
    displayName, inviteCode: code, joinedAt: Date.now(),
  });
  state.user.displayName = displayName;
  await loadMyTrips();
  await openTrip(tripId);
}

function setUrlTrip(tripId) {
  const url = new URL(window.location.href);
  if (tripId) url.searchParams.set("trip", tripId);
  else url.searchParams.delete("trip");
  window.history.replaceState(null, "", url.toString());
}

function goHome() {
  for (const unsub of unsubscribers) unsub();
  unsubscribers = [];
  setUrlTrip(null);
  renderHome();
}

async function openTrip(tripId) {
  for (const unsub of unsubscribers) unsub();
  unsubscribers = [];
  state.selectedDay = "all";
  state.tab = "overview";
  state.inviteCode = undefined;
  state.checklistLoaded = false;

  if (state.mode === "demo") {
    const trip = demoDB.trips.find((t) => t.id === tripId);
    if (!trip) { toast("搵唔到呢個旅程"); renderHome(); return; }
    state.trip = stripTripData(trip);
    state.members = trip.members;
    state.items = trip.items;
    state.expenses = trip.expenses;
    state.places = trip.places;
    state.bookings = trip.bookings;
    state.checklistItems = trip.checklistItems;
    state.view = "trip";
    setUrlTrip(tripId);
    renderHero(); renderTripBody();
    return;
  }

  // 正式模式：先確認 metadata 讀得到（成員／擁有人／管理員）
  let meta = state.trips.find((t) => t.id === tripId) || null;
  if (!meta) {
    try {
      const snap = await fb.getDoc(fb.doc(db, "trips", tripId));
      if (snap.exists()) meta = { id: tripId, ...snap.data() };
    } catch { /* 非成員讀唔到，下面去加入畫面 */ }
  }
  if (!meta) {
    setUrlTrip(tripId);
    joinGate(tripId);
    return;
  }
  state.trip = meta;
  state.view = "trip";
  setUrlTrip(tripId);
  await rememberMyTrip(tripId);
  await ensureOwnMemberDoc();
  subscribeTrip();
  renderHero(); renderTripBody();
}

async function ensureOwnMemberDoc() {
  if (state.mode !== "firebase" || !state.user || !state.trip) return;
  const ownRef = tripDocRef("members", state.user.uid);
  try {
    const snap = await fb.getDoc(ownRef);
    if (!snap.exists()) {
      if (isTripOwner() || state.isGlobalAdmin) {
        await fb.setDoc(ownRef, {
          uid: state.user.uid, email: state.user.email,
          displayName: state.user.displayName ||
            (state.isGlobalAdmin ? "Ho" : state.user.email.split("@")[0]),
          inviteCode: "", joinedAt: Date.now(),
        });
      }
    } else {
      const data = snap.data();
      if (data.displayName) state.user.displayName = data.displayName;
      if (!data.uid) {
        // 舊成員紀錄冇 uid 欄位，補返，之後「我的旅程」查詢先齊
        await fb.updateDoc(ownRef, { uid: state.user.uid }).catch(() => {});
      }
    }
  } catch { /* 建立唔到唔阻礙入旅程（擁有人／管理員本身有權限） */ }
}

function subscribeTrip() {
  const onError = (label) => () => toast(label + "同步出錯，請檢查網絡");

  unsubscribers.push(fb.onSnapshot(
    fb.doc(db, "trips", state.trip.id),
    (snap) => {
      if (snap.exists()) {
        state.trip = { id: state.trip.id, ...snap.data() };
        state.trips = state.trips.map((t) =>
          t.id === state.trip.id ? { ...state.trip } : t);
        renderHero();
      }
    }, () => {}));

  unsubscribers.push(fb.onSnapshot(tripCol("members"), (snap) => {
    state.members = snap.docs
      .map((d) => ({ uid: d.id, ...d.data() }))
      .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    if (state.view === "trip" && !canManageTrip() && state.user &&
        !state.members.some((m) => m.uid === state.user.uid)) {
      toast("你已經唔喺呢個旅程嘅成員名單入面");
      loadMyTrips().then(() => goHome());
      return;
    }
    renderTripBody();
  }, () => {}));

  if (canManageTrip()) {
    unsubscribers.push(fb.onSnapshot(tripDocRef("meta", "access"), (snap) => {
      state.inviteCode = snap.exists() ? (snap.data().inviteCode || null) : null;
      if (state.tab === "members") renderTripBody();
    }, () => {}));
  }

  unsubscribers.push(fb.onSnapshot(tripCol("items"), (snap) => {
    state.items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderTripBody();
  }, onError("行程")));
  unsubscribers.push(fb.onSnapshot(tripCol("expenses"), (snap) => {
    state.expenses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderTripBody();
  }, onError("記帳")));
  unsubscribers.push(fb.onSnapshot(tripCol("places"), (snap) => {
    state.places = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderTripBody();
  }, onError("景點手帳")));
  unsubscribers.push(fb.onSnapshot(tripCol("bookings"), (snap) => {
    state.bookings = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderTripBody();
  }, onError("預訂")));
  unsubscribers.push(fb.onSnapshot(tripDocRef("meta", "checklist"), (snap) => {
    state.checklistLoaded = true;
    if (!snap.exists()) {
      state.checklistItems = [];
    } else {
      const data = snap.data();
      if (Array.isArray(data.items)) {
        state.checklistItems = data.items;
      } else if (data.values) {
        // 舊格式 { values: { id: bool } } → 轉做新格式，唔使改舊資料
        state.checklistItems = osakaChecklistItems().map((c) => ({
          ...c, done: !!data.values[c.id],
        }));
      } else {
        state.checklistItems = [];
      }
    }
    renderTripBody();
  }, () => {}));
}

// ---------- 載入我的旅程（連舊大阪遷移） ----------
async function ensureLegacyOsakaTrip() {
  // 舊版只有 trips/osaka2027 底下嘅子集合，冇 metadata doc。
  // 全域管理員登入時自動建立 metadata，舊成員／行程／記帳原封不動。
  if (!state.isGlobalAdmin) return;
  try {
    const ref = fb.doc(db, "trips", LEGACY_TRIP_ID);
    const snap = await fb.getDoc(ref);
    if (!snap.exists()) {
      await fb.setDoc(ref, {
        ...OSAKA_TRIP_META,
        ownerUid: state.user.uid, ownerEmail: state.user.email,
        createdAt: Date.now(),
      });
    }
  } catch { /* 規則未更新時建立唔到，唔阻礙其他功能 */ }
}

async function rememberMyTrip(tripId) {
  // 記低自己入過邊啲旅程，首頁「我的旅程」靠呢份清單，
  // 唔使依賴 collectionGroup 查詢嘅索引設定。
  if (state.mode !== "firebase" || !state.user) return;
  try {
    await fb.setDoc(fb.doc(db, "userTrips", state.user.uid), {
      tripIds: fb.arrayUnion(tripId), updatedAt: Date.now(),
    }, { merge: true });
  } catch { /* 記唔到唔阻礙入旅程 */ }
}

async function loadMyTrips() {
  const tripIds = new Set();
  try {
    const ownSnap = await fb.getDoc(fb.doc(db, "userTrips", state.user.uid));
    if (ownSnap.exists()) {
      for (const id of ownSnap.data().tripIds || []) tripIds.add(id);
    }
  } catch { /* 靠下面查詢補返 */ }
  const queries = [
    fb.query(fb.collectionGroup(db, "members"),
      fb.where("uid", "==", state.user.uid)),
    fb.query(fb.collectionGroup(db, "members"),
      fb.where("email", "==", state.user.email)),
  ];
  for (const q of queries) {
    try {
      const snap = await fb.getDocs(q);
      for (const docSnap of snap.docs) {
        const tripId = docSnap.ref.parent.parent?.id;
        if (tripId) tripIds.add(tripId);
      }
    } catch { /* 查詢失敗就靠其他途徑 */ }
  }
  if (state.isGlobalAdmin) {
    await ensureLegacyOsakaTrip();
    tripIds.add(LEGACY_TRIP_ID);
  }
  const trips = [];
  for (const tripId of tripIds) {
    try {
      const snap = await fb.getDoc(fb.doc(db, "trips", tripId));
      if (snap.exists()) trips.push({ id: tripId, ...snap.data() });
    } catch { /* 讀唔到就跳過 */ }
  }
  state.trips = trips;
  return trips;
}

// ---------- Firebase 正式模式 ----------
async function initFirebase() {
  const version = "10.14.1";
  const [appMod, authMod, fsMod] = await Promise.all([
    import(`https://www.gstatic.com/firebasejs/${version}/firebase-app.js`),
    import(`https://www.gstatic.com/firebasejs/${version}/firebase-auth.js`),
    import(`https://www.gstatic.com/firebasejs/${version}/firebase-firestore.js`),
  ]);
  const app = appMod.initializeApp(firebaseConfig);
  db = fsMod.getFirestore(app);
  fb = { ...authMod, ...fsMod, auth: authMod.getAuth(app) };

  fb.onAuthStateChanged(fb.auth, async (user) => {
    for (const unsub of unsubscribers) unsub();
    unsubscribers = [];
    state.trip = null;
    state.members = [];
    state.inviteCode = undefined;
    if (!user) {
      state.user = null;
      state.isGlobalAdmin = false;
      state.trips = [];
      loginGate();
      return;
    }
    const email = (user.email || "").toLowerCase();
    state.isGlobalAdmin = isAdminEmail(email);
    state.user = { uid: user.uid, email, displayName: user.displayName || "" };

    await loadMyTrips();
    const wantedTrip = new URLSearchParams(window.location.search).get("trip");
    if (wantedTrip) {
      await openTrip(wantedTrip);
    } else {
      renderHome();
    }
  });
}

// ---------- 啟動 ----------
async function boot() {
  bindForms();
  renderHero();
  if (state.mode === "demo") {
    demoDB = demoStore.load();
    state.trips = demoDB.trips.map(stripTripData);
    state.user = { uid: "demo-ho", email: "", displayName: "Ho" };
    state.isGlobalAdmin = true;
    const wantedTrip = new URLSearchParams(window.location.search).get("trip");
    if (wantedTrip && demoDB.trips.some((t) => t.id === wantedTrip)) {
      setupGate();
      const gate = $("#gate");
      gate.hidden = true;
      await openTrip(wantedTrip);
    } else {
      setupGate();
    }
    return;
  }
  try {
    await initFirebase();
  } catch {
    showGate((card) => {
      card.append(el("p", "eyebrow", "ERROR"));
      card.append(el("h2", null, "連唔到 Firebase"));
      card.append(el("p", null,
        "請檢查 js/firebase-config.js 嘅設定同網絡，再重新整理頁面。詳細步驟睇 README.md。"));
    });
  }
}

boot();
