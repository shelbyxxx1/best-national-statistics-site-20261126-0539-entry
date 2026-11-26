import { lstatSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import assert from 'node:assert/strict';
import { buildDossier } from '../vendor/makefun-frontend.ts';
import { HEADLINE, POPULATION_SERIES, GDP_GROWTH_SERIES, INFLATION_SERIES, UNEMPLOYMENT_SERIES, POVERTY_SERIES, PROVINCES } from '../app/data.js';

function listFiles(directory) {
  return readdirSync(directory).sort().flatMap((name) => {
    const path = join(directory, name);
    const information = lstatSync(path);
    assert(!information.isSymbolicLink(), `Symlink is not permitted: ${path}`);
    if (information.isDirectory()) return listFiles(path);
    assert(information.isFile(), `Special file is not permitted: ${path}`);
    return [path];
  });
}

function jpegDimensions(buffer) {
  assert.equal(buffer.readUInt16BE(0), 0xffd8, 'Missing JPEG start marker');
  assert.equal(buffer.readUInt16BE(buffer.length - 2), 0xffd9, 'Missing JPEG end marker');
  let offset = 2;
  while (offset < buffer.length) {
    assert.equal(buffer[offset], 0xff, 'Invalid JPEG segment marker');
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      return { width: buffer.readUInt16BE(offset + 7), height: buffer.readUInt16BE(offset + 5) };
    }
    offset += length + 2;
  }
  throw new Error('JPEG dimensions were not found');
}

function outputDigest() {
  const digest = createHash('sha256');
  for (const path of listFiles('out')) digest.update(path).update(readFileSync(path));
  return digest.digest('hex');
}

const appFiles = listFiles('app');
const sourceFiles = [...appFiles, 'main.ts'];
const forbiddenNetworkSyntax = /https?:\/\/|\/\/host|(?:["'\s])\/\/[a-z0-9]|fetch\s*\(|XMLHttpRequest|WebSocket/i;
for (const path of sourceFiles) {
  assert(!forbiddenNetworkSyntax.test(readFileSync(path, 'utf8')), `Network syntax in ${path}`);
}
assert(appFiles.every((path) => ['.html', '.js', '.css'].includes(extname(path))), 'Unexpected app asset');
const style = readFileSync('app/style.css', 'utf8');
assert(!/@font-face|@import|url\s*\(/i.test(style), 'External font or asset reference in CSS');
assert(!/<(?:img|video|audio|iframe|object|embed)\b/i.test(appFiles.map((path) => readFileSync(path, 'utf8')).join('\n')), 'Media element in app');

const expectedSeries = [
  [POPULATION_SERIES, [270.2, 272.3, 275.8, 278.7, 281.6]],
  [GDP_GROWTH_SERIES, [-2.07, 3.70, 5.31, 5.05, 5.03]],
  [INFLATION_SERIES, [1.68, 1.87, 5.51, 2.61, 1.57]],
  [UNEMPLOYMENT_SERIES, [7.07, 6.49, 5.86, 5.32, 4.91]],
  [POVERTY_SERIES, [9.71, 9.57, 9.36, 8.57]],
];
for (const [series, expected] of expectedSeries) {
  assert.deepEqual(series.map((point) => point.value), expected);
  assert(series.every((point) => point.source === 'BPS' && Number.isInteger(point.year)));
}
assert.equal(POVERTY_SERIES.at(-1).period, 'September');
assert(Object.values(HEADLINE).every((datum) => datum.source && datum.year));
assert.deepEqual(PROVINCES.map((province) => province.population), [50.3, 41.8, 37.9, 15.6, 12.4, 10.6, 9.2, 9.0, 8.8, 6.9]);
assert(PROVINCES.every((province) => province.source === 'BPS projection' && province.year === 2024 && province.period === 'mid-2024, rounded'));

const shots = JSON.parse(readFileSync('shots.json', 'utf8'));
assert.equal(shots.length, 4);
const screenshotChecks = shots.map((shot) => {
  const path = join('screenshots', shot.file);
  const bytes = statSync(path).size;
  const dimensions = jpegDimensions(readFileSync(path));
  assert(bytes <= 262144, `${shot.file} exceeds 256 KiB`);
  assert(Math.max(dimensions.width, dimensions.height) <= 1280, `${shot.file} is too large`);
  assert(Math.min(dimensions.width, dimensions.height) >= 360, `${shot.file} is too small`);
  assert.deepEqual(dimensions, shot.viewport);
  return { file: shot.file, bytes, ...dimensions };
});

const parsedDossier = JSON.parse(readFileSync('out/dossier.json', 'utf8'));
assert(parsedDossier && Object.keys(parsedDossier).length > 0, 'Dossier is empty');
assert(statSync('out/app/index.html').size > 0);
assert.equal(readdirSync('out/screenshots').length, 4);
const dossierOptions = { text_max_bytes: 163840, screenshots: { max: 4, max_bytes: 262144 }, app_max_files: 993, app_max_bytes: 16777216 };
assert(readFileSync('out/dossier.json').equals(Buffer.from(buildDossier(resolve('out'), dossierOptions))), 'Dossier differs from the kit library output');
const firstDigest = outputDigest();
const started = performance.now();
const secondRun = spawnSync(process.execPath, ['main.ts'], { cwd: process.cwd(), env: { ...process.env, MAKEFUN_OUTPUT_DIR: 'out' }, encoding: 'utf8', timeout: 10000 });
const runtimeMilliseconds = Math.round(performance.now() - started);
assert.equal(secondRun.status, 0, secondRun.stderr || secondRun.error?.message);
assert.equal(outputDigest(), firstDigest, 'Repeated hand-in changed the output bytes');
assert(runtimeMilliseconds < 10000);

const browserReport = JSON.parse(readFileSync('browser-report.json', 'utf8'));
assert.equal(browserReport.routes.length, 7);
assert.equal(browserReport.consoleErrors, 0);
assert.deepEqual(browserReport.externalRequests, []);
assert(browserReport.screenshots.every((shot) => shot.ready));
const report = {
  networkSyntaxMatches: 0,
  externalFontOrMediaReferences: 0,
  appFiles: appFiles.length,
  appBytes: appFiles.reduce((total, path) => total + statSync(path).size, 0),
  firstLoadGzipBytes: appFiles.reduce((total, path) => total + gzipSync(readFileSync(path), { level: 9 }).length, 0),
  verifiedSeries: expectedSeries.length,
  screenshots: screenshotChecks,
  dossierBytes: statSync('out/dossier.json').size,
  dossierKeys: Object.keys(parsedDossier),
  dossierMatchesLibrary: true,
  repeatedOutputIdentical: true,
  outputSha256: firstDigest,
  handInRuntimeMilliseconds: runtimeMilliseconds,
};
writeFileSync('verification-report.json', JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
