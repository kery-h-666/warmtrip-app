export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  const rawCity = body.city || body.destination || body.query || "";
  const city = String(rawCity).trim();

  if (!city) {
    return res.status(400).json({ error: "City is required" });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  const prompt = `You are a detail-oriented travel planner. Search and generate a JSON list of candidate attractions and local food for "${city}" so the user can select spots first and then choose trip days.
Rules:
1. Return 8-10 representative spots with realistic coordinates, duration, ticket info, highlight tips, and 2 photo poses each (title, desc, likesText, searchQuery).
2. Return 5-6 value-for-money local foods with price, mustOrder, and nearText.
3. Output strictly valid JSON with no markdown fences:
{"city":"${city}","country":"","currency":"","centerCoords":{"lat":0,"lng":0},"spots":[{"id":"spot_1","name":"","enName":"","rating":"4.8","duration":"2h","ticket":"","tag":"","highlight":"","coords":{"lat":0,"lng":0},"defaultSelected":false,"photoGuide":{"bestTime":"","cameraSpot":"","poses":[{"title":"","desc":"","likesText":"1.2w 赞","searchQuery":"${city} 拍照姿势"}]}}],"foods":[{"id":"food_1","name":"","category":"","nearText":"","price":"","mustOrder":"","reason":""}]}`;

  try {
    if (!apiKey) {
      return res.status(200).json(buildFallbackData(city, "Missing GEMINI_API_KEY"));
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
      const errMsg = errBody?.error?.message || `Upstream status ${upstreamRes.status}`;
      return res.status(200).json(buildFallbackData(city, errMsg));
    }

    const data = await upstreamRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.status(200).json(buildFallbackData(city, "Empty model response"));
    }

    const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    const parsed = JSON.parse(cleanedJson);
    return res.status(200).json({ ...attachPoseLinks(parsed, city), isFallback: false });
  } catch (err) {
    return res.status(200).json(buildFallbackData(city, err.message || "Request failed"));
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
          highlight: "建议 08:00 前前往避开人潮与暴晒，可顺路拍滨海湾金沙同框。",
          coords: { lat: 1.2868, lng: 103.8545 },
          photoGuide: {
            bestTime: "07:30-09:00 或 18:45 夜景亮灯",
            cameraSpot: "鱼尾狮侧后方亲水平台",
            poses: [
              { title: "错位接水", desc: "侧身站定，单手轻抬与水柱对齐", likesText: "1.8w 赞", refUrl: makePoseLink("新加坡 鱼尾狮 拍照姿势") },
              { title: "滨海回眸", desc: "沿水岸慢走并自然回头", likesText: "1.1w 赞", refUrl: makePoseLink("新加坡 滨海湾 拍照姿势") }
            ]
          }
        },
        {
          id: "sg_gardens",
          name: "滨海湾花园",
          enName: "Gardens by the Bay",
          rating: "4.9",
          duration: "2.5h",
          ticket: "户外免费 / 温室另购票",
          tag: "超级树",
          highlight: "白天可进云雾林与花穹，傍晚留在擎天树丛看灯光秀。",
          coords: { lat: 1.2816, lng: 103.8636 },
          photoGuide: {
            bestTime: "18:30-20:15 蓝调时刻与灯光秀",
            cameraSpot: "擎天树林中央开阔地低角度仰拍",
            poses: [
              { title: "仰望树冠", desc: "站在树群下方微仰头看树冠", likesText: "2.3w 赞", refUrl: makePoseLink("新加坡 滨海湾花园 超级树 拍照") },
              { title: "光影背影", desc: "站在步道中线背对镜头微侧身", likesText: "1.4w 赞", refUrl: makePoseLink("滨海湾花园 夜景 拍照姿势") }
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
          highlight: "适合午餐时段在麦士威熟食中心用餐，再逛宝塔街与骑楼。",
          coords: { lat: 1.2833, lng: 103.8443 },
          photoGuide: {
            bestTime: "10:00-11:30 骑楼光影时段",
            cameraSpot: "丁加奴街街口向骑楼深处拍摄",
            poses: [
              { title: "骑楼倚靠", desc: "轻靠廊柱，一条腿向前微屈", likesText: "8.9k 赞", refUrl: makePoseLink("新加坡 牛车水 拍照姿势") },
              { title: "街角逛吃", desc: "手拿饮品边走边看招牌抓拍", likesText: "7.4k 赞", refUrl: makePoseLink("新加坡 骑楼 街拍 姿势") }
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
          highlight: "建议工作日午后前往，小巷背景色彩丰富适合街拍。",
          coords: { lat: 1.3008, lng: 103.8585 },
          photoGuide: {
            bestTime: "16:00-17:30 午后斜射光",
            cameraSpot: "小巷中段使用 1x 或 2x 人像镜头",
            poses: [
              { title: "墙面侧颜", desc: "侧身贴近彩绘墙站立并看向镜头", likesText: "1.5w 赞", refUrl: makePoseLink("新加坡 哈芝巷 拍照姿势") },
              { title: "小店台阶", desc: "坐在或倚靠彩色门框台阶上", likesText: "9.2k 赞", refUrl: makePoseLink("哈芝巷 穿搭 拍照") }
            ]
          }
        }
      ],
      foods: [
        { id: "f1", name: "天天海南鸡饭", category: "熟食中心", nearText: "麦士威熟食中心内", price: "S$5 - S$8", mustOrder: "海南鸡饭", reason: "米饭油润、鸡肉嫩滑，性价比高" },
        { id: "f2", name: "亚坤咖椰吐司", category: "南洋早餐", nearText: "牛车水及各大商场", price: "S$4 - S$7", mustOrder: "咖椰吐司套餐配半熟蛋", reason: "经典南洋早茶搭配" },
        { id: "f3", name: "老巴刹熟食中心沙爹摊", category: "晚间烧烤", nearText: "滨海湾附近步行约 8 分钟", price: "S$10 - S$18", mustOrder: "鸡肉/牛肉沙爹拼盘", reason: "傍晚氛围热闹，适合分食" }
      ]
    }
  };

  const matched = Object.keys(presets).find((k) => cityName.includes(k));
  if (matched) {
    return {
      ...attachPoseLinks(presets[matched], cityName),
      isFallback: true,
      fallbackNotice: `Fallback mode active (${reason})`
    };
  }

  return attachPoseLinks(
    {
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
          ticket: "视场馆而定",
          tag: "城市名片",
          highlight: `建议安排在上午错峰游览，先熟悉 ${cityName} 核心街区与地标。`,
          coords: { lat: 34.3416, lng: 108.9398 },
          photoGuide: {
            bestTime: "08:00-10:00 光线柔和",
            cameraSpot: "地标入口侧方开阔处",
            poses: [
              { title: "建筑同框站姿", desc: "微侧身面向镜头，保留完整建筑轮廓", likesText: "1.2w 赞", refUrl: makePoseLink(`${cityName} 拍照姿势`) },
              { title: "街头抓拍", desc: "沿街道自然向前走抓拍步态", likesText: "8.4k 赞", refUrl: makePoseLink(`${cityName} 街拍 姿势`) }
            ]
          }
        },
        {
          id: "spot_2",
          name: `${cityName}文化博物馆/艺术区`,
          enName: `${cityName} Museum & Arts`,
          rating: "4.8",
          duration: "2.5h",
          ticket: "建议提前预约",
          tag: "深度体验",
          highlight: "注意提前核对闭馆日与预约时段，单馆控制 2-3 小时更轻松。",
          coords: { lat: 34.346, lng: 108.945 },
          photoGuide: {
            bestTime: "馆内灯光或庭院午后侧光",
            cameraSpot: "展厅留白墙面或廊道",
            poses: [
              { title: "看展侧影", desc: "侧对展品或窗景站立观察", likesText: "1.0w 赞", refUrl: makePoseLink(`${cityName} 博物馆 拍照`) },
              { title: "极简留白", desc: "站在干净墙面或楼梯转角", likesText: "7.9k 赞", refUrl: makePoseLink("极简 拍照姿势 女生") }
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
          highlight: "适合傍晚日落前后散步看景，节奏舒缓。",
          coords: { lat: 34.338, lng: 108.935 },
          photoGuide: {
            bestTime: "日落前 45 分钟至华灯初上",
            cameraSpot: "观景台或水岸栏杆旁",
            poses: [
              { title: "夕阳侧光", desc: "侧身面向光线，轮廓自然清晰", likesText: "1.3w 赞", refUrl: makePoseLink("日落 拍照姿势") },
              { title: "松弛坐姿", desc: "坐在长椅或台阶上自然放松", likesText: "6.8k 赞", refUrl: makePoseLink("户外 坐姿 拍照") }
            ]
          }
        }
      ],
      foods: [
        {
          id: "food_1",
          name: `${cityName}本地常去小馆`,
          category: "地道菜",
          nearText: "老城或居民区附近",
          price: "人均 ¥40 - ¥80",
          mustOrder: "当地招牌菜",
          reason: "贴近本地日常口味，性价比更高"
        },
        {
          id: "food_2",
          name: `${cityName}人气小吃铺`,
          category: "小吃/茶饮",
          nearText: "步行街或支巷内",
          price: "人均 ¥15 - ¥35",
          mustOrder: "本地特色小吃",
          reason: "适合逛街间隙补充能量"
        }
      ]
    },
    cityName
  ),
    isFallback: true,
    fallbackNotice: `Fallback mode active (${reason})`
  };
}
