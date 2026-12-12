/** npm run probe:anon — tests Pollinations without an API key (anonymous/free tier). */
const BASE = (process.env.POLLINATIONS_BASE_URL || 'https://gen.pollinations.ai').replace(/\/+$/, '');

async function hit(label, url, headers) {
  const started = Date.now();
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(120_000) });
    const type = res.headers.get('content-type') ?? '';
    const body = type.includes('json') ? await res.text() : `bytes=${(await res.arrayBuffer()).byteLength}`;
    console.log(`\n[${label}] ${res.status} ${Date.now() - started}ms type=${type}`);
    console.log('  ' + body.replace(/\s+/g, ' ').slice(0, 400));
    return { status: res.status, body };
  } catch (error) {
    console.log(`\n[${label}] ERROR ${error instanceof Error ? error.message : error}`);
    return { status: 0, body: '' };
  }
}

const imageUrl = new URL(`${BASE}/image/${encodeURIComponent('a red cube on a gray table')}`);
imageUrl.searchParams.set('model', 'black-forest-labs/flux.1-schnell');
imageUrl.searchParams.set('width', '256');
imageUrl.searchParams.set('height', '256');
imageUrl.searchParams.set('nologo', 'true');
await hit('image anonymous', imageUrl, {});
await hit('image anonymous + referer', imageUrl, { referer: 'https://artflow.studio' });

const videoUrl = new URL(`${BASE}/video/${encodeURIComponent('slow pan across a calm ocean at sunset, cinematic')}`);
videoUrl.searchParams.set('model', 'wan');
videoUrl.searchParams.set('duration', '5');
const video = await hit('video anonymous async', videoUrl, { prefer: 'respond-async' });
if (video.status === 200) {
  try {
    const json = JSON.parse(video.body);
    const id = json.id ?? json.jobId;
    console.log('  job id:', id);
    if (id) {
      await new Promise((r) => setTimeout(r, 10_000));
      await hit('video job status', `${BASE}/jobs/${id}`, {});
    }
  } catch {
    /* ignore */
  }
}
