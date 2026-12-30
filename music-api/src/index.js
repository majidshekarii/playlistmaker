const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}
function clean(value, max = 180) {
  return String(value || "").trim().slice(0, max);
}
function cors(request) {
  const origin = request.headers.get("Origin") || "*";
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "content-type",
    "access-control-max-age": "86400",
    "vary": "Origin"
  };
}
function respond(data, status, request) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...cors(request) } });
}
async function fetchJson(url) {
  const response = await fetch(url, { headers: { "user-agent": "PlaylistMaker/1.0 (music discovery)" } });
  if (!response.ok) throw new Error("Provider returned " + response.status);
  return response.json();
}
function normalizeDeezer(item) {
  return {
    id: "deezer:" + item.id,
    title: item.title || item.title_short || "Unknown title",
    artist: item.artist?.name || "Unknown artist",
    album: item.album?.title || "",
    artwork: item.album?.cover_xl || item.album?.cover_big || item.album?.cover_medium || "",
    previewUrl: item.preview || "",
    duration: Number(item.duration || 0),
    source: "Deezer",
    externalUrl: item.link || ""
  };
}
function normalizeItunes(item) {
  return {
    id: "itunes:" + (item.trackId || item.collectionId || item.trackName),
    title: item.trackName || "Unknown title",
    artist: item.artistName || "Unknown artist",
    album: item.collectionName || "",
    artwork: (item.artworkUrl100 || "").replace("100x100bb", "600x600bb"),
    previewUrl: item.previewUrl || "",
    duration: Math.round(Number(item.trackTimeMillis || 0) / 1000),
    source: "Apple/iTunes",
    externalUrl: item.trackViewUrl || ""
  };
}
async function searchTracks(query) {
  const q = encodeURIComponent(query);
  const jobs = await Promise.allSettled([
    fetchJson("https://api.deezer.com/search/track?q=" + q + "&limit=20"),
    fetchJson("https://itunes.apple.com/search?term=" + q + "&entity=song&limit=20")
  ]);
  const tracks = [];
  if (jobs[0].status === "fulfilled") tracks.push(...(jobs[0].value.data || []).map(normalizeDeezer));
  if (jobs[1].status === "fulfilled") tracks.push(...(jobs[1].value.results || []).map(normalizeItunes));
  const seen = new Set();
  return tracks.filter(x => {
    const key = (x.title + "|" + x.artist).toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 30);
}
async function lyricsSearch(query) {
  const data = await fetchJson("https://lrclib.net/api/search?q=" + encodeURIComponent(query));
  return (Array.isArray(data) ? data : []).slice(0, 25).map(x => ({
    id: x.id,
    title: x.trackName || "",
    artist: x.artistName || "",
    album: x.albumName || "",
    duration: Number(x.duration || 0),
    instrumental: !!x.instrumental,
    syncedLyrics: x.syncedLyrics || "",
    plainLyrics: x.plainLyrics || "",
    source: "LRCLIB"
  }));
}
function base64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
async function hmacSha1(secret, message) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return base64(new Uint8Array(signature));
}
async function recognize(file, env) {
  if (!env.ACRCLOUD_ACCESS_KEY || !env.ACRCLOUD_ACCESS_SECRET || !env.ACRCLOUD_HOST) {
    return { configured: false, error: "Audio recognition is not configured. Add ACRCloud Worker secrets." };
  }
  if (!file || !file.size) throw new Error("Audio file is missing.");
  if (file.size > 12 * 1024 * 1024) throw new Error("Audio sample must be 12 MB or smaller.");
  const method = "POST", uri = "/v1/identify", dataType = "audio", version = "1", timestamp = String(Math.floor(Date.now() / 1000));
  const stringToSign = [method, uri, env.ACRCLOUD_ACCESS_KEY, dataType, version, timestamp].join("\n");
  const signature = await hmacSha1(env.ACRCLOUD_ACCESS_SECRET, stringToSign);
  const body = new FormData();
  body.append("sample", file, file.name || "sample.audio");
  body.append("sample_bytes", String(file.size));
  body.append("access_key", env.ACRCLOUD_ACCESS_KEY);
  body.append("data_type", dataType);
  body.append("signature_version", version);
  body.append("signature", signature);
  body.append("timestamp", timestamp);
  const host = String(env.ACRCLOUD_HOST).replace(/^https?:\/\//, "").replace(/\/$/, "");
  const response = await fetch("https://" + host + uri, { method, body });
  const result = await response.json();
  if (!response.ok || result.status?.code !== 0) {
    return { configured: true, error: result.status?.msg || "No confident match was found.", providerCode: result.status?.code };
  }
  const m = result.metadata?.music?.[0];
  if (!m) return { configured: true, error: "No match found." };
  return {
    configured: true,
    match: {
      title: m.title || "",
      artist: (m.artists || []).map(x => x.name).join(", "),
      album: m.album?.name || "",
      releaseDate: m.release_date || "",
      artwork: m.external_metadata?.spotify?.album?.images?.[0]?.url || "",
      externalMetadata: m.external_metadata || {}
    }
  };
}
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(request) });
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health" && request.method === "GET") return respond({ ok: true, service: "PlaylistMaker Music Discovery API" }, 200, request);
      if (url.pathname === "/api/search" && request.method === "GET") {
        const q = clean(url.searchParams.get("q"), 160);
        if (q.length < 2) return respond({ error: "Enter at least two characters." }, 400, request);
        return respond({ query: q, results: await searchTracks(q) }, 200, request);
      }
      if (url.pathname === "/api/lyrics" && request.method === "GET") {
        const q = clean(url.searchParams.get("q"), 240);
        if (q.length < 3) return respond({ error: "Enter at least three characters." }, 400, request);
        return respond({ query: q, results: await lyricsSearch(q) }, 200, request);
      }
      if (url.pathname === "/api/recognize" && request.method === "POST") {
        const form = await request.formData();
        const file = form.get("file");
        if (!(file instanceof File)) return respond({ error: "Upload an audio file." }, 400, request);
        return respond(await recognize(file, env), 200, request);
      }
      return respond({ error: "Not found." }, 404, request);
    } catch (error) {
      return respond({ error: error?.message || "Unexpected provider error." }, 502, request);
    }
  }
};
