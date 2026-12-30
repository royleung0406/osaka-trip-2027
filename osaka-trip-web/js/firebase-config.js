// ============================================================
// Firebase 設定 — 跟 README.md 嘅步驟，將下面嘅佔位值換成
// 你自己 Firebase project 嘅 web config。
//
// 注意：
// - Firebase web config（apiKey 等）唔係秘密，公開咗都唔怕；
//   真正保護資料嘅係 Firestore Rules（見 firestore.rules）。
// - 千祈唔好將 service account 私鑰（private key）放喺呢度
//   或者 commit 上 GitHub。
// - ALLOWED_EMAILS 要填你同女朋友登入用嘅 Google email，
//   同 firestore.rules 入面嘅白名單要一致。
// ============================================================

export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID",
};

// 只准呢兩個 email 登入同編輯。換成你哋真嘅 Google email（全細階）。
export const ALLOWED_EMAILS = [
  "your-email@example.com",
  "girlfriend-email@example.com",
];
