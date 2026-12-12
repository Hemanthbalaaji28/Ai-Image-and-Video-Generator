/** npm run probe:hf — inspects public HF Spaces for callable video APIs. */
const searches = ['wan 2.1', 'wan2.1', 'ltx video', 'cogvideox', 'mochi 1'];

async function json(url, init) {
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(45_000) });
    const text = await res.text();
    return { status: res.status, text };
  } catch (error) {
    return { status: 0, text: error instanceof Error ? error.message : String(error) };
  }
}

for (const query of searches) {
  const found = await json(
    `https://huggingface.co/api/spaces?search=${encodeURIComponent(query)}&limit=8&sort=likes&direction=-1`,
  );
  console.log(`\n=== SEARCH: ${query} (${found.status}) ===`);
  if (found.status !== 200) {
    console.log('  ' + found.text.slice(0, 200));
    continue;
  }
  let spaces = [];
  try {
    spaces = JSON.parse(found.text);
  } catch {
    continue;
  }
  for (const space of spaces.slice(0, 6)) {
    console.log(
      `  ${space.id}  stage=${space.runtime?.stage ?? '?'} hardware=${space.runtime?.hardware?.current ?? '?'} likes=${space.likes ?? 0}`,
    );
  }

  const first = spaces[0];
  if (!first) continue;
  const host = `${first.id.toLowerCase().replace(/[._]/g, '-')}.hf.space`;
  const config = await json(`https://${host}/config`);
  console.log(`  CONFIG ${host}: ${config.status}`);
  if (config.status !== 200) {
    console.log('    ' + config.text.slice(0, 160));
    continue;
  }
  try {
    const cfg = JSON.parse(config.text);
    const apis = (cfg.dependencies ?? [])
      .filter((d) => d.api_name)
      .map((d) => ({
        api: d.api_name,
        inputs: (d.inputs ?? []).length,
        outputs: (d.outputs ?? []).length,
        queue: d.queue,
      }));
    console.log('    APIs: ' + JSON.stringify(apis));
    const labels = (cfg.components ?? [])
      .map((c, i) => ({ i, type: c.type, label: c.props?.label }))
      .filter((c) => ['textbox', 'slider', 'dropdown', 'video', 'image', 'number'].includes(c.type))
      .slice(0, 18);
    console.log('    components: ' + JSON.stringify(labels));
  } catch {
    console.log('    failed to parse config');
  }
}
