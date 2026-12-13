// LANTERN TIDE — entry program for the make.fun best-fishing-game bounty.
// The game itself is the static site in game/ (index.html + src/main.js, no
// build step, no network). This program hands it in: it copies game/ and
// screenshots/ beside this file into /output and writes /output/dossier.json
// with the vendored make.fun library, exactly as the grader will rebuild it.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

console.log('LANTERN TIDE — handing in the night-market fishing game');
console.log(`  game/ + screenshots/ -> ${out}`);

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps: at most 4 screenshots of 256 KiB, game/ within its file
// and byte budgets, and the dossier text the judge reads capped as below.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`  dossier.json written (${dossier.length} bytes) — the lanterns are lit, good fishing.`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    console.error('Fix the named file, then run again before submitting.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
