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

  const prompt = `你是一个专业的高性价比旅行规划师。请利用联网搜索，为目的地【${trimmedCity}】生成一份适合 2 日游玩的旅行攻略 JSON 数据。
要求：
1. 选出 6-8 个最值得去的代表性景点，合理分配到 day: 1 和 day: 2（每天 3-4 个，按当天合理地理顺路顺序排列）。
2. 每个景点必须提供真实准确的经纬度坐标（coords.lat 和 coords.lng），以便前端计算点间真实距离。
3. 提供 4-5 家当地高性价比地道美食（避开高价游客坑店），注明人均价格、必点菜及距离哪个景点最近（nearSpotId 必须严格对应 spots 数组中的某个 id）。
4. 每个景点提供详细的拍照指南（bestTime 最佳光线、cameraSpot 避人群机位、poses 包含 2-3 个具体动作指令）。
5. 严格按照以下 JSON Schema 输出，不要包含任何 Markdown 代码块标记或多余解释文字：
{"city": "城市中文名 · 英文名", "country": "所属国家", "currency": "当地货币符号如 € 或 ¥ 或 $ 或 £ 或 RM", "centerCoords": { "lat": 0.0, "lng": 0.0 }, "spots": [{"id": "英文唯一短id", "day": 1, "name": "景点中文名", "enName": "景点英文名", "rating": "4.9", "duration": "1.5h", "ticket": "门票价格参考", "tag": "2-4字标签", "highlight": "一句话核心看点与避坑提示", "coords": { "lat": 0.0, "lng": 0.0 }, "defaultSelected": true, "photoGuide": {"bestTime": "最佳拍摄时间与光线", "cameraSpot": "具体机位位置描述", "poses": [{ "title": "动作名称", "desc": "具体动作与构图指导" }] } } ], "foods": [{"id": "food_1", "name": "餐厅或小吃店名", "category": "美食类型", "nearSpotId": "对应某个spot的id", "nearText": "距某景点步行X分钟", "price": "人均价格区间", "mustOrder": "必点招牌菜", "reason": "高性价比推荐理由" } ] }`;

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
          temperature: 0.3,
          responseMimeType: "application/json"
        }
      })
    });

    if (!upstreamRes.ok) {
      const errBody = await upstreamRes.json().catch(() => ({}));
      const errMsg = errBody?.error?.message || `上游 Gemini API 错误 (${upstreamRes.status})`;
      return res.status(200).json(buildFallbackData(trimmedCity, errMsg));
    }

    const data = await upstreamRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return res.status(200).json(buildFallbackData(trimmedCity, "模型未返回有效文本内容"));
    }

    const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    const parsed = JSON.parse(cleanedJson);
    return res.status(200).json({ ...parsed, isFallback: false });
  } catch (err) {
    return res.status(200).json(buildFallbackData(trimmedCity, `生成攻略时发生异常: ${err.message}`));
  }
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
          day: 1,
          name: "鱼尾狮公园",
          enName: "Merlion Park",
          rating: "4.8",
          duration: "1.0h",
          ticket: "免费",
          tag: "城市地标",
          highlight: "滨海湾标志性打卡点，清晨光线柔和且人较少",
          coords: { lat: 1.2868, lng: 103.8545 },
          defaultSelected: true,
          photoGuide: {
            bestTime: "上午 08:00-09:30 或傍晚日落前",
            cameraSpot: "鱼尾狮雕像侧后方亲水平台，将 Marina Bay Sands 纳入背景",
            poses: [
              { title: "借位互动", desc: "侧身站位做出用手接水或托举姿势，镜头略微仰拍" },
              { title: "滨海漫步", desc: "沿水岸自然向前走，抓拍发丝与海风感" }
            ]
          }
        },
        {
          id: "sg_gardens",
          day: 1,
          name: "滨海湾花园",
          enName: "Gardens by the Bay",
          rating: "4.9",
          duration: "2.0h",
          ticket: "户外免费 / 温室另收费",
          tag: "超级树",
          highlight: "擎天树丛与夜间灯光秀极具未来感，建议留到傍晚",
          coords: { lat: 1.2816, lng: 103.8636 },
          defaultSelected: true,
          photoGuide: {
            bestTime: "18:30-20:00 蓝调时刻与亮灯时段",
            cameraSpot: "擎天树林中央广场低角度仰拍，保留树冠层次",
            poses: [
              { title: "仰望构图", desc: "站在树群下方微微抬头看树冠，突出空间纵深" },
              { title: "背影氛围", desc: "走入步道中央回眸一笑，让灯光成为虚化光斑" }
            ]
          }
        },
        {
          id: "sg_chinatown",
          day: 2,
          name: "牛车水",
          enName: "Chinatown",
          rating: "4.7",
          duration: "1.5h",
          ticket: "免费",
          tag: "南洋风情",
          highlight: "骑楼街区与熟食中心密集，适合边逛边吃地道小吃",
          coords: { lat: 1.2833, lng: 103.8443 },
          defaultSelected: true,
          photoGuide: {
            bestTime: "上午 09:30-11:00 阳光斜照骑楼廊柱",
            cameraSpot: "丁加奴街或史密斯街街口，利用彩色骑楼立面做对称框景",
            poses: [
              { title: "廊柱倚靠", desc: "轻靠骑楼立柱站立，一脚前伸拉长线条" },
              { title: "街角抓拍", desc: "提着帆布袋走过斑马线或街边招牌前" }
            ]
          }
        },
        {
          id: "sg_haji_lane",
          day: 2,
          name: "哈芝巷",
          enName: "Haji Lane",
          rating: "4.7",
          duration: "1.5h",
          ticket: "免费",
          tag: "文艺小巷",
          highlight: "壁画涂鸦与独立买手店集中，适合拍色彩丰富的街拍",
          coords: { lat: 1.3008, lng: 103.8585 },
          defaultSelected: true,
          photoGuide: {
            bestTime: "下午 16:00-17:30 巷道阴影较少时",
            cameraSpot: "小巷中段使用 1x 或 2x 人像焦段，压缩涂鸦墙背景",
            poses: [
              { title: "墙面互动", desc: "侧身面对彩绘墙，自然看向镜头或侧方" },
              { title: "轻松倚靠", desc: "站在小店门口台阶上，双手自然插兜或拿饮品" }
            ]
          }
        }
      ],
      foods: [
        {
          id: "food_1",
          name: "天天海南鸡饭（麦士威熟食中心）",
          category: "地道南洋菜",
          nearSpotId: "sg_chinatown",
          nearText: "距牛车水步行约 5 分钟",
          price: "S$5 - S$8",
          mustOrder: "海南鸡饭",
          reason: "鸡肉滑嫩、油饭香气足，熟食中心性价比高"
        },
        {
          id: "food_2",
          name: "亚坤咖椰吐司",
          category: "早餐 / 下午茶",
          nearSpotId: "sg_chinatown",
          nearText: "距牛车水步行约 4 分钟",
          price: "S$4 - S$7",
          mustOrder: "咖椰吐司套餐配半熟蛋",
          reason: "酥脆吐司夹香甜咖椰与黄油，搭配半熟蛋是经典吃法"
        },
        {
          id: "food_3",
          name: "老巴刹熟食中心沙爹摊",
          category: "烧烤 / 夜市",
          nearSpotId: "sg_merlion",
          nearText: "距鱼尾狮公园步行约 8 分钟",
          price: "S$10 - S$18",
          mustOrder: "鸡肉/牛肉沙爹拼盘",
          reason: "傍晚出摊氛围热闹，花生酱浓郁适合分食"
        }
      ]
    }
  };

  const matchedKey = Object.keys(presets).find((k) => cityName.includes(k));
  if (matchedKey) {
    return {
      ...presets[matchedKey],
      isFallback: true,
      fallbackNotice: `当前为配额兜底模式（${reason}），已展示预设攻略。`
    };
  }

  return {
    city: `${cityName}`,
    country: "目的地参考",
    currency: "¥",
    centerCoords: { lat: 31.2304, lng: 121.4737 },
    spots: [
      {
        id: "spot_1",
        day: 1,
        name: `${cityName}核心地标`,
        enName: `${cityName} Landmark`,
        rating: "4.8",
        duration: "2.0h",
        ticket: "视景点而定",
        tag: "必打卡",
        highlight: `首次到访 ${cityName} 建议优先安排的核心地标，建议错峰前往`,
        coords: { lat: 31.2304, lng: 121.4737 },
        defaultSelected: true,
        photoGuide: {
          bestTime: "上午 08:30-10:00 或日落前 1 小时",
          cameraSpot: "地标正前方广场开阔处，保留完整建筑与人物比例",
          poses: [
            { title: "经典站姿", desc: "自然站立面向镜头，微侧身显利落" },
            { title: "景别互动", desc: "走动抓拍或与标志性建筑同框" }
          ]
        }
      },
      {
        id: "spot_2",
        day: 2,
        name: `${cityName}文化街区`,
        enName: `${cityName} Cultural District`,
        rating: "4.7",
        duration: "2.0h",
        ticket: "免费",
        tag: "慢逛街区",
        highlight: "适合步行探索当地小店、咖啡馆与市井生活节奏",
        coords: { lat: 31.235, lng: 121.48 },
        defaultSelected: true,
        photoGuide: {
          bestTime: "下午 15:30-17:00 光线柔和时段",
          cameraSpot: "街区转角或特色门头对面，利用街景层次做背景",
          poses: [
            { title: "随性漫步", desc: "边走边看侧方景物，自然抓拍神态" },
            { title: "探店打卡", desc: "在特色小店门口侧身停留拍摄" }
          ]
        }
      }
    ],
    foods: [
      {
        id: "food_1",
        name: `${cityName}本地特色餐馆`,
        category: "地道美食",
        nearSpotId: "spot_1",
        nearText: "距核心地标步行约 6 分钟",
        price: "视当地消费而定",
        mustOrder: "当地招牌特色菜",
        reason: "优先选择本地人常去的社区或老字号餐馆，避开景区高价店"
      }
    ],
    isFallback: true,
    fallbackNotice: `当前为配额兜底模式（${reason}），已生成基础攻略框架。`
  };
}
