/** npm run test:hf-video — one real CogVideoX-2B ZeroGPU call, anonymous. */
const HOST = 'zai-org-cogvideox-2b-space.hf.space';
const API = 'generate';
const base = `https://${HOST}/gradio_api/call/${API}`;

async function main() {
  const started = Date.now();
  const submit = await fetch(base, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      data: [
        'A calm ocean at sunset with gentle waves, slow cinematic camera pan, warm golden light.',
        30,
        6,
      ],
    }),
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

  console.log(`event=${eventId}; streaming (may take minutes)…`);
  const stream = await fetch(`${base}/${eventId}`, {
    headers: { accept: 'text/event-stream' },
    signal: AbortSignal.timeout(540_000),
  });
  console.log(`stream: ${stream.status} type=${stream.headers.get('content-type')}`);

  const reader = stream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const deadline = Date.now() + 540_000;

  while (Date.now() < deadline) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index;
    while ((index = buffer.indexOf('\n\n')) >= 0) {
      const block = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      const event = /^event:\s*(.+)$/m.exec(block)?.[1];
      const data = /^data:\s*(.+)$/m.exec(block)?.[1];
      if (!event) continue;
      console.log(`  [${event}] ${(data ?? '').slice(0, 300)}`);
      if (event === 'complete' || event === 'error') {
        console.log(`\nDONE in ${Date.now() - started}ms`);
        if (data) {
          try {
            const parsed = JSON.parse(data);
            console.log('OUTPUT:', JSON.stringify(parsed).slice(0, 1200));
            const video = parsed?.[0] ?? parsed?.video;
            if (video) {
              const path = typeof video === 'string' ? video : video?.video ?? video?.url;
              if (path) {
                const fileUrl = path.startsWith('http')
                  ? path
                  : `https://${HOST}/gradio_api/file=${path}`;
                console.log('FILE URL:', fileUrl);
                const head = await fetch(fileUrl, { method: 'GET', signal: AbortSignal.timeout(120_000) });
                const bytes = (await head.arrayBuffer()).byteLength;
                console.log(`DOWNLOAD: ${head.status} type=${head.headers.get('content-type')} bytes=${bytes}`);
              }
            }
          } catch (error) {
            console.log('parse output failed', error instanceof Error ? error.message : error);
          }
        }
        return;
      }
    }
  }
  console.log('timed out reading stream');
}

main().catch((error) => {
  console.error('ERROR', error instanceof Error ? error.message : error);
  process.exit(1);
});
