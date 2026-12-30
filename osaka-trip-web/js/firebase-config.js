// ============================================================
// Firebase 設定 — 已填入 Ho 嘅 Firebase project（trip-dev-724bf）。
//
// 注意：
// - Firebase web config（apiKey 等）唔係秘密，公開咗都唔怕；
//   真正保護資料嘅係 Firestore Rules（見 firestore.rules）。
// - 千祈唔好將 service account 私鑰（private key）放喺呢度
//   或者 commit 上 GitHub。
// - ADMIN_EMAILS 係管理員名單，要同 firestore.rules 入面嘅管理員一致。
// - 其他朋友唔使入名單：管理員喺網站入面產生邀請碼，
//   朋友用 Google 登入後入邀請碼一次就加入到，唔使改 code。
// ============================================================

export const firebaseConfig = {
  apiKey: "AIzaSyD8GrTP1VgVvuxdsryRrcN_BAVS9dK2Nc4",
  authDomain: "trip-dev-724bf.firebaseapp.com",
  projectId: "trip-dev-724bf",
  storageBucket: "trip-dev-724bf.firebasestorage.app",
  messagingSenderId: "673846354216",
  appId: "1:673846354216:web:5fcccbf50f42608173b01d",
  measurementId: "G-GDRKVEZK6P",
};

// 管理員（全細階）：唔使邀請碼就可以入，仲可以產生／更換邀請碼同移除成員。
// 女朋友同其他朋友都係用邀請碼加入，唔使加落呢度。
export const ADMIN_EMAILS = [
  "royleung0406@gmail.com",
];
