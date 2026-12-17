/**
 * Dump the FULL MPD manifest so we can see the segment URL pattern.
 * Also test if other DASH manifests (720P, 480P) exist with different IDs.
 */

const ORIGIN = "https://moviebox.ph";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

async function getPlay(subjectId: string, detailPath: string, se = 1, ep = 1) {
  const res = await fetch(
    `https://h5-api.aoneroom.com/wefeed-h5api-bff/subject/play?subjectId=${subjectId}&se=${se}&ep=${ep}&detailPath=${encodeURIComponent(detailPath)}&streamSignType=1&_=${Date.now()}`,
    {
      headers: {
        "User-Agent": UA,
        Origin: ORIGIN,
        Referer: `${ORIGIN}/play/${detailPath}`,
        "X-Request-Lang": "en",
        "X-Client-Info": JSON.stringify({ timezone: "Asia/Hong_Kong" }),
        "X-Source": "",
      },
    }
  );
  return res.json();
}

async function fetchMpd(url: string, token: string) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": UA,
      Referer: `${ORIGIN}/`,
      "X-MB-Token": token,
    },
  });
  return res.text();
}

async function main() {
  // Squid Game
  const play = await getPlay("3089349649006742360", "squid-game-4CyZm1LfdG3", 1, 1);
  const dash = play?.data?.dash?.[0];
  if (!dash) throw new Error("No DASH stream");

  console.log(`DASH url: ${dash.url}`);
  console.log(`DASH signCookie (first 100 chars): ${dash.signCookie?.slice(0, 100)}`);
  console.log("");

  const mpd = await fetchMpd(dash.url, dash.signCookie);
  console.log("--- Full MPD manifest ---");
  console.log(mpd);
  console.log("--- end MPD ---\n");

  // Try alternative codec IDs - the URL pattern is `<subjectId>_<se>_<ep>_<res>_<codec>_<id>/index_web.mpd`
  // For Squid Game DASH at 1080 h265 471:
  // Try 720P variants
  const dashBase = dash.url.replace("/index_web.mpd", "");
  const subjectId = "3089349649006742360";
  console.log("--- Probing alternative DASH manifest URLs ---");
  for (const [label, path] of [
    ["720 h264", `${subjectId}_1_1_720_h264_471`],
    ["720 h265", `${subjectId}_1_1_720_h265_471`],
    ["480 h264", `${subjectId}_1_1_480_h264_471`],
    ["480 h265", `${subjectId}_1_1_480_h265_471`],
    ["1080 h264", `${subjectId}_1_1_1080_h264_471`],
    ["720 h265 v2", `${subjectId}_1_1_720_h265_884`],
    ["480 h265 v2", `${subjectId}_1_1_480_h265_884`],
  ] as const) {
    const testUrl = `${dashBase.replace(/\/[^/]+$/, "")}/${path}/index_web.mpd`;
    try {
      const r = await fetch(testUrl, {
        method: "GET",
        headers: {
          "User-Agent": UA,
          Referer: `${ORIGIN}/`,
          "X-MB-Token": dash.signCookie,
          Range: "bytes=0-127",
        },
      });
      console.log(`  ${label} → HTTP ${r.status} | content-type: ${r.headers.get("content-type")}`);
    } catch (e) {
      console.log(`  ${label} → ${(e as Error).message}`);
    }
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
