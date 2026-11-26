const escapeText = (value) => String(value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const plot = { width: 560, height: 200, left: 42, right: 28, top: 26, bottom: 32 };

function chartFrame(series, options, draw) {
  const { width, left, right, top, bottom } = plot;
  const height = options.height ?? plot.height;
  const innerWidth = width - left - right;
  const innerHeight = height - top - bottom;
  const lower = options.min ?? 0;
  const upper = options.max ?? Math.ceil(Math.max(...series.map((point) => point.value)) * 1.15);
  const positionY = (value) => top + innerHeight * (upper - value) / (upper - lower);
  const inset = options.inset ?? 0;
  const positionX = (index) => left + inset + (innerWidth - inset * 2) * index / (series.length - 1);
  const ticks = Array.from({ length: 4 }, (_, index) => lower + (upper - lower) * index / 3);
  const grid = ticks.map((value) => `<g class="chart-axis-grid"><line x1="${left}" x2="${width - right}" y1="${positionY(value)}" y2="${positionY(value)}"/><text x="${left - 12}" y="${positionY(value) + 4}" text-anchor="end">${escapeText(Number(value.toFixed(1)))}</text></g>`).join('');
  const years = series.map((point, index) => `<text class="chart-year" x="${positionX(index)}" y="${height - 8}" text-anchor="middle">${escapeText(point.year)}${point.period === 'September' ? ' Sep' : ''}</text>`).join('');
  return `<div class="chart" data-chart><svg viewBox="0 0 ${width} ${height}" role="group" aria-label="${escapeText(options.title)}"><title>${escapeText(options.title)}</title>${grid}${lower < 0 ? `<line class="zero-line" x1="${left}" x2="${width - right}" y1="${positionY(0)}" y2="${positionY(0)}"/>` : ''}${draw({ positionX, positionY, lower, upper, innerWidth })}${years}</svg><div class="chart-tooltip" role="status" hidden></div></div>`;
}

function pointText(point, options) {
  return `${point.year}${point.period === 'September' ? ' September' : ''} · ${point.value.toFixed(options.decimals ?? 2)}${options.suffix ?? '%'} · Source: ${point.source}, ${point.year}${options.period ? ` (${options.period})` : ''}`;
}

export function lineChart(series, options = {}) {
  return chartFrame(series, options, ({ positionX, positionY, lower }) => {
    const points = series.map((point, index) => `${positionX(index)},${positionY(point.value)}`).join(' ');
    const fill = `${positionX(0)},${positionY(lower)} ${points} ${positionX(series.length - 1)},${positionY(lower)}`;
    return `<polygon class="chart-area" points="${fill}"/><polyline class="chart-line" points="${points}"/>${series.map((point, index) => {
      const tooltip = pointText(point, options);
      return `<g class="chart-target${index === series.length - 1 ? ' latest' : ''}" tabindex="0" role="img" aria-label="${escapeText(tooltip)}" data-tooltip="${escapeText(tooltip)}"><circle class="chart-hit" cx="${positionX(index)}" cy="${positionY(point.value)}" r="18"/><circle class="chart-dot" cx="${positionX(index)}" cy="${positionY(point.value)}" r="5"/><text class="chart-value" x="${positionX(index)}" y="${positionY(point.value) - 14}" text-anchor="middle">${escapeText(point.value.toFixed(options.decimals ?? 2))}${escapeText(options.suffix ?? '%')}</text><title>${escapeText(tooltip)}</title></g>`;
    }).join('')}`;
  });
}

export function barChart(series, options = {}) {
  const barOptions = { decimals: 1, suffix: 'm', max: 300, inset: 28, ...options };
  return chartFrame(series, barOptions, ({ positionX, positionY, lower, innerWidth }) => {
    const barWidth = Math.min(48, innerWidth / series.length * 0.5);
    return series.map((point, index) => {
      const tooltip = pointText(point, barOptions);
      return `<g class="chart-target${index === series.length - 1 ? ' latest' : ''}" tabindex="0" role="img" aria-label="${escapeText(tooltip)}" data-tooltip="${escapeText(tooltip)}"><rect class="chart-bar" x="${positionX(index) - barWidth / 2}" y="${positionY(point.value)}" width="${barWidth}" height="${positionY(lower) - positionY(point.value)}" rx="4"/><text class="chart-value" x="${positionX(index)}" y="${positionY(point.value) - 11}" text-anchor="middle">${escapeText(point.value.toFixed(barOptions.decimals))}</text><title>${escapeText(tooltip)}</title></g>`;
    }).join('');
  });
}

export function wireChartTooltips(root) {
  root.querySelectorAll('[data-chart]').forEach((chart) => {
    const tooltip = chart.querySelector('.chart-tooltip');
    chart.querySelectorAll('[data-tooltip]').forEach((target) => {
      const show = () => {
        tooltip.textContent = target.dataset.tooltip;
        tooltip.hidden = false;
        const bounds = chart.getBoundingClientRect();
        const point = target.getBoundingClientRect();
        const center = point.left + point.width / 2 - bounds.left;
        tooltip.style.left = `${Math.max(4, Math.min(center - tooltip.offsetWidth / 2, bounds.width - tooltip.offsetWidth - 4))}px`;
        tooltip.style.top = `${Math.max(0, point.top - bounds.top - tooltip.offsetHeight - 8)}px`;
      };
      const hide = () => { tooltip.hidden = true; };
      target.addEventListener('pointerenter', show);
      target.addEventListener('pointerleave', hide);
      target.addEventListener('focus', show);
      target.addEventListener('blur', hide);
    });
  });
}
