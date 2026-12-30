// 大阪櫻花之旅 2027 — 主程式
// 兩種模式：
// 1. 示範模式（firebase-config.js 未填）：資料存喺瀏覽器 localStorage，唔會同步。
// 2. 正式模式：Google 登入＋Firestore 即時同步，兩個人改同一份資料。
import { firebaseConfig, ALLOWED_EMAILS } from "./firebase-config.js";
import {
  TRIP, DAYS, SEED_ITEMS, SEED_BUDGETS, CHECKLIST, ALTERNATIVES, SAKURA_NOTE,
  ITEM_CATEGORIES, ITEM_STATUSES, EXPENSE_CATEGORIES, CURRENCIES, PAYERS, SPLITS,
} from "./seed-data.js";

const $ = (sel) => document.querySelector(sel);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
};

const configReady =
  firebaseConfig.apiKey && !firebaseConfig.apiKey.includes("YOUR_") &&
  firebaseConfig.projectId && !firebaseConfig.projectId.includes("YOUR_");
const allowlistReady = ALLOWED_EMAILS.every((e) => !e.includes("example.com"));
const configured = configReady && allowlistReady;

const state = {
  mode: configured ? "firebase" : "demo",
  user: null,          // { email, displayName } 或 null
  items: [],
  expenses: [],
  checklist: {},       // id -> bool
  selectedDay: "all",
  tab: "overview",
  ready: false,
};

// ---------- 通用小工具 ----------
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { t.hidden = true; }, 2600);
}

function fmtMoney(amount, currency) {
  const digits = currency === "JPY" ? 0 : 2;
  const num = Number(amount || 0).toLocaleString("zh-Hant", {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
  const symbol = { JPY: "¥", HKD: "HK$", TWD: "NT$" }[currency] || currency + " ";
  return symbol + num;
}

function fmtEdited(item) {
  if (!item.updatedAt) return "";
  const d = new Date(item.updatedAt);
  const when = `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  return item.updatedBy ? `最後由 ${item.updatedBy} 改 · ${when}` : `最後更新 ${when}`;
}

function sortItems(list) {
  return [...list].sort((a, b) =>
    (a.date + a.time).localeCompare(b.date + b.time));
}
function sortExpenses(list) {
  return [...list].sort((a, b) =>
    (b.date + (b.updatedAt || 0)).localeCompare(a.date + (a.updatedAt || 0)));
}

function updateCountdown() {
  const target = new Date(TRIP.startDate + "T00:00:00+09:00");
  const days = Math.ceil((target - Date.now()) / 86400000);
  $("#countdown").textContent =
    days > 0 ? `仲有 ${days} 日` : days === 0 ? "今日出發！" : "旅程進行中／已完結";
}

// ---------- 資料層（demo / firebase 共用介面） ----------
const demoStore = {
  key: "osaka2027-demo-v1",
  load() {
    try {
      const raw = localStorage.getItem(this.key);
      if (raw) return JSON.parse(raw);
    } catch { /* ignore */ }
    // 第一次開示範模式：自動載入建議行程，方便即刻預覽
    const fresh = {
      items: SEED_ITEMS.map((s, i) => ({ ...s, id: "demo-item-" + i })),
      expenses: [],
      checklist: {},
    };
    this.save(fresh);
    return fresh;
  },
  save(data) {
    try { localStorage.setItem(this.key, JSON.stringify(data)); } catch { /* ignore */ }
  },
  reset() { localStorage.removeItem(this.key); },
};

let db = null;       // Firestore instance（正式模式）
let fb = null;       // firebase 模組函數集合
let unsubscribers = [];

const store = {
  async addItem(data) {
    const payload = { ...data, done: false, updatedBy: whoAmI(), updatedAt: Date.now() };
    if (state.mode === "demo") {
      state.items.push({ ...payload, id: "demo-" + Date.now() });
      persistDemo(); renderAll();
    } else {
      await fb.addDoc(fb.collection(db, "trips", "osaka2027", "items"), payload);
    }
  },
  async updateItem(id, data) {
    const payload = { ...data, updatedBy: whoAmI(), updatedAt: Date.now() };
    if (state.mode === "demo") {
      state.items = state.items.map((i) => (i.id === id ? { ...i, ...payload } : i));
      persistDemo(); renderAll();
    } else {
      await fb.updateDoc(fb.doc(db, "trips", "osaka2027", "items", id), payload);
    }
  },
  async deleteItem(id) {
    if (state.mode === "demo") {
      state.items = state.items.filter((i) => i.id !== id);
      persistDemo(); renderAll();
    } else {
      await fb.deleteDoc(fb.doc(db, "trips", "osaka2027", "items", id));
    }
  },
  async addExpense(data) {
    const payload = { ...data, updatedBy: whoAmI(), updatedAt: Date.now() };
    if (state.mode === "demo") {
      state.expenses.push({ ...payload, id: "demo-exp-" + Date.now() });
      persistDemo(); renderAll();
    } else {
      await fb.addDoc(fb.collection(db, "trips", "osaka2027", "expenses"), payload);
    }
  },
  async updateExpense(id, data) {
    const payload = { ...data, updatedBy: whoAmI(), updatedAt: Date.now() };
    if (state.mode === "demo") {
      state.expenses = state.expenses.map((e) => (e.id === id ? { ...e, ...payload } : e));
      persistDemo(); renderAll();
    } else {
      await fb.updateDoc(fb.doc(db, "trips", "osaka2027", "expenses", id), payload);
    }
  },
  async deleteExpense(id) {
    if (state.mode === "demo") {
      state.expenses = state.expenses.filter((e) => e.id !== id);
      persistDemo(); renderAll();
    } else {
      await fb.deleteDoc(fb.doc(db, "trips", "osaka2027", "expenses", id));
    }
  },
  async setChecklist(id, checked) {
    state.checklist = { ...state.checklist, [id]: checked };
    if (state.mode === "demo") {
      persistDemo();
    } else {
      await fb.setDoc(
        fb.doc(db, "trips", "osaka2027", "meta", "checklist"),
        { values: state.checklist, updatedBy: whoAmI(), updatedAt: Date.now() },
        { merge: true }
      );
    }
  },
  async seedItems() {
    const seeds = SEED_ITEMS.map((s) => ({
      ...s, updatedBy: whoAmI(), updatedAt: Date.now(),
    }));
    if (state.mode === "demo") {
      state.items = seeds.map((s, i) => ({ ...s, id: "demo-item-" + Date.now() + "-" + i }));
      persistDemo(); renderAll();
    } else {
      const batch = fb.writeBatch(db);
      for (const s of seeds) {
        batch.set(fb.doc(fb.collection(db, "trips", "osaka2027", "items")), s);
      }
      await batch.commit();
    }
  },
};

function whoAmI() {
  if (state.mode === "demo") return "示範模式";
  return state.user?.displayName || state.user?.email || "";
}

function persistDemo() {
  demoStore.save({ items: state.items, expenses: state.expenses, checklist: state.checklist });
}

// ---------- 畫面：同步狀態列 ----------
function renderSyncBar() {
  const bar = $("#sync-bar");
  bar.replaceChildren();
  if (state.mode === "demo") {
    bar.append(el("span", "sync-pill warn", "示範模式：資料只存喺呢部機，未同步"));
    const reset = el("button", "btn btn-small", "重設示範資料");
    reset.type = "button";
    reset.addEventListener("click", () => {
      if (!confirm("重設示範資料？會回復做建議行程，示範記帳會清除。")) return;
      demoStore.reset();
      const data = demoStore.load();
      state.items = data.items; state.expenses = data.expenses; state.checklist = data.checklist;
      renderAll(); toast("示範資料已重設");
    });
    bar.append(reset);
  } else if (state.user) {
    bar.append(el("span", "sync-pill ok", `已登入：${state.user.email} · 即時同步中`));
    const out = el("button", "btn btn-small", "登出");
    out.type = "button";
    out.addEventListener("click", async () => { await fb.signOut(fb.auth); });
    bar.append(out);
  }
}

// ---------- 畫面：總覽 ----------
function renderOverview() {
  $("#sakura-note").textContent = SAKURA_NOTE;

  const list = $("#checklist");
  list.replaceChildren();
  for (const entry of CHECKLIST) {
    const li = el("li");
    const label = el("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = !!state.checklist[entry.id];
    if (box.checked) li.classList.add("done");
    box.addEventListener("change", async () => {
      li.classList.toggle("done", box.checked);
      try { await store.setChecklist(entry.id, box.checked); }
      catch { toast("儲存失敗，請再試"); box.checked = !box.checked; li.classList.toggle("done", box.checked); }
    });
    label.append(box, el("span", null, entry.label));
    li.append(label);
    list.append(li);
  }

  const themes = $("#day-themes");
  themes.replaceChildren();
  for (const day of DAYS) {
    const card = el("div", "day-theme");
    card.append(el("strong", null, day.label), el("span", null, day.theme));
    themes.append(card);
  }

  const alts = $("#alternatives");
  alts.replaceChildren();
  for (const alt of ALTERNATIVES) {
    const wrap = el("div", "alt");
    wrap.append(el("h3", null, alt.title), el("p", null, alt.body));
    alts.append(wrap);
  }
}

// ---------- 畫面：行程 ----------
function renderDayTabs() {
  const wrap = $("#day-tabs");
  wrap.replaceChildren();
  const makeTab = (value, label, sub) => {
    const btn = el("button", "day-tab" + (state.selectedDay === value ? " is-active" : ""));
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.append(document.createTextNode(label));
    if (sub) btn.append(el("small", null, sub));
    btn.addEventListener("click", () => { state.selectedDay = value; renderItinerary(); });
    return btn;
  };
  wrap.append(makeTab("all", "全部", "3/20–3/27"));
  for (const day of DAYS) wrap.append(makeTab(day.date, day.label, day.theme));
}

function renderItinerary() {
  renderDayTabs();
  $("#seed-box").hidden = state.items.length > 0;

  const wrap = $("#timeline");
  wrap.replaceChildren();
  const visible = sortItems(state.items).filter(
    (i) => state.selectedDay === "all" || i.date === state.selectedDay
  );
  if (visible.length === 0) {
    wrap.append(el("p", "empty-note",
      state.items.length === 0 ? "未有行程，載入建議行程或者自己新增啦。" : "呢日未有安排，㩒「新增行程」加啦。"));
    return;
  }

  let currentDate = null;
  for (const itemData of visible) {
    if (state.selectedDay === "all" && itemData.date !== currentDate) {
      currentDate = itemData.date;
      const day = DAYS.find((d) => d.date === currentDate);
      wrap.append(el("h3", "day-heading",
        day ? `${day.label} · ${day.theme}` : currentDate));
    }
    wrap.append(itemCard(itemData));
  }
}

function itemCard(itemData) {
  const card = el("article", "item-card" + (itemData.done ? " is-done" : ""));
  card.append(el("div", "item-time", itemData.time || "--:--"));

  const body = el("div", "item-body");
  body.append(el("h3", "item-title", itemData.title));

  const badges = el("div", "badges");
  badges.append(el("span", "badge badge-cat", itemData.category || "其他"));
  badges.append(el("span", "badge badge-status-" + (itemData.status || "建議"), itemData.status || "建議"));
  body.append(badges);

  if (itemData.location) body.append(el("p", "item-meta", "地點：" + itemData.location));
  if (itemData.transport) body.append(el("p", "item-meta", "交通：" + itemData.transport));
  if (itemData.note) body.append(el("p", "item-note", itemData.note));

  const actions = el("div", "item-actions");
  const doneLabel = el("label", "done-toggle");
  const doneBox = document.createElement("input");
  doneBox.type = "checkbox";
  doneBox.checked = !!itemData.done;
  doneBox.addEventListener("change", async () => {
    try { await store.updateItem(itemData.id, { done: doneBox.checked }); }
    catch { toast("儲存失敗，請再試"); doneBox.checked = !doneBox.checked; }
  });
  doneLabel.append(doneBox, document.createTextNode("完成"));
  actions.append(doneLabel);

  const editBtn = el("button", "btn btn-small", "編輯");
  editBtn.type = "button";
  editBtn.addEventListener("click", () => openItemDialog(itemData));
  const delBtn = el("button", "btn btn-small btn-danger", "刪除");
  delBtn.type = "button";
  delBtn.addEventListener("click", async () => {
    if (!confirm(`刪除「${itemData.title}」？`)) return;
    try { await store.deleteItem(itemData.id); toast("已刪除"); }
    catch { toast("刪除失敗，請再試"); }
  });
  actions.append(editBtn, delBtn);

  const edited = fmtEdited(itemData);
  if (edited) actions.append(el("span", "edited-by", edited));
  body.append(actions);
  card.append(body);
  return card;
}

// ---------- 畫面：記帳 ----------
function settlementFor(expenses, currency) {
  // balance > 0：女朋友欠 Ho；balance < 0：Ho 欠女朋友
  let balance = 0;
  for (const e of expenses) {
    if (e.currency !== currency) continue;
    const amount = Number(e.amount) || 0;
    const hoShare = e.split === "Ho全付" ? amount : e.split === "女朋友全付" ? 0 : amount / 2;
    const hoPaid = e.payer === "Ho" ? amount : 0;
    balance += hoPaid - hoShare;
  }
  return Math.round(balance * 100) / 100;
}

function renderExpenses() {
  const summary = $("#expense-summary");
  summary.replaceChildren();

  if (state.expenses.length === 0) {
    summary.append(el("p", "empty-note", "未有開支紀錄，㩒「新增開支」開始記帳啦。"));
  } else {
    const grid = el("div", "summary-grid");
    for (const currency of CURRENCIES) {
      const inCurrency = state.expenses.filter((e) => e.currency === currency);
      if (inCurrency.length === 0) continue;
      const total = inCurrency.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);

      const card = el("article", "summary-card");
      card.append(el("h3", null, `${currency} 總開支`));
      card.append(el("div", "summary-total", fmtMoney(total, currency)));

      const balance = settlementFor(state.expenses, currency);
      const settleText =
        balance > 0 ? `結算：女朋友俾返 Ho ${fmtMoney(balance, currency)}`
        : balance < 0 ? `結算：Ho 俾返女朋友 ${fmtMoney(-balance, currency)}`
        : "結算：啱啱好，唔使俾返";
      card.append(el("p", "settle", settleText));

      const rows = el("div", "cat-rows");
      for (const cat of EXPENSE_CATEGORIES) {
        const catTotal = inCurrency
          .filter((e) => e.category === cat)
          .reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
        if (catTotal === 0) continue;
        const row = el("div", "cat-row");
        row.append(el("span", null, cat), el("strong", null, fmtMoney(catTotal, currency)));
        rows.append(row);
      }
      card.append(rows);
      grid.append(card);
    }
    summary.append(grid);
  }

  const list = $("#expense-list");
  list.replaceChildren();
  for (const exp of sortExpenses(state.expenses)) {
    const card = el("article", "expense-card");
    const body = el("div", "expense-body");
    body.append(el("div", "expense-title", exp.title));
    const day = DAYS.find((d) => d.date === exp.date);
    body.append(el("div", "expense-meta",
      `${day ? day.label : exp.date} · ${exp.category} · ${exp.payer}俾 · ${exp.split}` +
      (exp.note ? ` · ${exp.note}` : "")));
    const actions = el("div", "item-actions");
    const editBtn = el("button", "btn btn-small", "編輯");
    editBtn.type = "button";
    editBtn.addEventListener("click", () => openExpenseDialog(exp));
    const delBtn = el("button", "btn btn-small btn-danger", "刪除");
    delBtn.type = "button";
    delBtn.addEventListener("click", async () => {
      if (!confirm(`刪除開支「${exp.title}」？`)) return;
      try { await store.deleteExpense(exp.id); toast("已刪除"); }
      catch { toast("刪除失敗，請再試"); }
    });
    actions.append(editBtn, delBtn);
    const edited = fmtEdited(exp);
    if (edited) actions.append(el("span", "edited-by", edited));
    body.append(actions);
    card.append(body, el("div", "expense-amount", fmtMoney(exp.amount, exp.currency)));
    list.append(card);
  }

  const budgets = $("#budget-list");
  budgets.replaceChildren();
  for (const b of SEED_BUDGETS) {
    const row = el("div", "budget-row");
    const left = el("div");
    left.append(el("span", null, b.title), el("small", null, b.note));
    row.append(left, el("span", "budget-amount", b.amount));
    budgets.append(row);
  }
}

function renderAll() {
  renderSyncBar();
  renderOverview();
  renderItinerary();
  renderExpenses();
}

// ---------- 表單 ----------
function fillSelect(select, options, value) {
  select.replaceChildren();
  for (const opt of options) {
    const o = document.createElement("option");
    o.value = opt; o.textContent = opt;
    select.append(o);
  }
  if (value && options.includes(value)) select.value = value;
}

let editingItemId = null;
function openItemDialog(existing = null) {
  editingItemId = existing?.id || null;
  const dialog = $("#item-dialog");
  const form = $("#item-form");
  $("#item-dialog-title").textContent = existing ? "編輯行程" : "新增行程";
  form.date.value = existing?.date ||
    (state.selectedDay !== "all" ? state.selectedDay : TRIP.startDate);
  form.time.value = existing?.time || "10:00";
  form.title.value = existing?.title || "";
  form.location.value = existing?.location || "";
  form.transport.value = existing?.transport || "";
  fillSelect(form.category, ITEM_CATEGORIES, existing?.category || "景點");
  fillSelect(form.status, ITEM_STATUSES, existing?.status || "建議");
  form.note.value = existing?.note || "";
  dialog.showModal();
  form.title.focus();
}

let editingExpenseId = null;
function openExpenseDialog(existing = null) {
  editingExpenseId = existing?.id || null;
  const dialog = $("#expense-dialog");
  const form = $("#expense-form");
  $("#expense-dialog-title").textContent = existing ? "編輯開支" : "新增開支";
  form.date.value = existing?.date || TRIP.startDate;
  form.title.value = existing?.title || "";
  form.amount.value = existing?.amount ?? "";
  fillSelect(form.currency, CURRENCIES, existing?.currency || "JPY");
  fillSelect(form.category, EXPENSE_CATEGORIES, existing?.category || "餐飲");
  fillSelect(form.payer, PAYERS, existing?.payer || "Ho");
  fillSelect(form.split, SPLITS, existing?.split || "平均");
  form.note.value = existing?.note || "";
  dialog.showModal();
  form.title.focus();
}

function bindForms() {
  for (const dialog of document.querySelectorAll(".dialog")) {
    dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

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
      if (editingItemId) await store.updateItem(editingItemId, data);
      else await store.addItem(data);
      $("#item-dialog").close();
      toast("行程已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#expense-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = {
      date: f.date.value, title: f.title.value.trim(),
      amount: Number(f.amount.value), currency: f.currency.value,
      category: f.category.value, payer: f.payer.value,
      split: f.split.value, note: f.note.value.trim(),
    };
    if (!data.title || !(data.amount >= 0)) return;
    try {
      if (editingExpenseId) await store.updateExpense(editingExpenseId, data);
      else await store.addExpense(data);
      $("#expense-dialog").close();
      toast("開支已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#add-item-btn").addEventListener("click", () => openItemDialog());
  $("#add-expense-btn").addEventListener("click", () => openExpenseDialog());
  $("#seed-btn").addEventListener("click", async () => {
    if (!confirm("載入建議行程？載入後可以逐項編輯或刪除。")) return;
    try { await store.seedItems(); toast("建議行程已載入"); }
    catch { toast("載入失敗，請再試"); }
  });
}

// ---------- 分頁 ----------
function bindTabs() {
  for (const tab of document.querySelectorAll(".tab")) {
    tab.addEventListener("click", () => {
      state.tab = tab.dataset.tab;
      for (const t of document.querySelectorAll(".tab")) {
        t.classList.toggle("is-active", t === tab);
      }
      for (const name of ["overview", "itinerary", "expenses"]) {
        $("#panel-" + name).hidden = name !== state.tab;
      }
    });
  }
}

// ---------- Gate 畫面（設定說明／登入／無權限） ----------
function showGate(build) {
  $("#app").hidden = true;
  const gate = $("#gate");
  gate.hidden = false;
  gate.replaceChildren();
  const card = el("article", "card tape-pink");
  build(card);
  gate.append(card);
}
function hideGate() {
  $("#gate").hidden = true;
  $("#app").hidden = false;
}

function setupGate() {
  showGate((card) => {
    card.append(el("h2", null, "仲差少少設定，先可以兩個人同步"));
    card.append(el("p", null,
      "而家係示範模式：你可以即刻試晒行程同記帳功能，但資料只存喺呢部機，唔會同步俾女朋友。"));
    const steps = el("ol");
    for (const text of [
      "跟 README.md 開 GitHub repo 同 Firebase project",
      "將 Firebase web config 填入 js/firebase-config.js",
      "將你同女朋友嘅 Google email 填入 ALLOWED_EMAILS，同 firestore.rules 嘅白名單",
      "喺 Firebase 將你嘅 GitHub Pages 網域加入 Authorised domains",
      "推上 GitHub，開 GitHub Pages，將連結俾女朋友",
    ]) steps.append(el("li", null, text));
    card.append(steps);
    const actions = el("div", "gate-actions");
    const demoBtn = el("button", "btn btn-primary", "入示範模式預覽");
    demoBtn.type = "button";
    demoBtn.addEventListener("click", () => { hideGate(); renderAll(); });
    actions.append(demoBtn);
    card.append(actions);
  });
}

function loginGate() {
  showGate((card) => {
    card.append(el("h2", null, "大阪櫻花之旅 2027"));
    card.append(el("p", null, "用 Google 帳戶登入之後，就可以同另一半一齊改行程同記帳，改動即時同步。"));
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

function noAccessGate(email) {
  showGate((card) => {
    card.append(el("h2", null, "呢個帳戶未有權限"));
    card.append(el("p", null,
      `你而家登入緊 ${email}，但呢個 email 唔喺白名單入面。請用返受邀嘅 Google 帳戶登入，或者叫 Ho 將你嘅 email 加入白名單。`));
    const actions = el("div", "gate-actions");
    const outBtn = el("button", "btn btn-primary", "登出，換個帳戶");
    outBtn.type = "button";
    outBtn.addEventListener("click", async () => { await fb.signOut(fb.auth); });
    actions.append(outBtn);
    card.append(actions);
  });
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

  fb.onAuthStateChanged(fb.auth, (user) => {
    for (const unsub of unsubscribers) unsub();
    unsubscribers = [];
    if (!user) {
      state.user = null;
      loginGate();
      renderSyncBar();
      return;
    }
    const email = (user.email || "").toLowerCase();
    if (!ALLOWED_EMAILS.map((e) => e.toLowerCase()).includes(email)) {
      state.user = null;
      noAccessGate(email);
      return;
    }
    state.user = { email, displayName: user.displayName || "" };
    hideGate();
    subscribeRealtime();
    renderAll();
  });
}

function subscribeRealtime() {
  const itemsRef = fb.collection(db, "trips", "osaka2027", "items");
  const expensesRef = fb.collection(db, "trips", "osaka2027", "expenses");
  const checklistRef = fb.doc(db, "trips", "osaka2027", "meta", "checklist");

  unsubscribers.push(fb.onSnapshot(itemsRef, (snap) => {
    state.items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderItinerary();
  }, () => toast("行程同步出錯，請檢查網絡")));

  unsubscribers.push(fb.onSnapshot(expensesRef, (snap) => {
    state.expenses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    renderExpenses();
  }, () => toast("記帳同步出錯，請檢查網絡")));

  unsubscribers.push(fb.onSnapshot(checklistRef, (snap) => {
    state.checklist = snap.exists() ? (snap.data().values || {}) : {};
    renderOverview();
  }, () => { /* 清單同步失敗唔阻礙其他功能 */ }));
}

// ---------- 啟動 ----------
async function boot() {
  updateCountdown();
  setInterval(updateCountdown, 3600000);
  bindTabs();
  bindForms();

  if (state.mode === "demo") {
    const data = demoStore.load();
    state.items = data.items;
    state.expenses = data.expenses;
    state.checklist = data.checklist;
    setupGate();
    renderSyncBar();
    return;
  }
  try {
    await initFirebase();
  } catch {
    showGate((card) => {
      card.append(el("h2", null, "連唔到 Firebase"));
      card.append(el("p", null,
        "請檢查 js/firebase-config.js 嘅設定同網絡，再重新整理頁面。詳細步驟睇 README.md。"));
    });
  }
}

boot();
