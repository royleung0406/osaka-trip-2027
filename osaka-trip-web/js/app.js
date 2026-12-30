// 大阪櫻花之旅 2027 — 主程式
// 兩種模式：
// 1. 示範模式（firebase-config.js 未填）：資料存喺瀏覽器 localStorage，唔會同步。
// 2. 正式模式：Google 登入＋Firestore 即時同步。管理員唔使邀請碼；
//    女朋友同朋友用管理員俾嘅邀請碼加入一次，之後一齊改同一份資料。
import { firebaseConfig, ADMIN_EMAILS } from "./firebase-config.js";
import {
  TRIP, DAYS, SEED_ITEMS, SEED_BUDGETS, CHECKLIST, ALTERNATIVES, SAKURA_NOTE,
  ITEM_CATEGORIES, ITEM_STATUSES, EXPENSE_CATEGORIES, CURRENCIES,
} from "./seed-data.js";

const DEMO_MEMBERS = [
  { uid: "demo-ho", email: "", displayName: "Roy" },
  { uid: "demo-girlfriend", email: "", displayName: "Dede" },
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
  user: null,          // { uid, email, displayName } 或 null
  isAdmin: false,
  entered: false,      // 已入到 app（管理員或成員）
  members: [],         // [{ uid, email, displayName, joinedAt }]
  inviteCode: undefined, // undefined = 未載入；null = 未設定；string = 現行邀請碼
  items: [],
  expenses: [],
  checklist: {},       // id -> bool
  selectedDay: "all",
  tab: "overview",
  ready: false,
};

function isAdminEmail(email) {
  return ADMIN_EMAILS.map((e) => e.toLowerCase()).includes((email || "").toLowerCase());
}

// 成員顯示名；重名就加 email 前段分辨，記帳分帳先唔會撈亂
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
      state.expenses = state.expenses.map((e) => {
        if (e.id !== id) return e;
        const merged = { ...e, ...payload };
        delete merged.payer;  // 舊版欄位，改用 payerName／participants
        delete merged.split;
        return merged;
      });
      persistDemo(); renderAll();
    } else {
      // 順手清走舊版 payer／split 欄位，避免新舊資料並存
      payload.payer = fb.deleteField();
      payload.split = fb.deleteField();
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
    bar.append(el("span", "sync-pill ok",
      `已登入：${state.user.email}${state.isAdmin ? "（管理員）" : ""} · 即時同步中`));
    const out = el("button", "btn btn-small", "登出");
    out.type = "button";
    out.addEventListener("click", async () => { await fb.signOut(fb.auth); });
    bar.append(out);
  }
}

// ---------- 畫面：成員名單＋管理員邀請碼 ----------
function fmtJoined(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} 加入`;
}

function generateInviteCode() {
  // 8 個字，避開易撈亂嘅 0/O、1/I/L
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => alphabet[b % alphabet.length]).join("");
}

function renderMembers() {
  // 成員名單（所有成員都睇到；管理員睇埋 email 同移除掣）
  const list = $("#members-list");
  list.replaceChildren();
  if (state.members.length === 0) {
    list.append(el("p", "empty-note", "未有成員紀錄。"));
  }
  for (const member of state.members) {
    const row = el("div", "member-row");
    const left = el("div", "member-info");
    const nameLine = el("div", "member-name", memberLabel(member));
    if (isAdminEmail(member.email)) nameLine.append(el("span", "badge badge-cat", "管理員"));
    if (state.user && member.uid === state.user.uid) {
      nameLine.append(el("span", "badge", "你"));
    }
    left.append(nameLine);
    const sub = [state.isAdmin ? member.email : "", fmtJoined(member.joinedAt)]
      .filter(Boolean).join(" · ");
    if (sub) left.append(el("small", "muted", sub));
    row.append(left);

    if (state.isAdmin && state.mode === "firebase" &&
        !(state.user && member.uid === state.user.uid)) {
      const kick = el("button", "btn btn-small btn-danger", "移除");
      kick.type = "button";
      kick.addEventListener("click", async () => {
        if (!confirm(`移除「${memberLabel(member)}」？佢會即刻冇得再入嚟睇同改。`)) return;
        try {
          await fb.deleteDoc(fb.doc(db, "trips", "osaka2027", "members", member.uid));
          toast("已移除成員");
        } catch { toast("移除失敗，請再試"); }
      });
      row.append(kick);
    }
    list.append(row);
  }

  // 自己退出（非管理員）
  const leaveBox = $("#leave-box");
  leaveBox.replaceChildren();
  if (state.mode === "firebase" && state.entered && !state.isAdmin && state.user) {
    const leave = el("button", "btn btn-small", "退出呢個群組");
    leave.type = "button";
    leave.addEventListener("click", async () => {
      if (!confirm("退出群組？你會冇得再入嚟，要再入就要問管理員攞邀請碼。")) return;
      try {
        await fb.deleteDoc(fb.doc(db, "trips", "osaka2027", "members", state.user.uid));
        // members 訂閱會偵測到自己唔喺名單，自動跳返去加入畫面
      } catch { toast("退出失敗，請再試"); }
    });
    leaveBox.append(leave);
  }

  // 管理員邀請碼面板
  const adminCard = $("#admin-card");
  adminCard.hidden = !(state.mode === "firebase" && state.isAdmin);
  if (adminCard.hidden) return;

  const codeBox = $("#invite-code-box");
  codeBox.replaceChildren();
  if (state.inviteCode === undefined) {
    codeBox.append(el("p", "muted", "載入邀請碼中…"));
  } else if (!state.inviteCode) {
    codeBox.append(el("p", null,
      "未設定邀請碼。㩒下面個掣產生一個，之後將網站連結＋邀請碼俾女朋友同朋友，佢哋用 Google 登入入碼一次就加入到，唔使再改任何設定。"));
  } else {
    codeBox.append(el("p", "muted", "現行邀請碼（俾朋友加入用）："));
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
    codeBox.append(codeRow);
    codeBox.append(el("p", "muted",
      "更換邀請碼之後舊碼即刻失效，唔可以再用嚟加入；已經加入嘅成員唔受影響。"));
  }

  const genBtn = $("#invite-generate-btn");
  genBtn.textContent = state.inviteCode ? "更換邀請碼" : "產生邀請碼";
}

// ---------- 畫面：總覽 ----------
function renderOverview() {
  renderMembers();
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
// 新格式：payerName＋participants（邊啲人平均分）。
// 舊格式（payer＋split 平均／Ho全付／女朋友全付）照讀得返。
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

// 每人淨額：正數 = 應該收返，負數 = 應該俾返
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

// 貪心配對：欠得最多嘅俾收得最多嘅，計出最少轉帳次數嘅建議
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
    const participants = expenseParticipants(exp);
    const splitText = participants.length === 1
      ? `${participants[0]}全付`
      : `${participants.join("、")}平均分`;
    body.append(el("div", "expense-meta",
      `${day ? day.label : exp.date} · ${exp.category} · ${expensePayerName(exp)}俾 · ${splitText}` +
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

  // 付款人：由成員名單揀；舊開支嘅付款人唔喺名單都要保留到
  const names = memberNames();
  const payerName = existing ? expensePayerName(existing) : names[0];
  const payerOptions = names.includes(payerName) ? names : [...names, payerName];
  fillSelect(form.payer, payerOptions, payerName);

  // 參與分帳：預設全部成員；編輯舊開支就跟返原本參與者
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
    const participants = [...f.querySelectorAll('input[name="participants"]:checked')]
      .map((input) => input.value);
    if (participants.length === 0) {
      toast("至少揀一個人分帳");
      return;
    }
    const data = {
      date: f.date.value, title: f.title.value.trim(),
      amount: Number(f.amount.value), currency: f.currency.value,
      category: f.category.value, payerName: f.payer.value,
      participants, note: f.note.value.trim(),
    };
    if (!data.title || !(data.amount >= 0)) return;
    try {
      if (editingExpenseId) await store.updateExpense(editingExpenseId, data);
      else await store.addExpense(data);
      $("#expense-dialog").close();
      toast("開支已儲存");
    } catch { toast("儲存失敗，請再試"); }
  });

  $("#invite-generate-btn").addEventListener("click", async () => {
    if (state.inviteCode &&
        !confirm("更換邀請碼？舊碼會即刻失效，未加入嘅人要用新碼；已加入嘅成員唔受影響。")) return;
    const code = generateInviteCode();
    try {
      await fb.setDoc(fb.doc(db, "trips", "osaka2027", "meta", "access"), {
        inviteCode: code, updatedBy: whoAmI(), updatedAt: Date.now(),
      });
      state.inviteCode = code;
      renderMembers();
      toast("邀請碼已更新：" + code);
    } catch { toast("產生邀請碼失敗，請再試"); }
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
    card.append(el("h2", null, "仲差少少設定，先可以同朋友同步"));
    card.append(el("p", null,
      "而家係示範模式：你可以即刻試晒行程同記帳功能，但資料只存喺呢部機，唔會同步俾其他人。"));
    const steps = el("ol");
    for (const text of [
      "跟 README.md 開 GitHub repo 同 Firebase project",
      "將 Firebase web config 同管理員 email 填入 js/firebase-config.js",
      "喺 Firebase 將你嘅 GitHub Pages 網域加入 Authorised domains，並發布 firestore.rules",
      "推上 GitHub，開 GitHub Pages；管理員登入後喺總覽產生邀請碼",
      "將連結＋邀請碼俾女朋友同朋友，佢哋登入入碼一次就加入到",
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
    card.append(el("p", null,
      "用 Google 帳戶登入之後，就可以一齊改行程同記帳，改動即時同步。第一次入嚟嘅朋友，登入後入返管理員俾你嘅邀請碼就得。"));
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

function joinGate(user, message = "") {
  showGate((card) => {
    card.append(el("h2", null, "入邀請碼加入"));
    card.append(el("p", null,
      `你而家登入緊 ${user.email}。呢個帳戶未加入群組，入返管理員俾你嘅邀請碼就可以一齊睇同改行程、記帳，之後唔使再入。`));
    if (message) card.append(el("p", "gate-error", message));

    const form = el("form", "join-form");
    const nameLabel = el("label", null, "你嘅顯示名（記帳分帳會用）");
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.maxLength = 50;
    nameInput.value = user.displayName || "";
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
    const outBtn = el("button", "btn", "登出，換個帳戶");
    outBtn.type = "button";
    outBtn.addEventListener("click", async () => { await fb.signOut(fb.auth); });
    actions.append(joinBtn, outBtn);

    form.append(nameLabel, codeLabel, error, actions);
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const code = codeInput.value.trim().toUpperCase();
      const displayName = nameInput.value.trim() ||
        user.displayName || user.email.split("@")[0];
      if (!code) {
        error.textContent = "請入邀請碼。";
        error.hidden = false;
        return;
      }
      joinBtn.disabled = true;
      error.hidden = true;
      try {
        await fb.setDoc(fb.doc(db, "trips", "osaka2027", "members", user.uid), {
          email: user.email, displayName, inviteCode: code, joinedAt: Date.now(),
        });
        state.user = { ...user, displayName };
        enterApp();
        toast("歡迎加入！");
      } catch {
        error.textContent =
          "加入唔到：邀請碼可能唔啱，或者管理員未設定邀請碼。請核對邀請碼，或者叫管理員喺網站總覽產生一個新碼俾你。";
        error.hidden = false;
        joinBtn.disabled = false;
      }
    });
    card.append(form);
    codeInput.focus();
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

  fb.onAuthStateChanged(fb.auth, async (user) => {
    for (const unsub of unsubscribers) unsub();
    unsubscribers = [];
    state.entered = false;
    state.members = [];
    state.inviteCode = undefined;
    if (!user) {
      state.user = null;
      state.isAdmin = false;
      loginGate();
      renderSyncBar();
      return;
    }
    const email = (user.email || "").toLowerCase();
    state.isAdmin = isAdminEmail(email);
    state.user = { uid: user.uid, email, displayName: user.displayName || "" };

    if (state.isAdmin) {
      // 管理員唔使邀請碼；順手建立自己嘅成員紀錄，名單先齊人
      try {
        const ownRef = fb.doc(db, "trips", "osaka2027", "members", user.uid);
        const ownSnap = await fb.getDoc(ownRef);
        if (!ownSnap.exists()) {
          await fb.setDoc(ownRef, {
            email, displayName: user.displayName || "Ho",
            inviteCode: "", joinedAt: Date.now(),
          });
        } else if (ownSnap.data().displayName) {
          state.user.displayName = ownSnap.data().displayName;
        }
      } catch { /* 建立唔到都照入，管理員本身有權限 */ }
      enterApp();
      return;
    }

    // 非管理員：有成員紀錄先入到，冇就去入邀請碼
    try {
      const ownSnap = await fb.getDoc(
        fb.doc(db, "trips", "osaka2027", "members", user.uid));
      if (ownSnap.exists()) {
        if (ownSnap.data().displayName) {
          state.user.displayName = ownSnap.data().displayName;
        }
        enterApp();
      } else {
        joinGate(state.user);
        renderSyncBar();
      }
    } catch {
      joinGate(state.user, "暫時確認唔到你嘅成員身份，請入邀請碼再試，或者重新整理頁面。");
      renderSyncBar();
    }
  });
}

function enterApp() {
  state.entered = true;
  hideGate();
  subscribeRealtime();
  renderAll();
}

function leaveAppToJoin(message) {
  for (const unsub of unsubscribers) unsub();
  unsubscribers = [];
  state.entered = false;
  state.items = [];
  state.expenses = [];
  state.checklist = {};
  joinGate(state.user, message);
  renderSyncBar();
}

function subscribeRealtime() {
  const itemsRef = fb.collection(db, "trips", "osaka2027", "items");
  const expensesRef = fb.collection(db, "trips", "osaka2027", "expenses");
  const checklistRef = fb.doc(db, "trips", "osaka2027", "meta", "checklist");
  const membersRef = fb.collection(db, "trips", "osaka2027", "members");

  unsubscribers.push(fb.onSnapshot(membersRef, (snap) => {
    state.members = snap.docs
      .map((d) => ({ uid: d.id, ...d.data() }))
      .sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
    // 被管理員移除／自己退出之後，即刻返去加入畫面
    if (state.entered && !state.isAdmin && state.user &&
        !state.members.some((m) => m.uid === state.user.uid)) {
      leaveAppToJoin("你已經唔喺成員名單入面。要再入嚟，請問管理員攞邀請碼。");
      return;
    }
    renderMembers();
    renderExpenses();
  }, () => { /* 名單同步失敗唔阻礙其他功能 */ }));

  if (state.isAdmin) {
    const accessRef = fb.doc(db, "trips", "osaka2027", "meta", "access");
    unsubscribers.push(fb.onSnapshot(accessRef, (snap) => {
      state.inviteCode = snap.exists() ? (snap.data().inviteCode || null) : null;
      renderMembers();
    }, () => { /* 邀請碼載入失敗，面板會停喺載入中 */ }));
  }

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
    state.members = DEMO_MEMBERS;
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
