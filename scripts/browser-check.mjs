import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const origin = process.env.TEST_ORIGIN || 'http://localhost:8080';
const chromium = process.env.CHROME_BIN || '/opt/meta-chromium/chrome';
const policyFile = resolve('scripts/chrome-webgl-policy.txt');
const policyHash = createHash('sha256').update(readFileSync(policyFile)).digest('hex');
const browser = spawn(chromium, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
  '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
  '--disable-component-update', '--disable-sync', '--hide-scrollbars',
  '--no-proxy-server',
  `--hatch-webgl-allowed-domains-file=${policyFile}`, `--hatch-webgl-allowed-domains-sha256=${policyHash}`,
  '--host-resolver-rules=MAP localhost [::1]',
  '--ip-address-space-overrides=[::1]:8080=public,127.0.0.1:8080=public',
  '--remote-debugging-port=9222', `--user-data-dir=${resolve('.browser-profile')}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'] });
let browserOutput = '';
browser.stderr.on('data', (chunk) => { browserOutput += chunk.toString(); });
const pause = (duration) => new Promise((done) => setTimeout(done, duration));
const errors = [];
const remoteRequests = new Set();
const requestedFiles = new Set();
const report = { routes: [], controls: {}, screenshots: [] };
let socket;

try {
  let pages;
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      pages = await (await fetch('http://127.0.0.1:9222/json/list')).json();
      if (pages.some((page) => page.type === 'page')) break;
    } catch {}
    await pause(100);
  }
  const target = pages?.find((page) => page.type === 'page');
  assert(target, `Chrome did not start: ${browserOutput.slice(-2000)}`);
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, reject) => {
    socket.addEventListener('open', done, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let nextId = 0;
  const pending = new Map();
  socket.addEventListener('message', (event) => {
    const message = JSON.parse(event.data);
    if (message.id) {
      const callback = pending.get(message.id);
      if (!callback) return;
      pending.delete(message.id);
      if (message.error) callback.reject(new Error(JSON.stringify(message.error)));
      else callback.done(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
    if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args);
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push(message.params.entry);
    if (message.method === 'Network.requestWillBeSent') {
      const address = message.params.request.url;
      if (address.startsWith(origin)) requestedFiles.add(address);
      else if (!address.startsWith('data:') && !address.startsWith('about:')) remoteRequests.add(address);
    }
    if (message.method === 'Network.loadingFailed') errors.push(message.params);
  });
  const command = (method, params = {}) => new Promise((done, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 12000);
    pending.set(id, { done: (value) => { clearTimeout(timer); done(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (expression) => {
    const result = await command('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  };
  const waitFor = async (expression) => {
    for (let attempt = 0; attempt < 80; attempt++) {
      if (await evaluate(expression)) return;
      await pause(60);
    }
    throw new Error(`Browser condition did not become true: ${expression}`);
  };
  const setViewport = async (width, height, mobile = false) => {
    await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await command('Emulation.setTouchEmulationEnabled', { enabled: mobile });
  };
  const openRoute = async (path) => {
    await evaluate('window.__shotReady = false');
    await command('Page.navigate', { url: `${origin}/${path}` });
    await waitFor('window.__shotReady === true');
  };
  await command('Runtime.enable');
  await command('Page.enable');
  await command('Log.enable');
  await command('Network.enable');
  await setViewport(1280, 800);
  await openRoute('#/');
  const routes = ['#/', '#/population', '#/economy', '#/employment', '#/poverty', '#/provinces', '#/about'];
  for (const route of routes) {
    if (route !== '#/') {
      await evaluate(`document.querySelector('#main-nav a[href="${route}"]').click()`);
      await waitFor(`location.hash === '${route}' && window.__shotReady === true`);
    }
    const state = await evaluate(`({ route: location.hash, title: document.querySelector('h1').textContent, sourceLabels: document.querySelectorAll('.source, .table-source').length, overflow: document.documentElement.scrollWidth > innerWidth, textLength: document.querySelector('main').textContent.length })`);
    assert(state.title.length > 5 && state.textLength > 300, `Route is incomplete: ${route}`);
    assert.equal(state.overflow, false, `Desktop overflow on ${route}`);
    report.routes.push(state);
  }
  await openRoute('#/provinces');
  await evaluate(`document.querySelector('#province-search').value='java';document.querySelector('#province-search').dispatchEvent(new Event('input',{bubbles:true}))`);
  assert.equal(await evaluate(`document.querySelectorAll('#province-rows tr').length`), 3);
  assert.equal(await evaluate(`document.querySelector('#province-count').textContent`), 'Showing 3 of 10 provinces');
  report.controls.search = 'java filters 10 rows to 3';
  await evaluate(`document.querySelector('#province-search').value='no matching province';document.querySelector('#province-search').dispatchEvent(new Event('input',{bubbles:true}))`);
  assert.match(await evaluate(`document.querySelector('#province-rows').textContent`), /No provinces match/);
  await evaluate(`document.querySelector('#province-search').value='';document.querySelector('#province-search').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('[data-sort="population"]').click()`);
  assert.equal(await evaluate(`document.querySelector('#province-rows tr th').textContent`), 'Riau');
  await evaluate(`document.querySelector('[data-sort="population"]').click()`);
  assert.equal(await evaluate(`document.querySelector('#province-rows tr th').textContent`), 'West Java');
  await evaluate(`document.querySelector('[data-sort="name"]').click()`);
  assert.equal(await evaluate(`document.querySelector('#province-rows tr th').textContent`), 'Banten');
  await evaluate(`document.querySelector('[data-sort="name"]').click()`);
  assert.equal(await evaluate(`document.querySelector('#province-rows tr th').textContent`), 'West Java');
  for (const sortColumn of ['rank', 'share', 'source']) {
    await evaluate(`document.querySelector('[data-sort="${sortColumn}"]').click()`);
    assert.equal(await evaluate(`document.querySelector('[data-sort="${sortColumn}"]').parentElement.getAttribute('aria-sort')`), 'ascending');
    await evaluate(`document.querySelector('[data-sort="${sortColumn}"]').click()`);
    assert.equal(await evaluate(`document.querySelector('[data-sort="${sortColumn}"]').parentElement.getAttribute('aria-sort')`), 'descending');
  }
  report.controls.sort = 'All 5 headers toggle ascending/descending; numeric and alphabetical order verified';
  await openRoute('#/economy');
  const latestPoint = await evaluate(`(() => {const bounds=document.querySelector('.chart-target.latest .chart-dot').getBoundingClientRect();return {x:bounds.x+bounds.width/2,y:bounds.y+bounds.height/2}})()`);
  await command('Input.dispatchMouseEvent', { type: 'mouseMoved', ...latestPoint });
  await waitFor(`!document.querySelector('.chart-tooltip').hidden`);
  const tooltip = await evaluate(`document.querySelector('.chart-tooltip').textContent`);
  assert.match(tooltip, /2024 · 5\.03% · Source: BPS, 2024/);
  report.controls.tooltip = tooltip;
  await evaluate(`document.querySelector('.chart-target').focus()`);
  assert.match(await evaluate(`document.querySelector('.chart-tooltip').textContent`), /-2\.07%/);
  report.controls.keyboardTooltip = 'First point focus displays −2.07%';
  await openRoute('#/');
  await evaluate(`document.querySelectorAll('[data-chart]')[1].querySelector('.chart-target.latest').dispatchEvent(new PointerEvent('pointerenter'))`);
  assert.match(await evaluate(`document.querySelectorAll('.chart-tooltip')[1].textContent`), /281\.6m · Source: BPS, 2024/);
  report.controls.barTooltip = '2024 · 281.6m · Source: BPS, 2024';
  await openRoute('#/poverty');
  await evaluate(`document.querySelector('.chart-target.latest').focus()`);
  assert.match(await evaluate(`document.querySelector('.chart-tooltip').textContent`), /2024 September · 8\.57%/);
  report.controls.povertyPeriod = 'September is included in the exact-value tooltip';
  await setViewport(390, 844, true);
  await openRoute('#/');
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('#main-nav')).display`), 'none');
  await evaluate(`document.querySelector('.menu-toggle').click()`);
  assert.equal(await evaluate(`document.querySelector('.menu-toggle').getAttribute('aria-expanded')`), 'true');
  await evaluate(`document.querySelector('#main-nav a[href="#/population"]').click()`);
  await waitFor(`location.hash === '#/population' && window.__shotReady`);
  assert.equal(await evaluate(`document.querySelector('.menu-toggle').getAttribute('aria-expanded')`), 'false');
  report.controls.mobileMenu = 'Opens, navigates and collapses';
  for (const route of routes) {
    await openRoute(route);
    assert.equal(await evaluate('document.documentElement.scrollWidth > innerWidth'), false, `Phone overflow on ${route}`);
  }
  await openRoute('#/provinces');
  assert(await evaluate(`document.querySelector('.table-scroll').scrollWidth > document.querySelector('.table-scroll').clientWidth`));
  await evaluate(`document.querySelector('.table-scroll').scrollLeft=200`);
  assert(await evaluate(`document.querySelector('.table-scroll').scrollLeft>0`));
  report.controls.phoneTable = 'Table scrolls without page overflow; all routes checked at 390px';
  mkdirSync('screenshots', { recursive: true });
  const shots = JSON.parse(readFileSync('shots.json', 'utf8'));
  for (const shot of shots) {
    await setViewport(shot.viewport.width, shot.viewport.height, shot.viewport.width < 700);
    await openRoute(shot.path);
    await command('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
    await evaluate(`document.activeElement?.blur();window.scrollTo(0,0)`);
    await pause(180);
    const capture = await command('Page.captureScreenshot', { format: 'jpeg', quality: 88, fromSurface: true, captureBeyondViewport: false });
    writeFileSync(resolve('screenshots', shot.file), Buffer.from(capture.data, 'base64'));
    const layout = await evaluate(`Object.fromEntries(['.home-hero','.home-metrics','.chart-grid','.province-panel','.reading-note'].map(selector=>{const element=document.querySelector(selector);const rect=element?.getBoundingClientRect();return [selector,rect?{top:Math.round(rect.top),bottom:Math.round(rect.bottom)}:null]}))`);
    report.screenshots.push({ file: shot.file, ...shot.viewport, ready: await evaluate('window.__shotReady'), layout });
  }
  assert.equal(errors.length, 0, `Browser errors: ${JSON.stringify(errors)}`);
  assert.equal(remoteRequests.size, 0, `External requests: ${[...remoteRequests]}`);
  report.consoleErrors = errors.length;
  report.externalRequests = [...remoteRequests];
  report.localFiles = [...requestedFiles];
  writeFileSync('browser-report.json', JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  console.error(error);
  console.error(JSON.stringify({ browserErrors: errors, remoteRequests: [...remoteRequests], requestedFiles: [...requestedFiles], browserOutput: browserOutput.slice(-2500) }, null, 2));
  process.exitCode = 1;
} finally {
  socket?.close();
  browser.kill('SIGTERM');
}
