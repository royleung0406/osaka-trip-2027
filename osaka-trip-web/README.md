# 大阪櫻花之旅 2027 — 共享行程＋記帳網站

同朋友一齊用嘅旅行網站：2027 年 3 月 20–27 日大阪之旅，基地酒店 Garner Hotel Osaka Honmachi Midosuji。
管理員（Ho）唔使邀請碼就可以入；女朋友同朋友開連結、用 Google 登入、入一次邀請碼，就可以一齊改行程同記帳，改動即時同步，唔使裝 app。加幾多人入嚟都唔使再改 code 或者權限規則。

- 前端：GitHub Pages（免費，純 HTML/CSS/JS，唔使 build）
- 後端：Firebase Authentication（Google 登入）＋ Cloud Firestore（即時資料庫，免費額度一班朋友用都綽綽有餘）
- 未設定 Firebase 之前，網站會行「示範模式」：功能照用，但資料只存喺自己部機，唔會同步。

---

## 設定步驟（一次過，大約 15 分鐘）

### 1. 開 GitHub repo 並推上 code

1. 去 [github.com](https://github.com) 登入，㩒 **New repository**，改個名（例如 `osaka-trip-2027`）。
   - Repo 可以係 Public 或 Private；但留意：GitHub 免費帳戶用 Pages 出網站，repo 要係 Public（Private repo 要付費計劃先用到 Pages）。
   - 網站 code 公開冇問題：行程同記帳資料唔喺 code 入面，係存喺 Firebase，要登入先睇到。
2. 將呢個資料夾嘅所有檔案推上 repo（`index.html` 要喺 repo 根目錄）：
   ```bash
   git init
   git add .
   git commit -m "Osaka trip site"
   git branch -M main
   git remote add origin https://github.com/<你的帳戶名>/osaka-trip-2027.git
   git push -u origin main
   ```

### 2. 開 GitHub Pages

1. 入 repo → **Settings** → 左邊 **Pages**。
2. **Source** 揀 **Deploy from a branch**，Branch 揀 `main`、資料夾揀 `/ (root)`，㩒 **Save**。
3. 等一兩分鐘，網站會出喺 `https://<你的帳戶名>.github.io/osaka-trip-2027/`。
   記低呢個網域（`<你的帳戶名>.github.io`），第 5 步要用。

### 3. 開 Firebase project

1. 去 [console.firebase.google.com](https://console.firebase.google.com)，用你嘅 Google 帳戶登入，㩒 **Add project**，改個名（例如 `osaka-trip-2027`）。Google Analytics 可以唔開。
2. 入到 project 後，㩒左邊 **Build → Authentication → Get started**，喺 **Sign-in method** 啟用 **Google**，揀一個 support email，Save。
3. 㩒左邊 **Build → Firestore Database → Create database**，揀 **Production mode**，地區揀近啲嘅（例如 `asia-east2` 香港或 `asia-northeast1` 東京），Create。

### 4. 攞 web config，填入網站

1. 喺 Firebase project 首頁㩒 **</>**（Web）圖示，註冊一個 web app（改個名就得，唔使開 Hosting）。
2. Firebase 會俾你一段 `firebaseConfig`。將入面嘅值填入 `js/firebase-config.js`，換走所有 `YOUR_...` 佔位值。
3. 同一個檔案入面，將 `ADMIN_EMAILS` 換成管理員（Ho）登入用嘅 Google email（全細階）。其他人唔使入名單，之後用邀請碼加入。
4. 將 `firestore.rules` 入面嘅管理員 email 換成同一個。
5. Commit 並 push 上 GitHub，Pages 會自動更新。

> **Firebase web config 唔係秘密**：`apiKey` 等值公開喺網站 code 入面係正常做法，任何人睇到都入唔到你嘅資料。真正保護資料嘅係第 6 步嘅 Firestore Rules。
> **但千祈唔好**將 service account 私鑰（private key，喺 Project settings → Service accounts 下載嗰份 JSON）放上 GitHub，嗰份先係真正嘅鎖匙。呢個網站完全唔需要佢。

### 5. 加 Authorised domain

Google 登入只准喺已授權嘅網域進行：

1. Firebase Console → **Authentication** → **Settings** → **Authorized domains** → **Add domain**。
2. 填你嘅 GitHub Pages 網域：`<你的帳戶名>.github.io`（唔使加 `https://`，唔使加 repo 名）。

### 6. 發布 Firestore Rules

1. Firebase Console → **Firestore Database** → **Rules** 分頁。
2. 將 `firestore.rules` 成份內容貼上（記得 email 已換成你哋兩個），㩒 **Publish**。
3. 效果：管理員可以直接入；其他人要入啱邀請碼加入做成員，先可以讀寫行程、記帳同清單。邀請碼只有管理員睇到同改到；其他路徑一律拒絕。

### 7. 第一次使用（邀請碼）

1. 管理員（Ho）開 GitHub Pages 連結，用 Google 登入，唔使邀請碼。
2. 去「總覽」最上面嘅管理員卡，㩒 **產生邀請碼**。未產生邀請碼之前，任何人都加入唔到，呢步係成個流程嘅起點。
3. 去「行程」分頁，㩒 **載入建議行程**，將底稿行程寫入資料庫（只會喺行程係空嘅時候出現）。
4. 將網站連結＋邀請碼俾女朋友同朋友。佢哋用自己 Google 帳戶登入，入顯示名同邀請碼一次，就加入到，之後每次開連結直接入。
5. 想再加人：照俾連結＋邀請碼就得，唔使改任何設定。唔想再俾新加入：管理員喺總覽㩒 **更換邀請碼**，舊碼即刻失效（已加入嘅成員唔受影響）。想踢走某人：喺總覽成員名單㩒佢隔籬嘅 **移除**，佢即刻冇得再入。
6. 手機可以將網站「加入主畫面」，用起嚟似 app 一樣。注意要用 Safari／Chrome 開，WhatsApp／IG 內置瀏覽器會被 Google 擋登入。

---

## 功能

- **總覽**：同行成員名單、管理員邀請碼面板（只有管理員見到）、出發倒數、櫻花預報、出發前清單（全體同步）、每日主題、備選方案（奈良＋宇治、雨天方案、櫻花遲開方案）。
- **行程**：3/20–3/27 逐日時間線，可新增／編輯／刪除／標記完成；每項有時間、地點、交通、分類、狀態（建議／已決定／已訂／待確認）、備註，仲會顯示最後由邊個改。
- **記帳**：新增／編輯／刪除開支（日期、項目、分類、金額、貨幣 JPY/HKD/TWD、邊個俾、邊啲人平均分）；自動計每種貨幣嘅總開支、分類小計，同邊個要俾返邊個幾多嘅結算建議。預算估算同實際開支分開顯示，唔會混淆。
- **示範模式**：未填 Firebase 設定時自動啟用，資料存喺瀏覽器 localStorage，可以即刻預覽同試功能；正式設定完成後自動切換做同步模式。

## 檔案結構

```
index.html            網站主頁（GitHub Pages 入口）
css/styles.css        日本可愛風樣式（支援深色模式）
js/app.js             主程式（示範／同步雙模式）
js/firebase-config.js Firebase 設定＋管理員 email（要你填）
js/seed-data.js       建議行程、預算估算、清單、備選方案
firestore.rules       Firestore 安全規則（要貼去 Firebase 發布）
.nojekyll             叫 GitHub Pages 唔好用 Jekyll 處理
```

## 常見問題

- **登入彈窗話 domain 未授權**：未做第 5 步，或者網域填錯（要填 `<帳戶名>.github.io`，唔包 repo 名）。
- **朋友入邀請碼話加入唔到**：邀請碼打錯（留意大細階唔使理，但唔好加空格），或者管理員未產生邀請碼／已經更換咗新碼。叫管理員喺總覽睇返現行邀請碼俾佢。
- **改完 code 網站未更新**：GitHub Pages 部署要一兩分鐘；亦可以強制重新整理（Ctrl/Cmd + Shift + R）。
- **想加人**：俾網站連結＋邀請碼佢就得，唔使改 code。**想唔俾新加入**：管理員更換邀請碼。**想踢人**：管理員喺總覽成員名單㩒「移除」。**朋友想退出**：佢自己喺總覽㩒「退出呢個群組」。
- **免費額度夠唔夠**：Firestore 免費版每日 50,000 次讀取、20,000 次寫入，一班朋友旅行用都遠遠未到上限，唔使俾信用卡。
