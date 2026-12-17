/**
 * Probe deeper: dump the FULL raw JSON of the play response so we can
 * see exactly what URLs and metadata come back for VIP-locked vs free
 * streams. Also try a few alternate endpoints that the MovieBox SPA
 * itself might use to fetch the actual playable URLs.
 *
 * Specific things to test:
 *  - What does the DASH stream URL look like? Does it actually play?
 *  - Is there an undocumented `/subject/play2` or `/subject/playUrl` endpoint?
 *  - Does requesting with a forged "VIP" header (`X-Vip: 1` or similar) unlock?
 *  - Does the API return a different result if we pass `streamType=DASH` only?
 */

const API_BASE = "https://h5-api.aoneroom.com";
const ORIGIN = "https://moviebox.ph";

const COMMON_HEADERS: HeadersInit = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  Origin: ORIGIN,
  Referer: `${ORIGIN}/`,
  Accept: "application/json",
  "X-Request-Lang": "en",
  "X-Client-Info": JSON.stringify({ timezone: "Asia/Hong_Kong" }),
  "X-Source": "",
};

let guestToken: string | null = null;

async function jfetch(path: string, init?: RequestInit) {
  const url = path.startsWith("http") ? path : `${API_BASE}${path}`;
  const headers: HeadersInit = {
    ...COMMON_HEADERS,
    ...(init?.headers ?? {}),
  };
  if (guestToken) headers["Authorization"] = `Bearer ${guestToken}`;
  const res = await fetch(url, { ...init, headers, cache: "no-store" });
  const xUser = res.headers.get("x-user");
  if (xUser) {
    try {
      const parsed = JSON.parse(xUser);
      if (parsed?.token) guestToken = parsed.token;
    } catch {}
  }
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return { __raw: text };
  }
}

async function getTrending() {
  const r = await jfetch(`/wefeed-h5api-bff/subject/trending`);
  return r?.data?.subjectList ?? [];
}

async function getDetail(subjectId: string) {
  const r = await jfetch(`/wefeed-h5api-bff/detail?subjectId=${subjectId}`);
  return r?.data;
}

async function getPlay(
  subjectId: string,
  detailPath: string,
  se = 0,
  ep = 0,
  signType = 1
) {
  const nonce = Date.now();
  const path = `/wefeed-h5api-bff/subject/play?subjectId=${subjectId}&se=${se}&ep=${ep}&detailPath=${encodeURIComponent(
    detailPath
  )}&streamSignType=${signType}&_=${nonce}`;
  return jfetch(path, {
    headers: {
      Referer: `${ORIGIN}/play/${detailPath}`,
      "Cache-Control": "no-cache, no-store",
      Pragma: "no-cache",
    },
  });
}

async function main() {
  console.log("=== Deep probe: raw play responses and alt endpoints ===\n");
  await jfetch(`/wefeed-h5api-bff/home?host=moviebox.ph`);

  const trending = await getTrending();
  // Pick Squid Game (Korean series with VIP-locked 1080P MP4)
  const target = trending.find((s: any) => s.title === "Squid Game") || trending[0];
  console.log(`Target: ${target.title} (${target.subjectId})\n`);

  const detail = await getDetail(target.subjectId);
  const detailPath = detail.subject?.detailPath || target.detailPath;
  console.log(`detailPath: ${detailPath}\n`);

  // Probe the play endpoint with se=1 ep=1 (default)
  const play1: any = await getPlay(target.subjectId, detailPath, 1, 1, 1);
  console.log("--- Raw play response (se=1 ep=1 sign=1) ---");
  console.log(JSON.stringify(play1?.data, null, 2).slice(0, 4000));
  console.log("");

  // Test the DASH stream URL — does it actually play?
  const dashStream = play1?.data?.dash?.[0];
  if (dashStream?.url) {
    console.log(`--- DASH stream URL: ${dashStream.url.slice(0, 100)}... ---`);
    console.log(`Format: ${dashStream.format}, Resolutions: ${dashStream.resolutions}, vipLocked: ${dashStream.vipLocked}`);
    try {
      const probeRes = await fetch(dashStream.url, {
        method: "GET",
        headers: {
          "User-Agent": COMMON_HEADERS["User-Agent"] as string,
          Referer: `${ORIGIN}/play/${detailPath}`,
          Origin: ORIGIN,
          Range: "bytes=0-1023",
        },
      });
      console.log(`  HTTP ${probeRes.status} | content-type: ${probeRes.headers.get("content-type")} | content-length: ${probeRes.headers.get("content-length")}`);
      const body = await probeRes.text();
      console.log(`  First 300 bytes: ${body.slice(0, 300)}`);
    } catch (e) {
      console.log(`  DASH probe failed: ${(e as Error).message}`);
    }
  }

  // Probe undocumented endpoints — try `play2`, `playUrl`, `getPlayUrl`, `stream`
  console.log("\n--- Testing undocumented endpoints ---");
  for (const ep of [
    `/wefeed-h5api-bff/subject/play2?subjectId=${target.subjectId}&se=1&ep=1&detailPath=${encodeURIComponent(detailPath)}`,
    `/wefeed-h5api-bff/subject/playurl?subjectId=${target.subjectId}&se=1&ep=1&detailPath=${encodeURIComponent(detailPath)}`,
    `/wefeed-h5api-bff/subject/stream?subjectId=${target.subjectId}&se=1&ep=1&detailPath=${encodeURIComponent(detailPath)}`,
    `/wefeed-h5api-bff/subject/getPlayUrl?subjectId=${target.subjectId}&se=1&ep=1&detailPath=${encodeURIComponent(detailPath)}`,
  ]) {
    try {
      const r: any = await jfetch(ep, {
        headers: {
          Referer: `${ORIGIN}/play/${detailPath}`,
          "Cache-Control": "no-cache, no-store",
        },
      });
      console.log(`  ${ep.slice(0, 80)} → ${r ? "OK, code=" + r.code : "empty"}`);
      if (r?.data && typeof r.data === "object") {
        console.log(`    keys: ${Object.keys(r.data).slice(0, 10).join(",")}`);
      }
    } catch (e) {
      console.log(`  ${ep.slice(0, 80)} → ${(e as Error).message}`);
    }
  }

  // Probe a MOVIE (subjectType=1) to see what se/ep combinations work
  console.log("\n\n--- Probing a MOVIE (subjectType=1) ---");
  // Search for a movie
  const searchRes: any = await jfetch(`/wefeed-h5api-bff/subject/search`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ keyword: "Inception", page: 1, perPage: 5, subjectType: 0 }),
  });
  const movies = (searchRes?.data?.items || []).filter((s: any) => s.subjectType === 1);
  if (movies.length) {
    const movie = movies[0];
    console.log(`Movie: ${movie.title} (id=${movie.subjectId}, type=${movie.subjectType})`);
    const movieDetail = await getDetail(movie.subjectId);
    const moviePath = movieDetail.subject?.detailPath || movie.detailPath;
    console.log(`detailPath: ${moviePath}`);
    const moviePlay: any = await getPlay(movie.subjectId, moviePath, 0, 0, 1);
    console.log("--- Movie play response ---");
    console.log(JSON.stringify(moviePlay?.data, null, 2).slice(0, 2000));
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
