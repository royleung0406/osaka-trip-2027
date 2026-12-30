# 旅行手帳 — 卡通貼紙簿版多旅程共享 planner

唔止一次旅行：每個旅程一本手帳，未來去邊度都可以開新旅程記低。
朋友開連結、用 Google 登入、入邀請碼，就可以一齊改行程、景點手帳同記帳，
改動即時同步，唔使裝 app。

- 前端：GitHub Pages（免費，純 HTML/CSS/JS，唔使 build）
- 後端：Firebase Authentication（Google 登入）＋ Cloud Firestore（即時資料庫，免費額度自己友用綽綽有餘）
- 未設定 Firebase 之前，網站會行「示範模式」：功能照用，但資料只存喺自己部機，唔會同步。

版面係卡通貼紙簿風：原創圓滾滾吉祥物、紙膠帶、印章、雲同星星貼紙，
每個旅程仲可以揀吉祥物同上載自己嘅封面圖。

每個旅程有齊：

- **總覽**：出發倒數、航班／酒店／門票預訂卡、每日一覽
- **行程**：逐日時間線（上午／下午／晚上），每項有時間、地點、交通、狀態，㩒「地圖」有 bottom sheet 地圖
- **景點手帳**：想去嘅地方 wishlist，明信片卡，剔「去咗」
- **記帳**：多人付款／分帳、自動結算邊個俾返邊個幾多（只有實際開支，冇預算預覽）
- **清單**：出發前／證件／行李分類清單，雙方同步剔
- **成員**：邀請連結＋邀請碼、成員名單、封存旅程

---

## 由舊版（淨係大阪）升級

舊大阪旅程資料**原封不動，唔使搬**：

1. 將更新咗嘅檔案取代 repo 入面嘅舊檔（`index.html`、`css/styles.css`、
   `js/app.js`、`js/seed-data.js`、`firestore.rules`、`README.md`；
   `js/firebase-config.js` 設定值唔使改）。
2. **必須**去 Firebase Console → Firestore Database → Rules，
   將新 `firestore.rules` 成份貼上再 Publish。唔發布新規則，
   新旅程建立同邀請碼加入會失敗。
3. 管理員第一次登入新版，網站會自動幫舊大阪旅程補返 metadata
   （名稱、日期、目的地），舊成員／行程／記帳／清單照舊運作。
   舊清單格式會自動轉換，唔使人手處理。
4. 之後喺首頁「我的旅程」就會見到大阪旅程；㩒「新增旅程」
   就可以開其他地方嘅手帳。

## 第一次設定（全新安裝，大約 15 分鐘）

### 1. 開 GitHub repo 並推上 code

1. 去 [github.com](https://github.com) 登入，㩒 **New repository**，改個名。
   - GitHub 免費帳戶用 Pages 出網站，repo 要係 Public。
   - 網站 code 公開冇問題：行程同記帳資料唔喺 code 入面，係存喺 Firebase，要登入先睇到。
2. 將呢個資料夾嘅所有檔案推上 repo。

### 2. 開 GitHub Pages

1. 入 repo → **Settings** → 左邊 **Pages**。
2. **Source** 揀 **Deploy from a branch**，Branch 揀 `main`、資料夾揀 `/ (root)`，㩒 **Save**。
3. 等一兩分鐘，網站會出喺 `https://<你的帳戶名>.github.io/<repo 名>/`
   （如果 code 喺子資料夾，網址後面再加子資料夾名）。
   記低網域（`<你的帳戶名>.github.io`），第 5 步要用。

### 3. 開 Firebase project

1. 去 [console.firebase.google.com](https://console.firebase.google.com)，用 Google 帳戶登入，㩒 **Add project**。Google Analytics 可以唔開。
2. 左邊 **Security → Authentication → Get started**，喺 **Sign-in method** 啟用 **Google**，揀 support email，Save。
3. 左邊 **Databases & Storage → Firestore Database → Create database**，揀 **Production mode**，地區揀近啲嘅（例如 `asia-east2` 香港），Create。

### 4. 填 web config 同管理員 email

1. Firebase **Settings → Project settings → General → Your apps**，㩒 **</>**（Web）註冊 web app（唔使開 Hosting）。
2. 將 `firebaseConfig` 嘅值填入 `js/firebase-config.js`，換走所有 `YOUR_...` 佔位值。
3. 同一個檔案將 `ADMIN_EMAILS` 換成全域管理員嘅 Google email（全細階）；
   `firestore.rules` 入面嘅管理員名單要一致。
4. Commit 並 push 上 GitHub，Pages 會自動更新。

> **Firebase web config 唔係秘密**：`apiKey` 等值公開喺網站 code 入面係正常做法。
> 真正保護資料嘅係 Firestore Rules。
> **但千祈唔好**將 service account 私鑰（Project settings → Service accounts 下載嗰份 JSON）
> 放上 GitHub，嗰份先係真正嘅鎖匙。呢個網站完全唔需要佢。

### 5. 加 Authorised domain

Firebase Console → **Authentication → Settings → Authorized domains → Add domain**，
填你嘅 GitHub Pages 網域：`<你的帳戶名>.github.io`（唔使加 `https://`，唔使加 repo 名）。

### 6. 發布 Firestore Rules

Firebase Console → **Firestore Database → Rules**，將 `firestore.rules`
成份貼上，㩒 **Publish**。效果：每個旅程只有成員／擁有人／全域管理員
先讀寫到；邀請碼只有擁有人／管理員睇到；其他一切拒絕。

---

## 日常點用

- **開新旅程**：首頁「新增旅程」，填名稱、目的地、日期、預設貨幣、封面主題色，仲可以揀原創吉祥物（小貓／兔兔／熊貓／青蛙／小熊／企鵝）。
- **自訂封面圖**：新增／編輯旅程時可以上載自己嘅相或圖做封面，網站會自動縮細壓縮先儲存；唔上載就用吉祥物貼紙封面。想用邊張圖由你自己決定，記得用自己有權使用嘅圖片。
  建立嘅人自動成為擁有人，網站會即刻產生邀請碼。
- **邀請朋友**：入旅程「成員」頁，複製邀請連結＋邀請碼俾朋友。
  佢哋用 Safari／Chrome 開連結、Google 登入、入碼一次就加入到，之後唔使再入。
  （WhatsApp／IG 內置瀏覽器會被 Google 擋登入，要用正常瀏覽器開。）
- **加入朋友嘅旅程**：開佢俾嘅連結，或者喺首頁「用邀請碼加入」貼連結＋入碼。
- **加人唔使改設定**：每個旅程獨立邀請碼；更換邀請碼之後舊碼即刻失效，
  已加入嘅成員唔受影響；想踢走某人，擁有人喺「成員」頁㩒「移除」。
- **封存**：去完嘅旅程可以喺「成員」頁封存，搬去首頁「已封存」區，資料唔會刪，
  隨時可以取消封存。網站冇提供刪除旅程，避免手滑刪晒成班人嘅紀錄。
- **手機**：將網站「加入主畫面」，用起嚟似 app 一樣。

## 檔案結構

```
index.html            網站主頁（GitHub Pages 入口）
css/styles.css        旅行手帳風樣式（支援深色模式）
js/app.js             主程式（多旅程／示範／同步）
js/firebase-config.js Firebase 設定＋全域管理員名單（要你填）
js/seed-data.js       共用常數＋大阪種子行程／預訂／景點／清單
firestore.rules       Firestore 安全規則（要貼去 Firebase 發布）
.nojekyll             叫 GitHub Pages 唔好用 Jekyll 處理
```

## 常見問題

- **登入失敗 auth/unauthorized-domain**：未做第 5 步，或者網域填錯
  （要填 `<帳戶名>.github.io`，唔包 repo 名）。
- **加入唔到旅程**：邀請碼唔啱、擁有人未產生邀請碼，或者新版
  `firestore.rules` 未 Publish。叫擁有人去「成員」頁核對邀請碼。
- **建立唔到新旅程**：多數係新版 `firestore.rules` 未 Publish（舊規則只准大阪旅程）。
- **首頁見唔到大阪旅程**：用管理員帳戶登入一次，網站會自動補 metadata；
  其他成員登入後喺「我的旅程」應該見到，見唔到就用邀請連結入一次。
- **改完 code 網站未更新**：GitHub Pages 部署要一兩分鐘；亦可以強制重新整理（Ctrl/Cmd + Shift + R）。
- **免費額度夠唔夠**：Firestore 免費版每日 50,000 次讀取、20,000 次寫入，
  自己友旅行用遠遠未到上限，唔使俾信用卡。

## 儲存失敗點算（唔使重新填）

新版所有表單失敗時都會保留你填咗嘅內容，並喺表單入面顯示原因：

- **「被 Firebase 拒絕／permission-denied」**：九成係最新版 `firestore.rules`
  未喺 Firebase Console 發布。跟表單入面嘅步驟：
  Firebase Console → Firestore Database → Rules → 貼上最新版
  `firestore.rules` → Publish → 返嚟再㩒儲存。建立旅程去到一半失敗都唔怕，
  再儲存會補做未完成步驟，唔會開多個重複旅程。
- **日期係過去日子**：表單會警告，㩒「改做下一年同日」即刻修正；
  如果真係補記舊旅程，㩒「照用過去日期」確認。
- **好似已經有相同旅程**：表單會提示現有旅程，可以直接打開，
  或者確認照樣建立新旅程。
- **首頁有「連線同權限檢查」卡**：㩒「檢查 Firestore 規則」，
  網站會試讀你自己嘅旅程清單，即刻話你知權限正唔正常同點修。
- **大阪旅程唔見咗**：唔好重複建立。管理員登入後首頁會有診斷卡，
  跟住發布規則再重新載入；舊資料一直喺 Firestore 入面。
