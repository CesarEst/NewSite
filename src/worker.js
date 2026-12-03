// Seattle Sky Worker.
// Static files in ./public are served by Cloudflare before this code runs, so this
// Worker only sees requests that don't match a file, such as /api/card.

const TCGDEX = "https://api.tcgdex.net/v2/en";
const TYPES = ["Grass", "Fire", "Water", "Lightning", "Psychic", "Fighting", "Darkness", "Metal", "Dragon", "Fairy", "Colorless"];
const CACHE_SECONDS = 6 * 60 * 60; // one TCGdex lookup per type every 6 hours at most

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/card") return cardOfTheDay(request, url, ctx);
    return new Response("Not found", { status: 404 });
  },
};

async function cardOfTheDay(request, url, ctx) {
  const type = TYPES.find(t => t.toLowerCase() === (url.searchParams.get("type") || "").toLowerCase());
  if (!type) return json({ error: `Unknown type. Use one of: ${TYPES.join(", ")}` }, 400);

  // Same card for everyone all day (Pacific time), so the edge cache key is type + date.
  const day = new Date().toLocaleDateString("en-CA", { timeZone: "America/Los_Angeles" });
  const cacheKey = new Request(`${url.origin}/api/card?type=${type}&day=${day}`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  try {
    const list = await getJson(`${TCGDEX}/cards?types=${encodeURIComponent(type)}`);
    const candidates = (Array.isArray(list) ? list : []).filter(c => c && c.id && c.image);
    if (!candidates.length) throw new Error("No cards returned");

    // Walk from a date-based starting point until a card really has the type
    // (guards against the filter being loose) and has an image.
    const start = hash(`${day}:${type}`) % candidates.length;
    let card = null;
    for (let i = 0; i < Math.min(8, candidates.length) && !card; i++) {
      const c = await getJson(`${TCGDEX}/cards/${encodeURIComponent(candidates[(start + i) % candidates.length].id)}`);
      if (c && c.image && Array.isArray(c.types) && c.types.includes(type)) card = c;
    }
    if (!card) throw new Error("No matching card found");

    const res = json({ type, day, ...shape(card) }, 200, CACHE_SECONDS);
    ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  } catch (err) {
    return json({ error: "Card service is unavailable right now.", detail: String(err.message || err) }, 502);
  }
}

function shape(c) {
  return {
    id: c.id,
    name: c.name,
    hp: c.hp ?? null,
    types: c.types || [],
    rarity: c.rarity || null,
    set: c.set?.name || null,
    number: c.localId ?? null,
    illustrator: c.illustrator || null,
    image: `${c.image}/high.webp`,
    imageSmall: `${c.image}/low.webp`,
    price: price(c.pricing),
  };
}

// Prefer the TCGplayer market price (USD); fall back to the Cardmarket average (EUR).
function price(p) {
  if (!p) return null;
  const tp = p.tcgplayer;
  if (tp) {
    for (const k of ["normal", "holofoil", "reverse-holofoil", "reverse", "1st-edition", "1st-edition-holofoil", "unlimited", "unlimited-holofoil"]) {
      const v = tp[k]?.marketPrice ?? tp[k]?.midPrice;
      if (typeof v === "number") return { amount: v, currency: tp.unit || "USD", source: "TCGplayer", updated: tp.updated || null };
    }
  }
  const cm = p.cardmarket;
  if (cm && typeof (cm.avg ?? cm.trend) === "number") {
    return { amount: cm.avg ?? cm.trend, currency: cm.unit || "EUR", source: "Cardmarket", updated: cm.updated || null };
  }
  return null;
}

async function getJson(u) {
  const r = await fetch(u, { headers: { accept: "application/json" }, cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true } });
  if (!r.ok) throw new Error(`TCGdex ${r.status}`);
  return r.json();
}

function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function json(body, status = 200, maxAge = 0) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": maxAge ? `public, max-age=${maxAge}` : "no-store",
    },
  });
}
