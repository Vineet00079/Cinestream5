/**
 * Verify CORS support on the DASH CDN and that segment URLs also
 * work with the X-MB-Token header.
 */

const ORIGIN = "https://moviebox.ph";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

async function getPlay() {
  const res = await fetch("https://h5-api.aoneroom.com/wefeed-h5api-bff/subject/play?subjectId=3089349649006742360&se=1&ep=1&detailPath=squid-game-4CyZm1LfdG3&streamSignType=1&_=" + Date.now(), {
    headers: {
      "User-Agent": UA,
      Origin: ORIGIN,
      Referer: `${ORIGIN}/play/squid-game-4CyZm1LfdG3`,
      "X-Request-Lang": "en",
      "X-Client-Info": JSON.stringify({ timezone: "Asia/Hong_Kong" }),
      "X-Source": "",
    },
  });
  return res.json();
}

async function main() {
  const play = await getPlay();
  const dash = play?.data?.dash?.[0];
  if (!dash) throw new Error("No DASH stream");

  console.log("--- Testing CORS preflight on DASH CDN ---");
  // OPTIONS preflight
  const optRes = await fetch(dash.url, {
    method: "OPTIONS",
    headers: {
      Origin: "http://localhost:3000",
      "Access-Control-Request-Method": "GET",
      "Access-Control-Request-Headers": "x-mb-token,range",
    },
  });
  console.log(`  OPTIONS HTTP ${optRes.status}`);
  console.log(`  Access-Control-Allow-Origin: ${optRes.headers.get("access-control-allow-origin")}`);
  console.log(`  Access-Control-Allow-Headers: ${optRes.headers.get("access-control-allow-headers")}`);
  console.log(`  Access-Control-Allow-Methods: ${optRes.headers.get("access-control-allow-methods")}`);
  console.log("");

  // GET with X-MB-Token + Origin
  console.log("--- GET with X-MB-Token + Origin: localhost:3000 ---");
  const getRes = await fetch(dash.url, {
    method: "GET",
    headers: {
      "User-Agent": UA,
      Referer: `${ORIGIN}/play/squid-game-4CyZm1LfdG3`,
      "X-MB-Token": dash.signCookie,
      Origin: "http://localhost:3000",
      Range: "bytes=0-4095",
    },
  });
  console.log(`  HTTP ${getRes.status}`);
  console.log(`  Access-Control-Allow-Origin: ${getRes.headers.get("access-control-allow-origin")}`);
  console.log(`  Content-Type: ${getRes.headers.get("content-type")}`);
  const body = await getRes.text();
  console.log(`  Body length: ${body.length}`);
  console.log(`  First 500 chars:\n${body.slice(0, 500)}\n`);

  // Now parse the MPD and find segment URLs
  console.log("--- Parsing MPD manifest ---");
  const mpdText = body;
  // Extract a sample segment URL
  const baseUrlMatch = mpdText.match(/<BaseURL>([^<]+)<\/BaseURL>/);
  if (baseUrlMatch) {
    console.log(`  BaseURL: ${baseUrlMatch[1]}`);
  }
  // Find SegmentTemplate or SegmentList patterns
  const segMatches = mpdText.match(/\$\$Number\$/g);
  if (segMatches) console.log(`  $$Number$$ template segments: ${segMatches.length}`);
  const reprMatches = mpdText.match(/<Representation[^>]+>/g);
  if (reprMatches) {
    console.log(`  Representations:`);
    for (const r of reprMatches.slice(0, 10)) {
      const idMatch = r.match(/id="([^"]+)"/);
      const bandwidthMatch = r.match(/bandwidth="([^"]+)"/);
      const widthMatch = r.match(/width="([^"]+)"/);
      const heightMatch = r.match(/height="([^"]+)"/);
      const codecsMatch = r.match(/codecs="([^"]+)"/);
      console.log(`    id=${idMatch?.[1]} bw=${bandwidthMatch?.[1]} ${widthMatch?.[1]}x${heightMatch?.[1]} codecs=${codecsMatch?.[1]}`);
    }
  }

  // Test fetching a segment with the X-MB-Token header
  // First need to find a real segment URL — extract from SegmentTemplate
  console.log("\n--- Looking for SegmentTemplate or SegmentList ---");
  const templateMatch = mpdText.match(/<SegmentTemplate[^>]*>[\s\S]*?<\/SegmentTemplate>|<SegmentTemplate[^>]*\/>/);
  if (templateMatch) {
    console.log(`  Found: ${templateMatch[0].slice(0, 300)}`);
  } else {
    console.log("  No SegmentTemplate found");
  }

  // Look for all BaseURLs (could be segment URLs directly)
  const baseUrlMatches = mpdText.match(/<BaseURL>([^<]+)<\/BaseURL>/g);
  if (baseUrlMatches) {
    console.log(`  BaseURLs in MPD:`);
    for (const b of baseUrlMatches.slice(0, 5)) {
      console.log(`    ${b}`);
    }
  }

  // Try fetching a segment by guessing — DASH streams are usually chunked.
  // For h265_471, segments often look like seg-1.m4s or chunk-1.m4s
  console.log("\n--- Probing segment URLs ---");
  const dashBase = dash.url.replace("/index_web.mpd", "/");
  const candidates = [
    `${dashBase}1.m4s`,
    `${dashBase}seg-1.m4s`,
    `${dashBase}chunk-1.m4s`,
    `${dashBase}video-1.m4s`,
    `${dashBase}init.m4s`,
    `${dashBase}video_init.m4s`,
    `${dashBase}1.video.m4s`,
  ];
  for (const cand of candidates) {
    try {
      const r = await fetch(cand, {
        method: "GET",
        headers: {
          "User-Agent": UA,
          Referer: `${ORIGIN}/play/squid-game-4CyZm1LfdG3`,
          "X-MB-Token": dash.signCookie,
          Range: "bytes=0-255",
        },
      });
      console.log(`  ${cand.replace(dashBase, "")} → HTTP ${r.status} | content-type: ${r.headers.get("content-type")} | len: ${r.headers.get("content-length") || "?"}`);
    } catch (e) {
      console.log(`  ${cand.replace(dashBase, "")} → ${(e as Error).message}`);
    }
  }
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
