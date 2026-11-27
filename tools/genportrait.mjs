// Generate a class portrait through the AI Horde free anonymous tier.
//   node tools/genportrait.mjs <name> <model> <seed> <outFile> <prompt...>
// Env: GEN_NEG adds extra negatives. Prompt is sent as "<positive> ### <negative>".
// 576x576 / 24 steps is the anonymous limit (bigger sizes demand kudos).
// Queue waits of 10-15 min are normal; only anime checkpoints have free workers
// (MeinaMix, Counterfeit, Anything, Flat-2D Animerge, AbyssOrangeMix, Pastel Mix).
import fs from 'node:fs';

const [name, model, seed, outFile, ...promptParts] = process.argv.slice(2);
if (!name || !model || !seed || !outFile || !promptParts.length) {
  console.error('usage: node script name model seed outFile prompt');
  process.exit(2);
}
const positive = promptParts.join(' ');
const extraNeg = process.env.GEN_NEG ? ', ' + process.env.GEN_NEG : '';
const negative = 'nsfw, nude, child, loli, chibi, doll, photorealistic, 3d render, lowres, bad anatomy, bad hands, extra limbs, extra fingers, missing fingers, fused fingers, deformed, cropped head, cropped feet, out of frame, close-up, upper body, text, watermark, logo, signature, multiple characters' + extraNeg;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fetchRetry(url, opts, tries = 6) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fetch(url, opts); } catch (e) { last = e; console.log(`retry ${i + 1}: ${e.message}`); await sleep(4000); }
  }
  throw last;
}
const headers = { 'Content-Type': 'application/json', apikey: '0000000000', 'Client-Agent': 'DescentGame:1.0:local-art' };
const body = {
  prompt: `${positive} ### ${negative}`,
  params: { sampler_name: 'k_euler_a', cfg_scale: 7, height: 576, width: 576, steps: 24, n: 1, seed },
  models: [model], nsfw: false, censor_nsfw: true, slow_workers: true, r2: true
};
const submit = await fetchRetry('https://stablehorde.net/api/v2/generate/async', { method: 'POST', headers, body: JSON.stringify(body) });
if (!submit.ok) throw new Error(`submit ${submit.status}: ${await submit.text()}`);
const { id } = await submit.json();
console.log(`${name}: job ${id}`);
for (let i = 0; i < 90; i++) {
  await sleep(4000);
  const check = await (await fetchRetry(`https://stablehorde.net/api/v2/generate/check/${id}`)).json();
  if (i % 3 === 0) console.log(`${name}: wait=${check.wait_time}s queue=${check.queue_position} processing=${check.processing}`);
  if (check.faulted) throw new Error(`${name}: generation faulted`);
  if (check.done) {
    const status = await (await fetchRetry(`https://stablehorde.net/api/v2/generate/status/${id}`)).json();
    const gen = status.generations?.[0];
    if (!gen) throw new Error(`${name}: no generation returned`);
    let bytes;
    if (gen.img.startsWith('http')) bytes = Buffer.from(await (await fetch(gen.img)).arrayBuffer());
    else bytes = Buffer.from(gen.img, 'base64');
    fs.writeFileSync(outFile, bytes);
    console.log(`${name}: wrote ${outFile} (${bytes.length} bytes), model=${gen.model}, seed=${gen.seed}`);
    process.exit(0);
  }
}
throw new Error(`${name}: timed out`);
