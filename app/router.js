import { ROUTE_VIEWS, provinceRows, escapeHtml } from './views.js';
import { PROVINCES, HEADLINE } from './data.js';
import { wireChartTooltips } from './charts.js';

function wireProvinceTable() {
  const search = document.getElementById('province-search');
  if (!search) return;
  let column = 'rank';
  let direction = 1;
  const buttons = [...document.querySelectorAll('[data-sort]')];
  const rows = document.getElementById('province-rows');
  const rank = (province) => PROVINCES.indexOf(province);
  const sortValue = (province) => ({ rank: rank(province), name: province.name, population: province.population, share: province.population / HEADLINE.population.value, source: `${province.source} ${province.year}` })[column];
  const update = () => {
    const query = search.value.trim().toLocaleLowerCase();
    const visible = PROVINCES.filter((province) => province.name.toLocaleLowerCase().includes(query));
    visible.sort((first, second) => {
      const firstValue = sortValue(first);
      const secondValue = sortValue(second);
      return (typeof firstValue === 'string' ? firstValue.localeCompare(secondValue) : firstValue - secondValue) * direction || rank(first) - rank(second);
    });
    rows.innerHTML = visible.length ? provinceRows(visible) : `<tr><td class="no-results" colspan="5">No provinces match “${escapeHtml(search.value)}”. Try another name.</td></tr>`;
    document.getElementById('province-count').textContent = `Showing ${visible.length} of ${PROVINCES.length} provinces`;
    buttons.forEach((button) => {
      const active = button.dataset.sort === column;
      button.parentElement.setAttribute('aria-sort', active ? direction === 1 ? 'ascending' : 'descending' : 'none');
      button.querySelector('span').textContent = active ? direction === 1 ? '↑' : '↓' : '↕';
    });
  };
  search.addEventListener('input', update);
  buttons.forEach((button) => button.addEventListener('click', () => {
    direction = column === button.dataset.sort ? direction * -1 : 1;
    column = button.dataset.sort;
    update();
  }));
}

export function wireMobileMenu() {
  const toggle = document.querySelector('.menu-toggle');
  const navigation = document.getElementById('main-nav');
  const close = () => {
    toggle.setAttribute('aria-expanded', 'false');
    navigation.classList.remove('is-open');
  };
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    navigation.classList.toggle('is-open', open);
  });
  navigation.addEventListener('click', (event) => { if (event.target.closest('a')) close(); });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
  document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    document.getElementById('main-content')?.focus();
    document.getElementById('main-content')?.scrollIntoView();
  });
}

export function render() {
  window.__shotReady = false;
  const path = location.hash.slice(1) || '/';
  const route = ROUTE_VIEWS[path];
  const app = document.getElementById('app');
  app.innerHTML = route ? route.view() : '<div class="page not-found"><p class="eyebrow">STATISTIK INDONESIA</p><h1 id="main-content">This section could not be found.</h1><p>Return to the overview to explore the national indicators.</p><a href="#/">Go to the overview →</a></div>';
  document.title = `${route?.title || 'Section not found'} — Statistik Indonesia`;
  document.querySelectorAll('#main-nav a').forEach((link) => {
    if (link.hash === `#${path}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.querySelector('.menu-toggle').setAttribute('aria-expanded', 'false');
  document.getElementById('main-nav').classList.remove('is-open');
  wireProvinceTable();
  wireChartTooltips(app);
  window.scrollTo(0, 0);
  requestAnimationFrame(() => requestAnimationFrame(() => { window.__shotReady = true; }));
}
