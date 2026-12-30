// 旅行手帳 — 共用常數＋大阪櫻花之旅 2027 種子資料
// 種子項目預設狀態係「建議」，唔代表已預訂。改完之後記得喺網站入面更新狀態。

export const TRIP = {
  title: "大阪櫻花之旅 2027",
  startDate: "2027-03-20",
  endDate: "2027-03-27",
  baseHotel: "Garner Hotel Osaka Honmachi Midosuji",
  baseHotelNote: "大阪本町御堂筋佳閣酒店 · 本町／淀屋橋／北浜站步行約 6 分鐘",
};

export const DAYS = [
  { date: "2027-03-20", label: "3/20 六", theme: "抵達大阪" },
  { date: "2027-03-21", label: "3/21 日", theme: "神戶＋有馬溫泉" },
  { date: "2027-03-22", label: "3/22 一", theme: "有馬 → 大阪" },
  { date: "2027-03-23", label: "3/23 二", theme: "USJ 全日" },
  { date: "2027-03-24", label: "3/24 三", theme: "Outlet 購物日" },
  { date: "2027-03-25", label: "3/25 四", theme: "京都櫻花" },
  { date: "2027-03-26", label: "3/26 五", theme: "大阪櫻花" },
  { date: "2027-03-27", label: "3/27 六", theme: "回程（待確認）" },
];

export const ITEM_CATEGORIES = ["交通", "住宿", "景點", "美食", "購物", "櫻花", "USJ", "休息", "其他"];
export const ITEM_STATUSES = ["建議", "已決定", "已訂", "待確認"];
export const EXPENSE_CATEGORIES = ["餐飲", "交通", "住宿", "門票", "購物", "其他"];
export const CURRENCIES = ["JPY", "HKD", "TWD", "KRW", "THB", "SGD", "CNY", "USD", "EUR", "GBP", "AUD"];
export const BOOKING_TYPES = ["航班", "酒店", "交通", "活動門票", "餐廳", "其他"];
export const BOOKING_STATUSES = ["建議", "已訂", "待確認"];
export const PLACE_CATEGORIES = ["景點", "美食", "購物", "住宿", "自然", "文化", "其他"];
export const PLACE_PRIORITIES = ["必去", "想去", "有時間先去"];
export const CHECKLIST_CATEGORIES = ["出發前", "證件", "行李", "其他"];
export const COVER_THEMES = [
  { id: "candy", label: "糖果粉" },
  { id: "sakura", label: "櫻花粉" },
  { id: "sky", label: "天空藍" },
  { id: "mint", label: "薄荷綠" },
  { id: "matcha", label: "抹茶綠" },
  { id: "mustard", label: "奶油黃" },
  { id: "lavender", label: "薰衣草紫" },
  { id: "indigo", label: "星空藍" },
  { id: "wine", label: "酒紅櫻花" },
];

// 大阪舊旅程嘅 metadata（遷移用：舊資料冇 metadata doc，
// 管理員第一次登入新版時會自動建立，舊行程／記帳／成員原封不動）
export const OSAKA_TRIP_META = {
  title: "大阪櫻花之旅",
  destination: "大阪",
  country: "日本",
  destinationEn: "OSAKA · JAPAN",
  startDate: "2027-03-20",
  endDate: "2027-03-27",
  defaultCurrency: "JPY",
  coverTheme: "sakura",
  coverMascot: "cat",
  symbol: "櫻",
  archived: false,
};
export const PAYERS = ["Ho", "女朋友"];
export const SPLITS = ["平均", "Ho全付", "女朋友全付"];

const item = (date, time, title, location, transport, category, note, status = "建議") => ({
  date, time, title, location, transport, category, note, status, done: false,
});

export const SEED_ITEMS = [
  // 3/20 抵達
  item("2027-03-20", "18:00", "抵達關西機場 KIX（航班待確認）", "關西國際機場", "飛機", "交通",
    "最終航班時間未確認，呢個時間只係佔位，確認後請改。3/20–22 係日本春分三連休，機場同市區會比較多人，預鬆啲時間。", "待確認"),
  item("2027-03-20", "19:30", "KIX 去酒店", "KIX → 本町", "南海電鐵／JR 去難波或天王寺，再轉大阪地鐵去本町；或機場巴士", "交通",
    "唔揸車，拖住行李建議揀轉乘少嘅路線；到埗先買定 ICOCA／確認手機交通卡。"),
  item("2027-03-20", "20:30", "酒店 check-in、放行李", "Garner Hotel Osaka Honmachi Midosuji", "步行", "住宿",
    "基地酒店住足全程（3/21 有馬嗰晚除外，大行李留喺呢度）。"),
  item("2027-03-20", "21:00", "酒店附近晚餐＋便利店補給", "本町／心齋橋一帶", "步行／地鐵 1 站", "美食",
    "第一晚唔好排太滿，食完早啲休息，聽日去神戶。"),

  // 3/21 神戶＋有馬
  item("2027-03-21", "09:00", "輕裝出發去神戶", "本町 → 三宮", "地鐵去梅田，轉 JR／阪急去三宮（約 45–60 分鐘）", "交通",
    "只帶一晚用品，大行李留喺 Garner（前提係嗰晚房照保留；如果退房，要先問酒店寄存）。"),
  item("2027-03-21", "10:30", "北野異人館散步", "神戶北野", "三宮步行上山約 15 分鐘", "景點",
    "洋館街慢慢行、影相，約 1.5 小時；唔使每間入，揀一兩間就夠。"),
  item("2027-03-21", "12:30", "南京町午餐", "神戶南京町", "步行落山", "美食",
    "中華街小食邊行邊食，假日會多人，唔好排太長龍。"),
  item("2027-03-21", "15:00", "美利堅公園／神戶港塔", "神戶港邊", "步行／City Loop 巴士", "景點",
    "海邊散步睇黃昏前嘅海景；有時間先上港塔，唔使勉強。"),
  item("2027-03-21", "17:00", "去有馬溫泉", "三宮 → 有馬溫泉", "巴士直達或地鐵＋神戶電鐵轉乘（約 30–60 分鐘，視乎路線）", "交通",
    "梅田亦有直達巴士（約 55–60 分鐘，指定席）；邊條線順路就揀邊條，出發前再查班次。"),
  item("2027-03-21", "18:30", "溫泉旅館 check-in、晚餐、浸湯", "有馬溫泉（旅館待訂）", "步行", "住宿",
    "額外 book 一晚，一泊二食；訂之前確認晚餐時間同有冇私人風呂。想試公眾浴場就去金之湯／銀之湯，留意關門時間同休息日。"),

  // 3/22 有馬 → 大阪
  item("2027-03-22", "08:30", "旅館早餐＋晨湯", "有馬溫泉", "步行", "休息",
    "今日係日本假期，唔好趕，慢慢嚟。"),
  item("2027-03-22", "10:30", "溫泉街散步", "湯本坂一帶", "步行", "景點",
    "炭酸煎餅、溫泉饅頭做手信；約 1–1.5 小時。"),
  item("2027-03-22", "13:00", "返大阪", "有馬溫泉 → 本町", "巴士去梅田轉地鐵，或電車經三宮返大阪", "交通",
    "假期返程人多，預鬆時間；午餐可以喺三宮／梅田解決。"),
  item("2027-03-22", "16:00", "返酒店休息、整理行李", "Garner Hotel Osaka Honmachi Midosuji", "步行", "休息",
    "沖涼抖一抖，準備聽日 USJ 早起。"),
  item("2027-03-22", "18:00", "心齋橋／道頓堀輕鬆行＋晚餐", "心齋橋、道頓堀", "地鐵 1–2 站／步行", "購物",
    "買定 USJ 需要嘅嘢（雨衣、充電線等），唔好行太夜。"),

  // 3/23 USJ
  item("2027-03-23", "07:30", "出發去 USJ", "本町 → Universal City", "地鐵＋JR 夢咲線（約 40–50 分鐘）", "交通",
    "開園前到；門票 QR 預先登記入官方 app。"),
  item("2027-03-23", "08:30", "USJ 入園（時間以官方公佈為準）", "Universal Studios Japan", "步行", "USJ",
    "1-Day Studio Pass＋Express Pass（揀包 Super Nintendo World 入場保證嘅版本）。3 月下旬係日本春假，會好多人，Express Pass 同門票要提早買，價錢按日期浮動。"),
  item("2027-03-23", "12:30", "園內午餐（避開正午人潮可提早／推遲）", "USJ 園內", "步行", "美食",
    "熱門餐廳排長龍，可以用 app 睇等候時間先決定。"),
  item("2027-03-23", "19:00", "離園返本町食晚餐", "Universal City → 本町", "JR＋地鐵", "交通",
    "今日唔好再排其他景點，返酒店附近食完休息。"),

  // 3/24 Outlet
  item("2027-03-24", "09:30", "出發去 Rinku Premium Outlets", "本町 → Rinku-Town", "地鐵去難波轉南海電鐵，或 JR（約 50–60 分鐘）", "交通",
    "出發前列好品牌清單，唔好去到先諗。落雨改去門真嗰間室內 outlet（見備選方案）。"),
  item("2027-03-24", "10:30", "Rinku Premium Outlets 購物", "りんくうプレミアム・アウトレット", "Rinku-Town 站步行約 6 分鐘", "購物",
    "約 250 間店，營業時間一般 10:00–20:00（出發前再確認）。先行最想買嘅品牌，午餐喺 outlet 食。"),
  item("2027-03-24", "17:30", "海邊散步睇日落", "Rinku 海邊", "步行", "景點",
    "Outlet 旁邊就係海，黃昏影相好靚。"),
  item("2027-03-24", "19:30", "返市區，梅田／心齋橋補買＋晚餐", "梅田或心齋橋", "電車＋地鐵", "購物",
    "Outlet 買唔到嘅嘢先喺市區補，唔好重複買。"),

  // 3/25 京都櫻花
  item("2027-03-25", "07:30", "早出發去京都", "北浜 → 京都", "京阪電車（約 50–60 分鐘）", "交通",
    "櫻花季京都好多人，早出發避人潮；酒店行去北浜站約 6 分鐘。"),
  item("2027-03-25", "09:00", "京都御苑垂枝櫻", "京都御苑（近衛邸跡一帶）", "地鐵今出川站步行", "櫻花",
    "垂枝櫻開得早過染井吉野，3 月底最啱；地方大，唔會太迫。"),
  item("2027-03-25", "12:00", "鴨川邊午餐＋散步", "鴨川", "步行／地鐵", "美食",
    "買外賣坐河邊食，係京都春天嘅指定動作。"),
  item("2027-03-25", "15:00", "蹴上鐵道／哲學之道（視乎花況）", "蹴上、哲學之道", "地鐵蹴上站", "櫻花",
    "只有染井吉野開得好先去；如果仲係花苞，就改去平野神社或早啲去祇園。"),
  item("2027-03-25", "17:30", "圓山公園垂枝櫻＋祇園白川黃昏", "圓山公園、祇園白川", "步行", "櫻花",
    "黃昏至入夜最有氣氛，夜櫻點燈要睇當年安排。"),
  item("2027-03-25", "20:00", "返大阪", "祇園四條 → 北浜", "京阪電車", "交通",
    "晚餐可以喺京都食完先返，或者返本町附近食。"),

  // 3/26 大阪櫻花
  item("2027-03-26", "09:30", "大阪城公園／西之丸庭園賞櫻", "大阪城公園", "地鐵谷町四丁目站步行", "櫻花",
    "西之丸庭園約 300 棵櫻花加天守閣背景，係大阪最經典嘅櫻花相。入園費同夜櫻安排出發前再確認。"),
  item("2027-03-26", "13:00", "毛馬櫻之宮公園沿河散步", "大川沿岸", "地鐵／JR 櫻之宮站", "櫻花",
    "沿河幾千棵櫻花，慢慢行，買杯咖啡坐下。"),
  item("2027-03-26", "16:00", "最後購物＋執喼", "心齋橋／梅田 → 酒店", "地鐵", "購物",
    "手信一次過買齊，留意行李重量。"),
  item("2027-03-26", "19:00", "晚餐／離開大阪時間待確認", "待確認", "待確認", "交通",
    "如果夜晚機走，要按航班倒推去機場時間；如果住多晚，就慢慢食餐好嘅。", "待確認"),

  // 3/27 回程
  item("2027-03-27", "08:00", "早餐、最後執喼、check-out", "酒店／台北（待確認）", "步行", "休息",
    "確認冇漏嘢喺酒店，護照同手信放隨身袋。"),
  item("2027-03-27", "09:00", "回程／台北停留（待確認）", "待確認", "待確認", "交通",
    "之前計劃經台北停一晚再返香港，係咪照舊未確認；確認航班後改呢項。", "待確認"),
  item("2027-03-27", "12:00", "去機場（時間待確認）", "機場", "電車／巴士", "交通",
    "國際線預早 2.5–3 小時到機場。", "待確認"),
];

export const CHECKLIST = [
  { id: "flights", label: "確認最終航班時間（去程／回程、台北停留係咪照舊）" },
  { id: "usj", label: "買 USJ 門票＋Express Pass（包 Nintendo World 入場保證）" },
  { id: "arima", label: "訂有馬溫泉旅館一晚（3/21，一泊二食）" },
  { id: "garner", label: "確認 Garner 訂房晚數，3/21 大行李寄存安排" },
  { id: "sakura", label: "出發前兩星期覆查櫻花預報，微調京都／大阪賞櫻日" },
  { id: "outlet", label: "列 outlet 品牌購物清單" },
  { id: "transport-card", label: "準備 ICOCA／手機交通卡" },
  { id: "insurance", label: "買旅遊保險、確認護照有效期" },
];

export const ALTERNATIVES = [
  {
    title: "近郊 B 方案：奈良＋宇治一日",
    body: "如果唔想住溫泉，可以改一日去奈良餵鹿、東大寺，再去宇治食抹茶、睇平等院。近鐵由難波出發好方便，唔使額外 book 房。",
  },
  {
    title: "雨天方案：門真 outlet＋室內景點",
    body: "落雨就將 Rinku 改做 Mitsui Outlet Park 大阪門真＋LaLaport（室內，門真市站步行約 8 分鐘，一般 10:00–21:00），或者去 átoa 水族館／海遊館。",
  },
  {
    title: "櫻花遲開方案",
    body: "如果染井吉野遲開，集中睇早開品種：京都御苑垂枝櫻、平野神社（品種多、花期長）、萬博紀念公園早開櫻。哲學之道同毛馬櫻之宮就留返花開得好先去。",
  },
];

export const SAKURA_NOTE =
  "櫻花預報（日本氣象株式會社 2026-12-17 第一輪）：大阪約 3/24 開花、3/31 滿開；京都約 3/24 開花、4/1 滿開。即係 3/25–26 大約三至五分開，垂枝櫻會靚過染井吉野。預報會再更新，出發前兩星期記得覆查再微調行程。";

// 大阪種子預訂（同建議行程一齊載入；航班時間未確認）
export const SEED_BOOKINGS = [
  {
    type: "酒店", title: "Garner Hotel Osaka Honmachi Midosuji",
    startAt: "2027-03-20T20:30", endAt: "2027-03-26T11:00",
    from: "", to: "", location: "Garner Hotel Osaka Honmachi Midosuji, Osaka",
    details: "大阪本町御堂筋佳閣酒店 · 本町／淀屋橋／北浜站步行約 6 分鐘。3/21 去有馬嗰晚大行李留喺酒店（確認寄存安排）。",
    price: "", currency: "JPY", status: "已訂",
  },
  {
    type: "酒店", title: "有馬溫泉旅館（一泊二食，待訂）",
    startAt: "2027-03-21T18:30", endAt: "2027-03-22T10:30",
    from: "", to: "", location: "有馬溫泉",
    details: "額外 book 一晚；訂之前確認晚餐時間同有冇私人風呂。",
    price: "", currency: "JPY", status: "建議",
  },
  {
    type: "航班", title: "去程航班（待確認）",
    startAt: "2027-03-20T18:00", endAt: "",
    from: "香港 HKG", to: "大阪關西 KIX", location: "關西國際機場",
    details: "最終航班時間未確認，呢個時間只係佔位，確認後請改。",
    price: "", currency: "HKD", status: "待確認",
  },
  {
    type: "航班", title: "回程航班（待確認）",
    startAt: "2027-03-27T12:00", endAt: "",
    from: "大阪關西 KIX", to: "香港 HKG", location: "關西國際機場",
    details: "之前計劃經台北停一晚，係咪照舊未確認；確認後改時間同轉機地點。",
    price: "", currency: "HKD", status: "待確認",
  },
  {
    type: "活動門票", title: "USJ 門票＋Express Pass（待買）",
    startAt: "2027-03-23T08:30", endAt: "2027-03-23T19:00",
    from: "", to: "", location: "Universal Studios Japan",
    details: "揀包 Super Nintendo World 入場保證嘅 Express Pass 版本；春假旺季，提早買，QR 預先登記入官方 app。",
    price: "", currency: "JPY", status: "建議",
  },
];

// 大阪種子景點手帳
export const SEED_PLACES = [
  { name: "京都御苑（垂枝櫻）", area: "京都", category: "自然", priority: "必去", visited: false,
    note: "垂枝櫻開得早過染井吉野，3 月底最啱；地方大唔太迫。" },
  { name: "圓山公園＋祇園白川", area: "京都", category: "自然", priority: "必去", visited: false,
    note: "黃昏至入夜最有氣氛，夜櫻點燈睇當年安排。" },
  { name: "大阪城西之丸庭園", area: "大阪", category: "自然", priority: "必去", visited: false,
    note: "約 300 棵櫻花加天守閣背景，經典櫻花相。" },
  { name: "毛馬櫻之宮公園", area: "大阪", category: "自然", priority: "想去", visited: false,
    note: "沿大川幾千棵櫻花，慢慢行。" },
  { name: "Rinku Premium Outlets", area: "泉佐野", category: "購物", priority: "必去", visited: false,
    note: "約 250 間店，10:00–20:00；出發前列品牌清單，黃昏海邊睇日落。" },
  { name: "有馬溫泉街", area: "神戶", category: "文化", priority: "必去", visited: false,
    note: "金之湯／銀之湯、湯本坂、炭酸煎餅。" },
  { name: "北野異人館", area: "神戶", category: "文化", priority: "想去", visited: false,
    note: "洋館街散步影相，揀一兩間入就夠。" },
  { name: "奈良公園＋宇治", area: "奈良／宇治", category: "景點", priority: "有時間先去", visited: false,
    note: "近郊 B 方案：餵鹿、東大寺、宇治抹茶同平等院。" },
];

// 新旅程清單範本
export const CHECKLIST_TEMPLATE = [
  { label: "確認護照有效期（至少 6 個月）", category: "證件" },
  { label: "買旅遊保險", category: "出發前" },
  { label: "訂機票／確認航班時間", category: "出發前" },
  { label: "訂酒店／確認入住安排", category: "出發前" },
  { label: "換外幣／準備海外簽帳卡", category: "出發前" },
  { label: "買 SIM／eSIM 或開通漫遊", category: "出發前" },
  { label: "下載離線地圖同翻譯 app", category: "出發前" },
  { label: "充電器、轉插、充電線", category: "行李" },
  { label: "常用藥物", category: "行李" },
  { label: "預留行李空間買手信", category: "行李" },
];
