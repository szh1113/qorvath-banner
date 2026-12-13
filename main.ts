// Qorvath Banner entrypoint. Running this file with Node 22 stages the
// playable game and its screenshots into the output folder, then asks the
// vendored make.fun library to seal them into dossier.json. Locally, point
// MAKEFUN_OUTPUT_DIR at a scratch folder:  MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const rootDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Caps from this competition's scorer, mirrored here so a local run trips
// on exactly the same limits the grader enforces.
const scorerCaps: DossierCaps = {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function stageFolder(name: string): void {
  const from = join(rootDir, name);
  const to = join(outputDir, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

function measure(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = measure(full);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(full).size;
    }
  }
  return { files, bytes };
}

mkdirSync(outputDir, { recursive: true });
stageFolder('game');
stageFolder('screenshots');

try {
  const sealed = buildDossier(outputDir, scorerCaps);
  writeFileSync(join(outputDir, 'dossier.json'), sealed);
  const gameStats = measure(join(outputDir, 'game'));
  console.log(
    `Qorvath Banner ready: dossier.json ${sealed.length} bytes, ` +
      `game/ ${gameStats.files} files totalling ${gameStats.bytes} bytes, in ${outputDir}`,
  );
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`dossier refused: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
