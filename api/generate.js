const SEARCH_BASE = "https://www.xiaohongshu.com/search_result?keyword=";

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

  const prompt = `Create a practical travel guide for ${JSON.stringify(city)}. Return 8-10 real candidate attractions and 5-6 locally known, good-value foods. Write concise but specific Chinese descriptions. For each attraction include realistic coordinates, visit duration, ticket price (state when price/booking must be checked), opening-time/photo-light advice, a specific camera position, and two photo poses. For each pose return title, actionable desc, and searchQuery. Do not invent social-media post URLs or like counts. Keep ids unique. Return ONLY valid JSON with this shape: {"city":"","country":"","currency":"","centerCoords":{"lat":0,"lng":0},"spots":[{"id":"spot_1","name":"","enName":"","rating":"4.8","duration":"2h","ticket":"","tag":"","highlight":"","coords":{"lat":0,"lng":0},"defaultSelected":false,"photoGuide":{"bestTime":"","cameraSpot":"","poses":[{"title":"","desc":"","searchQuery":""}]}}],"foods":[{"id":"food_1","name":"","category":"","nearText":"","price":"","mustOrder":"","reason":""}]}. Use reliable, specific information. Do not include placeholder venues or generic descriptions.`;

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
    if (!rawText) return res.status(200).json(buildFallbackData(city, "Gemini returned an empty response"));
    const parsed = JSON.parse(rawText.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, ""));
    const result = normalizeGuide(parsed, city);
    if (!result.spots.length) return res.status(200).json(buildFallbackData(city, "Gemini response contained no attractions"));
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
      duration: String(spot.duration || "待确认"), ticket: String(spot.ticket || "以官方信息为准"),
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
    price: String(food.price || "价格以店家为准"), mustOrder: String(food.mustOrder || ""),
    reason: String(food.reason || "")
  })) : [];
  return {
    city: String(data.city || requestedCity), country: String(data.country || ""),
    currency: String(data.currency || ""), centerCoords: data.centerCoords || { lat: 0, lng: 0 }, spots, foods
  };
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
      spot("sg_gardens", "滨海湾花园", "Gardens by the Bay", "2–3 小时", "户外花园免费；温室/观景设施另购票，成人票价与展览以官网为准", "超级树", "可先看云雾林与花穹，再到超级树区域；夜间灯光秀时段请查当天官网。", { lat: 1.2816, lng: 103.8636 }, "日落前后；夜间灯光秀拍剪影", "超级树丛中央步道低机位仰拍，留意人流并勿站在步道中央停留。", [makePose("仰望树冠", "站在树影边缘抬头，人物放在画面下三分之一。", "滨海湾花园 超级树 拍照"), makePose("灯光剪影", "蓝调时刻背对镜头，利用灯光轮廓拍全身剪影。", "滨海湾花园 夜景 剪影拍照")]),
      spot("sg_chinatown", "牛车水与麦士威熟食中心", "Chinatown & Maxwell Food Centre", "1.5–2.5 小时", "街区免费；熟食自费", "骑楼街区", "麦士威适合午餐，天天海南鸡饭常排队；可顺逛佛牙寺、宝塔街与安祥山。", { lat: 1.2833, lng: 103.8443 }, "上午 09:00–11:00 骑楼光影较柔和", "宝塔街骑楼一侧取景，让廊柱形成纵深；避开店门及行人动线。", [makePose("骑楼纵深", "站在廊柱侧边向街口望，利用连续柱列引导视线。", "新加坡 牛车水 骑楼 街拍"), makePose("熟食中心生活感", "手持饮料或餐盘自然交流，抓拍用餐日常。", "麦士威熟食中心 美食 拍照")]),
      spot("sg_kampong", "甘榜格南与哈芝巷", "Kampong Gelam & Haji Lane", "1–2 小时", "街区免费；清真寺请遵守访客着装与开放规定", "彩色街巷", "哈芝巷壁画与独立小店集中；避开周末午后拥挤时段，参观苏丹清真寺注意礼仪。", { lat: 1.3021, lng: 103.8594 }, "工作日 16:00 后斜光较柔和", "巷口斜拍壁画和店面，保持店铺入口畅通。", [makePose("彩墙侧身", "身体侧向彩绘墙，留出墙面图案作为背景。", "哈芝巷 彩墙 街拍姿势"), makePose("巷道行走", "沿巷道慢走并看向橱窗，摄影师用长焦压缩街景。", "甘榜格南 哈芝巷 街拍")]),
      spot("sg_sentosa", "圣淘沙海滨步道", "Sentosa", "半天起", "岛上公共区域免费；景点/缆车等另购票", "海岛休闲", "圣淘沙范围较大，先确定海滩或具体付费景点；查官方交通与营业时间。", { lat: 1.2494, lng: 103.8303 }, "日出或日落前一小时", "海岸线边缘取景，避免逆光时脸部过暗。", [makePose("海边回望", "沿水线行走，回望镜头并让海平线保持水平。", "圣淘沙 海边 拍照姿势"), makePose("棕榈树前景", "站在棕榈树阴影边缘，利用前景框出海面。", "圣淘沙 海岛 人像构图")])
    ],
    foods: [
      { id: "sg_food1", name: "天天海南鸡饭（麦士威）", category: "海南鸡饭", nearText: "麦士威熟食中心；建议避开午餐高峰", price: "约 S$5–10，按份量及菜单为准", mustOrder: "海南鸡饭，可搭配甘蔗汁", reason: "新加坡代表性熟食中心料理；排队时间和摊位营业日先确认。" },
      { id: "sg_food2", name: "麦士威熟食中心", category: "熟食中心", nearText: "牛车水步行可达", price: "多数单品约 S$5–15，依摊位而异", mustOrder: "粥、鸡饭、豆花等按当日摊位选择", reason: "同一处可尝多种本地小吃，适合多人分食；备现金或确认付款方式。" },
      { id: "sg_food3", name: "老巴刹 Satay Street", category: "沙爹与熟食", nearText: "滨海湾金融区附近；夜间摊位为主", price: "约 S$10–25，依份量及摊位为准", mustOrder: "鸡肉/牛肉沙爹与花生酱", reason: "适合晚餐体验露天熟食氛围，先确认当晚开放摊位。" },
      { id: "sg_food4", name: "亚坤咖椰吐司", category: "南洋早餐", nearText: "市区多处分店", price: "约 S$5–10，依套餐为准", mustOrder: "咖椰吐司、半熟蛋与 kopi", reason: "方便快速的本地早餐组合，可按行程找就近门店。" }
    ]
  },
  西安: {
    city: "西安 · Xi'an", country: "中国", currency: "¥", centerCoords: { lat: 34.2367, lng: 108.9536 },
    spots: [
      spot("xa_terracotta", "秦始皇帝陵博物院（兵马俑）", "Emperor Qinshihuang's Mausoleum Site Museum", "3–5 小时", "成人票价格及预约规则以博物院官方售票公告为准", "世界遗产", "建议预约上午时段，先看一、二、三号坑再参观陈列；从市区往返需预留交通时间。", { lat: 34.3841, lng: 109.2785 }, "开馆后尽早入场，人少时更易看清陶俑细节", "一号坑观众通道外围用中长焦拍俑阵层次，遵守馆内摄影规定。", [makePose("俑阵纵深", "人物靠画面一侧，利用俑阵排列形成纵深，勿倚靠展柜。", "兵马俑 博物馆 拍照构图"), makePose("遗址留影", "在允许拍照的公共区域侧身回望入口，不使用闪光灯。", "西安 兵马俑 旅行拍照")]),
      spot("xa_citywall", "西安城墙（永宁门段）", "Xi'an City Wall", "2–3 小时", "需购票；骑行/观光车另收费，价格以官方渠道为准", "古城墙", "建议从永宁门登城，步行或骑行一段即可；傍晚可同时拍城墙与城内街景。", { lat: 34.2565, lng: 108.9471 }, "日落前一小时至亮灯后", "永宁门城楼与垛口之间选开阔安全位置，避开骑行路线。", [makePose("垛口远眺", "站在垛口侧边望向城内，人物不要攀爬或坐上墙体。", "西安城墙 永宁门 拍照姿势"), makePose("城楼剪影", "蓝调时刻站在城楼前留出屋檐轮廓，曝光压低一点。", "西安城墙 夜景 人像")]),
      spot("xa_museum", "陕西历史博物馆", "Shaanxi History Museum", "2.5–4 小时", "通常需实名预约；免费票/特展票规则以官方公告为准", "历史馆藏", "热门时段名额紧张，先预约再安排行程；提前查看展厅开放和临时闭馆信息。", { lat: 34.2367, lng: 108.953 }, "上午入馆；拍摄规则以各展厅标识为准", "馆外台阶或庭院选择简洁背景；馆内勿使用闪光灯并遵守展品限制。", [makePose("馆外建筑", "利用建筑线条作背景，人物放在画面边缘。", "陕西历史博物馆 建筑 拍照"), makePose("展馆侧影", "在允许拍摄的区域自然看展，避免拍摄其他游客。", "陕西历史博物馆 旅行照片")]),
      spot("xa_dayanta", "大雁塔与大慈恩寺", "Giant Wild Goose Pagoda", "1.5–2.5 小时", "寺院/登塔可能需购票；价格与开放时间以现场及官方公告为准", "唐风地标", "可先入寺了解建筑布局，再到广场拍塔；音乐喷泉时间会随季节调整，出发前核对。", { lat: 34.2229, lng: 108.9642 }, "清晨或日落前；夜景亮灯后拍剪影", "南广场轴线取景，避开喷泉开放时的拥挤区域。", [makePose("塔影对称", "站在广场轴线上稍靠前景，保持塔身垂直。", "西安 大雁塔 对称构图"), makePose("唐风回眸", "以塔作背景，侧身回望并让画面保留广场空间。", "大雁塔 唐风 拍照姿势")]),
      spot("xa_huimin", "回民街与洒金桥", "Muslim Quarter & Sajinqiao", "2–3 小时", "街区免费；餐饮自费", "市井美食", "回民街适合初访，洒金桥更偏本地小吃街；尊重清真饮食习惯，认准店家菜单。", { lat: 34.2634, lng: 108.9382 }, "早餐或傍晚；夜市繁忙时注意保管随身物品", "鼓楼周边街口或巷道边缘拍摄，避免挡住摊位和行人。", [makePose("巷口生活感", "站在巷道边看向摊位，利用招牌与灯光做背景。", "西安 洒金桥 街拍"), makePose("小吃手持照", "手持刚买的小吃，在店铺外侧快速拍摄，不在通道停留。", "西安 回民街 美食拍照")])
    ],
    foods: [
      { id: "xa_food1", name: "子午路张记肉夹馍", category: "肉夹馍", nearText: "市区多处分店，按当日行程查就近店", price: "约 ¥15–30，依门店为准", mustOrder: "腊汁肉夹馍、凉皮", reason: "经典组合，建议错开午餐高峰并核对分店营业时间。" },
      { id: "xa_food2", name: "洒金桥老米家泡馍", category: "牛羊肉泡馍", nearText: "洒金桥一带，建议现场确认营业", price: "约 ¥25–50，按份量为准", mustOrder: "牛/羊肉泡馍", reason: "可体验掰馍与本地吃法；清真店铺请尊重饮食规范。" },
      { id: "xa_food3", name: "魏家凉皮", category: "凉皮与快餐", nearText: "市区多家分店", price: "约 ¥15–35，依套餐为准", mustOrder: "凉皮、肉夹馍或冰峰", reason: "门店覆盖广、出餐快，适合行程间隙简单用餐。" },
      { id: "xa_food4", name: "老孙家饭庄", category: "陕菜/泡馍", nearText: "钟楼商圈有门店，先查分店", price: "约 ¥40–100，依点单为准", mustOrder: "牛羊肉泡馍、葫芦鸡", reason: "老字号餐馆，适合坐下来尝经典陕菜；菜单和价格以门店为准。" }
    ]
  },
  东京: {
    city: "东京 · Tokyo", country: "日本", currency: "¥", centerCoords: { lat: 35.6812, lng: 139.7671 },
    spots: [
      spot("tk_sensoji", "浅草寺与仲见世通", "Sensoji & Nakamise", "1.5–2.5 小时", "寺院境内免费；宝藏门/本堂开放时间以官方公告为准", "下町文化", "清晨可避开仲见世人潮；参拜礼仪与摄影限制请遵循现场指示。", { lat: 35.7148, lng: 139.7967 }, "08:00 前后人少；傍晚灯笼亮起", "雷门斜对面广场侧边取全景，勿停留在主通道中心。", [makePose("雷门广角", "站在雷门侧边，将灯笼和门楼完整纳入画面。", "浅草寺 雷门 拍照姿势"), makePose("仲见世街景", "沿商店街边缘取景，用连续屋檐形成透视线。", "浅草 仲见世 街拍姿势")]),
      spot("tk_shibuya", "涩谷十字路口与 SHIBUYA SKY", "Shibuya Crossing & SHIBUYA SKY", "2–3 小时", "路口免费；SHIBUYA SKY 需预约购票，票价按时段/官方售票页为准", "城市天际线", "观景台热门日落时段常售罄，提前预约；屋顶可能因天气临时关闭。", { lat: 35.6595, lng: 139.7005 }, "日落前入场至蓝调时刻", "十字路口可在公共人行道或周边合法观景点拍摄；勿进入车道。", [makePose("俯瞰车流", "在观景区按工作人员规定拍摄，利用斑马线几何线条。", "涩谷十字路口 拍照构图"), makePose("城市剪影", "日落时人物靠栏杆站侧身，保留地平线与城市灯光。", "SHIBUYA SKY 日落 拍照")]),
      spot("tk_meiji", "明治神宫", "Meiji Jingu", "1.5–2 小时", "境内参拜免费；明治神宫博物馆另收费，开放时间以官网为准", "森林参道", "参道步行较长，保持安静；神社仪式区域请尊重禁拍提示。", { lat: 35.6764, lng: 139.6993 }, "上午光线柔和、游客较少", "鸟居前外围留出参拜通道，拍摄时不倚靠或攀爬鸟居。", [makePose("鸟居纵深", "站在参道边缘，利用连续鸟居形成纵深。", "明治神宫 鸟居 拍照姿势"), makePose("林间漫步", "沿参道自然行走，摄影师从后方抓拍。", "明治神宫 森林 街拍")]),
      spot("tk_ueno", "上野公园与东京国立博物馆", "Ueno Park & Tokyo National Museum", "2–4 小时", "公园免费；博物馆常设展/特展票价与休馆日以官网为准", "公园博物馆", "博物馆建议预留半天并查休馆日；樱花季人流显著增加。", { lat: 35.7188, lng: 139.7713 }, "春季上午或秋季午后；室内摄影遵守馆规", "公园池畔步道侧面或博物馆外立面取景，避免阻挡通行。", [makePose("公园漫步", "沿池畔缓步并将水面留作前景。", "上野公园 不忍池 拍照姿势"), makePose("博物馆建筑", "站在台阶侧边，用建筑水平线构图。", "东京国立博物馆 建筑 拍照")]),
      spot("tk_tsukiji", "筑地场外市场", "Tsukiji Outer Market", "1.5–2.5 小时", "街区免费；餐饮购物自费，多数店铺上午营业", "市场美食", "尽量上午前往，店铺营业日各异；小巷狭窄，避免边走边拍影响通行。", { lat: 35.6654, lng: 139.7707 }, "上午 08:00–10:00", "在宽一些的巷口停步取景，不拍摄明确禁止拍照的店铺。", [makePose("市场烟火气", "拍摄摊位细节或餐点，先征得店家同意。", "筑地场外市场 美食拍照"), makePose("边走边逛", "在不拥挤的巷口短暂停留，侧身看向摊位。", "东京 筑地 市场街拍")])
    ],
    foods: [
      { id: "tk_food1", name: "筑地场外市场海鲜丼", category: "海鲜丼", nearText: "筑地场外市场；建议上午前往", price: "约 ¥1,500–3,500，依店铺/时令为准", mustOrder: "海鲜丼、玉子烧", reason: "摊店选择多，先比较菜单标价，注意个别店铺只收现金。" },
      { id: "tk_food2", name: "浅草老铺天妇罗/荞麦面", category: "下町料理", nearText: "浅草寺周边巷内可选", price: "约 ¥1,000–2,500，依店铺为准", mustOrder: "天丼或冷荞麦面", reason: "避开雷门正前方主街高峰，往支巷找午餐套餐。" },
      { id: "tk_food3", name: "涩谷立食荞麦面", category: "快速简餐", nearText: "涩谷站周边多店", price: "约 ¥500–1,200，按菜单为准", mustOrder: "天妇罗荞麦面或乌冬", reason: "出餐快、适合转场；注意站食店空间有限。" },
      { id: "tk_food4", name: "便利店饭团与炸鸡", category: "平价简餐", nearText: "全市便利店", price: "约 ¥300–900", mustOrder: "饭团、热食与季节甜品", reason: "适合赶车或预算餐；请在指定区域用餐并分类垃圾。" }
    ]
  }
};

async function buildFallbackData(cityName, reason) {
  const aliases = [
    ["新加坡", ["新加坡", "singapore"]],
    ["西安", ["西安", "xian", "xi'an", "xi-an"]],
    ["东京", ["东京", "tokyo"]]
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
  const geocodeBase = "https://geocoding-api.open-meteo.com/v1/search?name=" + encodeURIComponent(cityName) + "&count=10&format=json&language=";
  let geocode = await fetchJson(geocodeBase + "zh");
  if (!Array.isArray(geocode?.results) || !geocode.results.length) geocode = await fetchJson(geocodeBase + "en");
  const place = (geocode?.results || []).slice().sort((a, b) => (b.population || 0) - (a.population || 0))[0];
  if (!place) throw new Error("could not locate this city; try its Chinese or English name");

  let wikiHost = "https://zh.wikipedia.org";
  let geoUrl = wikiHost + "/w/api.php?format=json&origin=*&action=query&list=geosearch&gscoord=" + place.latitude + "%7C" + place.longitude + "&gsradius=10000&gslimit=50";
  let geo = await fetchJson(geoUrl);
  let nearby = geo?.query?.geosearch || [];
  if (!nearby.length) {
    wikiHost = "https://en.wikipedia.org";
    geoUrl = wikiHost + "/w/api.php?format=json&origin=*&action=query&list=geosearch&gscoord=" + place.latitude + "%7C" + place.longitude + "&gsradius=10000&gslimit=50";
    geo = await fetchJson(geoUrl);
    nearby = geo?.query?.geosearch || [];
  }
  if (!nearby.length) throw new Error("no nearby encyclopedia landmarks were found");

  const excluded = /station|railway|metro|bus stop|street|road|avenue|highway|district|neighborhood|suburb|line|disambiguation|siege|fire|war|revolution|olympic|accident|车站|地铁|公交|街道|公路|线路|行政区|消歧义|医院|学校|购物中心|商场|社区|住宅区|路口|站|站点|卫生院|大火|火灾|围城战|圍城|战争|革命|奥运会|事件|事故|纪念/i;
  const candidates = nearby.filter((item) => !excluded.test(item.title));
  const selected = (candidates.length >= 3 ? candidates : nearby).slice(0, 10);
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
  if (!foods.length) foods.push({
    id: "local_food_search", name: `${place.name}本地料理与市场`, category: "当地饮食参考",
    nearText: `${place.name}市区`, price: "按店家菜单为准", mustOrder: "到当地市场或餐馆查看当日菜单",
    reason: "备用资料源未找到可靠店名；建议按景点附近搜索本地市场和传统料理，避免使用虚构店铺信息。"
  });

  return normalizeGuide({
    city: `${place.name}${place.admin1 ? ` · ${place.admin1}` : ""}`,
    country: place.country || "", currency: place.country_code === "CN" || place.country_code === "JP" ? "¥" : "",
    centerCoords: { lat: finiteNumber(place.latitude), lng: finiteNumber(place.longitude) }, spots, foods
  }, cityName);
}
