/** npm run probe:hf-spaces — checks runtime + API of candidate video Spaces. */
import dns from 'node:dns';

dns.setDefaultResultOrder('ipv4first');

const ids = [
  'Lightricks/ltx-video-distilled',
  'zai-org/CogVideoX-5B-Space',
  'zai-org/CogVideoX-2B-Space',
  'DeepRat/LTX-Video-ZeroGPU-Optimized',
  'thesab/mochi-1',
  'AI-Platform/Mochi_1_Video',
  'cocktailpeanut/LTX-Video-Playground',
  'fffiloni/Wan2.1',
  'alibaba-pai/Wan2.1-Fun-1.3B-InP',
  'VideoSys/CogVideoX',
];

for (const id of ids) {
  const infoRes = await fetch(`https://huggingface.co/api/spaces/${id}`, {
    signal: AbortSignal.timeout(30_000),
  }).catch((e) => ({ ok: false, status: 0, text: async () => e.message }));
  if (!infoRes.ok) {
    console.log(`\n${id}: API ${infoRes.status} ${await infoRes.text().catch(() => '')}`);
    continue;
  }
  const info = await infoRes.json();
  const runtime = info.runtime ?? {};
  console.log(
    `\n${id}\n  stage=${runtime.stage} hw=${runtime.hardware?.current ?? runtime.hardware?.requested ?? '?'} subdomain=${info.subdomain} gated=${info.gated}`,
  );
  if (runtime.errorMessage) console.log('  error=' + String(runtime.errorMessage).slice(0, 160));
  if (runtime.stage !== 'RUNNING') continue;

  for (const host of [`${info.subdomain}.hf.space`]) {
    try {
      const res = await fetch(`https://${host}/config`, { signal: AbortSignal.timeout(30_000) });
      console.log(`  config ${host}: ${res.status}`);
      if (!res.ok) continue;
      const cfg = await res.json();
      const apis = (cfg.dependencies ?? [])
        .filter((d) => d.api_name)
        .map((d) => ({ api: d.api_name, inputs: (d.inputs ?? []).length, outputs: (d.outputs ?? []).length }));
      console.log('  APIs: ' + JSON.stringify(apis).slice(0, 800));
      const components = (cfg.components ?? [])
        .map((c, i) => ({ i, type: c.type, label: c.props?.label, value: c.props?.value }))
        .filter((c) => ['textbox', 'slider', 'dropdown', 'video', 'image', 'number', 'checkbox'].includes(c.type));
      console.log('  components: ' + JSON.stringify(components).slice(0, 1200));
    } catch (error) {
      console.log(`  config ${host}: ERROR ${error instanceof Error ? error.message : error}`);
    }
  }
}
