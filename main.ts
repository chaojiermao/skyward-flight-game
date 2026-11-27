// Skyward Courier — hand-in program for the make.fun "Make the best flight game" bounty.
//
// The game itself is the static site in game/ (open game/index.html in a browser and fly).
// This program is what the grader runs: it stages game/ and screenshots/ into the output
// directory and writes dossier.json there with the vendored make.fun library, so the judge
// reads exactly the files that were handed in. It uses only the Node.js standard library
// and writes the same bytes on every run.
//
// Outside the grader, point MAKEFUN_OUTPUT_DIR at a scratch folder:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoDir = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Stage the playable game first, then the maker's screenshots of it.
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoDir, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoDir, 'screenshots'))) {
  cpSync(join(repoDir, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// The caps below are the gate's own limits for this bounty: the dossier text cap, at most
// 4 screenshots of at most 256 KiB each, and game/ within 993 entries and 48 MiB.
const dossierBytes = buildDossier(outputDir, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, 'dossier.json'), dossierBytes);

console.log(`skyward-courier: staged game + screenshots and wrote dossier.json (${dossierBytes.length} bytes) to ${outputDir}`);
