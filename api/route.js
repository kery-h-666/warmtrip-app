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

  const points = Array.isArray(body.points) ? body.points.slice(0, 12).map((point) => ({
    lat: Number(point?.lat),
    lng: Number(point?.lng)
  })) : [];
  if (points.length < 2 || points.some((point) => !Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180)) {
    return res.status(400).json({ error: "At least two valid coordinates are required" });
  }

  const straightDistances = points.slice(1).map((point, index) => haversineMeters(points[index], point));
  try {
    const coordinates = points.map((point) => `${point.lng},${point.lat}`).join(";");
    const url = `https://router.project-osrm.org/route/v1/driving/${coordinates}?overview=false&steps=false&alternatives=false`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    let data;
    try {
      const response = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
      if (!response.ok) throw new Error(`Routing returned HTTP ${response.status}`);
      data = await response.json();
    } finally {
      clearTimeout(timer);
    }
    const legs = data?.code === "Ok" && Array.isArray(data.routes?.[0]?.legs) ? data.routes[0].legs : null;
    if (!legs || legs.length !== points.length - 1) throw new Error("No road route was found");
    return res.status(200).json({
      distanceSource: "OpenStreetMap road network",
      legs: legs.map((leg, index) => ({
        fromIndex: index,
        toIndex: index + 1,
        distanceMeters: Number(leg.distance) || straightDistances[index],
        straightDistanceMeters: straightDistances[index],
        durationSeconds: Number(leg.duration) || null,
        roadDistanceAvailable: true
      }))
    });
  } catch {
    return res.status(200).json({
      distanceSource: "Straight-line estimate",
      legs: straightDistances.map((distanceMeters, index) => ({
        fromIndex: index,
        toIndex: index + 1,
        distanceMeters,
        straightDistanceMeters: distanceMeters,
        durationSeconds: null,
        roadDistanceAvailable: false
      }))
    });
  }
}

function haversineMeters(a, b) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = radians(b.lat - a.lat);
  const longitudeDelta = radians(b.lng - a.lng);
  const x = Math.sin(latitudeDelta / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

