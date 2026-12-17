const SEARCH_BASE = "https://www.xiaohongshu.com/search_result?keyword=";

const CITY_ALIASES = [
  { aliases: ["罗马", "rome", "roma"], query: "Rome", country: "Italy" },
  { aliases: ["新加坡", "singapore"], query: "Singapore", country: "Singapore" },
  { aliases: ["西安", "xi'an", "xian"], query: "Xi'an", country: "China" },
  { aliases: ["东京", "tokyo"], query: "Tokyo", country: "Japan" },
  { aliases: ["巴黎", "paris"], query: "Paris", country: "France" },
  { aliases: ["伦敦", "london"], query: "London", country: "United Kingdom" },
  { aliases: ["纽约", "纽约市", "new york", "new york city"], query: "New York", country: "United States" },
  { aliases: ["洛杉矶", "los angeles"], query: "Los Angeles", country: "United States" },
  { aliases: ["旧金山", "san francisco"], query: "San Francisco", country: "United States" },
  { aliases: ["首尔", "seoul"], query: "Seoul", country: "South Korea" },
  { aliases: ["曼谷", "bangkok"], query: "Bangkok", country: "Thailand" },
  { aliases: ["吉隆坡", "kuala lumpur"], query: "Kuala Lumpur", country: "Malaysia" },
  { aliases: ["悉尼", "sydney"], query: "Sydney", country: "Australia" },
  { aliases: ["墨尔本", "melbourne"], query: "Melbourne", country: "Australia" },
  { aliases: ["大阪", "osaka"], query: "Osaka", country: "Japan" },
  { aliases: ["京都", "kyoto"], query: "Kyoto", country: "Japan" },
  { aliases: ["香港", "hong kong"], query: "Hong Kong", country: "Hong Kong" },
  { aliases: ["台北", "taipei"], query: "Taipei", country: "Taiwan" },
  { aliases: ["北京", "beijing"], query: "Beijing", country: "China" },
  { aliases: ["上海", "shanghai"], query: "Shanghai", country: "China" },
  { aliases: ["广州", "guangzhou"], query: "Guangzhou", country: "China" },
  { aliases: ["深圳", "shenzhen"], query: "Shenzhen", country: "China" },
  { aliases: ["成都", "chengdu"], query: "Chengdu", country: "China" },
  { aliases: ["杭州", "hangzhou"], query: "Hangzhou", country: "China" },
  { aliases: ["巴塞罗那", "barcelona"], query: "Barcelona", country: "Spain" },
  { aliases: ["马德里", "madrid"], query: "Madrid", country: "Spain" },
  { aliases: ["阿姆斯特丹", "amsterdam"], query: "Amsterdam", country: "Netherlands" },
  { aliases: ["威尼斯", "venice"], query: "Venice", country: "Italy" },
  { aliases: ["佛罗伦萨", "florence"], query: "Florence", country: "Italy" },
  { aliases: ["米兰", "milan"], query: "Milan", country: "Italy" },
  { aliases: ["布拉格", "prague"], query: "Prague", country: "Czechia" },
  { aliases: ["伊斯坦布尔", "istanbul"], query: "Istanbul", country: "Türkiye" },
  { aliases: ["开罗", "cairo"], query: "Cairo", country: "Egypt" },
  { aliases: ["迪拜", "dubai"], query: "Dubai", country: "United Arab Emirates" },
  { aliases: ["多伦多", "toronto"], query: "Toronto", country: "Canada" },
  { aliases: ["温哥华", "vancouver"], query: "Vancouver", country: "Canada" },
  { aliases: ["里斯本", "lisbon"], query: "Lisbon", country: "Portugal" },
  { aliases: ["柏林", "berlin"], query: "Berlin", country: "Germany" },
  { aliases: ["维也纳", "vienna"], query: "Vienna", country: "Austria" },
  { aliases: ["雅典", "athens"], query: "Athens", country: "Greece" },
  { aliases: ["河内", "hanoi"], query: "Hanoi", country: "Vietnam" },
  { aliases: ["胡志明市", "ho chi minh city"], query: "Ho Chi Minh City", country: "Vietnam" },
  { aliases: ["新德里", "new delhi"], query: "New Delhi", country: "India" },
  { aliases: ["孟买", "mumbai"], query: "Mumbai", country: "India" },
  { aliases: ["开普敦", "cape town"], query: "Cape Town", country: "South Africa" },
  { aliases: ["墨西哥城", "mexico city"], query: "Mexico City", country: "Mexico" },
  { aliases: ["圣保罗", "sao paulo", "são paulo"], query: "São Paulo", country: "Brazil" },
  { aliases: ["里约热内卢", "rio de janeiro"], query: "Rio de Janeiro", country: "Brazil" },
  { aliases: ["布宜诺斯艾利斯", "buenos aires"], query: "Buenos Aires", country: "Argentina" },
  { aliases: ["奥克兰", "auckland"], query: "Auckland", country: "New Zealand" }
];

function normalizePlaceName(value) {
  return String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();
  if (req.method !== "POST") return res.status(405).json({ error: "Method Not Allowed" });

  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch {
    return res.status(400).json({ error: "Invalid JSON request body" });
  }
  const city = String(body.city || body.destination || body.query || "").trim().slice(0, 80);
  if (!city) return res.status(400).json({ error: "City is required" });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(200).json(await buildFallbackData(city, "Gemini API key is not configured"));

  const prompt = `Create a practical travel guide for ${JSON.stringify(city)}. Return 8-10 real candidate attractions and 10-12 locally known foods, prioritizing specific affordable dishes over restaurant-only entries. Write concise but specific Chinese descriptions. Each food must be a specific dish or orderable item, never a broad food venue; provide a concrete serving example, realistic per-item price range, common local context, a short taste/texture note in reason, and a concise English imageQuery suitable for finding a photograph of that specific dish. Avoid people, ingredient-only, diagram, or unrelated results. For each attraction include realistic coordinates, visit duration, the current adult visitor ticket price and currency, whether the attraction is free, resident/non-resident differences, and mandatory booking or time-slot fees. Use Google Search to check the official attraction ticket page. If no reliable current amount is available, clearly say it is unverified instead of guessing. Also include opening-time/photo-light advice, a specific camera position, and two photo poses. For each pose return title, actionable desc, and searchQuery. Do not invent URLs or prices. Keep ids unique. Return ONLY valid JSON with this shape: {"city":"","country":"","currency":"","centerCoords":{"lat":0,"lng":0},"spots":[{"id":"spot_1","name":"","enName":"","rating":"4.8","duration":"2h","ticket":"adult price + category/currency or unverified/free","tag":"","highlight":"","coords":{"lat":0,"lng":0},"defaultSelected":false,"photoGuide":{"bestTime":"","cameraSpot":"","poses":[{"title":"","desc":"","searchQuery":""}]}}],"foods":[{"id":"food_1","name":"","category":"","nearText":"","price":"","mustOrder":"","imageQuery":"","reason":""}]}. Include the exact ticket price page in grounding when possible. Do not include placeholder venues or generic descriptions.`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    let upstreamRes;
    try {
      upstreamRes = await fetch("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + encodeURIComponent(apiKey), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.25, responseMimeType: "application/json" }
        })
      });
    } finally {
      clearTimeout(timeout);
    }

    if (!upstreamRes.ok) {
      const detail = await upstreamRes.json().catch(() => ({}));
      const message = detail?.error?.message || `Gemini returned HTTP ${upstreamRes.status}`;
      return res.status(200).json(await buildFallbackData(city, message));
    }

    const payload = await upstreamRes.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim();
    if (!rawText) return res.status(200).json(await buildFallbackData(city, "Gemini returned an empty response"));
    const parsed = JSON.parse(rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
    const result = normalizeGuide(parsed, city);
    if (!result.spots.length) return res.status(200).json(await buildFallbackData(city, "Gemini response contained no attractions"));
    return res.status(200).json({ ...result, isFallback: false });
  } catch (error) {
    return res.status(200).json(await buildFallbackData(city, error?.name === "AbortError" ? "Gemini request timed out" : (error?.message || "Gemini request failed")));
  }
}

function searchUrl(query) {
  return SEARCH_BASE + encodeURIComponent(query) + "&type=51";
}

function normalizeGuide(data, requestedCity) {
  const spots = Array.isArray(data.spots) ? data.spots.map((spot, i) => {
    const poses = Array.isArray(spot.photoGuide?.poses) ? spot.photoGuide.poses.map((pose) => {
      const query = String(pose.searchQuery || `${spot.name || requestedCity} ${pose.title || "拍照姿势"}`);
      return {
        title: String(pose.title || "拍摄姿势"),
        desc: String(pose.desc || "按现场光线和人流调整构图。"),
        // Search-result links are stable; do not present an unverified generated like count as fact.
        likesText: "查看搜索热度",
        searchQuery: query,
        refUrl: searchUrl(query)
      };
    }) : [];
    const c = spot.coords || {};
    return {
      id: String(spot.id || `spot_${i + 1}`), name: String(spot.name || "景点"),
      enName: String(spot.enName || ""), rating: String(spot.rating || "-"),
      duration: String(spot.duration || "待确认"), ticket: String(spot.ticket || "官方票价待核验"),
      ticketUrl: officialTicketUrl(spot.id) || `https://www.google.com/search?q=${encodeURIComponent(`${spot.enName || spot.name || requestedCity} ${data.city || requestedCity} official attraction ticket price`)}`,
      tag: String(spot.tag || "景点"), highlight: String(spot.highlight || ""),
      coords: { lat: finiteNumber(c.lat), lng: finiteNumber(c.lng) },
      defaultSelected: Boolean(spot.defaultSelected),
      photoGuide: {
        bestTime: String(spot.photoGuide?.bestTime || "按季节及开放时间确认"),
        cameraSpot: String(spot.photoGuide?.cameraSpot || "现场选择不影响通行的位置"), poses
      }
    };
  }) : [];
  const foods = Array.isArray(data.foods) ? data.foods.map((food, i) => ({
    id: String(food.id || `food_${i + 1}`), name: String(food.name || ""),
    category: String(food.category || "当地料理"), nearText: String(food.nearText || ""),
    price: String(food.price || "价格以店家为准"), mustOrder: String(food.mustOrder || ""), imageQuery: String(food.imageQuery || `${food.name || ""} ${food.category || ""} food`).trim(),
    reason: String(food.reason || "")
  })) : [];
  return {
    city: String(data.city || requestedCity), country: String(data.country || ""),
    currency: String(data.currency || ""), centerCoords: data.centerCoords || { lat: 0, lng: 0 }, spots, foods
  };
}

const OFFICIAL_TICKET_PAGES = {
  sg_gardens: "https://www.gardensbythebay.com.sg/en/frequently-asked-questions/general.html",
  xa_terracotta: "https://www.bmy.com.cn/jingtai/bmyweb/ticketing.html",
  xa_museum: "https://www.sxhm.com/",
  tk_shibuya: "https://shibuya-scramble-square.com/sky/ticket",
  tk_ueno: "https://www.tnm.jp/modules/r_free_page/index.php?id=113-1&lang=en",
  rome_colosseum: "https://colosseo.it/en/tickets/colosseum-roman-forum-palatine/",
  rome_pantheon: "https://direzionemuseiroma.cultura.gov.it/en/pantheon/",
  rome_trevi: "https://fontanaditrevi.roma.it/en",
  rome_vatican: "https://www.museivaticani.va/content/museivaticani-mobile/en/organizza-visita/tariffe-e-biglietti.html"
};

function officialTicketUrl(spotId) {
  return OFFICIAL_TICKET_PAGES[spotId] || "";
}

function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function makePose(title, desc, query) {
  return { title, desc, likesText: "查看搜索热度", searchQuery: query };
}

function spot(id, name, enName, duration, ticket, tag, highlight, coords, bestTime, cameraSpot, poses) {
  return { id, name, enName, rating: "4.8", duration, ticket, tag, highlight, coords, defaultSelected: false,
    photoGuide: { bestTime, cameraSpot, poses } };
}

const FALLBACKS = {
  新加坡: {
    city: "新加坡 · Singapore", country: "新加坡", currency: "S$", centerCoords: { lat: 1.2903, lng: 103.8519 },
    spots: [
      spot("sg_merlion", "鱼尾狮公园", "Merlion Park", "45–60 分钟", "免费", "滨海湾", "清晨避开旅行团和强光；从河口平台可把鱼尾狮与 Marina Bay Sands 同框。", { lat: 1.2868, lng: 103.8545 }, "日出后至 09:00；蓝调时刻看湾区灯光", "沿滨海步道往 Esplanade 方向退几步，用广角把鱼尾狮和金沙纳入画面。", [makePose("错位接水", "侧身微抬手，调整机位让水柱落在掌心；连拍更容易抓到水流。", "新加坡 鱼尾狮 错位拍照"), makePose("海湾回眸", "沿栏杆缓步，回头看镜头，背景留出金沙轮廓。", "鱼尾狮公园 滨海湾 拍照姿势")]),
      spot("sg_gardens", "滨海湾花园", "Gardens by the Bay", "2–3 小时", "非居民成人双馆联票 S$46（Flower Dome + Cloud Forest；含当前展览，按日期复核）", "超级树", "可先看云雾林与花穹，再到超级树区域；夜间灯光秀时段请查当天官网。", { lat: 1.2816, lng: 103.8636 }, "日落前后；夜间灯光秀拍剪影", "超级树丛中央步道低机位仰拍，留意人流并勿站在步道中央停留。", [makePose("仰望树冠", "站在树影边缘抬头，人物放在画面下三分之一。", "滨海湾花园 超级树 拍照"), makePose("灯光剪影", "蓝调时刻背对镜头，利用灯光轮廓拍全身剪影。", "滨海湾花园 夜景 剪影拍照")]),
      spot("sg_chinatown", "牛车水与麦士威熟食中心", "Chinatown & Maxwell Food Centre", "1.5–2.5 小时", "街区免费；熟食自费", "骑楼街区", "麦士威适合午餐，天天海南鸡饭常排队；可顺逛佛牙寺、宝塔街与安祥山。", { lat: 1.2833, lng: 103.8443 }, "上午 09:00–11:00 骑楼光影较柔和", "宝塔街骑楼一侧取景，让廊柱形成纵深；避开店门及行人动线。", [makePose("骑楼纵深", "站在廊柱侧边向街口望，利用连续柱列引导视线。", "新加坡 牛车水 骑楼 街拍"), makePose("熟食中心生活感", "手持饮料或餐盘自然交流，抓拍用餐日常。", "麦士威熟食中心 美食 拍照")]),
      spot("sg_kampong", "甘榜格南与哈芝巷", "Kampong Gelam & Haji Lane", "1–2 小时", "街区免费；清真寺请遵守访客着装与开放规定", "彩色街巷", "哈芝巷壁画与独立小店集中；避开周末午后拥挤时段，参观苏丹清真寺注意礼仪。", { lat: 1.3021, lng: 103.8594 }, "工作日 16:00 后斜光较柔和", "巷口斜拍壁画和店面，保持店铺入口畅通。", [makePose("彩墙侧身", "身体侧向彩绘墙，留出墙面图案作为背景。", "哈芝巷 彩墙 街拍姿势"), makePose("巷道行走", "沿巷道慢走并看向橱窗，摄影师用长焦压缩街景。", "甘榜格南 哈芝巷 街拍")]),
      spot("sg_sentosa", "圣淘沙海滨步道", "Sentosa", "半天起", "岛上公共区域免费；景点/缆车等另购票", "海岛休闲", "圣淘沙范围较大，先确定海滩或具体付费景点；查官方交通与营业时间。", { lat: 1.2494, lng: 103.8303 }, "日出或日落前一小时", "海岸线边缘取景，避免逆光时脸部过暗。", [makePose("海边回望", "沿水线行走，回望镜头并让海平线保持水平。", "圣淘沙 海边 拍照姿势"), makePose("棕榈树前景", "站在棕榈树阴影边缘，利用前景框出海面。", "圣淘沙 海岛 人像构图")])
    ],
    foods: [
      {
        "id": "sample1_1",
        "name": "新加坡鸡饭",
        "category": "海南鸡饭",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$5–10",
        "mustOrder": "白斩鸡、鸡油饭、辣椒姜蓉",
        "reason": "鸡肉滑嫩、米饭有鸡汤香；熟食中心平价主食。"
      },
      {
        "id": "sample1_2",
        "name": "叻沙",
        "category": "娘惹面食",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$6–12",
        "mustOrder": "椰浆叻沙配鱼饼、豆卜",
        "reason": "椰香微辣，Katong 版本米粉较短，常用勺子吃。"
      },
      {
        "id": "sample1_3",
        "name": "炒粿条",
        "category": "熟食主食",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$4–8",
        "mustOrder": "char kway teow 加豆芽、鸡蛋、鱼饼",
        "reason": "宽粿条大火快炒有锅气，点餐可问辣度。"
      },
      {
        "id": "sample1_4",
        "name": "咖椰吐司套餐",
        "category": "南洋早餐",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$5–10",
        "mustOrder": "咖椰黄油吐司、半熟蛋、kopi",
        "reason": "薄脆吐司带椰香，适合快速早餐。"
      },
      {
        "id": "sample1_5",
        "name": "沙爹",
        "category": "街头烧烤",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$8–18",
        "mustOrder": "鸡肉/牛肉串配花生酱",
        "reason": "炭火香足，搭配黄瓜和米糕；常见于夜市摊。"
      },
      {
        "id": "sample1_6",
        "name": "辣椒螃蟹",
        "category": "海鲜主菜",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$35–80+/只",
        "mustOrder": "蟹肉配辣椒番茄浓酱与炸馒头",
        "reason": "甜辣酱汁浓郁；按蟹重量收费，点餐前确认。"
      },
      {
        "id": "sample1_7",
        "name": "椰浆饭",
        "category": "马来风味",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$4–10",
        "mustOrder": "nasi lemak 加炸鸡、参巴酱与江鱼仔",
        "reason": "椰香米饭配甜辣酱，饱腹感强。"
      },
      {
        "id": "sample1_8",
        "name": "冰淇淋面包",
        "category": "街头甜点",
        "nearText": "熟食中心与本地餐馆",
        "price": "S$2–4",
        "mustOrder": "彩虹面包夹冰淇淋",
        "reason": "本地经典小甜点，天气热时尽快吃。"
      }
    ]
  },
  西安: {
    city: "西安 · Xi'an", country: "中国", currency: "¥", centerCoords: { lat: 34.2367, lng: 108.9536 },
    spots: [
      spot("xa_terracotta", "秦始皇帝陵博物院（兵马俑）", "Emperor Qinshihuang's Mausoleum Site Museum", "3–5 小时", "成人票 ¥120；学生优惠及实名预约以官方售票页为准", "世界遗产", "建议预约上午时段，先看一、二、三号坑再参观陈列；从市区往返需预留交通时间。", { lat: 34.3841, lng: 109.2785 }, "开馆后尽早入场，人少时更易看清陶俑细节", "一号坑观众通道外围用中长焦拍俑阵层次，遵守馆内摄影规定。", [makePose("俑阵纵深", "人物靠画面一侧，利用俑阵排列形成纵深，勿倚靠展柜。", "兵马俑 博物馆 拍照构图"), makePose("遗址留影", "在允许拍照的公共区域侧身回望入口，不使用闪光灯。", "西安 兵马俑 旅行拍照")]),
      spot("xa_citywall", "西安城墙（永宁门段）", "Xi'an City Wall", "2–3 小时", "需购票；骑行/观光车另收费，价格以官方渠道为准", "古城墙", "建议从永宁门登城，步行或骑行一段即可；傍晚可同时拍城墙与城内街景。", { lat: 34.2565, lng: 108.9471 }, "日落前一小时至亮灯后", "永宁门城楼与垛口之间选开阔安全位置，避开骑行路线。", [makePose("垛口远眺", "站在垛口侧边望向城内，人物不要攀爬或坐上墙体。", "西安城墙 永宁门 拍照姿势"), makePose("城楼剪影", "蓝调时刻站在城楼前留出屋檐轮廓，曝光压低一点。", "西安城墙 夜景 人像")]),
      spot("xa_museum", "陕西历史博物馆", "Shaanxi History Museum", "2.5–4 小时", "基本陈列免费，需实名预约；特展可能另收费", "历史馆藏", "热门时段名额紧张，先预约再安排行程；提前查看展厅开放和临时闭馆信息。", { lat: 34.2367, lng: 108.953 }, "上午入馆；拍摄规则以各展厅标识为准", "馆外台阶或庭院选择简洁背景；馆内勿使用闪光灯并遵守展品限制。", [makePose("馆外建筑", "利用建筑线条作背景，人物放在画面边缘。", "陕西历史博物馆 建筑 拍照"), makePose("展馆侧影", "在允许拍摄的区域自然看展，避免拍摄其他游客。", "陕西历史博物馆 旅行照片")]),
      spot("xa_dayanta", "大雁塔与大慈恩寺", "Giant Wild Goose Pagoda", "1.5–2.5 小时", "寺院/登塔可能需购票；价格与开放时间以现场及官方公告为准", "唐风地标", "可先入寺了解建筑布局，再到广场拍塔；音乐喷泉时间会随季节调整，出发前核对。", { lat: 34.2229, lng: 108.9642 }, "清晨或日落前；夜景亮灯后拍剪影", "南广场轴线取景，避开喷泉开放时的拥挤区域。", [makePose("塔影对称", "站在广场轴线上稍靠前景，保持塔身垂直。", "西安 大雁塔 对称构图"), makePose("唐风回眸", "以塔作背景，侧身回望并让画面保留广场空间。", "大雁塔 唐风 拍照姿势")]),
      spot("xa_huimin", "回民街与洒金桥", "Muslim Quarter & Sajinqiao", "2–3 小时", "街区免费；餐饮自费", "市井美食", "回民街适合初访，洒金桥更偏本地小吃街；尊重清真饮食习惯，认准店家菜单。", { lat: 34.2634, lng: 108.9382 }, "早餐或傍晚；夜市繁忙时注意保管随身物品", "鼓楼周边街口或巷道边缘拍摄，避免挡住摊位和行人。", [makePose("巷口生活感", "站在巷道边看向摊位，利用招牌与灯光做背景。", "西安 洒金桥 街拍"), makePose("小吃手持照", "手持刚买的小吃，在店铺外侧快速拍摄，不在通道停留。", "西安 回民街 美食拍照")])
    ],
    foods: [
      {
        "id": "sample2_1",
        "name": "肉夹馍",
        "category": "陕西小吃",
        "nearText": "市区老字号与小吃店",
        "price": "¥12–25",
        "mustOrder": "腊汁肉夹馍，可选肥瘦",
        "reason": "馍皮酥香、肉汁充足；点单说明肥瘦。"
      },
      {
        "id": "sample2_2",
        "name": "牛羊肉泡馍",
        "category": "陕西主食",
        "nearText": "市区老字号与小吃店",
        "price": "¥25–50",
        "mustOrder": "泡馍配糖蒜",
        "reason": "浓汤和碎馍口感扎实；可自己掰馍体验。"
      },
      {
        "id": "sample2_3",
        "name": "Biangbiang面",
        "category": "陕西面食",
        "nearText": "市区老字号与小吃店",
        "price": "¥18–35",
        "mustOrder": "油泼宽面，可加西红柿鸡蛋",
        "reason": "宽面筋道、油泼辣子香；不吃辣提前说明。"
      },
      {
        "id": "sample2_4",
        "name": "凉皮",
        "category": "陕西凉食",
        "nearText": "市区老字号与小吃店",
        "price": "¥8–20",
        "mustOrder": "米皮/面皮配面筋、黄瓜",
        "reason": "酸辣爽口，夏天适合轻食。"
      },
      {
        "id": "sample2_5",
        "name": "肉丸胡辣汤",
        "category": "早餐",
        "nearText": "市区老字号与小吃店",
        "price": "¥8–18",
        "mustOrder": "牛肉丸胡辣汤配白吉馍",
        "reason": "胡椒味浓、蔬菜和丸子丰富，适合早餐。"
      },
      {
        "id": "sample2_6",
        "name": "葫芦鸡",
        "category": "陕菜主菜",
        "nearText": "市区老字号与小吃店",
        "price": "¥68–138",
        "mustOrder": "脆皮葫芦鸡，建议多人分享",
        "reason": "外脆内软，是西安餐馆常见的经典主菜。"
      },
      {
        "id": "sample2_7",
        "name": "甑糕",
        "category": "传统甜食",
        "nearText": "市区老字号与小吃店",
        "price": "¥8–20",
        "mustOrder": "红枣糯米甑糕",
        "reason": "软糯甜香，多见于早市和小吃摊。"
      },
      {
        "id": "sample2_8",
        "name": "酸汤水饺",
        "category": "陕西主食",
        "nearText": "市区老字号与小吃店",
        "price": "¥20–40",
        "mustOrder": "韭菜或牛肉水饺配酸汤",
        "reason": "酸香微辣、解腻；可按口味调整辣度。"
      }
    ]
  },
  东京: {
    city: "东京 · Tokyo", country: "日本", currency: "¥", centerCoords: { lat: 35.6812, lng: 139.7671 },
    spots: [
      spot("tk_sensoji", "浅草寺与仲见世通", "Sensoji & Nakamise", "1.5–2.5 小时", "寺院境内免费；宝藏门/本堂开放时间以官方公告为准", "下町文化", "清晨可避开仲见世人潮；参拜礼仪与摄影限制请遵循现场指示。", { lat: 35.7148, lng: 139.7967 }, "08:00 前后人少；傍晚灯笼亮起", "雷门斜对面广场侧边取全景，勿停留在主通道中心。", [makePose("雷门广角", "站在雷门侧边，将灯笼和门楼完整纳入画面。", "浅草寺 雷门 拍照姿势"), makePose("仲见世街景", "沿商店街边缘取景，用连续屋檐形成透视线。", "浅草 仲见世 街拍姿势")]),
      spot("tk_shibuya", "涩谷十字路口与 SHIBUYA SKY", "Shibuya Crossing & SHIBUYA SKY", "2–3 小时", "路口免费；SHIBUYA SKY 成人票约 ¥2,700 起，随日期/时段浮动", "城市天际线", "观景台热门日落时段常售罄，提前预约；屋顶可能因天气临时关闭。", { lat: 35.6595, lng: 139.7005 }, "日落前入场至蓝调时刻", "十字路口可在公共人行道或周边合法观景点拍摄；勿进入车道。", [makePose("俯瞰车流", "在观景区按工作人员规定拍摄，利用斑马线几何线条。", "涩谷十字路口 拍照构图"), makePose("城市剪影", "日落时人物靠栏杆站侧身，保留地平线与城市灯光。", "SHIBUYA SKY 日落 拍照")]),
      spot("tk_meiji", "明治神宫", "Meiji Jingu", "1.5–2 小时", "境内参拜免费；明治神宫博物馆另收费，开放时间以官网为准", "森林参道", "参道步行较长，保持安静；神社仪式区域请尊重禁拍提示。", { lat: 35.6764, lng: 139.6993 }, "上午光线柔和、游客较少", "鸟居前外围留出参拜通道，拍摄时不倚靠或攀爬鸟居。", [makePose("鸟居纵深", "站在参道边缘，利用连续鸟居形成纵深。", "明治神宫 鸟居 拍照姿势"), makePose("林间漫步", "沿参道自然行走，摄影师从后方抓拍。", "明治神宫 森林 街拍")]),
      spot("tk_ueno", "上野公园与东京国立博物馆", "Ueno Park & Tokyo National Museum", "2–4 小时", "公园免费；东京国立博物馆常设展成人 ¥1,000，特展另计", "公园博物馆", "博物馆建议预留半天并查休馆日；樱花季人流显著增加。", { lat: 35.7188, lng: 139.7713 }, "春季上午或秋季午后；室内摄影遵守馆规", "公园池畔步道侧面或博物馆外立面取景，避免阻挡通行。", [makePose("公园漫步", "沿池畔缓步并将水面留作前景。", "上野公园 不忍池 拍照姿势"), makePose("博物馆建筑", "站在台阶侧边，用建筑水平线构图。", "东京国立博物馆 建筑 拍照")]),
      spot("tk_tsukiji", "筑地场外市场", "Tsukiji Outer Market", "1.5–2.5 小时", "街区免费；餐饮购物自费，多数店铺上午营业", "市场美食", "尽量上午前往，店铺营业日各异；小巷狭窄，避免边走边拍影响通行。", { lat: 35.6654, lng: 139.7707 }, "上午 08:00–10:00", "在宽一些的巷口停步取景，不拍摄明确禁止拍照的店铺。", [makePose("市场烟火气", "拍摄摊位细节或餐点，先征得店家同意。", "筑地场外市场 美食拍照"), makePose("边走边逛", "在不拥挤的巷口短暂停留，侧身看向摊位。", "东京 筑地 市场街拍")])
    ],
    foods: [
      {
        "id": "sample3_1",
        "name": "寿司拼盘",
        "category": "江户前料理",
        "nearText": "市场、商店街与车站周边",
        "price": "¥1,500–5,000",
        "mustOrder": "当日白身鱼、金枪鱼和玉子",
        "reason": "鱼料随季节变化；午餐套餐更适合控制预算。"
      },
      {
        "id": "sample3_2",
        "name": "豚骨拉面",
        "category": "拉面",
        "nearText": "市场、商店街与车站周边",
        "price": "¥900–1,600",
        "mustOrder": "豚骨汤底，可选面条硬度",
        "reason": "汤浓面弹，热门店排队时长需预留。"
      },
      {
        "id": "sample3_3",
        "name": "天妇罗盖饭",
        "category": "天妇罗",
        "nearText": "市场、商店街与车站周边",
        "price": "¥1,200–2,800",
        "mustOrder": "虾、穴子与蔬菜天丼",
        "reason": "炸衣轻脆、酱汁微甜，午餐时段较划算。"
      },
      {
        "id": "sample3_4",
        "name": "荞麦面",
        "category": "和食主食",
        "nearText": "市场、商店街与车站周边",
        "price": "¥500–1,500",
        "mustOrder": "冷ざる荞麦或热天妇罗荞麦",
        "reason": "荞麦香清爽，车站与商店街常见。"
      },
      {
        "id": "sample3_5",
        "name": "烤鸡串",
        "category": "居酒屋小食",
        "nearText": "市场、商店街与车站周边",
        "price": "¥180–450/串",
        "mustOrder": "鸡腿葱串、鸡皮，盐味或酱汁",
        "reason": "炭火香明显，可在居酒屋配饭或小酌。"
      },
      {
        "id": "sample3_6",
        "name": "章鱼烧",
        "category": "街头小吃",
        "nearText": "市场、商店街与车站周边",
        "price": "¥500–900",
        "mustOrder": "章鱼烧配柴鱼片、海苔粉",
        "reason": "外层微脆、内馅很烫；稍凉后食用。"
      },
      {
        "id": "sample3_7",
        "name": "鳗鱼饭",
        "category": "日式主菜",
        "nearText": "市场、商店街与车站周边",
        "price": "¥2,500–6,000",
        "mustOrder": "蒲烧鳗鱼重",
        "reason": "酱烧甜香，价格随鳗鱼等级和店铺而变。"
      },
      {
        "id": "sample3_8",
        "name": "鲷鱼烧",
        "category": "街头甜点",
        "nearText": "市场、商店街与车站周边",
        "price": "¥200–450",
        "mustOrder": "红豆馅或卡仕达鲷鱼烧",
        "reason": "外皮烤香，内馅热；浅草商店街常见。"
      }
    ]
  },
  rome: {
    city: "罗马 · Rome", country: "意大利", currency: "€", centerCoords: { lat: 41.9028, lng: 12.4964 },
    spots: [
      spot("rome_colosseum", "斗兽场、古罗马广场与帕拉蒂尼山", "Colosseum, Roman Forum & Palatine Hill", "3–4 小时", "成人标准联票 €18（斗兽场 + 古罗马广场 + 帕拉蒂尼山；预约时段制）", "古罗马遗址", "三处遗址适合连游，建议预留半天；夏季无遮阴路段多，带水并穿防滑鞋。", { lat: 41.8902, lng: 12.4922 }, "开门首批或傍晚前；避开正午硬光", "从斗兽场外侧 Via Nicola Salvi 观景台取全景；进入遗址后仅在开放步道拍摄。", [makePose("拱门纵深", "站在开放步道边缘，以连续拱门作引导线。", "罗马斗兽场 拱门 拍照姿势"), makePose("遗址剪影", "傍晚让人物靠画面一侧，保留斗兽场外轮廓。", "罗马斗兽场 日落 拍照")]),
      spot("rome_pantheon", "万神殿", "Pantheon", "45–75 分钟", "成人 €7；18–25 岁优惠票 €2；首周日等免费日以官方规则为准", "古典建筑", "留意周末/宗教活动安排；穹顶天窗会随天气改变室内光线。", { lat: 41.8986, lng: 12.4769 }, "上午较易避开广场人潮", "在 Piazza della Rotonda 广场外围取建筑正面，勿阻挡入口队伍。", [makePose("穹顶仰拍", "入内后站在边缘仰拍穹顶与天窗，遵守现场摄影规则。", "罗马万神殿 穹顶 拍照"), makePose("广场留影", "在广场边缘取半身像，让柱廊完整入镜。", "万神殿 罗马 旅行照")]),
      spot("rome_trevi", "特雷维喷泉（许愿池）", "Trevi Fountain", "30–50 分钟", "广场外圈可免费参观；进入喷泉近景内圈非居民 €2（每日 09:00–22:00）", "巴洛克喷泉", "热门时段常拥挤，清晨更好停留；不要下水或坐在喷泉边缘。", { lat: 41.9009, lng: 12.4833 }, "清晨；夜间灯光亮起后也适合拍摄", "站在广场边缘用广角拍完整雕塑群，勿在楼梯和人流出口停留。", [makePose("喷泉同框", "从侧边取景并留出雕塑层次，避开他人正面特写。", "特雷维喷泉 罗马 拍照姿势"), makePose("硬币回眸", "按当地习俗从肩后抛硬币，先确认周边空间安全。", "罗马许愿池 旅行拍照")]),
      spot("rome_vatican", "梵蒂冈博物馆与西斯廷礼拜堂", "Vatican Museums & Sistine Chapel", "3–4 小时", "成人 €20；官网免排队预约另加 €5（至 2026-12-31；2027-01-01 起票价 €22）", "世界级馆藏", "先确认开放日与入场时段；西斯廷礼拜堂内禁止拍照，遵从工作人员要求。", { lat: 41.9065, lng: 12.4536 }, "选择较早预约时段；馆内不使用闪光灯", "博物馆庭院可拍建筑细节；馆内仅在允许拍摄的展区取景。", [makePose("螺旋楼梯", "在允许拍照的位置从高处俯拍楼梯曲线，不堵塞通道。", "梵蒂冈博物馆 螺旋楼梯 拍照"), makePose("庭院建筑", "利用庭院拱廊形成框景，人物靠边站立。", "梵蒂冈博物馆 庭院 旅行照")]),
      spot("rome_basilica", "圣彼得大教堂与圣彼得广场", "St. Peter's Basilica & Square", "1.5–3 小时", "教堂入内通常免费但需安检；登穹顶另收费，按官方信息确认", "宗教建筑", "入内须遵守着装要求并预留安检排队时间；礼拜期间保持安静。", { lat: 41.9022, lng: 12.4539 }, "清晨入场排队相对少；广场傍晚光线柔和", "广场柱廊外侧拍摄整体透视，留出礼拜和安检通道。", [makePose("柱廊对称", "从广场中心轴线拍摄柱廊，但不要停留在安检队列中。", "圣彼得广场 对称构图"), makePose("穹顶远景", "从广场开阔处将方尖碑与穹顶一起纳入画面。", "圣彼得大教堂 罗马 旅行照")]),
      spot("rome_navona", "纳沃纳广场", "Piazza Navona", "45–90 分钟", "广场免费；教堂及展览开放情况另行确认", "广场与喷泉", "可与万神殿步行串联，广场餐厅价格差异较大，先看菜单再入座。", { lat: 41.8992, lng: 12.4731 }, "上午或日落前；午后广场人多", "从广场两端沿长轴拍三座喷泉与巴洛克立面。", [makePose("喷泉长轴", "沿广场长边取景，让喷泉和立面形成纵深。", "纳沃纳广场 喷泉 拍照"), makePose("街头生活", "在广场边缘抓拍艺人与建筑，不拍摄不愿入镜的人。", "纳沃纳广场 罗马 街拍")]),
      spot("rome_trastevere", "特拉斯提弗列区", "Trastevere", "2–3 小时", "街区免费；教堂与餐饮消费另计", "老城街巷", "适合傍晚散步和晚餐；巷道铺石不平，穿舒适鞋并注意夜间返程路线。", { lat: 41.8895, lng: 12.4692 }, "傍晚蓝调时刻；晚餐前巷内相对好走", "在小广场或巷口靠边拍街景，尊重居民住宅与私人空间。", [makePose("巷道纵深", "沿街巷一侧拍摄暖色墙面和路面纹理。", "特拉斯提弗列 罗马 街拍"), makePose("黄昏漫步", "自然步行经过广场，由同伴抓拍环境人像。", "Trastevere Rome travel photo")])
    ],
    foods: [
      {
        "id": "sample4_1",
        "name": "Carbonara",
        "category": "罗马意面",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "€12–20",
        "mustOrder": "guanciale、蛋黄、Pecorino 和黑胡椒",
        "reason": "不以奶油为传统核心，酱汁靠蛋与奶酪乳化。"
      },
      {
        "id": "sample4_2",
        "name": "Cacio e Pepe",
        "category": "罗马意面",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "€12–20",
        "mustOrder": "Pecorino Romano 与黑胡椒",
        "reason": "奶酪咸香配胡椒辛香，做法简单但浓郁。"
      },
      {
        "id": "sample4_3",
        "name": "Amatriciana",
        "category": "罗马意面",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "€12–20",
        "mustOrder": "咸猪颊肉、番茄和 Pecorino",
        "reason": "酸甜番茄衬出肉脂香，常配 bucatini。"
      },
      {
        "id": "sample4_4",
        "name": "Supplì 炸饭团",
        "category": "街头小吃",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "€2–5/个",
        "mustOrder": "番茄米饭和 mozzarella 芯",
        "reason": "外脆内软、掰开有拉丝；刚出锅时很烫。"
      },
      {
        "id": "sample4_5",
        "name": "Pizza al taglio",
        "category": "切片披萨",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "按重量计价",
        "mustOrder": "土豆迷迭香或番茄马苏里拉",
        "reason": "蓬松有嚼劲，点餐前先确认每公斤价格。"
      },
      {
        "id": "sample4_6",
        "name": "Saltimbocca alla Romana",
        "category": "传统主菜",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "€18–28",
        "mustOrder": "小牛肉、火腿与鼠尾草",
        "reason": "咸香带草本气息，餐馆菜单和份量有差异。"
      },
      {
        "id": "sample4_7",
        "name": "Carciofi alla Romana",
        "category": "时令菜",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "€8–16",
        "mustOrder": "薄荷、蒜和橄榄油炖朝鲜蓟",
        "reason": "春季常见、口感绵软；先确认当季供应。"
      },
      {
        "id": "sample4_8",
        "name": "Maritozzo",
        "category": "意式甜点",
        "nearText": "传统 trattoria、面包店或熟食店",
        "price": "€3–7",
        "mustOrder": "夹鲜奶油的软面包",
        "reason": "奶油丰厚，适合搭配浓缩咖啡分享。"
      }
    ]
  }
};

async function buildFallbackData(cityName, reason) {
  const aliases = [
    ["新加坡", ["新加坡", "singapore"]],
    ["西安", ["西安", "xian", "xi'an", "xi-an"]],
    ["东京", ["东京", "tokyo"]],
    ["rome", ["罗马", "rome", "roma"]]
  ];
  const key = aliases.find(([, names]) => names.some((name) => cityName.toLowerCase().includes(name)))?.[0];
  if (key) {
    return {
      ...normalizeGuide(FALLBACKS[key], cityName),
      isFallback: true,
      fallbackNotice: `当前使用${key}离线参考数据（${reason}）。门票、营业时间及预约规则请以景点官方信息为准。`
    };
  }

  try {
    const guide = await buildOpenDataFallback(cityName);
    return {
      ...guide,
      isFallback: true,
      fallbackNotice: `Gemini 暂不可用（${reason}）。以下为按城市位置检索的附近百科地标参考；游玩时长为估算，门票、营业时间及预约请查官方信息。`
    };
  } catch (error) {
    return {
      city: cityName, country: "", currency: "", centerCoords: { lat: 0, lng: 0 },
      spots: [], foods: [], isFallback: true,
      fallbackNotice: `暂时无法生成${cityName}攻略：Gemini 不可用（${reason}），备用地理资料源也未返回结果（${error.message}）。请稍后重试。`
    };
  }
}

async function fetchJson(url, timeoutMs = 6000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": "WarmTrip travel planner/1.0", "Accept": "application/json" },
      signal: controller.signal
    });
    if (!response.ok) throw new Error(`data source returned HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

async function buildOpenDataFallback(cityName) {
  const normalizedInput = normalizePlaceName(cityName);
  const alias = CITY_ALIASES.find((entry) => entry.aliases.some((name) => normalizePlaceName(name) === normalizedInput));
  const pieces = cityName.split(/[，,]/).map((part) => part.trim()).filter(Boolean);
  const requestedName = pieces[0] || cityName;
  const countryHint = pieces.length > 1 ? pieces[pieces.length - 1] : alias?.country;
  const searchName = alias?.query || requestedName;
  const languages = alias ? ["en", "zh"] : ["zh", "en"];
  const geocodeCandidates = [];
  for (const language of languages) {
    const geocodeUrl = "https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(searchName) + "&count=20&format=json&language=" + language;
    const geocode = await fetchJson(geocodeUrl);
    geocodeCandidates.push(...(geocode?.results || []));
    if (geocodeCandidates.length && alias) break;
  }
  const normalizedSearch = normalizePlaceName(searchName);
  const normalizedCountryHint = normalizePlaceName(countryHint);
  let place = geocodeCandidates.map((candidate) => {
    const candidateName = normalizePlaceName(candidate.name);
    const candidateCountry = normalizePlaceName(candidate.country);
    let score = Number(candidate.population || 0) / 1000000;
    if (candidateName === normalizedSearch) score += 10000;
    else if (candidateName.startsWith(normalizedSearch) || normalizedSearch.startsWith(candidateName)) score += 5000;
    if (normalizedCountryHint && (candidateCountry === normalizedCountryHint || candidateCountry.includes(normalizedCountryHint))) score += 20000;
    if (/^PPLC$/.test(candidate.feature_code || "")) score += 250;
    return { candidate, score };
  }).sort((a, b) => b.score - a.score)[0]?.candidate;
  if (!place) {
    const nominatimUrl = "https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&accept-language=zh-CN&limit=5&q=" + encodeURIComponent(cityName);
    const osmPlaces = await fetchJson(nominatimUrl, 8000);
    const osmPlace = Array.isArray(osmPlaces) ? osmPlaces.sort((a, b) => Number(b.importance || 0) - Number(a.importance || 0))[0] : null;
    if (osmPlace) {
      const address = osmPlace.address || {};
      place = {
        name: osmPlace.name || address.city || address.town || address.village || cityName,
        country: String(address.country || "").split(";")[0],
        admin1: String(address.state || address.region || address.county || "").split(";")[0],
        country_code: String(address.country_code || "").toUpperCase(),
        latitude: Number(osmPlace.lat), longitude: Number(osmPlace.lon), population: 0
      };
    }
  }
  if (!place) throw new Error("could not locate this city; try its Chinese or English name");

  let wikiHost = "https://zh.wikipedia.org";
  let geoUrl = wikiHost + "/w/api.php?format=json&origin=*&action=query&list=geosearch&gscoord=" + place.latitude + "%7C" + place.longitude + "&gsradius=10000&gslimit=100";
  let geo = await fetchJson(geoUrl);
  let nearby = geo?.query?.geosearch || [];
  if (!nearby.length) {
    wikiHost = "https://en.wikipedia.org";
    geoUrl = wikiHost + "/w/api.php?format=json&origin=*&action=query&list=geosearch&gscoord=" + place.latitude + "%7C" + place.longitude + "&gsradius=10000&gslimit=100";
    geo = await fetchJson(geoUrl);
    nearby = geo?.query?.geosearch || [];
  }
  if (!nearby.length) throw new Error("no nearby encyclopedia landmarks were found");

  const excluded = /station|railway|railroad|metro|bus stop|street|road|avenue|highway|district|neighborhood|suburb|line|disambiguation|siege|fire|war|revolution|olympic|accident|association|central bank|headquarters|company|football club|university|hospital|airport|shopping mall|hotel|embassy|office|bureau|agency|united nations|attack|terrorism|bombing|massacre|murder|shooting|assassination|crash|incident|disaster|county|province|prefecture|region|ward|slum|车站|地铁|公交|街道|公路|线路|铁路|鐵路|行政区|行政區|消歧义|医院|学校|购物中心|商场|社区|住宅区|路口|站|站点|卫生院|大火|火灾|围城战|圍城|战争|革命|奥运会|事件|事故|袭击|襲擊|恐怖|爆炸|炸弹|爆炸案|屠杀|空难|谋杀|刺杀|协会|協會|銀行|银行|总部|公司|办事处|辦事處|联合国|聯合國|足球俱乐部|大学|郡|縣|县|省|州|机场|贫民窟|貧民窟/i;
  const attractionSignal = /museum|palace|temple|cathedral|church|mosque|castle|fort|memorial|monument|tower|park|garden|plaza|square|bridge|theatre|theater|gallery|library|market|opera|aquarium|zoo|waterfall|beach|mountain|cave|old town|historic|heritage|ruins|parliament buildings|博物馆|公园|寺|教堂|教会|清真寺|城堡|纪念碑|广场|塔|桥|花园|宫|古城|遗址|大教堂|市场|美术馆|剧院|歌剧院|动物园|水族馆|陵|瀑布|沙滩|海滩|古迹|议会大厦/i;
  const candidates = nearby.filter((item) => {
    const title = normalizePlaceName(item.title);
    return !excluded.test(item.title) && title !== normalizePlaceName(place.name) && title !== normalizePlaceName(place.country) && title !== normalizePlaceName(place.admin1);
  });
  const selected = candidates.slice().sort((a, b) => {
    const aScore = (attractionSignal.test(a.title) ? 1000 : 0) - Number(a.dist || 0) / 1000;
    const bScore = (attractionSignal.test(b.title) ? 1000 : 0) - Number(b.dist || 0) / 1000;
    return bScore - aScore;
  }).slice(0, 10);
  if (!selected.length) selected.push(...nearby.slice(0, 10));
  const ids = selected.map((item) => item.pageid).join("|");
  const detailUrl = wikiHost + "/w/api.php?format=json&origin=*&action=query&prop=extracts%7Cdescription&exintro=1&explaintext=1&exchars=500&pageids=" + ids;
  const detail = await fetchJson(detailUrl);
  const pages = detail?.query?.pages || {};
  const spots = selected.map((item, index) => {
    const page = pages[item.pageid] || {};
    const title = String(item.title || "");
    const description = String(page.extract || page.description || item.title || "").replace(/\s+/g, " ").slice(0, 360);
    const category = /museum|gallery|博物馆|美术馆/i.test(title) ? "博物馆" : /temple|shrine|church|mosque|寺|庙|神社|教堂|清真寺/i.test(title) ? "宗教建筑" : /park|garden|公园|花园/i.test(title) ? "公园绿地" : /castle|palace|fort|城堡|宫|城墙/i.test(title) ? "历史建筑" : "城市地标";
    const query = `${place.name} ${title} 拍照姿势`;
    return {
      id: `wiki_${item.pageid || index + 1}`, name: title, enName: title,
      rating: "参考资料", duration: /museum|博物馆|gallery/i.test(title) ? "1.5–3 小时" : "约 1–2 小时",
      ticket: "门票及预约：请查景点官方信息", tag: category,
      highlight: description || `位于${place.name}附近的百科地标。建议出发前确认是否对外开放。`,
      coords: { lat: finiteNumber(item.lat), lng: finiteNumber(item.lon) }, defaultSelected: false,
      sourceUrl: `${wikiHost}/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`,
      photoGuide: {
        bestTime: "建议上午或日落前前往；具体开放时间请查官方公告",
        cameraSpot: "选择不阻塞通行且允许拍摄的位置；遵循现场摄影规定。",
        poses: [
          { title: "地标同框", desc: "人物放在画面一侧，保留建筑轮廓与环境信息。", likesText: "查看搜索热度", searchQuery: query, refUrl: searchUrl(query) },
          { title: "自然漫步", desc: "沿公共步道缓步前行，由同伴抓拍环境与人物。", likesText: "查看搜索热度", searchQuery: `${place.name} ${title} 旅行拍照`, refUrl: searchUrl(`${place.name} ${title} 旅行拍照`) }
        ]
      }
    };
  });

  const foodSearchUrl = wikiHost + "/w/api.php?format=json&origin=*&action=query&list=search&srlimit=12&srsearch=" + encodeURIComponent(`${place.name} ${place.admin1 || place.country || ""} 特色菜 小吃`);
  const foodSearch = await fetchJson(foodSearchUrl);
  const foodResults = (foodSearch?.query?.search || []).filter((item) => { const title = String(item.title || ""); if (/film|album|song|novel|football|politics|election|culture|文化|航空|旅游|学院|车站|地铁|市$|省$|区$|县$/i.test(title)) return false; if ([place.name, place.admin1].filter(Boolean).some((name) => title.includes(name)) && !/菜|小吃|面|麵|饭|飯|餃|饺|包|粥|肉|饼|餅|酱|醬|汤|湯|烧|燒|火鍋|火锅|粽|卷|food|cuisine|dish|noodle|dumpling|rice|soup|meat|cake|pie|stew|roast/i.test(title)) return false; return /菜|小吃|面|麵|饭|飯|餃|饺|包|粥|肉|饼|餅|酱|醬|汤|湯|烧|燒|火鍋|火锅|粽|卷|food|cuisine|dish|noodle|dumpling|rice|soup|meat|cake|pie|stew|roast/i.test(title); }).slice(0, 5);
  const foods = foodResults.map((item, index) => ({
    id: `wiki_food_${index + 1}`, name: item.title, category: "本地菜系与小吃资料",
    nearText: `${place.name}市区；请按所选景点查找附近门店`, price: "按店家菜单为准",
    mustOrder: "查看当地菜单与当季供应", reason: "按当地菜系与小吃检索到的百科条目，可作寻找线索；具体菜品、价格及营业信息请向店家核实。"
  }));
  const cuisineByCountry = {
    IS: ["冰岛羊肉汤 Kjötsúpa", "冰岛热狗 Pylsa", "Skyr 冰岛酸奶"],
    KE: ["Nyama choma 烤肉", "Ugali 玉米糊", "Sukuma wiki 炒羽衣甘蓝"],
    FR: ["法式洋葱汤", "可颂与法棍", "可丽饼 Crêpe"],
    IT: ["当地手工意面", "披萨与烩饭", "Gelato 意式冰淇淋"],
    GB: ["Fish and chips 炸鱼薯条", "英式早餐", "Scones 奶油司康"],
    US: ["当地 BBQ 烤肉", "区域风味汉堡", "农夫市集时令甜点"],
    CA: ["Poutine 肉汁奶酪薯条", "枫糖点心", "当地熏肉三明治"],
    MX: ["Tacos 墨西哥玉米饼", "Tamales 玉米粽", "Pozole 玉米炖汤"],
    BR: ["Feijoada 黑豆炖肉", "Pão de queijo 芝士面包", "Açaí 巴西莓碗"],
    AR: ["Asado 烤肉", "Empanadas 馅饼", "Dulce de leche 焦糖奶酱甜点"],
    JP: ["当地拉面", "寿司与海鲜丼", "季节和果子"],
    CN: ["当地面食", "地方小吃", "时令家常菜"],
    KR: ["韩式烤肉", "拌饭 Bibimbap", "街头年糕 Tteokbokki"],
    TH: ["Pad Thai 泰式炒河粉", "冬阴功汤", "芒果糯米饭"],
    VN: ["Phở 越南河粉", "Bánh mì 越南法棍", "越南春卷"],
    IN: ["当地咖喱与烤饼", "Biryani 香料饭", "Masala dosa 香料薄饼"],
    SG: ["海南鸡饭", "叻沙 Laksa", "沙爹 Satay"],
    MY: ["椰浆饭 Nasi lemak", "叻沙 Laksa", "沙爹 Satay"],
    TR: ["烤肉 Döner/Kebab", "土耳其烤肉串", "Baklava 果仁蜜饼"],
    EG: ["Koshari 埃及杂烩饭", "Ful medames 蚕豆", "埃及烤饼"],
    ZA: ["Bunny chow 咖喱面包", "Braai 南非烧烤", "Bobotie 香料肉派"],
    AU: ["肉派 Meat pie", "Flat white 澳白咖啡", "Lamington 巧克力椰丝蛋糕"],
    NZ: ["Hāngī 毛利土炉料理", "Fish and chips 炸鱼薯条", "Pavlova 蛋白霜甜点"],
    DE: ["德国香肠", "椒盐卷饼 Brezel", "当地啤酒馆传统菜"],
    ES: ["Tapas 西班牙小食", "Paella 海鲜饭", "Churros 吉事果"],
    PT: ["Pastel de nata 葡式蛋挞", "Bacalhau 鳕鱼料理", "烤沙丁鱼"],
    GR: ["Moussaka 穆萨卡", "Souvlaki 希腊烤肉串", "希腊沙拉"],
    NL: ["Stroopwafel 焦糖华夫饼", "荷兰鲱鱼", "炸肉丸 Bitterballen"],
    AE: ["阿拉伯烤肉", "Machboos 香料饭", "椰枣与阿拉伯咖啡"],
    MA: ["塔吉锅 Tagine", "库斯库斯 Couscous", "薄荷茶与当地糕点"]
  };
  const countryNames = { IS: "冰岛", KE: "肯尼亚", FR: "法国", IT: "意大利", GB: "英国", US: "美国", CA: "加拿大", MX: "墨西哥", BR: "巴西", AR: "阿根廷", JP: "日本", CN: "中国", KR: "韩国", TH: "泰国", VN: "越南", IN: "印度", SG: "新加坡", MY: "马来西亚", TR: "土耳其", EG: "埃及", ZA: "南非", AU: "澳大利亚", NZ: "新西兰", DE: "德国", ES: "西班牙", PT: "葡萄牙", GR: "希腊", NL: "荷兰", AE: "阿联酋", MA: "摩洛哥" };
  if (cuisineByCountry[place.country_code]) {
    foods.length = 0;
    cuisineByCountry[place.country_code].forEach((dish, index) => foods.push({
      id: `country_food_${index + 1}`, name: dish, category: "当地菜系参考",
      nearText: `${place.name}市区；按行程选择附近餐馆或市场`, price: "按店家菜单为准",
      mustOrder: dish, reason: `常见于${countryNames[place.country_code] || place.country || "当地"}饮食文化；具体做法、价格和供应情况以店家当日菜单为准。`
    }));
  }
  if (!foods.length) foods.push({
    id: "local_food_search", name: `${place.name}本地料理与市场`, category: "当地饮食参考",
    nearText: `${place.name}市区`, price: "按店家菜单为准", mustOrder: "到当地市场或餐馆查看当日菜单",
    reason: "备用资料源未找到可靠店名；建议按景点附近搜索本地市场和传统料理，避免使用虚构店铺信息。"
  });

  return normalizeGuide({
    city: `${place.name}${place.admin1 ? ` · ${place.admin1}` : ""}`,
    country: countryNames[place.country_code] || place.country || "", currency: place.country_code === "CN" || place.country_code === "JP" ? "¥" : "",
    centerCoords: { lat: finiteNumber(place.latitude), lng: finiteNumber(place.longitude) }, spots, foods
  }, cityName);
}

