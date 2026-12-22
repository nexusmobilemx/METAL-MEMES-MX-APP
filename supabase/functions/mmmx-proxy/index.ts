// MMMX News web: lee fuentes RSS, páginas de noticias (para su foto principal) e imágenes
// para la versión web, porque el navegador no deja leer otros sitios directo.
// Solo GET, solo https, solo desde la página de la app, y solo texto de páginas/RSS o imágenes, hasta 8 MB.
const ORIGINS = ["https://nexusmobilemx.github.io"];
const KEY = "sb_publishable_zculqofLqipRFoVu_T2URQ_KDGp7k-O";
const MAX = 8 * 1024 * 1024;

function cors(origin: string): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : ORIGINS[0],
    "Access-Control-Allow-Headers": "apikey, authorization, content-type",
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Vary": "Origin",
  };
}
function privateHost(h: string): boolean {
  h = h.toLowerCase();
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local")) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) return true; // sin direcciones IP sueltas
  if (h.includes(":") || h.startsWith("[")) return true; // ni IPv6
  return false;
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const h = cors(origin);
  if (req.method === "OPTIONS") return new Response(null, { headers: h });
  if (req.method !== "GET") return new Response("método no permitido", { status: 405, headers: h });
  if (!ORIGINS.includes(origin) || req.headers.get("apikey") !== KEY) return new Response("no permitido", { status: 403, headers: h });

  const params = new URL(req.url).searchParams;
  const raw = params.get("url") || "";
  const image = params.get("mode") === "image";
  let target: URL;
  try { target = new URL(raw); } catch { return new Response("dirección no válida", { status: 400, headers: h }); }
  if (target.protocol !== "https:" || privateHost(target.hostname)) return new Response("dirección no permitida", { status: 400, headers: h });

  let r: Response;
  try {
    r = await fetch(target.href, {
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
        "Accept": image ? "image/avif,image/webp,image/*;q=0.9" : "application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.5",
        "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
      },
    });
  } catch (e) {
    return new Response("no respondió: " + (e as Error).message, { status: 502, headers: h });
  }
  const ct = (r.headers.get("content-type") || "").toLowerCase();
  const okType = image ? ct.startsWith("image/") : /^(text\/|application\/(rss|atom|xml|xhtml|rdf))/.test(ct) || ct === "";
  if (!okType) return new Response("tipo no permitido: " + ct, { status: 415, headers: h });
  const len = Number(r.headers.get("content-length") || "0");
  if (len > MAX) return new Response("archivo muy grande", { status: 413, headers: h });
  const buf = new Uint8Array(await r.arrayBuffer());
  if (buf.byteLength > MAX) return new Response("archivo muy grande", { status: 413, headers: h });
  return new Response(buf, {
    status: r.status,
    headers: { ...h, "Content-Type": ct || "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
});
