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


// ---------- 原創吉祥物（手寫 SVG，唔用任何現成角色） ----------
const SVG_NS = "http://www.w3.org/2000/svg";
function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}
const MASCOTS = [
  { id: "cat", label: "小貓", accessory: "camera" },
  { id: "rabbit", label: "兔兔", accessory: "icecream" },
  { id: "panda", label: "熊貓", accessory: "onigiri" },
  { id: "frog", label: "青蛙", accessory: "map" },
  { id: "bear", label: "小熊", accessory: "suitcase" },
  { id: "penguin", label: "企鵝", accessory: "backpack" },
];
const MASCOT_IDS = MASCOTS.map((m) => m.id);
function defaultMascotFor(trip) {
  if (trip?.coverMascot && MASCOT_IDS.includes(trip.coverMascot)) {
    return trip.coverMascot;
  }
  const byDestination = {
    "大阪": "cat", "東京": "rabbit", "京都": "panda", "北海道": "penguin",
    "沖繩": "frog", "台北": "bear", "首爾": "rabbit", "曼谷": "frog",
    "新加坡": "panda", "香港": "cat", "倫敦": "bear", "巴黎": "rabbit",
    "悉尼": "penguin", "紐約": "cat",
  };
  if (trip?.destination && byDestination[trip.destination]) {
    return byDestination[trip.destination];
  }
  const byTheme = {
    candy: "rabbit", sakura: "cat", sky: "penguin", mint: "frog",
    matcha: "frog", mustard: "bear", lavender: "rabbit",
    indigo: "penguin", wine: "cat",
  };
  return byTheme[trip?.coverTheme] || "cat";
}
function mascotAccessory(kind) {
  const g = svgEl("g", { class: "mascot-accessory" });
  if (kind === "camera") {
    g.append(svgEl("rect", { x: 44, y: 84, width: 32, height: 22, rx: 6, fill: "#5b8def", stroke: "#fff", "stroke-width": 3 }));
    g.append(svgEl("circle", { cx: 60, cy: 95, r: 7, fill: "#dff2ff", stroke: "#35507a", "stroke-width": 3 }));
    g.append(svgEl("circle", { cx: 70, cy: 89, r: 2.4, fill: "#ffd166" }));
  } else if (kind === "icecream") {
    g.append(svgEl("path", { d: "M82 82 L94 82 L88 104 Z", fill: "#e8a15c", stroke: "#fff", "stroke-width": 2.5, "stroke-linejoin": "round" }));
    g.append(svgEl("circle", { cx: 88, cy: 76, r: 11, fill: "#ff9fc0", stroke: "#fff", "stroke-width": 3 }));
    g.append(svgEl("circle", { cx: 88, cy: 66, r: 4, fill: "#e63950", stroke: "#fff", "stroke-width": 2 }));
  } else if (kind === "onigiri") {
    g.append(svgEl("path", { d: "M60 78 L78 104 Q60 110 42 104 Z", fill: "#ffffff", stroke: "#e5ddd2", "stroke-width": 3, "stroke-linejoin": "round" }));
    g.append(svgEl("rect", { x: 52, y: 94, width: 16, height: 13, rx: 3, fill: "#2f5d50" }));
  } else if (kind === "map") {
    g.append(svgEl("path", { d: "M38 84 L52 79 L68 84 L82 79 L82 104 L68 109 L52 104 L38 109 Z", fill: "#fff7dd", stroke: "#e3c878", "stroke-width": 3, "stroke-linejoin": "round" }));
    g.append(svgEl("path", { d: "M45 98 Q56 88 66 95 T78 88", fill: "none", stroke: "#ff7fa5", "stroke-width": 3, "stroke-linecap": "round", "stroke-dasharray": "1 6" }));
    g.append(svgEl("circle", { cx: 76, cy: 88, r: 4, fill: "#e63950", stroke: "#fff", "stroke-width": 2 }));
  } else if (kind === "suitcase") {
    g.append(svgEl("rect", { x: 80, y: 82, width: 26, height: 28, rx: 7, fill: "#ff8fab", stroke: "#fff", "stroke-width": 3 }));
    g.append(svgEl("path", { d: "M87 82 v-6 a6 6 0 0 1 12 0 v6", fill: "none", stroke: "#8a5a44", "stroke-width": 4, "stroke-linecap": "round" }));
    g.append(svgEl("path", { d: "M86 82 v28 M100 82 v28", stroke: "#ffd6e3", "stroke-width": 4 }));
    g.append(svgEl("circle", { cx: 93, cy: 96, r: 4.5, fill: "#ffd166", stroke: "#fff", "stroke-width": 2 }));
  } else {
    g.append(svgEl("rect", { x: 16, y: 76, width: 24, height: 30, rx: 9, fill: "#7bd3a8", stroke: "#fff", "stroke-width": 3 }));
    g.append(svgEl("rect", { x: 21, y: 88, width: 14, height: 11, rx: 4, fill: "#dff7e9" }));
    g.append(svgEl("path", { d: "M28 76 v-5", stroke: "#3d8b64", "stroke-width": 4, "stroke-linecap": "round" }));
  }
  return g;
}
function mascotSvg(id) {
  const kind = MASCOT_IDS.includes(id) ? id : "cat";
  const svg = svgEl("svg", {
    viewBox: "0 0 120 120", class: "mascot-svg", "aria-hidden": "true",
    focusable: "false",
  });
  const bodyFill = {
    cat: "#fff3e2", rabbit: "#ffffff", panda: "#ffffff",
    frog: "#a8e063", bear: "#e8b07d", penguin: "#3d4a7d",
  }[kind];
  const outline = "rgba(90,55,45,.18)";
  // 尾／耳（喺身體後面）
  if (kind === "cat") {
    svg.append(svgEl("path", { d: "M92 88 Q112 82 106 58", fill: "none", stroke: "#f4a259", "stroke-width": 10, "stroke-linecap": "round" }));
    svg.append(svgEl("path", { d: "M30 38 L26 14 L50 26 Z", fill: bodyFill, stroke: outline, "stroke-width": 3, "stroke-linejoin": "round" }));
    svg.append(svgEl("path", { d: "M90 38 L94 14 L70 26 Z", fill: bodyFill, stroke: outline, "stroke-width": 3, "stroke-linejoin": "round" }));
    svg.append(svgEl("path", { d: "M33 32 L31 21 L43 27 Z", fill: "#ffb3c9" }));
    svg.append(svgEl("path", { d: "M87 32 L89 21 L77 27 Z", fill: "#ffb3c9" }));
  } else if (kind === "rabbit") {
    svg.append(svgEl("ellipse", { cx: 42, cy: 22, rx: 10, ry: 24, fill: bodyFill, stroke: outline, "stroke-width": 3, transform: "rotate(-10 42 22)" }));
    svg.append(svgEl("ellipse", { cx: 78, cy: 22, rx: 10, ry: 24, fill: bodyFill, stroke: outline, "stroke-width": 3, transform: "rotate(12 78 22)" }));
    svg.append(svgEl("ellipse", { cx: 42, cy: 24, rx: 4.5, ry: 15, fill: "#ffc2d6", transform: "rotate(-10 42 24)" }));
    svg.append(svgEl("ellipse", { cx: 78, cy: 24, rx: 4.5, ry: 15, fill: "#ffc2d6", transform: "rotate(12 78 24)" }));
  } else if (kind === "panda" || kind === "bear") {
    const ear = kind === "panda" ? "#3a3a44" : "#d99a5b";
    svg.append(svgEl("circle", { cx: 32, cy: 34, r: 14, fill: ear, stroke: "#fff", "stroke-width": 3 }));
    svg.append(svgEl("circle", { cx: 88, cy: 34, r: 14, fill: ear, stroke: "#fff", "stroke-width": 3 }));
    if (kind === "bear") {
      svg.append(svgEl("circle", { cx: 32, cy: 34, r: 6, fill: "#ffe3c2" }));
      svg.append(svgEl("circle", { cx: 88, cy: 34, r: 6, fill: "#ffe3c2" }));
    }
  } else if (kind === "frog") {
    svg.append(svgEl("circle", { cx: 38, cy: 34, r: 13, fill: bodyFill, stroke: outline, "stroke-width": 3 }));
    svg.append(svgEl("circle", { cx: 82, cy: 34, r: 13, fill: bodyFill, stroke: outline, "stroke-width": 3 }));
  }
  // 腳
  svg.append(svgEl("ellipse", { cx: 40, cy: 108, rx: 13, ry: 7, fill: kind === "penguin" ? "#ffb703" : "#ffd6e3", stroke: "#fff", "stroke-width": 2.5 }));
  svg.append(svgEl("ellipse", { cx: 80, cy: 108, rx: 13, ry: 7, fill: kind === "penguin" ? "#ffb703" : "#ffd6e3", stroke: "#fff", "stroke-width": 2.5 }));
  // 身體
  svg.append(svgEl("ellipse", {
    cx: 60, cy: 70, rx: 40, ry: 38, fill: bodyFill,
    stroke: "#ffffff", "stroke-width": 5,
  }));
  svg.append(svgEl("ellipse", {
    cx: 60, cy: 70, rx: 40, ry: 38, fill: "none",
    stroke: outline, "stroke-width": 2,
  }));
  if (kind === "penguin") {
    svg.append(svgEl("ellipse", { cx: 60, cy: 66, rx: 28, ry: 30, fill: "#ffffff" }));
    svg.append(svgEl("path", { d: "M34 44 Q60 30 86 44 L86 52 Q60 40 34 52 Z", fill: "#ff8fab" }));
  }
  if (kind === "cat") {
    for (const x of [46, 60, 74]) {
      svg.append(svgEl("path", { d: `M${x} 34 v8`, stroke: "#f4a259", "stroke-width": 5, "stroke-linecap": "round" }));
    }
  }
  if (kind === "panda") {
    svg.append(svgEl("ellipse", { cx: 44, cy: 62, rx: 10, ry: 13, fill: "#3a3a44", transform: "rotate(-18 44 62)" }));
    svg.append(svgEl("ellipse", { cx: 76, cy: 62, rx: 10, ry: 13, fill: "#3a3a44", transform: "rotate(18 76 62)" }));
  }
  if (kind === "bear") {
    svg.append(svgEl("ellipse", { cx: 60, cy: 78, rx: 15, ry: 11, fill: "#ffe3c2" }));
  }
  // 手
  svg.append(svgEl("ellipse", { cx: 22, cy: 82, rx: 9, ry: 13, fill: bodyFill, stroke: "#fff", "stroke-width": 3, transform: "rotate(24 22 82)" }));
  svg.append(svgEl("ellipse", { cx: 98, cy: 82, rx: 9, ry: 13, fill: bodyFill, stroke: "#fff", "stroke-width": 3, transform: "rotate(-24 98 82)" }));
  // 眼睛（閃閃眼）
  const eyeY = kind === "frog" ? 34 : 62;
  const eyeX = kind === "frog" ? [38, 82] : [45, 75];
  for (const cx of eyeX) {
    if (kind === "frog") {
      svg.append(svgEl("circle", { cx, cy: eyeY, r: 8, fill: "#ffffff" }));
    }
    svg.append(svgEl("ellipse", { cx, cy: eyeY, rx: 4.6, ry: 6.4, fill: "#33272a" }));
    svg.append(svgEl("circle", { cx: cx - 1.6, cy: eyeY - 2.4, r: 1.9, fill: "#ffffff" }));
    svg.append(svgEl("circle", { cx: cx + 1.8, cy: eyeY + 2.2, r: 1.1, fill: "#ffffff" }));
  }
  // 腮紅
  svg.append(svgEl("ellipse", { cx: 34, cy: 74, rx: 8, ry: 5, fill: "#ff9fc0", opacity: 0.75 }));
  svg.append(svgEl("ellipse", { cx: 86, cy: 74, rx: 8, ry: 5, fill: "#ff9fc0", opacity: 0.75 }));
  // 嘴／鼻
  if (kind === "penguin") {
    svg.append(svgEl("path", { d: "M52 70 L68 70 L60 79 Z", fill: "#ffb703", stroke: "#fff", "stroke-width": 2, "stroke-linejoin": "round" }));
  } else if (kind === "frog") {
    svg.append(svgEl("path", { d: "M44 68 Q60 80 76 68", fill: "none", stroke: "#2f6b3a", "stroke-width": 3.5, "stroke-linecap": "round" }));
  } else {
    svg.append(svgEl("ellipse", { cx: 60, cy: 71, rx: 4, ry: 3, fill: "#e56b8c" }));
    svg.append(svgEl("path", { d: "M60 74 Q54 80 48 76 M60 74 Q66 80 72 76", fill: "none", stroke: "#7a4a52", "stroke-width": 2.8, "stroke-linecap": "round" }));
  }
  if (kind === "rabbit") {
    const bow = svgEl("g", { transform: "translate(88 38) rotate(16)" });
    bow.append(svgEl("path", { d: "M0 0 L-13 -8 L-13 8 Z M0 0 L13 -8 L13 8 Z", fill: "#ff7fa5", stroke: "#fff", "stroke-width": 2.5, "stroke-linejoin": "round" }));
    bow.append(svgEl("circle", { cx: 0, cy: 0, r: 4.5, fill: "#ffd166", stroke: "#fff", "stroke-width": 2 }));
    svg.append(bow);
  }
  if (kind === "penguin") {
    svg.append(svgEl("rect", { x: 38, y: 84, width: 44, height: 9, rx: 4.5, fill: "#ff8fab", stroke: "#fff", "stroke-width": 2.5 }));
  }
  svg.append(mascotAccessory(MASCOTS.find((m) => m.id === kind).accessory));
  return svg;
}
function mascotNode(id, className = "") {
  const wrap = el("span", "mascot " + className);
  wrap.setAttribute("aria-hidden", "true");
  wrap.append(mascotSvg(id));
  return wrap;
}
function stickerNode(kind, className = "") {
  const svg = svgEl("svg", {
    viewBox: "0 0 40 40", class: "sticker-icon " + className,
    "aria-hidden": "true", focusable: "false",
  });
  const shapes = {
    star: ["path", { d: "M20 3 L24.5 14.5 L37 15.5 L27.5 23.5 L30.5 36 L20 29 L9.5 36 L12.5 23.5 L3 15.5 L15.5 14.5 Z", fill: "#ffd166", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" }],
    heart: ["path", { d: "M20 34 C6 24 4 14 10 8 C15 3 20 7 20 11 C20 7 25 3 30 8 C36 14 34 24 20 34Z", fill: "#ff7fa5", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" }],
    cloud: ["path", { d: "M11 30 a8 8 0 0 1 1-15.8 A11 11 0 0 1 33 17 a7.5 7.5 0 0 1-2 13 Z", fill: "#ffffff", stroke: "#d7ecff", "stroke-width": 3, "stroke-linejoin": "round" }],
    sparkle: ["path", { d: "M20 2 L23 15 L36 20 L23 25 L20 38 L17 25 L4 20 L17 15 Z", fill: "#cdb4f6", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" }],
    flower: ["path", { d: "M20 20 m-5 0 a5 5 0 1 1 10 0 a5 5 0 1 1-10 0 M20 6 a6 6 0 0 1 0 12 a6 6 0 0 1 0-12 M34 20 a6 6 0 0 1-12 0 a6 6 0 0 1 12 0 M20 34 a6 6 0 0 1 0-12 a6 6 0 0 1 0 12 M6 20 a6 6 0 0 1 12 0 a6 6 0 0 1-12 0", fill: "#ffb3c9", stroke: "#fff", "stroke-width": 2.5 }],
    paw: ["path", { d: "M20 22 c6 0 11 5 11 10 a5 5 0 0 1-5 5 c-2 0-3-1-6-1 s-4 1-6 1 a5 5 0 0 1-5-5 c0-5 5-10 11-10Z M9 14 a4 5 0 1 1 7 2 a4 5 0 1 1-7-2 M24 9 a4 5 0 1 1 6 3 a4 5 0 1 1-6-3 M33 16 a4 5 0 1 1 5 4 a4 5 0 1 1-5-4", fill: "#ffb3c9", stroke: "#fff", "stroke-width": 2.5 }],
    coin: ["circle", { cx: 20, cy: 20, r: 15, fill: "#ffd166", stroke: "#fff", "stroke-width": 3 }],
    pin: ["path", { d: "M20 37 C20 37 7 24 7 15 a13 13 0 0 1 26 0 C33 24 20 37 20 37Z", fill: "#ff7fa5", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" }],
    check: ["path", { d: "M8 21 L16 29 L32 10", fill: "none", stroke: "#3dba7a", "stroke-width": 6, "stroke-linecap": "round", "stroke-linejoin": "round" }],
    calendar: ["rect", { x: 6, y: 9, width: 28, height: 25, rx: 6, fill: "#ffffff", stroke: "#ff8fab", "stroke-width": 3.5 }],
    home: ["path", { d: "M6 20 L20 7 L34 20 L30 20 L30 34 L23 34 L23 25 L17 25 L17 34 L10 34 L10 20Z", fill: "#7bd3a8", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" }],
    people: ["path", { d: "M14 18 a6 6 0 1 1 0.1 0 M26 18 a6 6 0 1 1 0.1 0 M4 35 c1-7 6-10 10-10 s9 3 10 10 M22 26 c6-2 12 2 13 9", fill: "#8ecdf0", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round" }],
    plane: ["path", { d: "M4 22 L36 8 L27 34 L21 26 L12 31 L14 23Z", fill: "#8ecdf0", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" }],
    food: ["path", { d: "M8 18 a12 9 0 0 1 24 0Z M6 22 h28 M10 30 h20", fill: "none", stroke: "#ff9f68", "stroke-width": 4, "stroke-linecap": "round" }],
    bag: ["path", { d: "M9 14 h22 l-2 20 H11Z M15 14 a5 6 0 0 1 10 0", fill: "#cdb4f6", stroke: "#fff", "stroke-width": 3, "stroke-linejoin": "round" }],
    train: ["rect", { x: 9, y: 5, width: 22, height: 24, rx: 7, fill: "#8ecdf0", stroke: "#fff", "stroke-width": 3 }],
    bed: ["path", { d: "M5 28 V14 M5 23 h30 v5 M5 23 a7 7 0 0 1 7-7 h8 a7 7 0 0 1 7 7", fill: "none", stroke: "#ff8fab", "stroke-width": 4, "stroke-linecap": "round" }],
  };
  const [tag, attrs] = shapes[kind] || shapes.star;
  svg.append(svgEl(tag, attrs));
  if (kind === "coin") {
    const t = svgEl("text", { x: 20, y: 26, "text-anchor": "middle", "font-size": 16, "font-weight": 800, fill: "#9a6a00" });
    t.textContent = "$";
    svg.append(t);
  }
  if (kind === "pin") svg.append(svgEl("circle", { cx: 20, cy: 15, r: 5, fill: "#fff" }));
  if (kind === "calendar") {
    svg.append(svgEl("path", { d: "M6 17 h28", stroke: "#ff8fab", "stroke-width": 3.5 }));
    svg.append(svgEl("circle", { cx: 15, cy: 25, r: 2.6, fill: "#ffd166" }));
    svg.append(svgEl("circle", { cx: 25, cy: 25, r: 2.6, fill: "#7bd3a8" }));
  }
  if (kind === "train") {
    svg.append(svgEl("rect", { x: 14, y: 10, width: 12, height: 8, rx: 3, fill: "#eaf7ff" }));
    svg.append(svgEl("circle", { cx: 15, cy: 24, r: 2.4, fill: "#fff" }));
    svg.append(svgEl("circle", { cx: 25, cy: 24, r: 2.4, fill: "#fff" }));
  }
  const wrap = el("span", "sticker-wrap");
  wrap.setAttribute("aria-hidden", "true");
  wrap.append(svg);
  return wrap;
}
function emptyState(mascotId, text) {
  const box = el("div", "empty-state");
  box.append(mascotNode(mascotId, "mascot-empty"));
  box.append(el("p", "empty-note", text));
  box.append(stickerNode("sparkle", "empty-sparkle"));
  return box;
}
function heroDecorations() {
  const wrap = el("div", "hero-decor");
  wrap.setAttribute("aria-hidden", "true");
  const kinds = ["cloud", "star", "heart", "sparkle", "flower", "cloud", "paw"];
  kinds.forEach((kind, i) => {
    const s = stickerNode(kind, "decor decor-" + (i + 1));
    wrap.append(s);
  });
  const hills = svgEl("svg", {
    viewBox: "0 0 1440 120", class: "hero-hills",
    preserveAspectRatio: "none", "aria-hidden": "true",
  });
  hills.append(svgEl("path", { d: "M0 82 Q240 28 520 74 T1040 66 T1440 84 L1440 120 L0 120Z", class: "hill-back" }));
  hills.append(svgEl("path", { d: "M0 102 Q300 58 640 96 T1440 100 L1440 120 L0 120Z", class: "hill-front" }));
  wrap.append(hills);
  return wrap;
}
const CATEGORY_ICON = {
  "景點": "pin", "美食": "food", "購物": "bag", "交通": "train",
  "住宿": "bed", "自然": "flower", "文化": "star", "其他": "sparkle",
  "航班": "plane", "酒店": "bed", "門票": "star", "預訂": "calendar",
  "餐飲": "food", "娛樂": "star",
};
function categoryChip(label, className = "badge badge-cat") {
  const chip = el("span", className + " chip-with-icon");
  chip.append(stickerNode(CATEGORY_ICON[label] || "sparkle", "chip-icon"));
  chip.append(document.createTextNode(label));
  return chip;
}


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
  homeLoadError: null,
  legacyTripError: null,
  syncError: null,
  diagnostics: null,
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
function toast(msg, kind = "") {
  const t = $("#toast");
  t.replaceChildren(
    mascotNode(kind === "error" ? "frog" : "rabbit", "mascot-toast"),
    el("span", null, msg));
  t.className = "toast" + (kind ? " toast-" + kind : "");
  t.hidden = false;
  // 重新觸發入場動畫
  t.classList.remove("toast-pop");
  void t.offsetWidth;
  t.classList.add("toast-pop");
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { t.hidden = true; }, kind === "error" ? 6500 : 3200);
}

// ---------- 錯誤診斷：唔再淨係「請再試」 ----------
function errorCode(err) {
  return String(err?.code || err?.name || "").toLowerCase();
}
function firebaseConsoleUrl() {
  const projectId = firebaseConfig.projectId;
  return projectId && !projectId.includes("YOUR_")
    ? `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/firestore/rules`
    : "https://console.firebase.google.com/";
}
function describeError(err, context = "儲存") {
  const code = errorCode(err);
  const step = err?.step ? `（失敗步驟：${err.step}）` : "";
  if (code.includes("permission-denied") || code.includes("permission_denied")) {
    return {
      code, kind: "rules",
      title: `${context}被 Firebase 拒絕${step}`,
      message: "最常見原因係最新版 firestore.rules 未喺 Firebase Console 發布，舊規則唔准建立新旅程／新資料。你填嘅內容仲喺度，發布規則後㩒返儲存就得，唔使重新填。",
    };
  }
  if (code.includes("unauthenticated") || code.includes("auth/")) {
    const domainHint = code.includes("unauthorized-domain")
      ? "呢個網站網域未加入 Firebase Authorized domains。"
      : "登入狀態可能已過期或者未完成。";
    return {
      code, kind: "auth",
      title: `${context}失敗：登入有問題${step}`,
      message: domainHint + "請重新登入後再試；你填嘅內容會保留。",
    };
  }
  if (String(err?.message || "").includes("cover-image") ||
      code.includes("invalid-argument")) {
    return {
      code, kind: "validation",
      title: `${context}失敗：資料格式／大小有問題${step}`,
      message: "如果啱啱上載咗封面圖，可能係張圖太大。請移除封面圖或者換一張細啲嘅圖再儲存；其他填好嘅內容會保留。",
    };
  }
  if (code.includes("unavailable") || code.includes("network") ||
      code.includes("deadline-exceeded") || code.includes("resource-exhausted")) {
    return {
      code, kind: "network",
      title: `${context}失敗：連唔到 Firebase${step}`,
      message: "可能係網絡唔穩，或者 Firebase 暫時忙。等幾秒再㩒儲存，內容唔會唔見。",
    };
  }
  if (code.includes("invalid-argument") || code.includes("failed-precondition")) {
    return {
      code, kind: "invalid",
      title: `${context}失敗：資料格式唔啱${step}`,
      message: "請檢查必填欄位、日期同金額格式，再儲存一次。",
    };
  }
  if (code.includes("not-found")) {
    return {
      code, kind: "not-found",
      title: `${context}失敗：搵唔到紀錄${step}`,
      message: "呢項紀錄可能俾其他成員刪咗。重新整理頁面後再試。",
    };
  }
  if (code.includes("already-exists")) {
    return {
      code, kind: "exists",
      title: `${context}失敗：紀錄已經存在${step}`,
      message: "唔使重複建立，重新整理睇下係咪已經儲存咗。",
    };
  }
  if (code.includes("invalid invite")) {
    return {
      code, kind: "invite",
      title: "邀請碼唔正確",
      message: "請核對邀請碼同旅程連結；留意 0/O、1/I 呢啲易撈亂字元。",
    };
  }
  return {
    code, kind: "unknown",
    title: `${context}失敗${step}`,
    message: "發生咗未預期嘅錯誤。你填嘅內容仲喺度，可以再試一次；如果持續失敗，影低呢個訊息俾管理員睇。" +
      (code ? `（錯誤代碼：${code}）` : ""),
  };
}
function rulesFixSteps() {
  const box = el("div", "rules-fix");
  box.append(el("strong", null, "點樣發布最新規則（做一次就得）："));
  const steps = el("ol", "rules-steps");
  for (const text of [
    "開 Firebase Console，入啱你嘅 project",
    "左邊揀 Firestore Database → Rules 分頁",
    "將最新版 firestore.rules 成份貼上，取代舊內容",
    "㩒 Publish，等幾秒",
    "返嚟呢度再㩒儲存（唔使重新填）",
  ]) steps.append(el("li", null, text));
  box.append(steps);
  const link = el("a", "btn btn-small btn-primary", "開 Firebase Rules 頁");
  link.href = firebaseConsoleUrl();
  link.target = "_blank";
  link.rel = "noopener";
  box.append(link);
  return box;
}
function renderErrorPanel(err, context = "儲存", extraMessage = "") {
  const info = typeof err === "string"
    ? { kind: "invalid", title: context, message: err }
    : describeError(err, context);
  const panel = el("div", "error-panel");
  panel.setAttribute("role", "alert");
  panel.append(el("strong", "error-panel-title", info.title));
  panel.append(el("p", null, info.message));
  if (extraMessage) panel.append(el("p", null, extraMessage));
  if (info.kind === "rules") panel.append(rulesFixSteps());
  return panel;
}
function showErrorToast(err, context = "儲存") {
  const info = describeError(err, context);
  toast(info.kind === "rules"
    ? `${info.title}：多數係 firestore.rules 未發布，詳情睇頁面提示`
    : `${info.title}，內容已保留，可以再試`, "error");
  return info;
}
function clearFormError(form) {
  const box = form?.querySelector(".form-error");
  if (box) { box.replaceChildren(); box.hidden = true; }
}
function setFormError(form, err, context = "儲存") {
  const box = form?.querySelector(".form-error");
  if (!box) { showErrorToast(err, context); return; }
  box.replaceChildren(renderErrorPanel(err, context));
  box.hidden = false;
  box.scrollIntoView({ behavior: "smooth", block: "center" });
  showErrorToast(err, context);
}
function setSubmitLoading(form, loading, loadingText = "儲存緊…") {
  const btn = form?.querySelector('button[type="submit"]');
  if (!btn) return;
  if (loading) {
    btn.dataset.originalText = btn.textContent;
    btn.textContent = loadingText;
    btn.disabled = true;
    btn.classList.add("is-loading");
    btn.setAttribute("aria-busy", "true");
  } else {
    btn.textContent = btn.dataset.originalText || "儲存";
    btn.disabled = false;
    btn.classList.remove("is-loading");
    btn.removeAttribute("aria-busy");
  }
}
async function runFormSave(form, context, action, successMessage) {
  clearFormError(form);
  setSubmitLoading(form, true);
  try {
    const result = await action();
    if (successMessage) toast(successMessage, "success");
    return result;
  } catch (err) {
    setFormError(form, err, context);
    return undefined;
  } finally {
    setSubmitLoading(form, false);
  }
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
  candy: "theme-candy", mint: "theme-mint", lavender: "theme-lavender",
};
function themeClass(trip) {
  return THEME_CLASS[trip?.coverTheme] || "theme-candy";
}

function renderHero() {
  const hero = $("#hero");
  hero.replaceChildren();
  const isTrip = state.view === "trip" && state.trip;
  hero.className = "hero " + (isTrip ? themeClass(state.trip) : "theme-candy");
  hero.append(heroDecorations());
  if (isTrip && state.trip.coverImage) {
    const img = document.createElement("img");
    img.className = "hero-cover-img";
    img.alt = "";
    img.src = state.trip.coverImage;
    hero.append(img);
    hero.append(el("div", "hero-cover-shade"));
  }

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
    inner.append(mascotNode(defaultMascotFor(trip), "mascot-hero mascot-peek"));

    const nav = el("nav", "hero-nav");
    nav.setAttribute("aria-label", "旅程分頁");
    const back = el("button", "nav-chip nav-chip-back");
    back.append(stickerNode("home", "chip-icon"), document.createTextNode("我的旅程"));
    back.type = "button";
    back.addEventListener("click", () => goHome());
    nav.append(back);
    for (const [tab, label, icon] of [
      ["overview", "總覽", "home"], ["itinerary", "行程", "calendar"],
      ["places", "景點手帳", "pin"], ["expenses", "記帳", "coin"],
      ["checklist", "清單", "check"], ["members", "成員", "people"],
    ]) {
      const chip = el("button",
        "nav-chip" + (state.tab === tab ? " is-active" : ""));
      chip.append(stickerNode(icon, "chip-icon"), document.createTextNode(label));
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
    const parade = el("div", "mascot-parade");
    for (const id of ["cat", "rabbit", "panda", "frog", "bear", "penguin"]) {
      parade.append(mascotNode(id, "mascot-parade-item"));
    }
    inner.append(parade);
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
  const card = el("article", "trip-card postcard " + themeClass(trip));
  card.append(el("span", "washi-tape"));
  const cover = el("div", "trip-cover");
  if (trip.coverImage) {
    const img = document.createElement("img");
    img.className = "trip-cover-img";
    img.alt = "";
    img.loading = "lazy";
    img.src = trip.coverImage;
    cover.append(img);
    cover.append(el("div", "trip-cover-shade"));
  } else {
    cover.append(stickerNode("cloud", "cover-cloud cover-cloud-a"));
    cover.append(stickerNode("star", "cover-star"));
    cover.append(mascotNode(defaultMascotFor(trip), "mascot-card"));
  }
  cover.append(el("span", "trip-cover-symbol sticker-symbol",
    trip.symbol || (trip.destination || trip.title || "旅").slice(0, 1)));
  cover.append(el("span", "trip-cover-eyebrow",
    (trip.destinationEn || trip.country || "TRAVEL").toUpperCase()));
  cover.append(el("span", "postcard-stamp", tripStatus(trip)));
  card.append(cover);

  const body = el("div", "trip-card-body");
  body.append(el("h3", "trip-card-title", trip.title));
  body.append(el("p", "trip-card-meta",
    [trip.destination, trip.country].filter(Boolean).join(" · ")));
  body.append(el("p", "trip-card-meta", fmtDateRange(trip)));
  const foot = el("div", "trip-card-foot");
  foot.append(el("span", "status-capsule countdown-sticker", countdownText(trip)));
  const open = el("button", "btn btn-primary btn-small", "打開手帳");
  open.type = "button";
  open.addEventListener("click", () => openTrip(trip.id));
  foot.append(open);
  body.append(foot);
  card.append(body);
  return card;
}

function renderDiagnosticsCard() {
  const card = el("article", "card diagnostics-card");
  card.append(el("p", "eyebrow", "DIAGNOSTICS"));
  card.append(el("h2", null, "連線同權限檢查"));
  const lines = [
    `模式：${state.mode === "demo" ? "示範模式（本機資料）" : "正式模式（Firebase 同步）"}`,
    `登入帳戶：${state.user?.email || state.user?.displayName || "未登入"}${state.isGlobalAdmin ? "（全域管理員）" : ""}`,
    `已載入旅程：${state.trips.length} 個`,
  ];
  for (const line of lines) card.append(el("p", "diagnostics-line", line));
  const result = el("div", "diagnostics-result");
  result.setAttribute("aria-live", "polite");
  if (state.diagnostics) {
    result.append(state.diagnostics.ok
      ? el("p", "diagnostics-ok", state.diagnostics.message)
      : renderErrorPanel(state.diagnostics.error, "權限檢查"));
  }
  const btn = el("button", "btn btn-small", "檢查 Firestore 規則");
  btn.type = "button";
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.textContent = "檢查緊…";
    result.replaceChildren(el("p", "muted", "檢查緊讀取權限…"));
    try {
      if (state.mode === "demo") {
        state.diagnostics = { ok: true, message: "示範模式正常：資料存喺本機，唔需要 Firebase 規則。" };
      } else {
        await fb.getDoc(fb.doc(db, "userTrips", state.user.uid));
        if (state.isGlobalAdmin) {
          await fb.getDoc(fb.doc(db, "trips", LEGACY_TRIP_ID));
        }
        state.diagnostics = {
          ok: true,
          message: "讀取權限正常。如果建立旅程仍然失敗，請影低錯誤訊息俾管理員。",
        };
      }
      result.replaceChildren(el("p", "diagnostics-ok", state.diagnostics.message));
    } catch (err) {
      state.diagnostics = { ok: false, error: err };
      result.replaceChildren(renderErrorPanel(err, "權限檢查",
        "呢個檢查只係讀取你自己嘅旅程清單，唔會改任何資料。"));
    } finally {
      btn.disabled = false;
      btn.textContent = "再檢查一次";
    }
  });
  card.append(btn, result);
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

  const osakaMissing = state.mode === "firebase" && state.isGlobalAdmin &&
    !state.trips.some((t) => t.id === LEGACY_TRIP_ID);
  if (state.homeLoadError || state.legacyTripError || osakaMissing) {
    const diag = el("article", "card diagnosis-card");
    diag.append(el("p", "eyebrow", "NEEDS ATTENTION"));
    diag.append(el("h2", null, osakaMissing
      ? "大阪旅程未出現喺首頁" : "旅程清單載入有問題"));
    diag.append(el("p", null, osakaMissing
      ? "你係管理員，舊大阪旅程應該會自動出現。未出現通常代表最新版 firestore.rules 未發布，或者舊旅程 metadata 未建立到。唔好重複建立大阪旅程，先跟下面步驟發布規則，再重新整理。"
      : "有啲旅程資料讀唔到。下面係最可能原因同修復步驟；已載入嘅旅程仍然可以照用。"));
    const err = state.legacyTripError || state.homeLoadError;
    if (err) diag.append(renderErrorPanel(err, "載入旅程"));
    else if (osakaMissing) diag.append(rulesFixSteps());
    const actions = el("div", "gate-actions");
    if (osakaMissing) {
      const openOsaka = el("button", "btn btn-primary", "直接打開大阪旅程");
      openOsaka.type = "button";
      openOsaka.addEventListener("click", () => openTrip(LEGACY_TRIP_ID));
      actions.append(openOsaka);
    }
    const retry = el("button", "btn", "重新載入旅程");
    retry.type = "button";
    retry.addEventListener("click", async () => {
      retry.disabled = true;
      retry.textContent = "載入緊…";
      await loadMyTrips();
      renderHome();
    });
    actions.append(retry);
    diag.append(actions);
    app.append(diag);
  }

  if (state.trips.length === 0 && !osakaMissing && !state.homeLoadError) {
    app.append(emptyState("rabbit",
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
  const error = el("div", "form-error");
  error.setAttribute("role", "alert");
  error.setAttribute("aria-live", "assertive");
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
      error.replaceChildren(renderErrorPanel("請填旅程連結／ID 同邀請碼。", "加入旅程"));
      error.hidden = false;
      return;
    }
    joinBtn.disabled = true;
    joinBtn.textContent = "加入緊…";
    error.hidden = true;
    try {
      await joinTrip(tripId, code, displayName);
    } catch (err) {
      error.replaceChildren(renderErrorPanel(err, "加入旅程",
        errorCode(err).includes("permission")
          ? "亦有可能係邀請碼唔啱。先核對邀請碼；如果肯定啱，就係規則未發布。"
          : "請同朋友核對旅程連結同邀請碼。"));
      error.hidden = false;
      joinBtn.disabled = false;
      joinBtn.textContent = "加入旅程";
    }
  });
  joinCard.append(form);
  app.append(joinCard);
  app.append(renderDiagnosticsCard());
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
  const parade = el("div", "mascot-parade mascot-parade-gate");
  for (const id of ["panda", "cat", "rabbit"]) {
    parade.append(mascotNode(id, "mascot-parade-item"));
  }
  card.append(parade);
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
        showErrorToast(err, "登入");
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
    const error = el("div", "form-error");
  error.setAttribute("role", "alert");
  error.setAttribute("aria-live", "assertive");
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
        error.replaceChildren(renderErrorPanel("請入邀請碼。", "加入旅程"));
        error.hidden = false;
        return;
      }
      joinBtn.disabled = true;
      joinBtn.textContent = "加入緊…";
      error.hidden = true;
      try {
        await joinTrip(tripId, code, displayName);
        toast("歡迎加入！");
      } catch (err) {
        error.replaceChildren(renderErrorPanel(err, "加入旅程",
          errorCode(err).includes("permission")
            ? "亦有可能係邀請碼唔啱，或者旅程擁有人未設定邀請碼。先核對邀請碼；肯定啱嘅話，就叫擁有人檢查 firestore.rules 有冇發布最新版。"
            : "請核對邀請碼，或者叫擁有人喺旅程「成員」頁產生新碼俾你。"));
        error.hidden = false;
        joinBtn.disabled = false;
        joinBtn.textContent = "加入";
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
  if (state.syncError) {
    const banner = el("article", "card diagnosis-card");
    banner.append(el("p", "eyebrow", "SYNC PROBLEM"));
    banner.append(el("h2", null, `${state.syncError.label}同步有問題`));
    banner.append(renderErrorPanel(state.syncError.err, state.syncError.label + "同步"));
    const dismiss = el("button", "btn btn-small", "知道，收起提示");
    dismiss.type = "button";
    dismiss.addEventListener("click", () => {
      state.syncError = null;
      renderTripBody();
    });
    banner.append(dismiss);
    app.append(banner);
  }
  const renderers = {
    overview: renderOverview, itinerary: renderItinerary, places: renderPlaces,
    expenses: renderExpenses, checklist: renderChecklist, members: renderMembers,
  };
  (renderers[state.tab] || renderOverview)(app);
}

function panelHead(title, eyebrow, actionLabel, onAction) {
  const head = el("div", "panel-head");
  const left = el("div", "panel-head-left");
  const headIcons = {
    OVERVIEW: "home", ITINERARY: "calendar", "PLACE JOURNAL": "pin",
    EXPENSES: "coin", CHECKLIST: "check", MEMBERS: "people",
  };
  if (eyebrow && headIcons[eyebrow]) {
    left.append(stickerNode(headIcons[eyebrow], "panel-head-icon"));
  }
  const headText = el("div");
  if (eyebrow) headText.append(el("p", "eyebrow", eyebrow));
  headText.append(el("h2", "section-title", title));
  left.append(headText);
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
  card.append(el("span", "washi-tape washi-tape-small"));
  const top = el("div", "booking-top");
  top.append(categoryChip(booking.type || "預訂", "badge badge-cat"));
  top.append(el("span",
    "stamp-badge status-" + (booking.status || "建議"), booking.status || "建議"));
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
      catch (err) { showErrorToast(err, "刪除預訂"); }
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
      seedBtn.disabled = true;
      seedBtn.textContent = "載入緊…";
      try { await store.seedOsaka(); toast("大阪底稿已載入", "success"); }
      catch (err) {
        seedBox.append(renderErrorPanel(err, "載入大阪底稿"));
        showErrorToast(err, "載入大阪底稿");
        seedBtn.disabled = false;
        seedBtn.textContent = "再試載入大阪底稿";
      }
    });
    seedBox.append(seedBtn);
    app.append(seedBox);
  }

  app.append(el("p", "eyebrow", "BOOKINGS"));
  app.append(el("h2", "section-title", "航班・酒店・預訂"));
  if (state.bookings.length === 0) {
    app.append(emptyState("penguin", "未有預訂紀錄，㩒「新增預訂」記低航班、酒店同門票啦。"));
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
    card.append(stickerNode(["flower", "star", "heart", "paw"][index % 4], "day-theme-sticker"));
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
  const dot = el("span", "timeline-dot");
  dot.append(stickerNode(itemData.done ? "check" : "flower", "timeline-dot-icon"));
  card.append(dot);
  if (itemData.done) card.append(el("span", "stamp-badge stamp-done", "完成"));
  card.append(el("div", "item-time", itemData.time || "--:--"));
  const body = el("div", "item-body");
  body.append(el("h3", "item-title", itemData.title));
  const badges = el("div", "badges");
  badges.append(categoryChip(itemData.category || "其他"));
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
    catch (err) { showErrorToast(err, "儲存行程狀態"); doneBox.checked = !doneBox.checked; }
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
    catch (err) { showErrorToast(err, "刪除行程"); }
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
      seedBtn.disabled = true;
      seedBtn.textContent = "載入緊…";
      try { await store.seedOsaka(); toast("建議行程已載入", "success"); }
      catch (err) {
        seedBox.append(renderErrorPanel(err, "載入建議行程"));
        showErrorToast(err, "載入建議行程");
        seedBtn.disabled = false;
        seedBtn.textContent = "再試載入建議行程";
      }
    });
    seedBox.append(seedBtn);
    app.append(seedBox);
  }

  const visible = sortBy(state.items, (i) => (i.date || "") + (i.time || ""))
    .filter((i) => state.selectedDay === "all" || i.date === state.selectedDay);
  if (visible.length === 0) {
    app.append(emptyState("cat",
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
    app.append(emptyState("frog",
      "未有景點。見到想去嘅地方就記低喺度，之後再排入行程。"));
    return;
  }
  const grid = el("div", "place-grid");
  const sorted = [...state.places].sort((a, b) =>
    (PLACE_PRIORITIES.indexOf(a.priority) - PLACE_PRIORITIES.indexOf(b.priority)) ||
    (a.name || "").localeCompare(b.name || ""));
  sorted.forEach((place, placeIndex) => {
    const card = el("article",
      "place-card postcard " + themeClass(state.trip) +
      (place.visited ? " is-visited" : ""));
    card.append(el("span", "washi-tape washi-tape-small"));
    const cover = el("div", "place-cover");
    cover.append(stickerNode("cloud", "cover-cloud cover-cloud-a"));
    cover.append(mascotNode(
      MASCOT_IDS[placeIndex % MASCOT_IDS.length], "mascot-place"));
    cover.append(el("span", "place-symbol sticker-symbol",
      PLACE_SYMBOL[place.category] || "旅"));
    cover.append(el("span", "stamp-badge stamp-place",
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
      } catch (err) { showErrorToast(err, "儲存景點狀態"); visitedBox.checked = !visitedBox.checked; }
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
      catch (err) { showErrorToast(err, "刪除景點"); }
    });
    actions.append(editBtn, delBtn);
    body.append(actions);
    card.append(body);
    grid.append(card);
  });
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
    app.append(emptyState("bear", "未有開支紀錄，㩒「新增開支」開始記帳啦。"));
  } else {
    const currenciesPresent = CURRENCIES.filter((currency) =>
      state.expenses.some((e) => e.currency === currency));
    const grid = el("div", "summary-grid");
    for (const currency of currenciesPresent) {
      const inCurrency = state.expenses.filter((e) => e.currency === currency);
      const total = inCurrency.reduce((sum, e) => sum + (Number(e.amount) || 0), 0);
      const card = el("article", "summary-card ticket-card piggy-card");
      card.append(mascotNode("bear", "mascot-piggy"));
      card.append(stickerNode("coin", "piggy-coin"));
      card.append(el("p", "eyebrow", currency + " TOTAL"));
      card.append(el("div", "summary-total", fmtMoney(total, currency)));
      const suggestions = settlementSuggestions(state.expenses, currency);
      const settleBox = el("div", "settle");
      const settleHead = el("strong", "settle-head");
      settleHead.append(mascotNode("panda", "mascot-settle"),
        document.createTextNode("結算建議"));
      settleBox.append(settleHead);
      if (suggestions.length === 0) {
        settleBox.append(el("div", null, "啱啱好，唔使俾返"));
      } else {
        for (const s of suggestions) {
          const line = el("div", "settle-line");
          line.append(el("span", "settle-name", s.from),
            stickerNode("heart", "settle-arrow"),
            el("span", "settle-name", s.to),
            el("strong", "settle-amount", fmtMoney(s.amount, currency)));
          settleBox.append(line);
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
    card.append(stickerNode(CATEGORY_ICON[exp.category] || "coin", "expense-icon"));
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
        catch (err) { showErrorToast(err, "刪除開支"); }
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
      const previousChecklist = state.checklistItems;
      btn.disabled = true;
      btn.textContent = "載入緊…";
      state.checklistItems = (state.trip.id === LEGACY_TRIP_ID
        ? osakaChecklistItems()
        : CHECKLIST_TEMPLATE.map((c, i) => ({
            id: "tpl-" + i, label: c.label, category: c.category, done: false,
          })));
      try { await store.saveChecklist(); renderTripBody(); toast("清單範本已載入", "success"); }
      catch (err) {
        state.checklistItems = previousChecklist;
        box.append(renderErrorPanel(err, "載入清單範本"));
        showErrorToast(err, "載入清單範本");
        btn.disabled = false;
        btn.textContent = "再試載入清單範本";
      }
    });
    box.append(btn);
    app.append(box);
    return;
  }

  const doneCount = state.checklistItems.filter((c) => c.done).length;
  const progress = el("article", "card tip-card checklist-progress-card");
  const allDone = doneCount === state.checklistItems.length;
  progress.append(mascotNode(allDone ? "rabbit" : "frog", "mascot-checklist"));
  progress.append(el("p", "eyebrow", "PROGRESS"));
  progress.append(el("h2", null, allDone
    ? `全部完成 ${doneCount} / ${state.checklistItems.length}，可以出發啦`
    : `完成 ${doneCount} / ${state.checklistItems.length}`));
  if (allDone) progress.append(el("span", "stamp-badge stamp-complete", "準備好"));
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
        catch (err) {
          showErrorToast(err, "儲存清單");
          entry.done = !box.checked;
          box.checked = entry.done;
        }
      });
      label.append(box, el("span", null, entry.label));
      li.append(label);
      if (entry.done) li.append(el("span", "stamp-badge stamp-mini", "完成"));
      const editBtn = el("button", "btn btn-small", "編輯");
      editBtn.type = "button";
      editBtn.addEventListener("click", () => openChecklistDialog(entry));
      const delBtn = el("button", "btn btn-small btn-danger", "刪除");
      delBtn.type = "button";
      delBtn.addEventListener("click", async () => {
        if (!confirm(`刪除清單項目「${entry.label}」？`)) return;
        const previousChecklist = state.checklistItems;
        state.checklistItems = state.checklistItems.filter((c) => c.id !== entry.id);
        try { await store.saveChecklist(); renderTripBody(); toast("已刪除", "success"); }
        catch (err) {
          state.checklistItems = previousChecklist;
          renderTripBody();
          showErrorToast(err, "刪除清單項目");
        }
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
        genBtn.disabled = true;
        genBtn.textContent = "產生緊…";
        try {
          await fb.setDoc(tripDocRef("meta", "access"), {
            inviteCode: code, updatedBy: whoAmI(), updatedAt: Date.now(),
          });
          state.inviteCode = code;
          renderTripBody();
          toast("邀請碼已更新：" + code, "success");
        } catch (err) {
          inviteCard.append(renderErrorPanel(err, "產生邀請碼"));
          showErrorToast(err, "產生邀請碼");
          genBtn.disabled = false;
          genBtn.textContent = state.inviteCode ? "更換邀請碼" : "產生邀請碼";
        }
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
    listCard.append(emptyState("panda", "未有成員紀錄。"));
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
        kick.disabled = true;
        kick.textContent = "移除緊…";
        try {
          await fb.deleteDoc(tripDocRef("members", member.uid));
          toast("已移除成員", "success");
        } catch (err) {
          showErrorToast(err, "移除成員");
          kick.disabled = false;
          kick.textContent = "移除";
        }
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
      } catch (err) { showErrorToast(err, "退出旅程"); }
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
      } catch (err) { showErrorToast(err, "封存／取消封存"); }
    });
    footerActions.append(archiveBtn);
  }
  if (footerActions.children.length > 0) listCard.append(footerActions);
  app.append(listCard);
  app.append(renderDiagnosticsCard());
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
let pendingCreate = null; // { tripId, inviteCode, completed:Set } 部分失敗重試用
const tripDialogState = {
  pastConfirmed: false,
  duplicateConfirmed: false,
  touched: new Set(),
  autoEndDate: true,
  coverImage: "",
};
const COVER_IMAGE_MAX_CHARS = 680000;
const DESTINATION_PRESETS = [
  { destination: "大阪", mascot: "cat", country: "日本", destinationEn: "OSAKA · JAPAN", currency: "JPY", theme: "sakura", symbol: "櫻" },
  { destination: "東京", mascot: "rabbit", country: "日本", destinationEn: "TOKYO · JAPAN", currency: "JPY", theme: "lavender", symbol: "東" },
  { destination: "京都", mascot: "panda", country: "日本", destinationEn: "KYOTO · JAPAN", currency: "JPY", theme: "matcha", symbol: "京" },
  { destination: "北海道", mascot: "penguin", country: "日本", destinationEn: "HOKKAIDO · JAPAN", currency: "JPY", theme: "sky", symbol: "雪" },
  { destination: "沖繩", mascot: "frog", country: "日本", destinationEn: "OKINAWA · JAPAN", currency: "JPY", theme: "sky", symbol: "海" },
  { destination: "台北", mascot: "bear", country: "台灣", destinationEn: "TAIPEI · TAIWAN", currency: "TWD", theme: "candy", symbol: "台" },
  { destination: "台中", mascot: "bear", country: "台灣", destinationEn: "TAICHUNG · TAIWAN", currency: "TWD", theme: "mustard", symbol: "中" },
  { destination: "高雄", mascot: "frog", country: "台灣", destinationEn: "KAOHSIUNG · TAIWAN", currency: "TWD", theme: "sky", symbol: "高" },
  { destination: "首爾", mascot: "rabbit", country: "韓國", destinationEn: "SEOUL · KOREA", currency: "KRW", theme: "candy", symbol: "首" },
  { destination: "釜山", mascot: "penguin", country: "韓國", destinationEn: "BUSAN · KOREA", currency: "KRW", theme: "sky", symbol: "釜" },
  { destination: "曼谷", mascot: "frog", country: "泰國", destinationEn: "BANGKOK · THAILAND", currency: "THB", theme: "mustard", symbol: "曼" },
  { destination: "清邁", mascot: "panda", country: "泰國", destinationEn: "CHIANG MAI · THAILAND", currency: "THB", theme: "matcha", symbol: "清" },
  { destination: "新加坡", mascot: "panda", country: "新加坡", destinationEn: "SINGAPORE", currency: "SGD", theme: "matcha", symbol: "星" },
  { destination: "香港", mascot: "cat", country: "香港", destinationEn: "HONG KONG", currency: "HKD", theme: "wine", symbol: "港" },
  { destination: "上海", mascot: "panda", country: "中國", destinationEn: "SHANGHAI · CHINA", currency: "CNY", theme: "indigo", symbol: "滬" },
  { destination: "北京", mascot: "panda", country: "中國", destinationEn: "BEIJING · CHINA", currency: "CNY", theme: "wine", symbol: "京" },
  { destination: "倫敦", mascot: "bear", country: "英國", destinationEn: "LONDON · UK", currency: "GBP", theme: "indigo", symbol: "倫" },
  { destination: "巴黎", mascot: "rabbit", country: "法國", destinationEn: "PARIS · FRANCE", currency: "EUR", theme: "sakura", symbol: "巴" },
  { destination: "悉尼", mascot: "penguin", country: "澳洲", destinationEn: "SYDNEY · AUSTRALIA", currency: "AUD", theme: "sky", symbol: "悉" },
  { destination: "紐約", mascot: "cat", country: "美國", destinationEn: "NEW YORK · USA", currency: "USD", theme: "indigo", symbol: "紐" },
];
function isoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
function addDaysIso(dateStr, days) {
  const d = parseDate(dateStr);
  d.setDate(d.getDate() + days);
  return isoDate(d);
}
function addYearIso(dateStr) {
  const d = parseDate(dateStr);
  const month = d.getMonth(), day = d.getDate();
  d.setFullYear(d.getFullYear() + 1);
  // 2月29日加一年變3月1日就拉返2月28日
  if (d.getMonth() !== month) d.setDate(0);
  return isoDate(d);
}
function todayIso() {
  const d = new Date(); d.setHours(0, 0, 0, 0);
  return isoDate(d);
}
function tripFormData(form) {
  return {
    title: form.title.value.trim(),
    destination: form.destination.value.trim(),
    country: form.country.value.trim(),
    destinationEn: form.destinationEn.value.trim(),
    startDate: form.startDate.value,
    endDate: form.endDate.value || form.startDate.value,
    defaultCurrency: form.defaultCurrency.value,
    coverTheme: form.coverTheme.value,
    symbol: form.symbol.value.trim().slice(0, 2),
    coverMascot: form.querySelector('input[name="coverMascot"]:checked')?.value || "cat",
    coverImage: tripDialogState.coverImage || "",
  };
}
function normalizeText(text) {
  return (text || "").trim().toLowerCase().replace(/\s+/g, "");
}
function findDuplicateTrip(data) {
  if (editingTripId) return null;
  return state.trips.find((trip) => {
    if (trip.archived) return false;
    const sameTitle = data.title && normalizeText(trip.title) === normalizeText(data.title);
    const sameDestination = data.destination &&
      normalizeText(trip.destination) === normalizeText(data.destination);
    const overlaps = data.startDate && trip.startDate &&
      data.startDate <= (trip.endDate || trip.startDate) &&
      trip.startDate <= (data.endDate || data.startDate);
    return sameTitle || (sameDestination && overlaps);
  }) || null;
}
function updateTripPreview() {
  const form = $("#trip-form");
  const preview = $("#trip-cover-preview");
  if (!form || !preview) return;
  const data = tripFormData(form);
  preview.className = "trip-cover-preview " + themeClass(data);
  const previewImg = preview.querySelector(".preview-cover-img");
  if (previewImg) {
    previewImg.hidden = !data.coverImage;
    if (data.coverImage && previewImg.src !== data.coverImage) {
      previewImg.src = data.coverImage;
    }
    if (!data.coverImage) previewImg.removeAttribute("src");
  }
  const previewMascot = preview.querySelector(".preview-mascot");
  if (previewMascot) {
    previewMascot.replaceChildren(mascotNode(data.coverMascot, "mascot-preview"));
  }
  preview.querySelector(".preview-symbol").textContent =
    data.symbol || (data.destination || data.title || "旅").slice(0, 1);
  preview.querySelector(".preview-eyebrow").textContent =
    (data.destinationEn || "TRAVEL JOURNAL").toUpperCase();
  preview.querySelector(".preview-title").textContent =
    data.title || (data.destination ? `${data.destination}之旅` : "新旅程");
  const meta = [
    data.startDate ? fmtDateRange(data) : "",
    [data.destination, data.country].filter(Boolean).join(" · "),
    data.startDate ? countdownText(data) : "",
  ].filter(Boolean).join("　·　");
  preview.querySelector(".preview-meta").textContent =
    meta || "揀目的地同日期，封面會即時更新";
}
function renderTripWarnings() {
  const form = $("#trip-form");
  const data = tripFormData(form);
  const dateBox = $("#trip-date-warning");
  const dupBox = $("#trip-duplicate-warning");
  // 過去日期警告（只限新增；編輯舊旅程唔阻）
  const isPast = !editingTripId && data.startDate && data.startDate < todayIso();
  if (isPast && !tripDialogState.pastConfirmed) {
    dateBox.replaceChildren();
    dateBox.append(el("strong", null, `出發日期係過去日子（${data.startDate}）`));
    dateBox.append(el("p", null,
      "係咪打錯年份？例如想去 2027 年但揀咗 2026 年。㩒下面一掣就幫你改做下一年同日。"));
    const actions = el("div", "warning-actions");
    const fix = el("button", "btn btn-small btn-primary", "改做下一年同日");
    fix.type = "button";
    fix.addEventListener("click", () => {
      form.startDate.value = addYearIso(form.startDate.value);
      if (form.endDate.value) form.endDate.value = addYearIso(form.endDate.value);
      tripDialogState.pastConfirmed = false;
      clearFormError(form);
      renderTripWarnings();
      updateTripPreview();
      toast("已改做下一年同日", "success");
    });
    const keep = el("button", "btn btn-small", "照用過去日期（補記舊旅程）");
    keep.type = "button";
    keep.addEventListener("click", () => {
      tripDialogState.pastConfirmed = true;
      renderTripWarnings();
    });
    actions.append(fix, keep);
    dateBox.append(actions);
    dateBox.hidden = false;
  } else {
    dateBox.hidden = true;
    dateBox.replaceChildren();
  }
  // 重複旅程警告
  const duplicate = findDuplicateTrip(data);
  if (duplicate && !tripDialogState.duplicateConfirmed) {
    dupBox.replaceChildren();
    dupBox.append(el("strong", null, "好似已經有一個差唔多嘅旅程"));
    dupBox.append(el("p", null,
      `「${duplicate.title}」· ${[duplicate.destination, duplicate.country].filter(Boolean).join(" · ")} · ${fmtDateRange(duplicate)}。係咪想開返嗰個，唔好重複建立？`));
    const actions = el("div", "warning-actions");
    const open = el("button", "btn btn-small btn-primary", "打開現有旅程");
    open.type = "button";
    open.addEventListener("click", async () => {
      $("#trip-dialog").close();
      await openTrip(duplicate.id);
    });
    const anyway = el("button", "btn btn-small", "照樣建立新旅程");
    anyway.type = "button";
    anyway.addEventListener("click", () => {
      tripDialogState.duplicateConfirmed = true;
      dupBox.hidden = true;
      form.requestSubmit();
    });
    actions.append(open, anyway);
    dupBox.append(actions);
    dupBox.hidden = false;
  } else {
    dupBox.hidden = true;
    dupBox.replaceChildren();
  }
  return { isPast, duplicate };
}
function applyDestinationPreset() {
  const form = $("#trip-form");
  const preset = DESTINATION_PRESETS.find(
    (p) => normalizeText(p.destination) === normalizeText(form.destination.value));
  if (!preset) return;
  const touched = tripDialogState.touched;
  if (!touched.has("country") && !form.country.value.trim()) {
    form.country.value = preset.country;
  }
  if (!touched.has("destinationEn") && !form.destinationEn.value.trim()) {
    form.destinationEn.value = preset.destinationEn;
  }
  if (!touched.has("defaultCurrency")) form.defaultCurrency.value = preset.currency;
  if (!touched.has("coverTheme")) form.coverTheme.value = preset.theme;
  if (!touched.has("symbol") && !form.symbol.value.trim()) {
    form.symbol.value = preset.symbol;
  }
  if (!touched.has("coverMascot") && preset.mascot) {
    const radio = form.querySelector(
      `input[name="coverMascot"][value="${preset.mascot}"]`);
    if (radio) radio.checked = true;
  }
  if (!touched.has("title") && !form.title.value.trim()) {
    form.title.value = `${preset.destination}之旅`;
  }
}
function buildMascotPicker(selectedId) {
  const picker = $("#mascot-picker");
  if (!picker) return;
  picker.replaceChildren();
  for (const mascot of MASCOTS) {
    const label = el("label", "mascot-option");
    const input = document.createElement("input");
    input.type = "radio";
    input.name = "coverMascot";
    input.value = mascot.id;
    input.checked = mascot.id === selectedId;
    input.addEventListener("change", () => {
      tripDialogState.touched.add("coverMascot");
      updateTripPreview();
    });
    label.append(input, mascotNode(mascot.id, "mascot-picker-item"),
      el("span", "mascot-option-label", mascot.label));
    picker.append(label);
  }
}
function updateCoverImageStatus(message = "") {
  const status = $("#cover-image-status");
  const remove = $("#cover-image-remove");
  if (status) {
    status.textContent = message ||
      (tripDialogState.coverImage
        ? `已揀封面圖（約 ${Math.round(tripDialogState.coverImage.length / 1024)} KB）`
        : "未上載封面圖，會用吉祥物封面");
  }
  if (remove) remove.hidden = !tripDialogState.coverImage;
}
async function processCoverImageFile(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    throw new Error("cover-image-type");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("cover-image-too-large-original");
  }
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("cover-image-decode"));
      image.src = objectUrl;
    });
    const attempts = [
      [900, 0.82], [900, 0.72], [900, 0.62], [800, 0.55],
      [700, 0.5], [600, 0.45], [500, 0.4],
    ];
    for (const [maxSide, quality] of attempts) {
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff7ec";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      if (dataUrl.length <= 650000) return dataUrl;
    }
    throw new Error("cover-image-too-large");
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
function openTripDialog(existing = null) {
  editingTripId = existing?.id || null;
  tripDialogState.pastConfirmed = false;
  tripDialogState.duplicateConfirmed = false;
  tripDialogState.touched = new Set(existing
    ? ["title", "country", "destinationEn", "defaultCurrency", "coverTheme", "symbol", "coverMascot"]
    : []);
  tripDialogState.coverImage = existing?.coverImage || "";
  tripDialogState.autoEndDate = !existing;
  const form = $("#trip-form");
  clearFormError(form);
  $("#trip-dialog-title").textContent = existing ? "編輯旅程" : "新增旅程";
  form.title.value = existing?.title || "";
  form.destination.value = existing?.destination || "";
  form.country.value = existing?.country || "";
  form.destinationEn.value = existing?.destinationEn || "";
  const defaultStart = addDaysIso(todayIso(), 30);
  form.startDate.value = existing?.startDate || defaultStart;
  form.endDate.value = existing?.endDate || addDaysIso(defaultStart, 4);
  fillSelect(form.defaultCurrency, CURRENCIES, existing?.defaultCurrency || "JPY");
  fillSelect(form.coverTheme, COVER_THEMES, existing?.coverTheme || "candy");
  form.symbol.value = existing?.symbol || "";
  buildMascotPicker(existing ? defaultMascotFor(existing) : "cat");
  const coverInput = $("#cover-image-input");
  if (coverInput) coverInput.value = "";
  updateCoverImageStatus();
  const destList = $("#destination-presets");
  destList.replaceChildren();
  for (const preset of DESTINATION_PRESETS) {
    const option = document.createElement("option");
    option.value = preset.destination;
    option.label = preset.country;
    destList.append(option);
  }
  const countryList = $("#country-presets");
  countryList.replaceChildren();
  for (const country of [...new Set(DESTINATION_PRESETS.map((p) => p.country))]) {
    const option = document.createElement("option");
    option.value = country;
    countryList.append(option);
  }
  renderTripWarnings();
  updateTripPreview();
  $("#trip-dialog").showModal();
  form.destination.focus();
}

let editingItemId = null;
function openItemDialog(existing = null) {
  editingItemId = existing?.id || null;
  const form = $("#item-form");
  clearFormError(form);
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
  clearFormError(form);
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
  clearFormError(form);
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
  clearFormError(form);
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
  clearFormError(form);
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

  // 旅程表單即時互動：預設填充、封面預覽、日期／重複警告
  const tripForm = $("#trip-form");
  $("#cover-image-input")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    updateCoverImageStatus("處理緊封面圖…");
    try {
      tripDialogState.coverImage = await processCoverImageFile(file);
      clearFormError(tripForm);
      updateCoverImageStatus();
      updateTripPreview();
      toast("封面圖已準備好", "success");
    } catch (err) {
      const messages = {
        "cover-image-type": "呢個檔案唔係圖片，請揀 JPG／PNG 等圖片檔。",
        "cover-image-too-large-original": "原圖太大（超過 20 MB），請揀細啲嘅圖。",
        "cover-image-decode": "讀唔到呢張圖，請試另一張。",
        "cover-image-too-large": "壓縮後仍然太大，請揀一張簡單啲／細啲嘅圖再試。",
      };
      setFormError(tripForm,
        messages[err.message] || "封面圖處理失敗，請試另一張圖。", "上載封面圖");
      updateCoverImageStatus();
      event.target.value = "";
    }
  });
  $("#cover-image-remove")?.addEventListener("click", () => {
    tripDialogState.coverImage = "";
    const input = $("#cover-image-input");
    if (input) input.value = "";
    updateCoverImageStatus();
    updateTripPreview();
    toast("已移除封面圖，會用吉祥物封面");
  });
  for (const name of ["title", "country", "destinationEn", "defaultCurrency", "coverTheme", "symbol"]) {
    tripForm[name].addEventListener("input", () => tripDialogState.touched.add(name));
    tripForm[name].addEventListener("change", () => tripDialogState.touched.add(name));
  }
  tripForm.destination.addEventListener("input", () => {
    applyDestinationPreset();
    tripDialogState.duplicateConfirmed = false;
    renderTripWarnings();
    updateTripPreview();
  });
  tripForm.title.addEventListener("input", () => {
    tripDialogState.duplicateConfirmed = false;
    renderTripWarnings();
    updateTripPreview();
  });
  for (const name of ["country", "destinationEn", "defaultCurrency", "coverTheme", "symbol"]) {
    tripForm[name].addEventListener("input", updateTripPreview);
    tripForm[name].addEventListener("change", updateTripPreview);
  }
  tripForm.startDate.addEventListener("change", () => {
    const start = tripForm.startDate.value;
    if (start && (tripDialogState.autoEndDate || !tripForm.endDate.value ||
        tripForm.endDate.value < start)) {
      tripForm.endDate.value = addDaysIso(start, 4);
      tripDialogState.autoEndDate = true;
    }
    tripDialogState.pastConfirmed = false;
    tripDialogState.duplicateConfirmed = false;
    renderTripWarnings();
    updateTripPreview();
  });
  tripForm.endDate.addEventListener("change", () => {
    tripDialogState.autoEndDate = false;
    tripDialogState.duplicateConfirmed = false;
    renderTripWarnings();
    updateTripPreview();
  });

  tripForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = tripFormData(f);
    if (!data.title || !data.destination || !data.startDate) {
      setFormError(f, "請填旅程名稱、目的地同出發日期。", "儲存旅程");
      return;
    }
    if (data.coverImage && data.coverImage.length > COVER_IMAGE_MAX_CHARS) {
      setFormError(f,
        "封面圖太大，儲存唔到。請移除封面圖，或者重新上載一張細啲嘅圖（系統會自動壓縮）。",
        "儲存旅程");
      return;
    }
    if (data.endDate < data.startDate) {
      setFormError(f, "回程日期唔可以早過出發日期，請改返啱。", "儲存旅程");
      f.endDate.focus();
      return;
    }
    const { isPast, duplicate } = renderTripWarnings();
    if (isPast && !tripDialogState.pastConfirmed) {
      setFormError(f,
        "出發日期係過去日子。請㩒上面「改做下一年同日」，或者確認係補記舊旅程先再儲存。",
        "儲存旅程");
      $("#trip-date-warning").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    if (duplicate && !tripDialogState.duplicateConfirmed) {
      setFormError(f,
        `已經有「${duplicate.title}」呢個旅程。請㩒上面打開現有旅程，或者確認照樣建立新旅程。`,
        "儲存旅程");
      $("#trip-duplicate-warning").scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const result = await runFormSave(f,
      editingTripId ? "更新旅程" : "建立旅程",
      async () => {
        if (editingTripId) {
          await updateTripMeta(data);
          return editingTripId;
        }
        return createTrip(data);
      },
      editingTripId ? "旅程資料已更新" : "旅程已建立，開始編行程啦");
    if (result === undefined) return; // 失敗：對話框保留，內容唔會唔見
    $("#trip-dialog").close();
    if (editingTripId) {
      renderHero(); renderTripBody();
    } else {
      await openTrip(result);
    }
  });

  $("#item-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = {
      date: f.date.value, time: f.time.value, title: f.title.value.trim(),
      location: f.location.value.trim(), transport: f.transport.value.trim(),
      category: f.category.value, status: f.status.value, note: f.note.value.trim(),
    };
    if (!data.title) { setFormError(f, "請填行程標題。", "儲存行程"); return; }
    const result = await runFormSave(f, "儲存行程", async () => {
      if (editingItemId) await store.updateDoc("items", editingItemId, data);
      else await store.addDoc("items", { ...data, done: false });
      return true;
    }, "行程已儲存");
    if (result !== undefined) $("#item-dialog").close();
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
    if (!data.title) { setFormError(f, "請填預訂名稱。", "儲存預訂"); return; }
    if (data.startAt && data.endAt && data.endAt < data.startAt) {
      setFormError(f, "結束時間唔可以早過開始時間。", "儲存預訂");
      return;
    }
    const result = await runFormSave(f, "儲存預訂", async () => {
      if (editingBookingId) await store.updateDoc("bookings", editingBookingId, data);
      else await store.addDoc("bookings", data);
      return true;
    }, "預訂已儲存");
    if (result !== undefined) $("#booking-dialog").close();
  });

  $("#place-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const data = {
      name: f.name.value.trim(), area: f.area.value.trim(),
      category: f.category.value, priority: f.priority.value,
      note: f.note.value.trim(),
    };
    if (!data.name) { setFormError(f, "請填景點名稱。", "儲存景點"); return; }
    const result = await runFormSave(f, "儲存景點", async () => {
      if (editingPlaceId) await store.updateDoc("places", editingPlaceId, data);
      else await store.addDoc("places", { ...data, visited: false });
      return true;
    }, "景點已儲存");
    if (result !== undefined) $("#place-dialog").close();
  });

  $("#checklist-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const label = f.label.value.trim();
    if (!label) { setFormError(f, "請填清單項目。", "儲存清單"); return; }
    const previous = state.checklistItems;
    state.checklistItems = editingChecklistId
      ? previous.map((c) => c.id === editingChecklistId
          ? { ...c, label, category: f.category.value } : c)
      : [...previous, { id: newId("chk"), label, category: f.category.value, done: false }];
    const result = await runFormSave(f, "儲存清單", async () => {
      try {
        await store.saveChecklist();
      } catch (err) {
        state.checklistItems = previous; // 失敗還原，唔好扮儲存咗
        throw err;
      }
      return true;
    }, "清單已儲存");
    if (result !== undefined) {
      $("#checklist-dialog").close();
      renderTripBody();
    }
  });

  $("#expense-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const f = event.target;
    const participants = [...f.querySelectorAll('input[name="participants"]:checked')]
      .map((input) => input.value);
    if (participants.length === 0) {
      setFormError(f, "至少揀一個人分帳。", "儲存開支");
      return;
    }
    const data = {
      date: f.date.value, title: f.title.value.trim(),
      amount: Number(f.amount.value), currency: f.currency.value,
      category: f.category.value, payerName: f.payer.value,
      participants, note: f.note.value.trim(),
    };
    if (!data.title || !(data.amount >= 0)) {
      setFormError(f, "請填開支項目同正確金額。", "儲存開支");
      return;
    }
    const result = await runFormSave(f, "儲存開支", async () => {
      if (editingExpenseId) await store.updateDoc("expenses", editingExpenseId, data);
      else await store.addDoc("expenses", data);
      return true;
    }, "開支已儲存");
    if (result !== undefined) $("#expense-dialog").close();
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
  // 部分失敗重試：記住已建立嘅 tripId 同邀請碼，
  // 再㩒儲存只補做未完成步驟，唔會開多個重複旅程。
  if (!pendingCreate) {
    pendingCreate = {
      tripId: fb.doc(fb.collection(db, "trips")).id,
      inviteCode: generateInviteCode(),
      completed: new Set(),
      createdAt: Date.now(),
    };
  }
  const { tripId, inviteCode } = pendingCreate;
  const meta = {
    ...data, archived: false,
    ownerUid: state.user.uid, ownerEmail: state.user.email,
    createdAt: pendingCreate.createdAt,
  };
  const steps = [
    ["建立旅程資料", async () => {
      await fb.setDoc(fb.doc(db, "trips", tripId), meta, { merge: true });
    }],
    ["加入自己做成員", async () => {
      await fb.setDoc(fb.doc(db, "trips", tripId, "members", state.user.uid), {
        uid: state.user.uid, email: state.user.email,
        displayName: state.user.displayName || state.user.email.split("@")[0],
        inviteCode: "", joinedAt: Date.now(),
      }, { merge: true });
    }],
    ["設定邀請碼", async () => {
      await fb.setDoc(fb.doc(db, "trips", tripId, "meta", "access"), {
        inviteCode, updatedBy: whoAmI(), updatedAt: Date.now(),
      }, { merge: true });
    }],
    ["建立出發清單", async () => {
      const ref = fb.doc(db, "trips", tripId, "meta", "checklist");
      const existing = await fb.getDoc(ref).catch(() => null);
      if (!existing?.exists()) {
        await fb.setDoc(ref, {
          items: CHECKLIST_TEMPLATE.map((c, i) => ({
            id: "tpl-" + i, label: c.label, category: c.category, done: false,
          })),
          updatedBy: whoAmI(), updatedAt: Date.now(),
        });
      }
    }],
  ];
  for (const [label, run] of steps) {
    if (pendingCreate.completed.has(label) && label !== "建立旅程資料") continue;
    try {
      await run();
      pendingCreate.completed.add(label);
    } catch (err) {
      err.step = label;
      throw err;
    }
  }
  pendingCreate = null;
  // 即刻加入本地清單，就算之後載入清單失敗都開得到
  if (!state.trips.some((t) => t.id === tripId)) {
    state.trips = [...state.trips, { id: tripId, ...meta }];
  }
  await loadMyTrips().catch(() => {});
  if (!state.trips.some((t) => t.id === tripId)) {
    state.trips = [...state.trips, { id: tripId, ...meta }];
  }
  return tripId;
}

async function updateTripMeta(data) {
  const previous = state.trip ? { ...state.trip } : null;
  Object.assign(state.trip, data);
  if (state.mode === "demo") {
    syncDemoTripMeta();
    return;
  }
  try {
    const { id, ...meta } = state.trip;
    await fb.setDoc(fb.doc(db, "trips", id), meta, { merge: true });
  } catch (err) {
    if (previous) state.trip = previous;
    err.step = "更新旅程資料";
    throw err;
  }
  state.trips = state.trips.map((t) => (t.id === state.trip.id ? { ...state.trip } : t));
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
  let openError = null;
  if (!meta) {
    try {
      const snap = await fb.getDoc(fb.doc(db, "trips", tripId));
      if (snap.exists()) meta = { id: tripId, ...snap.data() };
    } catch (err) { openError = err; }
  }
  if (!meta) {
    setUrlTrip(tripId);
    if (tripId === LEGACY_TRIP_ID && state.isGlobalAdmin) {
      // 管理員開大阪但讀唔到：幾乎肯定係規則未發布，唔好叫佢入邀請碼
      showGate((card) => {
        card.append(el("p", "eyebrow", "NEEDS ATTENTION"));
        card.append(el("h2", null, "大阪旅程暫時開唔到"));
        card.append(el("p", null,
          "你係管理員，唔需要邀請碼。開唔到通常係最新版 firestore.rules 未發布，舊大阪資料仲喺度，唔好重複建立。"));
        if (openError || state.legacyTripError) {
          card.append(renderErrorPanel(openError || state.legacyTripError, "打開大阪旅程"));
        } else {
          card.append(rulesFixSteps());
        }
        const actions = el("div", "gate-actions");
        const retry = el("button", "btn btn-primary", "發布後再試");
        retry.type = "button";
        retry.addEventListener("click", async () => {
          retry.disabled = true;
          await loadMyTrips();
          await openTrip(LEGACY_TRIP_ID);
        });
        const home = el("button", "btn", "返我的旅程");
        home.type = "button";
        home.addEventListener("click", () => goHome());
        actions.append(retry, home);
        card.append(actions);
      });
      return;
    }
    joinGate(tripId, openError && !errorCode(openError).includes("permission")
      ? describeError(openError, "打開旅程").message : "");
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
  } catch (err) {
    // 唔阻礙入旅程，但要俾用戶知點解成員名單可能唔齊
    state.syncError = { err, label: "成員紀錄" };
  }
}

function subscribeTrip() {
  const onError = (label) => (err) => {
    state.syncError = { err, label };
    showErrorToast(err, label + "同步");
    renderTripBody();
  };

  unsubscribers.push(fb.onSnapshot(
    fb.doc(db, "trips", state.trip.id),
    (snap) => {
      if (snap.exists()) {
        state.trip = { id: state.trip.id, ...snap.data() };
        state.trips = state.trips.map((t) =>
          t.id === state.trip.id ? { ...state.trip } : t);
        renderHero();
      }
    }, onError("旅程資料")));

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
  }, onError("成員名單")));

  if (canManageTrip()) {
    unsubscribers.push(fb.onSnapshot(tripDocRef("meta", "access"), (snap) => {
      state.inviteCode = snap.exists() ? (snap.data().inviteCode || null) : null;
      if (state.tab === "members") renderTripBody();
    }, onError("邀請碼")));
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
  }, onError("出發清單")));
}

// ---------- 載入我的旅程（連舊大阪遷移） ----------
async function ensureLegacyOsakaTrip() {
  // 舊版只有 trips/osaka2027 底下嘅子集合，冇 metadata doc。
  // 全域管理員登入時自動建立 metadata，舊成員／行程／記帳原封不動。
  if (!state.isGlobalAdmin) return;
  state.legacyTripError = null;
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
  } catch (err) {
    state.legacyTripError = err;
  }
}

async function rememberMyTrip(tripId) {
  // 記低自己入過邊啲旅程，首頁「我的旅程」靠呢份清單，
  // 唔使依賴 collectionGroup 查詢嘅索引設定。
  if (state.mode !== "firebase" || !state.user) return;
  try {
    await fb.setDoc(fb.doc(db, "userTrips", state.user.uid), {
      tripIds: fb.arrayUnion(tripId), updatedAt: Date.now(),
    }, { merge: true });
  } catch (err) {
    state.syncError = { err, label: "記低旅程清單" };
  }
}

async function loadMyTrips() {
  const tripIds = new Set();
  const loadErrors = [];
  try {
    const ownSnap = await fb.getDoc(fb.doc(db, "userTrips", state.user.uid));
    if (ownSnap.exists()) {
      for (const id of ownSnap.data().tripIds || []) tripIds.add(id);
    }
  } catch (err) { loadErrors.push(err); }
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
    } catch (err) { loadErrors.push(err); }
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
    } catch (err) { loadErrors.push(err); }
  }
  state.homeLoadError = loadErrors.find(
    (err) => errorCode(err).includes("permission")) || loadErrors[0] || null;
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
