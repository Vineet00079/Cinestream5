/**
 * Test whether the signed cookie + X-MB-Token header actually grants
 * access to the VIP-locked DASH stream, or whether the cookie is a
 * "teaser" that's intentionally invalid for free users.
 *
 * Also probe the MovieBox SPA's actual play page (moviebox.ph/play/...)
 * to see what JS code constructs the playback request — that's where
 * the real unlock logic (if any) would live.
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
  return res;
}

async function getPlay(
  subjectId: string,
  detailPath: string,
  se = 1,
  ep = 1
) {
  const nonce = Date.now();
  const path = `/wefeed-h5api-bff/subject/play?subjectId=${subjectId}&se=${se}&ep=${ep}&detailPath=${encodeURIComponent(
    detailPath
  )}&streamSignType=1&_=${nonce}`;
  const res = await jfetch(path, {
    headers: {
      Referer: `${ORIGIN}/play/${detailPath}`,
      "Cache-Control": "no-cache, no-store",
    },
  });
  const text = await res.text();
  return JSON.parse(text);
}

async function testDASHWithCookie() {
  // Squid Game S1E1
  const subjectId = "3089349649006742360";
  const detailPath = "squid-game-4CyZm1LfdG3";

  const play: any = await getPlay(subjectId, detailPath, 1, 1);
  const dash = play?.data?.dash?.[0];
  if (!dash) {
    console.log("No DASH stream returned");
    return;
  }
  console.log("--- DASH stream metadata ---");
  console.log(`URL: ${dash.url}`);
  console.log(`signCookie: ${dash.signCookie?.slice(0, 80)}...`);
  console.log(`signHeaderKey: ${dash.signHeaderKey}`);
  console.log(`vipLocked: ${dash.vipLocked}`);
  console.log("");

  // Test 1: bare GET (no cookie, no header)
  console.log("--- Test 1: Bare GET (no cookie, no header) ---");
  let r = await fetch(dash.url, {
    method: "GET",
    headers: {
      "User-Agent": COMMON_HEADERS["User-Agent"] as string,
      Referer: `${ORIGIN}/play/${detailPath}`,
      Origin: ORIGIN,
      Range: "bytes=0-1023",
    },
  });
  console.log(`  HTTP ${r.status} | content-type: ${r.headers.get("content-type")}`);
  const t1 = await r.text();
  console.log(`  body (first 200 chars): ${t1.slice(0, 200)}`);
  console.log("");

  // Test 2: GET with signCookie as Cookie header
  console.log("--- Test 2: GET with signCookie as Cookie ---");
  r = await fetch(dash.url, {
    method: "GET",
    headers: {
      "User-Agent": COMMON_HEADERS["User-Agent"] as string,
      Referer: `${ORIGIN}/play/${detailPath}`,
      Origin: ORIGIN,
      Cookie: dash.signCookie,
      Range: "bytes=0-1023",
    },
  });
  console.log(`  HTTP ${r.status} | content-type: ${r.headers.get("content-type")}`);
  const t2 = await r.text();
  console.log(`  body (first 300 chars): ${t2.slice(0, 300)}`);
  console.log("");

  // Test 3: GET with signCookie as Cookie + X-MB-Token header (signed value)
  // The cookie format is: Edge-Cache-Cookie=urlprefix=...:sign=...:t=...
  // The "X-MB-Token" header probably expects the same cookie value or just the sign part.
  console.log("--- Test 3: GET with Cookie + X-MB-Token (sign part) ---");
  const signPart = dash.signCookie?.split(":").find((p: string) => p.startsWith("sign="));
  r = await fetch(dash.url, {
    method: "GET",
    headers: {
      "User-Agent": COMMON_HEADERS["User-Agent"] as string,
      Referer: `${ORIGIN}/play/${detailPath}`,
      Origin: ORIGIN,
      Cookie: dash.signCookie,
      "X-MB-Token": signPart || dash.signCookie,
      Range: "bytes=0-1023",
    },
  });
  console.log(`  HTTP ${r.status} | content-type: ${r.headers.get("content-type")}`);
  const t3 = await r.text();
  console.log(`  body (first 300 chars): ${t3.slice(0, 300)}`);
  console.log("");

  // Test 4: GET with signCookie + X-MB-Token = full cookie
  console.log("--- Test 4: GET with Cookie + X-MB-Token (full cookie) ---");
  r = await fetch(dash.url, {
    method: "GET",
    headers: {
      "User-Agent": COMMON_HEADERS["User-Agent"] as string,
      Referer: `${ORIGIN}/play/${detailPath}`,
      Origin: ORIGIN,
      Cookie: dash.signCookie,
      "X-MB-Token": dash.signCookie,
      Range: "bytes=0-1023",
    },
  });
  console.log(`  HTTP ${r.status} | content-type: ${r.headers.get("content-type")}`);
  const t4 = await r.text();
  console.log(`  body (first 300 chars): ${t4.slice(0, 300)}`);
  console.log("");

  // Test 5: try sending it as the X-MB-Token header alone (no Cookie)
  console.log("--- Test 5: X-MB-Token only (no Cookie) ---");
  r = await fetch(dash.url, {
    method: "GET",
    headers: {
      "User-Agent": COMMON_HEADERS["User-Agent"] as string,
      Referer: `${ORIGIN}/play/${detailPath}`,
      Origin: ORIGIN,
      "X-MB-Token": dash.signCookie,
      Range: "bytes=0-1023",
    },
  });
  console.log(`  HTTP ${r.status} | content-type: ${r.headers.get("content-type")}`);
  const t5 = await r.text();
  console.log(`  body (first 300 chars): ${t5.slice(0, 300)}`);

  // Decode the urlprefix from the cookie to confirm what URL it covers
  console.log("\n--- Cookie urlprefix decoded ---");
  const upB64 = dash.signCookie?.split("urlprefix=")[1]?.split(":")[0];
  if (upB64) {
    try {
      console.log(`  Decoded: ${Buffer.from(upB64, "base64").toString()}`);
    } catch (e) {
      console.log(`  Decode failed: ${(e as Error).message}`);
    }
  }
}

testDASHWithCookie().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
