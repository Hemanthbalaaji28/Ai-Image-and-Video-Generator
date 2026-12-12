/** npm run verify:video — submits a 5s Agnes clip and polls status a few times. */
import { readFileSync } from 'node:fs';

for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].trim();
}

async function main() {
  const { agnesVideo } = await import('../src/lib/providers/video/agnes');

  let job;
  try {
    job = await agnesVideo.generate({
      prompt: 'slow pan across a calm ocean at sunset, cinematic, gentle motion',
      durationSeconds: 5,
      model: 'agnes-video-2.5-flash',
    });
    console.log(`submitted id=${job.providerJobId} state=${job.state}`);
  } catch (error) {
    console.log(`submit failed: ${error instanceof Error ? error.message : error}`);
    return;
  }

  for (let attempt = 0; attempt < 6; attempt++) {
    await new Promise((r) => setTimeout(r, 10_000));
    const status = await agnesVideo.getStatus(job.providerJobId);
    console.log(
      `poll ${attempt + 1}: state=${status.state} urls=${status.outputUrls?.length ?? 0} error=${status.errorMessage ?? 'none'}`,
    );
    if (status.state === 'completed' || status.state === 'failed') break;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
