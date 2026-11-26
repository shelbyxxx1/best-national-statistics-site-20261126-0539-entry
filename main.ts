import * as files from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const repositoryDirectory = fileURLToPath(new URL('.', import.meta.url));
const outputDirectory = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
const dossierLimits = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
};

files.mkdirSync(outputDirectory, { recursive: true });
for (const directory of ['app', 'screenshots']) {
  files.cpSync(join(repositoryDirectory, directory), join(outputDirectory, directory), { recursive: true });
}
const dossierContents = buildDossier(outputDirectory, dossierLimits);
files.writeFileSync(join(outputDirectory, 'dossier.json'), dossierContents);
console.log('Statistik Indonesia: app, screenshots and dossier are ready.');
