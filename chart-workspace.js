import { calculateIndicators, chartPeriods } from './chart-data.js';

const chartWidth = 1000;
const plotPad = 8;
const currencyFormat = currency => new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 });
const valueText = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const volumeText = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const axisText = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2, notation: 'compact' });
const dayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric'
});
const intradayFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric',
  hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
});
const utcChartTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short'
});
const utcChartDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric'
});
const indicators = [
  ['sma', 'Moving average (20)'],
  ['bollinger', 'Bollinger Bands (20, 2)'],
  ['rsi', 'RSI (14)'],
  ['macd', 'MACD (12, 26, 9)']
];
const seriesLabels = {
  close: 'Close', sma: 'Moving average', upper: 'Upper band', lower: 'Lower band',
  rsi: 'RSI', macd: 'MACD', signal: 'Signal', histogram: 'Histogram'
};

function chartMarkup(african) {
  return `<section class="chart-workspace" aria-label="Price history">
    <header class="chart-heading">
      <div>
        <h3>Price history</h3>
        <p data-chart-instrument>${african ? 'Choose an African stock to view its chart.' : 'Choose an Alpaca stock or ETF to view its chart.'}</p>
      </div>
      <div class="chart-price" data-chart-price hidden>
        <small>Latest chart close</small>
        <strong data-chart-close></strong>
      </div>
    </header>
    <div class="chart-controls" data-chart-controls hidden>
      <div class="chart-periods" role="group" aria-label="Chart period">
        ${Object.entries(chartPeriods).map(([key, { label }]) =>
          `<button type="button" data-chart-period="${key}" title="${label}" aria-pressed="false">${key}</button>`).join('')}
      </div>
      <fieldset class="chart-indicators">
        <legend>Indicators</legend>
        ${indicators.map(([key, label]) =>
          `<label><input type="checkbox" value="${key}" data-chart-indicator> ${label}</label>`).join('')}
      </fieldset>
    </div>
    <p data-chart-status role="status" hidden></p>
    <button type="button" class="investor-quiet chart-retry" data-chart-retry hidden>Retry chart</button>
    <div data-chart-results hidden>
      <p class="chart-meta" data-chart-meta></p>
      <div data-chart-plots></div>
      <div class="chart-dates"><time data-chart-first></time><time data-chart-last></time></div>
      <label class="chart-inspector">
        <span>Inspect a bar</span>
        <input type="range" min="0" value="0" data-chart-step>
      </label>
      <time class="chart-bar-time" data-chart-bar-time></time>
      <dl class="chart-bar-values" data-chart-values></dl>
    </div>
  </section>`;
}

function trace(values, x, y) {
  let hasPrevious = false;
  return values.map((value, index) => {
    const command = hasPrevious ? 'L' : 'M';
    hasPrevious = Number.isFinite(value);
    if (!hasPrevious) return '';
    const position = `${x(index).toFixed(2)},${y(value).toFixed(2)}`;
    return `${command}${position}${command === 'M' ? 'L' + position : ''}`;
  }).join(' ');
}

function histogramBars(values, x, y) {
  const width = Math.min(16, 720 / values.length);
  return values.map((value, index) => {
    if (!Number.isFinite(value)) return '';
    const top = Math.min(y(0), y(value));
    const height = Math.abs(y(value) - y(0));
    return `<rect class="chart-histogram ${value < 0 ? 'negative' : 'positive'}" x="${x(index) - width / 2}" y="${top}" width="${width}" height="${height}"/>`;
  }).join('');
}

function graph(title, series, x, { height, bounds, reference = [], histogram = false }) {
  const all = Object.values(series).flat().filter(Number.isFinite);
  if (!all.length) return `<div class="chart-note"><h4>${title}</h4><p>More price observations are needed to calculate this indicator.</p></div>`;
  if (histogram) all.push(0);
  let [low, high] = bounds ?? [Math.min(...all), Math.max(...all)];
  if (!bounds) {
    const margin = (high - low) * 0.07 || Math.abs(high) * 0.01 || 0.01;
    low -= margin;
    high += margin;
  }
  const y = value => plotPad + (high - value) / (high - low) * (height - 2 * plotPad);
  const ticks = [high, ...(reference.length ? reference : [(high + low) / 2]), low];
  const lines = Object.entries(series).map(([key, values]) =>
    key === 'histogram' ? histogramBars(values, x, y) :
      `<path class="chart-series chart-series-${key}" d="${trace(values, x, y)}"/>`).join('');
  const legend = Object.keys(series).map(key =>
    `<span><i class="chart-legend-${key}"></i>${seriesLabels[key]}</span>`).join('');
  return `<section class="chart-pane">
    <div class="chart-pane-label"><h4>${title}</h4><div class="chart-legend">${legend}</div></div>
    <div class="chart-plot">
      <svg data-chart-plot viewBox="0 0 ${chartWidth} ${height}" preserveAspectRatio="none" style="--plot-height:${height}px" aria-hidden="true">
        ${ticks.map(value => `<line class="chart-grid${reference.includes(value) ? ' chart-reference' : ''}" x1="0" x2="${chartWidth}" y1="${y(value)}" y2="${y(value)}"/>`).join('')}
        ${lines}
        <line class="chart-cursor" data-chart-cursor y1="0" y2="${height}"/>
      </svg>
      <div class="chart-axis" aria-hidden="true">
        ${ticks.map(value => `<span style="top:${100 * y(value) / height}%">${axisText.format(value)}</span>`).join('')}
      </div>
    </div>
  </section>`;
}

export function mountChartWorkspace(host, { requestHeaders, source = 'alpaca' }) {
  const african = source === 'mystocks';
  const marketSource = african ? 'MyStocks Africa' : 'Alpaca IEX';
  host.innerHTML = chartMarkup(african);
  const get = name => host.querySelector(`[data-chart-${name}]`);
  const periodButtons = [...host.querySelectorAll('[data-chart-period]')];
  const enabled = new Set();
  let period = african ? '1D' : '1M';
  let instrument;
  let controller;
  let bars = [];
  let series = {};
  let activeBar = 0;
  let timeFormat = dayFormat;
  let currency = 'USD';
  let priceText = currencyFormat(currency);
  const displayedPrice = value => Number.isFinite(value) ? priceText.format(value) : '—';

  const x = index => bars.length > 1
    ? plotPad + index * (chartWidth - 2 * plotPad) / (bars.length - 1) : chartWidth / 2;

  function setStatus(message, retry = false) {
    get('status').hidden = !message;
    get('status').textContent = message;
    get('retry').hidden = !retry;
  }

  function displayBar(index) {
    const bar = bars[index];
    if (!bar) return;
    activeBar = index;
    get('step').value = index;
    get('bar-time').dateTime = bar.time;
    get('bar-time').textContent = timeFormat.format(new Date(bar.time));
    get('step').setAttribute('aria-valuetext', get('bar-time').textContent + ', close ' + priceText.format(bar.close));
    const values = [
      ['Open', displayedPrice(bar.open)], ['High', displayedPrice(bar.high)],
      ['Low', displayedPrice(bar.low)], ['Close', displayedPrice(bar.close)],
      [african ? 'Reported volume' : 'IEX volume', Number.isFinite(bar.volume) ? volumeText.format(bar.volume) : '—']
    ];
    for (const [key, label] of Object.entries(seriesLabels)) {
      if (key === 'close') continue;
      const indicator = key === 'upper' || key === 'lower' ? 'bollinger' :
        key === 'signal' || key === 'histogram' ? 'macd' : key;
      if (enabled.has(indicator) || (key === 'sma' && enabled.has('bollinger'))) {
        values.push([label, series[key][index] === null ? '—' : valueText.format(series[key][index])]);
      }
    }
    get('values').innerHTML = values.map(([label, value]) =>
      `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');
    for (const cursor of host.querySelectorAll('[data-chart-cursor]')) {
      cursor.setAttribute('x1', x(index));
      cursor.setAttribute('x2', x(index));
    }
  }

  function draw() {
    if (!bars.length) return;
    const prices = { close: series.close };
    if (enabled.has('sma') || enabled.has('bollinger')) prices.sma = series.sma;
    if (enabled.has('bollinger')) {
      prices.upper = series.upper;
      prices.lower = series.lower;
    }
    const panes = [graph(`Price (${currency})`, prices, x, { height: 220 })];
    if (enabled.has('rsi')) panes.push(graph('Relative strength index', { rsi: series.rsi }, x, {
      height: 112, bounds: [0, 100], reference: [70, 30]
    }));
    if (enabled.has('macd')) panes.push(graph('MACD', {
      macd: series.macd, signal: series.signal, histogram: series.histogram
    }, x, { height: 112, reference: [0], histogram: true }));
    const unavailable = Object.entries(prices).filter(([, values]) => values.every(value => value === null)).map(([key]) => seriesLabels[key]);
    if (unavailable.length) panes.push(`<p class="chart-note">More price observations are needed for ${unavailable.join(', ').toLowerCase()}.</p>`);
    get('plots').innerHTML = panes.join('');
    displayBar(activeBar);
  }

  function showHistory(data) {
    bars = data.bars.slice(data.visibleIndex);
    if (!bars.length) {
      setStatus(`${marketSource} has no price bars for this instrument in the selected period.`);
      return;
    }
    const closes = data.bars.map(bar => bar.close);
    const fullSeries = { close: closes, ...calculateIndicators(closes) };
    series = Object.fromEntries(Object.entries(fullSeries).map(([key, values]) => [key, values.slice(data.visibleIndex)]));
    const intraday = period === '1D' || period === '1W';
    timeFormat = african ? (intraday ? utcChartTime : utcChartDay) : (intraday ? intradayFormat : dayFormat);
    currency = african && /^[A-Z]{3}$/.test(data.currency) ? data.currency : 'USD';
    priceText = currencyFormat(currency);
    get('close').textContent = priceText.format(bars.at(-1).close);
    get('price').hidden = false;
    get('meta').textContent = african
      ? `${bars.length} ${bars.length === 1 ? 'observation' : 'observations'} · ${data.interval} buckets · MyStocks Africa · Delayed, unadjusted · UTC${intraday && data.samplingCadenceSeconds
        ? ` · Median source gap ${Math.round(data.samplingCadenceSeconds / 60)} min` : ''}`
      : `${chartPeriods[period].interval} bars · Alpaca IEX · Split-adjusted · Historical data through 15 minutes before the request`;
    for (const [name, bar] of [['first', bars[0]], ['last', bars.at(-1)]]) {
      get(name).dateTime = bar.time;
      get(name).textContent = timeFormat.format(new Date(bar.time));
    }
    get('step').disabled = bars.length === 1;
    get('step').max = bars.length - 1;
    activeBar = bars.length - 1;
    get('results').hidden = false;
    draw();
  }

  async function load() {
    controller?.abort();
    const request = new AbortController();
    controller = request;
    const chartSymbol = instrument.symbol;
    const chartPeriod = period;
    const params = new URLSearchParams({ symbol: chartSymbol, period: chartPeriod });
    if (african) params.set('source', 'mystocks');
    bars = [];
    get('price').hidden = true;
    get('results').hidden = true;
    for (const button of periodButtons) button.setAttribute('aria-pressed', String(button.dataset.chartPeriod === chartPeriod));
    setStatus(`Loading ${marketSource} price history…`);
    try {
      const headers = await requestHeaders();
      if (request.signal.aborted) return;
      const response = await fetch('/api/chart-history?' + params, { headers, signal: request.signal, cache: 'no-store' });
      const data = await response.json().catch(() => null);
      if (request.signal.aborted) return;
      if (!response.ok) throw new Error(data?.error || 'The chart is temporarily unavailable. Try again.');
      if (data?.symbol !== chartSymbol || data.period !== chartPeriod || !Array.isArray(data.bars) ||
          !Number.isInteger(data.visibleIndex) || data.visibleIndex < 0 || data.visibleIndex > data.bars.length) {
        throw new Error('The chart returned unreadable history. Try again.');
      }
      setStatus('');
      showHistory(data);
    } catch (error) {
      if (!request.signal.aborted) setStatus(error.message || 'The chart is temporarily unavailable. Try again.', true);
    }
  }

  periodButtons.forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.chartPeriod;
    if (!instrument || next === period) return;
    period = next;
    void load();
  }));
  for (const checkbox of host.querySelectorAll('[data-chart-indicator]')) {
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) enabled.add(checkbox.value);
      else enabled.delete(checkbox.value);
      draw();
    });
  }
  get('retry').addEventListener('click', () => { if (instrument) void load(); });
  get('step').addEventListener('input', event => displayBar(Number(event.currentTarget.value)));
  const inspectFromPointer = event => {
    const plot = event.target.closest('[data-chart-plot]');
    if (!plot || !bars.length) return;
    const rect = plot.getBoundingClientRect();
    const position = ((event.clientX - rect.left) / rect.width * chartWidth - plotPad) / (chartWidth - 2 * plotPad);
    const index = Math.round(Math.max(0, Math.min(1, position)) * (bars.length - 1));
    if (index !== activeBar) displayBar(index);
  };
  get('plots').addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') inspectFromPointer(event);
  });
  get('plots').addEventListener('click', inspectFromPointer);

  return {
    selectInstrument(selection) {
      if (!selection?.symbol) return;
      const symbol = String(selection.symbol).trim().toUpperCase();
      instrument = { symbol, name: selection.name };
      get('instrument').textContent = instrument.name ? `${symbol} · ${instrument.name}` : symbol;
      get('controls').hidden = false;
      return load();
    },
    clear() {
      controller?.abort();
      instrument = undefined;
      bars = [];
      get('instrument').textContent = 'Choose an Alpaca stock or ETF to view its chart.';
      get('controls').hidden = true;
      get('price').hidden = true;
      get('results').hidden = true;
      setStatus('');
    }
  };
}
