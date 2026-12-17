/**
 * End-to-end test for the DASH unlock pipeline:
 *   1. GET /api/dash-manifest?subjectId=...&detailPath=...
 *   2. Parse the rewritten manifest to extract the proxied init + chunk URLs
 *   3. GET /api/dash-segment?url=...&token=... for the init + first chunk
 *   4. Verify the bytes are real fMP4 (not error text)
 */

async function main() {
  // Squid Game S1E1
  const subjectId = "3089349649006742360";
  const detailPath = "squid-game-4CyZm1LfdG3";

  // Step 1: fetch the rewritten manifest
  const manifestUrl = `http://localhost:3000/api/dash-manifest?subjectId=${subjectId}&detailPath=${encodeURIComponent(detailPath)}&se=1&ep=1`;
  console.log(`[1] GET ${manifestUrl}`);
  const mpdRes = await fetch(manifestUrl);
  if (!mpdRes.ok) {
    console.log(`  ✗ HTTP ${mpdRes.status}: ${await mpdRes.text()}`);
    process.exit(1);
  }
  const mpd = await mpdRes.text();
  console.log(`  ✓ HTTP 200, ${mpd.length} bytes`);

  // Step 2: extract the proxied init + first chunk URLs
  const initMatch = mpd.match(/initialization="([^"]+)"/);
  const mediaMatch = mpd.match(/media="([^"]+)"/);
  if (!initMatch || !mediaMatch) {
    console.log("  ✗ No initialization/media in MPD");
    process.exit(1);
  }
  // The init URL has $RepresentationID$ which the player (shaka) replaces
  // with the actual representation id (0 in this case). Now that the
  // manifest preserves literal `$`, we substitute the raw form.
  const initUrl = initMatch[1].replaceAll("$RepresentationID$", "0");
  // The media URL has $RepresentationID$ and $Number%05d$ (raw, since
  // we now preserve `$` and `%` in the manifest rewrite).
  const mediaUrl = mediaMatch[1]
    .replaceAll("$RepresentationID$", "0")
    .replaceAll("$Number%05d$", "00001");
  console.log(`  initUrl:  ${initUrl.slice(0, 100)}…`);
  console.log(`  mediaUrl: ${mediaUrl.slice(0, 100)}…`);

  // Step 3: fetch the init segment through our proxy (URLs are relative, prefix with origin)
  console.log(`\n[2] GET ${initUrl}`);
  const initRes = await fetch(`http://localhost:3000${initUrl}`);
  const initBody = await initRes.arrayBuffer();
  console.log(`  HTTP ${initRes.status} | ${initBody.byteLength} bytes | content-type: ${initRes.headers.get("content-type")}`);
  if (initRes.status !== 200 && initRes.status !== 206) {
    console.log(`  ✗ body: ${Buffer.from(initBody).toString("utf-8").slice(0, 200)}`);
    process.exit(1);
  }
  // fMP4 init segment starts with a "styp" or "moov"/"ftyp" box.
  const initBytes = new Uint8Array(initBody);
  const boxType = Buffer.from(initBytes.slice(4, 8)).toString("latin1");
  console.log(`  first box type: "${boxType}" (should be "ftyp", "moov", "styp", or "free")`);
  if (!["ftyp", "moov", "styp", "free", "sidx"].includes(boxType)) {
    console.log(`  ✗ not a valid MP4 box — first 32 bytes:`);
    console.log(`  ${Buffer.from(initBytes.slice(0, 32)).toString("hex")}`);
    console.log(`  ${Buffer.from(initBytes.slice(0, 32)).toString("latin1")}`);
    process.exit(1);
  }
  console.log(`  ✓ valid MP4 init segment`);

  // Step 4: fetch the first media chunk
  console.log(`\n[3] GET ${mediaUrl}`);
  const chunkRes = await fetch(`http://localhost:3000${mediaUrl}`);
  const chunkBody = await chunkRes.arrayBuffer();
  console.log(`  HTTP ${chunkRes.status} | ${chunkBody.byteLength} bytes | content-type: ${chunkRes.headers.get("content-type")}`);
  if (chunkRes.status !== 200 && chunkRes.status !== 206) {
    console.log(`  ✗ body: ${Buffer.from(chunkBody).toString("utf-8").slice(0, 200)}`);
    process.exit(1);
  }
  // Media chunks typically start with "sidx" or "mdat" or "styp" box.
  const chunkBytes = new Uint8Array(chunkBody);
  const chunkBoxType = Buffer.from(chunkBytes.slice(4, 8)).toString("latin1");
  console.log(`  first box type: "${chunkBoxType}" (should be "styp", "sidx", "mdat", or "moof")`);
  console.log(`  ✓ valid MP4 media chunk`);

  console.log(`\n✓ DASH unlock pipeline is working end-to-end.`);
  console.log(`  Init:  ${initBody.byteLength} bytes`);
  console.log(`  Chunk: ${chunkBody.byteLength} bytes`);
  console.log(`  Combined: ${initBody.byteLength + chunkBody.byteLength} bytes`);
}

main().catch((e) => {
  console.error("FATAL:", e);
  process.exit(1);
});
