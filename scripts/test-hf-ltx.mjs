/** npm run test:hf-ltx — one real LTX-Video ZeroGPU call (anonymous). */
const HOST = 'lightricks-ltx-video-distilled.hf.space';
const API = 'text_to_video';
const base = `https://${HOST}/gradio_api/call/${API}`;

async function main() {
  const data = [
    'A calm ocean at sunset with gentle waves, slow cinematic camera pan, warm golden light.',
    'worst quality, inconsistent motion, blurry, jittery, distorted',
    null,
    null,
    512,
    704,
    'text-to-video',
    3,
    9,
    42,
    true,
    3,
    false,
  ];

  const started = Date.now();
  const submit = await fetch(base, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ data }),
    signal: AbortSignal.timeout(60_000),
  });
  const submitText = await submit.text();
  console.log(`submit: ${submit.status} in ${Date.now() - started}ms`);
  console.log('  ' + submitText.slice(0, 400));
  let eventId = null;
  try {
    eventId = JSON.parse(submitText).event_id;
  } catch {
    /* ignore */
  }
  if (!eventId) return;

  console.log(`event=${eventId}; streaming…`);
  const stream = await fetch(`${base}/${eventId}`, {
    headers: { accept: 'text/event-stream' },
    signal: AbortSignal.timeout(540_000),
  });
  console.log(`stream: ${stream.status} type=${stream.headers.get('content-type')}`);

  const reader = stream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const deadline = Date.now() + 540_000;
  let lastMsg = 0;

  while (Date.now() < deadline) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      const event = /^event:\s*(.+)$/m.exec(block)?.[1];
      const raw = /^data:\s*(.+)$/m.exec(block)?.[1];
      if (!event) continue;
      if (event === 'heartbeat') continue;
      if (Date.now() - lastMsg > 8000) {
        console.log(`  [${event}] ${(raw ?? '').slice(0, 200)}`);
        lastMsg = Date.now();
      }
      if (event === 'complete' || event === 'error') {
        console.log(`\nDONE ${event} in ${Date.now() - started}ms`);
        console.log('DATA:', (raw ?? '').slice(0, 1200));
        if (event === 'complete' && raw) {
          const parsed = JSON.parse(raw);
          const video = parsed?.[0];
          console.log('VIDEO VALUE:', JSON.stringify(video).slice(0, 500));
          const path =
            typeof video === 'string' ? video : video?.video ?? video?.url ?? video?.path;
          if (path) {
            const fileUrl = path.startsWith('http')
              ? path
              : `https://${HOST}/gradio_api/file=${path}`;
            console.log('FILE URL:', fileUrl);
            const dl = await fetch(fileUrl, { signal: AbortSignal.timeout(120_000) });
            console.log(
              `DOWNLOAD: ${dl.status} type=${dl.headers.get('content-type')} bytes=${(await dl.arrayBuffer()).byteLength}`,
            );
          }
        }
        return;
      }
    }
  }
  console.log('timed out');
}

main().catch((error) => {
  console.error('ERROR', error instanceof Error ? error.message : error);
  process.exit(1);
});
