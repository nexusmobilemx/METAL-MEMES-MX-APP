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

function sniffImage(b: Uint8Array): string {
  const s = (i: number, n: number) => String.fromCharCode(...b.slice(i, i + n));
  if (b[0] === 0xff && b[1] === 0xd8) return "image/jpeg";
  if (b[0] === 0x89 && s(1, 3) === "PNG") return "image/png";
  if (s(0, 3) === "GIF") return "image/gif";
  if (s(0, 4) === "RIFF" && s(8, 4) === "WEBP") return "image/webp";
  if (s(4, 4) === "ftyp") return s(8, 4).startsWith("avi") ? "image/avif" : "image/heic";
  return "";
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

  const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
  const get = (u: URL) => fetch(u.href, {
    redirect: "follow",
    headers: {
      "User-Agent": UA,
      "Accept": image ? "image/avif,image/webp,image/*;q=0.9,*/*;q=0.5" : "application/rss+xml, application/xml, text/xml, text/html;q=0.9, */*;q=0.5",
      "Accept-Language": "es-MX,es;q=0.9,en;q=0.8",
      ...(image ? { "Referer": u.origin + "/" } : {}),
    },
  });
  const readBody = async (r: Response) => {
    const len = Number(r.headers.get("content-length") || "0");
    if (len > MAX) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    return buf.byteLength > MAX ? null : buf;
  };

  if (image) {
    // Fotos: se decide por los primeros bytes, no por el tipo que diga el sitio.
    // Si el sitio sin "www." (o con él) devuelve una página en vez de la foto, se prueba la otra forma una vez.
    const alt = new URL(target.href);
    alt.hostname = target.hostname.startsWith("www.") ? target.hostname.slice(4) : "www." + target.hostname;
    for (const u of [target, alt]) {
      try {
        const r = await get(u);
        if (!r.ok) { console.log("foto con error", r.status, u.hostname); continue; }
        const buf = await readBody(r);
        if (!buf) return new Response("archivo muy grande", { status: 413, headers: h });
        const sniff = sniffImage(buf);
        if (sniff) return new Response(buf, { status: 200, headers: { ...h, "Content-Type": sniff, "Cache-Control": "public, max-age=300" } });
        console.log("no es imagen", r.headers.get("content-type"), u.hostname);
      } catch (e) { console.log("foto no respondió", u.hostname, (e as Error).message); }
    }
    return new Response("no es una imagen", { status: 415, headers: h });
  }

  let r: Response;
  try { r = await get(target); } catch (e) {
    return new Response("no respondió: " + (e as Error).message, { status: 502, headers: h });
  }
  const ct = (r.headers.get("content-type") || "").toLowerCase();
  const okType = /^(text\/|application\/(rss|atom|xml|xhtml|rdf))/.test(ct) || ct === "";
  if (!okType) { console.log("tipo no permitido", ct, target.hostname); return new Response("tipo no permitido: " + ct, { status: 415, headers: h }); }
  const buf = await readBody(r);
  if (!buf) return new Response("archivo muy grande", { status: 413, headers: h });
  return new Response(buf, {
    status: r.status,
    headers: { ...h, "Content-Type": ct || "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300" },
  });
});
