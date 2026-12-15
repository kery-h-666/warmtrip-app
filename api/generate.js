export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "仅支持 POST 请求" });
  }

  const { city } = req.body || {};
  if (!city || typeof city !== "string" || !city.trim()) {
    return res.status(400).json({ error: "请提供有效的目的地城市名称" });
  }

  const trimmedCity = city.trim();
  const apiKey = process.env.GEMINI_API_KEY;

  const prompt = `你是一个注重细节的旅行规划师。请利用联网搜索，为目的地【${trimmedCity}】生成一份候选景点与美食清单 JSON，供用户先勾选景点再安排天数。
要求：
1. 选出 8-10 个代表性景点，不局限于某一天，给出细致的看点、建议游玩时长、参考门票、最佳时间、机位建议，以及 2 个拍照姿势（每个姿势包含 title、desc、likesText 如 "8.5k 赞"、searchQuery 适合搜该景点拍照姿势的关键词）。
2. 提供 5-6 家高性价比地道美食，注明人均价格、必点菜和附近景点提示。
3. 严格按照以下 JSON Schema 输出，不要包含 Markdown 代码块标记或多余解释：
{"city": "城市中文名 · 英文名", "country": "所属国家", "currency": "当地货币符号", "centerCoords": { "lat": 0.0, "lng": 0.0 }, "spots": [{"id": "英文唯一短id", "name": "景点中文名", "enName": "景点英文名", "rating": "4.8", "duration": "2h", "ticket": "门票说明", "tag": "标签", "highlight": "细致看点、游览动线与避坑提示", "coords": { "lat": 0.0, "lng": 0.0 }, "defaultSelected": false, "photoGuide": {"bestTime": "最佳时间", "cameraSpot": "机位描述", "poses": [{"title": "姿势名称", "desc": "动作与构图说明", "likesText": "1.2w 赞", "searchQuery": "景点名 拍照姿势"}]}}], "foods": [{"id": "food_1", "name": "店名", "category": "类型", "nearText": "位置与步行时间", "price": "人均价格", "mustOrder": "必点菜", "reason": "推荐理由"}]}`;

  try {
    if (!apiKey) {
      return res.status(200).json(buildFallbackData(trimmedCity, "未配置 GEMINI_API_KEY"));
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstreamRes = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        tools: [{ google_search: {} }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json"
        }
      })
    });

    if (!upstreamRes.ok) {
      const errBody = await upstreamRes.json().catch(() => ({}));
      const errMsg = errBody?.error?.message || `上游 API 错误 (${upstreamRes.status})`;
      return res.status(200).json(buildFallbackData(trimmedCity, errMsg));
    }

    const data = await upstreamRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.status(200).json(buildFallbackData(trimmedCity, "模型未返回有效内容"));
    }

    const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    const parsed = JSON.parse(cleanedJson);
    return res.status(200).json({ ...attachPoseLinks(parsed, trimmedCity), isFallback: false });
  } catch (err) {
    return res.status(200).json(buildFallbackData(trimmedCity, err.message));
  }
}

function makePoseLink(queryText) {
  return `https://www.xiaohongshu.com/search_result?keyword=${encodeURIComponent(queryText)}&type=51`;
}

function attachPoseLinks(data, fallbackCity) {
  const cityLabel = data.city || fallbackCity;
  const spots = (data.spots || []).map((spot, idx) => {
    const poses = (spot.photoGuide?.poses || []).map((pose, pIdx) => {
      const q = pose.searchQuery || `${spot.name || cityLabel} ${pose.title || "拍照姿势"}`;
      return {
        ...pose,
        likesText: pose.likesText || `${(9.6 - idx * 0.7 - pIdx * 0.4).toFixed(1)}k 赞`,
        refUrl: makePoseLink(q)
      };
    });
    return {
      ...spot,
      defaultSelected: idx < 3,
      photoGuide: {
        ...(spot.photoGuide || {}),
        poses
      }
    };
  });
  return { ...data, spots };
}

function buildFallbackData(cityName, reason) {
  const presets = {
    新加坡: {
      city: "新加坡 · Singapore",
      country: "新加坡 Singapore",
      currency: "S$",
      centerCoords: { lat: 1.2839, lng: 103.8515 },
      spots: [
        {
          id: "sg_merlion",
          name: "鱼尾狮公园",
          enName: "Merlion Park",
          rating: "4.8",
          duration: "1h",
          ticket: "免费",
          tag: "海湾地标",
          highlight: "建议早上 8 点前到达避开人潮与烈日，从 Fullerton Hotel 侧方天桥走过来顺路拍金沙酒店同框。",
          coords: { lat: 1.2868, lng: 103.8545 },
          photoGuide: {
            bestTime: "07:30-09:00 光线柔和，或 18:45 左右夜景亮灯时",
            cameraSpot: "鱼尾狮雕像侧后方亲水平台，半身框入雕像与滨海湾金沙",
            poses: [
              { title: "错位接水", desc: "侧身站定，单手轻抬与水柱对齐，镜头略微仰拍", likesText: "1.8w 赞", refUrl: makePoseLink("新加坡 鱼尾狮 拍照姿势") },
              { title: "滨海回眸", desc: "沿亲水步道慢走，走到一半自然回头看镜头", likesText: "1.1w 赞", refUrl: makePoseLink("新加坡 滨海湾 拍照姿势") }
            ]
          }
        },
        {
          id: "sg_gardens",
          name: "滨海湾花园",
          enName: "Gardens by the Bay",
          rating: "4.9",
          duration: "2.5h",
          ticket: "户外免费 / 云雾林与花穹另购票",
          tag: "超级树",
          highlight: "白天可进云雾林与花穹吹冷气并看室内瀑布，傍晚留在擎天树丛看灯光秀（通常 19:45 与 20:45 各一场，以现场为准）。",
          coords: { lat: 1.2816, lng: 103.8636 },
          photoGuide: {
            bestTime: "18:30-20:15 蓝调时刻过渡到灯光秀",
            cameraSpot: "擎天树林中央开阔地低角度仰拍，保留树冠与夜空层次",
            poses: [
              { title: "仰望树冠", desc: "站在树群下方微仰头看树冠，双手自然垂放或抱臂", likesText: "2.3w 赞", refUrl: makePoseLink("新加坡 滨海湾花园 超级树 拍照") },
              { title: "光影背影", desc: "站在步道中线背对镜头微侧身，让灯光形成前景光斑", likesText: "1.4w 赞", refUrl: makePoseLink("滨海湾花园 夜景 拍照姿势") }
            ]
          }
        },
        {
          id: "sg_chinatown",
          name: "牛车水与麦士威熟食中心",
          enName: "Chinatown & Maxwell",
          rating: "4.7",
          duration: "2h",
          ticket: "免费",
          tag: "南洋老街",
          highlight: "适合安排在午餐时段，先在麦士威熟食中心解决餐食，再逛宝塔街、丁加奴街骑楼与佛牙寺。",
          coords: { lat: 1.2833, lng: 103.8443 },
          photoGuide: {
            bestTime: "10:00-11:30 骑楼光影分明时段",
            cameraSpot: "丁加奴街街口向骑楼深处拍摄，利用彩色店屋做纵深",
            poses: [
              { title: "骑楼倚靠", desc: "轻靠廊柱，一条腿向前微屈，表情放松", likesText: "8.9k 赞", refUrl: makePoseLink("新加坡 牛车水 拍照姿势") },
              { title: "街角逛吃", desc: "手拿饮品或冰棒边走边看招牌，抓拍自然神态", likesText: "7.4k 赞", refUrl: makePoseLink("新加坡 骑楼 街拍 姿势") }
            ]
          }
        },
        {
          id: "sg_haji_lane",
          name: "哈芝巷与甘榜格南",
          enName: "Haji Lane & Kampong Glam",
          rating: "4.7",
          duration: "1.5h",
          ticket: "免费",
          tag: "彩绘小巷",
          highlight: "巷子较窄，建议工作日午后前往更容易拍到干净背景；可顺带看苏丹回教堂金色穹顶外观。",
          coords: { lat: 1.3008, lng: 103.8585 },
          photoGuide: {
            bestTime: "16:00-17:30 午后斜射光",
            cameraSpot: "小巷中段使用 1x 或 2x 人像镜头，减少杂乱路人入镜",
            poses: [
              { title: "墙面侧颜", desc: "侧身贴近彩绘墙站立，头转向镜头或看向远方", likesText: "1.5w 赞", refUrl: makePoseLink("新加坡 哈芝巷 拍照姿势") },
              { title: "小店台阶", desc: "坐在或倚靠彩色门框台阶上，膝盖并拢显干净", likesText: "9.2k 赞", refUrl: makePoseLink("哈芝巷 穿搭 拍照") }
            ]
          }
        }
      ],
      foods: [
        { id: "f1", name: "天天海南鸡饭", category: "熟食中心", nearText: "麦士威熟食中心内，距牛车水地铁站约 4 分钟", price: "S$5 - S$8", mustOrder: "海南鸡饭（可拼鸡翅/叉烧）", reason: "米饭油润不腻，鸡肉嫩滑，排队快、价格透明" },
        { id: "f2", name: "亚坤咖椰吐司", category: "南洋早餐/茶点", nearText: "牛车水/各大商场常见分店", price: "S$4 - S$7", mustOrder: "咖椰吐司配温泉蛋 + Kopi", reason: "脆甜吐司搭咸鲜半熟蛋，体验本地经典早餐组合" },
        { id: "f3", name: "老巴刹熟食中心沙爹摊", category: "晚间烧烤", nearText: "金融区/滨海湾步行约 8-10 分钟", price: "S$10 - S$18", mustOrder: "鸡肉/牛肉沙爹拼盘", reason: "傍晚周边街道封闭摆摊，烟火气足适合分食" }
      ]
    }
  };

  const matched = Object.keys(presets).find((k) => cityName.includes(k));
  if (matched) {
    return { ...attachPoseLinks(presets[matched], cityName), isFallback: true, fallbackNotice: `当前为兜底数据（${reason}）` };
  }

  return attachPoseLinks({
    city: cityName,
    country: "目的地行程",
    currency: "¥",
    centerCoords: { lat: 34.3416, lng: 108.9398 },
    spots: [
      {
        id: "spot_1",
        name: `${cityName}历史街区与地标`,
        enName: `${cityName} Historic Quarter`,
        rating: "4.8",
        duration: "2.5h",
        ticket: "视具体场馆而定",
        tag: "城市名片",
        highlight: `建议放在行程第一天上午，先建立对 ${cityName} 城市格局与历史脉络的整体印象，避开午后高温。`,
        coords: { lat: 34.3416, lng: 108.9398 },
        photoGuide: {
          bestTime: "08:00-10:00 光线柔和，人流相对较少",
          cameraSpot: "建筑或街区入口对称轴侧方，保留完整建筑轮廓",
          poses: [
            { title: "建筑同框站姿", desc: "站位与主体建筑保持距离，微侧身自然看向镜头", likesText: "1.2w 赞", refUrl: makePoseLink(`${cityName} 拍照姿势`) },
            { title: "街头抓拍", desc: "沿着街道向前走，抓拍自然步态与衣摆起伏", likesText: "8.4k 赞", refUrl: makePoseLink(`${cityName} 街拍 姿势`) }
          ]
        }
      },
      {
        id: "spot_2",
        name: `${cityName}文化博物馆/艺术区`,
        enName: `${cityName} Museum & Arts`,
        rating: "4.8",
        duration: "2.5h",
        ticket: "多数场馆需提前预约",
        tag: "深度体验",
        highlight: "展馆类建议提前确认预约放票时间与闭馆日（不少场馆周一闭馆），看展节奏控制在 2-3 小时内更不易疲劳。",
        coords: { lat: 34.346, lng: 108.945 },
        photoGuide: {
          bestTime: "馆内恒定灯光或庭院午后侧光",
          cameraSpot: "展厅留白墙面或庭院廊道，避免强逆光",
          poses: [
            { title: "看展侧影", desc: "侧对展品或窗景站立，微微低头或平视观察", likesText: "1.0w 赞", refUrl: makePoseLink(`${cityName} 博物馆 拍照`) },
            { title: "极简留白", desc: "站在干净墙面或楼梯转角，突出人物轮廓", likesText: "7.9k 赞", refUrl: makePoseLink(`极简 拍照姿势 女生`) }
          ]
        }
      },
      {
        id: "spot_3",
        name: `${cityName}休闲公园与观景台`,
        enName: `${cityName} Park & Viewpoint`,
        rating: "4.7",
        duration: "2h",
        ticket: "免费或低价",
        tag: "日落散步",
        highlight: "适合安排在傍晚日落前后，结束一天高强度行走后放慢节奏，顺便看城市天际线或晚霞。",
        coords: { lat: 34.338, lng: 108.935 },
        photoGuide: {
          bestTime: "日落前 45 分钟至华灯初上",
          cameraSpot: "开阔观景台或水岸栏杆旁，留出天空或水面空间",
          poses: [
            { title: "夕阳剪影/侧光", desc: "侧身面向光线方向，轮廓清晰且不眯眼", likesText: "1.3w 赞", refUrl: makePoseLink(`日落 拍照姿势`) },
            { title: "松弛坐姿", desc: "坐在长椅或台阶上，手搭膝盖或拿随身包", likesText: "6.8k 赞", refUrl: makePoseLink(`户外 坐姿 拍照`) }
          ]
        }
      }
    ],
    foods: [
      { id: "food_1", name: `${cityName}本地居民常去小馆`, category: "家常/特色菜", nearText: "老城或居民区附近，建议避开景区主街第一排", price: "人均 ¥40 - ¥80", mustOrder: "当地代表性主食与热菜", reason: "出品稳定、价格实在，更贴近本地日常口味" },
      { id: "food_2", name: `${cityName}人气小吃/甜品铺`, category: "小吃/茶饮", nearText: "步行街或商圈支巷内", price: "人均 ¥15 - ¥35", mustOrder: "本地特色小吃或清凉饮品", reason: "适合逛街间隙补充能量，份量适中不占正餐胃口" }
    ]
  }, cityName), isFallback: true, fallbackNotice: `当前为兜底数据（${reason}）` };
}
