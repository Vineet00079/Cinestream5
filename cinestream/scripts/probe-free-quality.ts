/**
 * Probe the MovieBox play endpoint across several titles to discover
 * which qualities are VIP-locked and to find free alternatives.
 *
 * Strategy:
 *  1. Get trending titles.
 *  2. For each title, fetch detail (which returns `dubs[]` - alternative
 *     language versions with their own subjectId/detailPath).
 *  3. For the original + every dub, call /wefeed-h5api-bff/subject/play
 *     with multiple `streamSignType` and `se`/`ep` combinations.
 *  4. Dump the streams (resolution, vipLocked, url presence) for each
 *     variant so we can see which combination unlocks 720P/1080P.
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
  if (!text) throw new Error(`Empty body for ${path}`);
  return JSON.parse(text);
}

async function getTrending() {
  const r = await jfetch(`/wefeed-h5api-bff/subject/trending`);
  return r.data?.subjectList ?? [];
}

async function getDetail(subjectId: string) {
  const r = await jfetch(`/wefeed-h5api-bff/detail?subjectId=${subjectId}`);
  return r.data;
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

function summarizeStreams(label: string, data: any) {
  if (!data) {
    console.log(`  [${label}] no data`);
    return;
  }
  const all = [...(data.streams || []), ...(data.hls || []), ...(data.dash || [])];
  if (!all.length) {
    console.log(`  [${label}] no streams (limited=${data.limited} code=${data.limitedCode})`);
    return;
  }
  const summary = all.map((s: any) => {
    const res = s.resolutions || "?";
    const vip = s.vipLocked ? "VIP" : "FREE";
    const hasUrl = !!s.url;
    const fmt = s.format || "?";
    return `${res}P/${fmt}/${vip}/${hasUrl ? "url" : "no-url"}`;
  });
  console.log(`  [${label}] limited=${data.limited} freeNum=${data.freeNum} streams: ${summary.join(" | ")}`);
}

async function main() {
  console.log("=== Probing MovieBox API for free quality alternatives ===\n");

  // Prime the guest token
  await jfetch(`/wefeed-h5api-bff/home?host=moviebox.ph`);
  console.log("Guest token primed.\n");

  const trending = await getTrending();
  console.log(`Got ${trending.length} trending titles.\n`);

  // Probe the first 5 titles (mix of movies and series)
  const sample = trending.slice(0, 6);
  for (const subject of sample) {
    console.log(
      `━━━ ${subject.title} (type=${subject.subjectType}, id=${subject.subjectId}) ━━━`
    );

    let detail: any;
    try {
      detail = await getDetail(subject.subjectId);
    } catch (e) {
      console.log(`  detail fetch failed: ${(e as Error).message}`);
      continue;
    }

    const dubs = detail.subject?.dubs || [];
    console.log(
      `  dubs: ${dubs.map((d: any) => `${d.lanCode}(${d.type})`).join(", ") || "(none)"}`
    );
    console.log(`  seasons: ${detail.resource?.seasons?.length || 0}`);
    if (detail.resource?.seasons?.length) {
      console.log(
        `  season info: ${detail.resource.seasons
          .map((s: any) => `s${s.se}(maxEp=${s.maxEp})`)
          .join(", ")}`
      );
    }

    const detailPath = detail.subject?.detailPath || subject.detailPath || "";
    if (!detailPath) {
      console.log("  no detailPath - skipping");
      continue;
    }

    // Probe 1: default call (se=0 ep=0 signType=1) — this is what the app currently does
    try {
      const r = await getPlay(subject.subjectId, detailPath, 0, 0, 1);
      summarizeStreams("default se=0 ep=0 sign=1", r.data);
    } catch (e) {
      console.log(`  default play failed: ${(e as Error).message}`);
    }

    // Probe 2: try signType=2 (different signing scheme)
    try {
      const r = await getPlay(subject.subjectId, detailPath, 0, 0, 2);
      summarizeStreams("alt sign=2", r.data);
    } catch (e) {
      console.log(`  sign=2 failed: ${(e as Error).message}`);
    }

    // Probe 3: try signType=0 (no signing)
    try {
      const r = await getPlay(subject.subjectId, detailPath, 0, 0, 0);
      summarizeStreams("alt sign=0", r.data);
    } catch (e) {
      console.log(`  sign=0 failed: ${(e as Error).message}`);
    }

    // Probe 4: for series, try se=1 ep=1
    if (subject.subjectType === 2 && detail.resource?.seasons?.length) {
      try {
        const r = await getPlay(subject.subjectId, detailPath, 1, 1, 1);
        summarizeStreams("se=1 ep=1 sign=1", r.data);
      } catch (e) {
        console.log(`  se=1 ep=1 failed: ${(e as Error).message}`);
      }
    }

    // Probe 5: try the first dub (alternative language version)
    if (dubs.length > 0) {
      const dub = dubs[0];
      try {
        const dubDetail = await getDetail(dub.subjectId);
        const dubPath = dubDetail.subject?.detailPath || dub.detailPath;
        if (dubPath) {
          const r = await getPlay(dub.subjectId, dubPath, 0, 0, 1);
          summarizeStreams(`dub[${dub.lanCode}]`, r.data);
        }
      } catch (e) {
        console.log(`  dub play failed: ${(e as Error).message}`);
      }
    }

    console.log("");
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
