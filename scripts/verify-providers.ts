/**
 * npm run verify:providers
 * Exercises the real provider layer without touching Supabase tables:
 * 1. prompt refinement through the configured LLM gateway
 * 2. Agnes image generation (base64 -> bytes)
 * 3. Agnes video submission + one status poll
 */
import { readFileSync } from 'node:fs';

for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}

async function main() {
  const { refinePrompt } = await import('../src/lib/ai/refine');
  const { agnesImage } = await import('../src/lib/providers/image/agnes');
  const { agnesVideo } = await import('../src/lib/providers/video/agnes');

  console.log('1. Prompt refinement');
  try {
    const started = Date.now();
    const { data, engine } = await refinePrompt({
      originalPrompt: 'a lighthouse in a storm at dusk',
      generationType: 'image',
      provider: 'agnes',
      model: 'agnes-image-2.1-flash',
      mode: 'standard',
      aspectRatio: '16:9',
    });
    console.log(`   PASS engine=${engine} in ${Date.now() - started}ms`);
    console.log(`   prompt=${data.refined_prompt.slice(0, 120)}…`);
    console.log(`   intent_preserved=${data.intent_preserved}`);
  } catch (error) {
    console.log(`   FAIL ${error instanceof Error ? error.message : error}`);
  }

  console.log('\n2. Agnes image');
  try {
    const started = Date.now();
    const result = await agnesImage.generate({
      prompt: 'a brass lighthouse on a basalt cliff during a storm, cinematic',
      width: 1280,
      height: 720,
      seed: 7,
      model: 'agnes-image-2.1-flash',
    });
    if (result.kind === 'bytes') {
      const magic = Buffer.from(result.data.slice(0, 8)).toString('hex');
      const isPng = result.data[0] === 0x89 && result.data[1] === 0x50;
      console.log(
        `   ${isPng ? 'PASS' : 'FAIL'} kind=bytes bytes=${result.data.byteLength} magic=${magic} in ${Date.now() - started}ms`,
      );
    } else {
      console.log(`   PASS kind=url url=${result.url.slice(0, 80)} in ${Date.now() - started}ms`);
    }
  } catch (error) {
    console.log(`   FAIL ${error instanceof Error ? error.message : error}`);
  }

  console.log('\n3. Agnes video submission');
  try {
    const started = Date.now();
    const job = await agnesVideo.generate({
      prompt: 'slow pan across a calm ocean at sunset, cinematic, gentle motion',
      durationSeconds: 5,
      model: 'agnes-video-2.5-flash',
    });
    console.log(
      `   PASS submitted id=${job.providerJobId} state=${job.state} in ${Date.now() - started}ms`,
    );

    const status = await agnesVideo.getStatus(job.providerJobId);
    console.log(
      `   status=${status.state} urls=${status.outputUrls?.length ?? 0} error=${status.errorMessage ?? 'none'}`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.log(
      `   ${/queue is full/i.test(message) ? 'BLOCKED (provider queue)' : 'FAIL'} ${message}`,
    );
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
