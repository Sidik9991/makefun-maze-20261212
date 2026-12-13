// TIDELINE — hand-in entrypoint (Node 22, standard library only).
//
// What this program does, in order:
//   1. Copies the game's static files (game/) into the output directory.
//   2. Copies the screenshot sheet (screenshots/) alongside them.
//   3. Builds dossier.json for the output tree with the vendored make.fun
//      game library, respecting the size caps the grader enforces.
//
// The grader runs this with no arguments and expects the output under
// /output. For a local dry run, point MAKEFUN_OUTPUT_DIR at a scratch
// folder instead:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// Directory this file lives in (the repository root), and where the
// hand-in artifacts should land.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Step 1+2: stage the game and its screenshots into the output tree.
// The screenshots folder is created even if the repo copy is missing, so
// the dossier builder always sees the expected layout.
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'), { recursive: true });
}

// Caps the dossier must respect: total text budget, at most four
// screenshots of 256 KiB each, and generous limits on the game tree.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Step 3: write the dossier. A DossierError means the staged tree breaks
// a cap — report it cleanly and exit non-zero so the failure is visible;
// anything else is a real bug and should crash loudly.
try {
  const dossierPath = join(outputDir, 'dossier.json');
  writeFileSync(dossierPath, buildDossier(outputDir, caps));
  console.log(`main.ts: wrote ${dossierPath}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
