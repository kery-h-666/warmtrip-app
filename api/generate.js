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

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "服务器尚未配置 GEMINI_API_KEY 环境变量，请在 Vercel 后台 Settings -> Environment Variables 中添加。"
    });
  }

  const { city } = req.body || {};
  if (!city || typeof city !== "string" || !city.trim()) {
    return res.status(400).json({ error: "请提供有效的目的地城市名称" });
  }

  const prompt = `你是一个专业的高性价比旅行规划师。请利用联网搜索，为目的地【${city.trim()}】生成一份适合 2 日游玩的旅行攻略 JSON 数据。
要求：
1. 选出 6-8 个最值得去的代表性景点，合理分配到 day: 1 和 day: 2（每天 3-4 个，按当天合理地理顺路顺序排列）。
2. 每个景点必须提供真实准确的经纬度坐标（coords.lat 和 coords.lng），以便前端计算点间真实距离。
3. 提供 4-5 家当地高性价比地道美食（避开高价游客坑店），注明人均价格、必点菜及距离哪个景点最近（nearSpotId 必须严格对应 spots 数组中的某个 id）。
4. 每个景点提供详细的拍照指南（bestTime 最佳光线、cameraSpot 避人群机位、poses 包含 2-3 个具体动作指令）。
5. 严格按照以下 JSON Schema 输出，不要包含任何 Markdown 代码块标记或多余解释文字：
{
  "city": "城市中文名 · 英文名",
  "country": "所属国家",
  "currency": "当地货币符号如 € 或 ¥ 或 $ 或 £ 或 RM",
  "centerCoords": { "lat": 0.0, "lng": 0.0 },
  "spots": [
    {
      "id": "英文唯一短id",
      "day": 1,
      "name": "景点中文名",
      "enName": "景点英文名",
      "rating": "4.9",
      "duration": "1.5h",
      "ticket": "门票价格参考",
      "tag": "2-4字标签",
      "highlight": "一句话核心看点与避坑提示",
      "coords": { "lat": 0.0, "lng": 0.0 },
      "defaultSelected": true,
      "photoGuide": {
        "bestTime": "最佳拍摄时间与光线",
        "cameraSpot": "具体机位位置描述",
        "poses": [
          { "title": "动作名称", "desc": "具体动作与构图指导" }
        ]
      }
    }
  ],
  "foods": [
    {
      "id": "food_1",
      "name": "餐厅或小吃店名",
      "category": "美食类型",
      "nearSpotId": "对应某个spot的id",
      "nearText": "距某景点步行X分钟",
      "price": "人均价格区间",
      "mustOrder": "必点招牌菜",
      "reason": "高性价比推荐理由"
    }
  ]
}`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`;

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
      return res.status(upstreamRes.status).json({
        error: errBody?.error?.message || `上游 Gemini API 错误 (${upstreamRes.status})`
      });
    }

    const data = await upstreamRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      return res.status(502).json({ error: "模型未返回有效文本内容" });
    }

    const cleanedJson = rawText.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    const parsed = JSON.parse(cleanedJson);

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({
      error: `生成攻略时发生异常: ${err.message}`
    });
  }
}
