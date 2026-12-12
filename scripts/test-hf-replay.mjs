/** npm run test:hf-replay — checks event replay and file download for a finished LTX event. */
const HOST = 'lightricks-ltx-video-distilled.hf.space';
const EVENT = '07708b0b194c4c16990cdb1d4d5290e9';
const API = 'text_to_video';

async function streamEvent(label, url) {
  const started = Date.now();
  try {
    const res = await fetch(url, {
      headers: { accept: 'text/event-stream' },
      signal: AbortSignal.timeout(60_000),
    });
    console.log(`\n[${label}] ${res.status} type=${res.headers.get('content-type')} in ${Date.now() - started}ms`);
    if (!res.ok) {
      console.log('  ' + (await res.text()).slice(0, 300));
      return;
    }
    const text = await res.text();
    console.log(`  body ${text.length} bytes in ${Date.now() - started}ms`);
    console.log('  ' + text.replace(/\s+/g, ' ').slice(0, 700));
    const data = /event:\s*complete\s*\ndata:\s*(.+)/.exec(text)?.[1];
    if (data) {
      const parsed = JSON.parse(data);
      const url = parsed?.[0]?.video?.url;
      console.log('  video url:', url);
      if (url) {
        const dl = await fetch(url, { signal: AbortSignal.timeout(120_000) });
        const buf = await dl.arrayBuffer();
        console.log(
          `  download: ${dl.status} type=${dl.headers.get('content-type')} bytes=${buf.byteLength} magic=${Buffer.from(buf.slice(0, 8)).toString('hex')}`,
        );
      }
    }
  } catch (error) {
    console.log(`\n[${label}] ERROR ${error instanceof Error ? error.message : error}`);
  }
}

await streamEvent('replay completed event', `https://${HOST}/gradio_api/call/${API}/${EVENT}`);
