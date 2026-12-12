/** npm run verify:hf-video — real LTX ZeroGPU render through the provider class. */
import { readFileSync } from 'node:fs';

for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}

async function main() {
  const { huggingFaceVideo } = await import('../src/lib/providers/video/huggingface');
  const started = Date.now();
  const result = await huggingFaceVideo.generate({
    prompt: 'A calm ocean at sunset with gentle waves, slow cinematic camera pan.',
    durationSeconds: 5,
    model: 'ltx-video-distilled',
  });
  console.log(
    `generate: state=${result.state} id=${result.providerJobId} in ${Date.now() - started}ms`,
  );
  const url = result.outputUrls?.[0];
  console.log(`url: ${url}`);
  if (!url) return;

  const dl = await fetch(url, {
    headers: result.downloadHeaders,
    signal: AbortSignal.timeout(120_000),
  });
  const buf = new Uint8Array(await dl.arrayBuffer());
  const isMp4 = Buffer.from(buf.slice(4, 8)).toString('ascii') === 'ftyp';
  console.log(
    `download: ${dl.status} type=${dl.headers.get('content-type')} bytes=${buf.byteLength} mp4=${isMp4}`,
  );
}

main().catch((error) => {
  console.error('FAIL', error instanceof Error ? error.message : error);
  process.exit(1);
});
