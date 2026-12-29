'use strict';
// ---------- Constants and helpers ----------
const CATS = ['Sightseeing','Food','Shopping','Adventure','Transport','Hotel','Other'];
const BUDGET = { Transportation:['Transport'], Accommodation:['Hotel'], Food:['Food'], Activities:['Sightseeing','Adventure'], Shopping:['Shopping'], Other:['Other'] };
// Country code to local ISO currency code (unknown countries return '')
const CUR = {
  IN:'INR', US:'USD', GB:'GBP', CA:'CAD', AU:'AUD', NZ:'NZD', JP:'JPY', CN:'CNY', KR:'KRW', SG:'SGD',
  MY:'MYR', TH:'THB', ID:'IDR', VN:'VND', PH:'PHP', HK:'HKD', TW:'TWD', NP:'NPR', LK:'LKR', BD:'BDT',
  PK:'PKR', MV:'MVR', AE:'AED', SA:'SAR', QA:'QAR', OM:'OMR', KW:'KWD', IL:'ILS', JO:'JOD', TR:'TRY',
  CH:'CHF', NO:'NOK', SE:'SEK', DK:'DKK', IS:'ISK', PL:'PLN', CZ:'CZK', HU:'HUF', RO:'RON', RU:'RUB',
  UA:'UAH', EG:'EGP', ZA:'ZAR', KE:'KES', MA:'MAD', NG:'NGN', BR:'BRL', MX:'MXN', AR:'ARS', CL:'CLP',
  CO:'COP', PE:'PEN',
  FR:'EUR', DE:'EUR', IT:'EUR', ES:'EUR', NL:'EUR', BE:'EUR', LU:'EUR', GR:'EUR', PT:'EUR', AT:'EUR',
  IE:'EUR', FI:'EUR', EE:'EUR', LV:'EUR', LT:'EUR', SK:'EUR', SI:'EUR', MT:'EUR', CY:'EUR', HR:'EUR'
};
const FALLBACK_CURRENCIES = ['AED','AUD','BRL','CAD','CHF','CNY','DKK','EGP','EUR','GBP','HKD','IDR','INR','JPY','KRW','LKR','MXN','MYR','NOK','NPR','NZD','PHP','PLN','SAR','SEK','SGD','THB','TRY','USD','VND','ZAR'];
const fmtMoney = (currency, amount) => `${currency} ${Number(amount || 0).toFixed(2)}`;
const KEY = 'tripwise', $ = s => document.querySelector(s);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const today = () => new Date().toLocaleDateString('en-CA');

// h() builds one element. Text is added as text nodes, so user input is never run as HTML.
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('data-') || k.startsWith('aria-')) el.setAttribute(k, v); else el[k] = v;
  }
  el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
const btn = (label, action, id, extra) => h('button', { type:'button', 'data-action':action, 'data-id':id ?? '', ...extra }, label);
const card = (...kids) => h('section', { className:'card' }, ...kids);
const field = (label, el) => h('label', null, label, el);
const input = (name, type, value, extra) => h('input', { name, type, value: value ?? '', ...extra });
const select = (name, options, value, extra) => {
  const el = h('select', { name, ...extra }, options.map(o => h('option', { value:o }, o)));
  el.value = value; return el;
};

// ---------- State and storage ----------
const slot = () => ({ dest:null, weather:null, loading:false, error:'', results:[], q:'', searching:false, searchError:'', searched:false, fx:null, fxError:'' });
const state = { view:'dashboard', main:slot(), a:slot(), b:slot(), trips:[], favourites:[], activeId:null, activeDate:'', category:'', theme:'light',
  cur:{ amount:'', from:'INR', to:'EUR', result:null, error:'', loading:false }, currencies:[], curError:'' };
const trip = () => state.trips.find(t => t.id === state.activeId);
const favKey = d => `${d.name}|${d.country_code || ''}|${Number(d.latitude).toFixed(2)}|${Number(d.longitude).toFixed(2)}`;
const isFav = d => Boolean(d) && state.favourites.some(f => favKey(f) === favKey(d));
const cleanDest = d => ({
  id:d.id, name:d.name, country:d.country, country_code:d.country_code,
  admin1:d.admin1, latitude:d.latitude, longitude:d.longitude,
  timezone:d.timezone, population:d.population,
});
const tripDests = t => Array.isArray(t?.destinations) ? t.destinations : (t?.dest ? [t.dest] : []);
const inTrip = (t, d) => Boolean(t && d) && tripDests(t).some(x => favKey(x) === favKey(d));
const findConflicts = (activities, item, ignoreId) =>
  activities.filter(x => x.id !== ignoreId && x.date === item.date && item.start < x.end && item.end > x.start);

const isDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
const isTime = s => typeof s === 'string' && /^\d{2}:\d{2}$/.test(s);
const validDest = d => !d || (typeof d === 'object' && typeof d.name === 'string' && d.name.trim() && Number.isFinite(d.latitude) && Number.isFinite(d.longitude));
const validDestList = t => (t.destinations === undefined || (Array.isArray(t.destinations) && t.destinations.every(d => d && validDest(d))))
  && validDest(t.dest);
const validActivity = (a, t) => a && typeof a === 'object'
  && typeof a.id === 'string' && a.id.trim()
  && typeof a.title === 'string' && a.title.trim()
  && isDate(a.date) && a.date >= t.start && a.date <= t.end
  && isTime(a.start) && isTime(a.end) && a.end > a.start
  && typeof a.cost === 'number' && Number.isFinite(a.cost) && a.cost >= 0;
const validTrip = t => t && typeof t === 'object'
  && typeof t.id === 'string' && t.id.trim()
  && typeof t.name === 'string' && t.name.trim()
  && isDate(t.start) && isDate(t.end) && t.end >= t.start
  && typeof t.budget === 'number' && Number.isFinite(t.budget) && t.budget > 0
  && typeof t.currency === 'string' && t.currency.trim()
  && validDestList(t)
  && Array.isArray(t.activities) && t.activities.every(a => validActivity(a, t));
function load() {
  let raw;
  try {
    raw = localStorage.getItem(KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object' || !Array.isArray(data.trips)) throw new Error('bad format');
    state.trips = data.trips.filter(validTrip).map(t => {
      const destinations = tripDests(t).map(cleanDest);
      return { ...t, destinations, dest: destinations[0] || null };
    });
    const hasBadFavs = data.favourites !== undefined && !Array.isArray(data.favourites);
    const rawFavs = Array.isArray(data.favourites) ? data.favourites : [];
    state.favourites = rawFavs.filter(d => d && validDest(d));
    state.theme = data.theme === 'dark' ? 'dark' : 'light';
    state.activeId = state.trips.some(t => t.id === data.activeId) ? data.activeId : null;
    if (state.trips.length !== data.trips.length || hasBadFavs || state.favourites.length !== rawFavs.length) throw new Error('bad data');
  } catch {
    try { if (raw && !localStorage.getItem(KEY + '-backup')) localStorage.setItem(KEY + '-backup', raw); } catch {}
    toast('Some saved data was damaged and skipped. A backup was kept.');
  }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ trips:state.trips, favourites:state.favourites, theme:state.theme, activeId:state.activeId })); }
  catch { toast('Could not save. Browser storage is full or blocked.'); }
}
let toastTimer;
function toast(msg) {
  clearTimeout(toastTimer);
  $('#toast').textContent = msg;
  toastTimer = setTimeout(() => { $('#toast').textContent = ''; }, 4000);
}

// ---------- API layer ----------
async function getJSON(url, signal) {
  const res = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}
const rate = (from, to) => from === to ? Promise.resolve({ rate:1, date:today() }) : getJSON(`https://api.frankfurter.dev/v2/rate/${from}/${to}`);
async function loadCurrencies() {
  state.curError = '';
  try {
    const list = await getJSON('https://api.frankfurter.dev/v2/currencies');
    state.currencies = list.filter(c => c.type === 'currency').map(c => c.iso_code).sort();
  } catch {
    state.curError = 'Currency list could not be loaded. Using common currencies.';
  }
  render();
}

// ---------- Search: debounce + request cancellation ----------
const timers = {}, controllers = {};
function resetSlot(key) {
  clearTimeout(timers[key]);
  controllers[key]?.abort();
  Object.assign(state[key], slot());
}
function queueSearch(key, q, showEmptyError = false) {
  clearTimeout(timers[key]);
  controllers[key]?.abort();
  Object.assign(state[key], { q, results:[], searched:false, searching:false, searchError:'' });
  if (!q.trim()) state[key].searchError = showEmptyError ? 'Enter a city name.' : '';
  else if (q.trim().length < 2) state[key].searchError = 'Type at least two characters.';
  else { state[key].searching = true; timers[key] = setTimeout(() => search(key), 300); }
  renderResults(key);
}
async function search(key) {
  const s = state[key];
  const c = controllers[key] = new AbortController();
  try {
    const data = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=8&name=${encodeURIComponent(s.q.trim())}`, c.signal);
    if (c.signal.aborted) return;
    s.results = data.results || [];
    s.searched = true;
  } catch {
    if (c.signal.aborted) return;
    s.searchError = 'No response from the destination service.';
  }
  s.searching = false;
  renderResults(key);
}

// ---------- Destination, weather, currency ----------
const currencyList = (extra = []) => {
  const base = state.currencies.length ? state.currencies : FALLBACK_CURRENCIES;
  return [...new Set([...base, ...extra.filter(Boolean)])].sort();
};
async function selectDest(key, dest) {
  const s = state[key];
  clearTimeout(timers[key]); controllers[key]?.abort();
  Object.assign(s, { dest, results:[], searched:false, searching:false, q:'', weather:null, fx:null, fxError:'' });
  const localCur = CUR[dest.country_code] || '';
  if (key === 'main' && localCur) { state.cur.to = localCur; state.cur.result = null; state.cur.error = ''; }
  await loadDest(key);
}
async function loadDest(key) {
  const s = state[key], d = s.dest;
  if (!d) return;
  Object.assign(s, { loading:true, error:'', fxError:'' });
  render();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${d.latitude}&longitude=${d.longitude}&timezone=auto&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code,precipitation_probability&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset`;
  const localCur = CUR[d.country_code] || '';
  const fxJob = localCur ? rate('INR', localCur) : Promise.resolve(null);
  const [w, fx] = await Promise.allSettled([getJSON(url), fxJob]);
  if (s.dest !== d) return; // a newer destination was picked meanwhile
  if (w.status === 'fulfilled' && w.value?.current && Array.isArray(w.value?.daily?.time) && w.value.daily.time.length > 0) s.weather = w.value;
  else { s.weather = null; s.error = 'Weather information could not be loaded.'; }
  if (!localCur) { s.fx = null; s.fxError = ''; }
  else if (fx.status === 'fulfilled' && fx.value && Number.isFinite(fx.value.rate)) s.fx = fx.value;
  else { s.fx = null; s.fxError = 'Exchange rate could not be loaded.'; }
  s.loading = false;
  render();
}
async function convert() {
  const c = state.cur, raw = String(c.amount).trim(), n = Number(raw);
  c.result = null;
  c.error = !raw ? 'Enter an amount.' : !Number.isFinite(n) ? 'Amount must be a number.' : n <= 0 ? 'Amount must be greater than zero.'
    : !c.from || !c.to ? 'Select both currencies.' : c.from === c.to ? 'Choose two different currencies.' : '';
  if (c.error) return render();
  c.loading = true; render();
  const { from, to } = c;
  try {
    const r = await rate(from, to);
    if (!r || !Number.isFinite(r.rate)) throw new Error('bad rate');
    c.result = `${n.toFixed(2)} ${from} = ${(n * r.rate).toFixed(2)} ${to}. Rate: 1 ${from} = ${r.rate} ${to}. Last updated: ${r.date || 'unknown'}.`;
  } catch { c.error = 'Currency conversion failed. Press Convert to retry.'; }
  c.loading = false; render();
}

// ---------- Views ----------
function condition(code) {
  if (code === 0) return ['Clear', 'clear'];
  if (code <= 2) return ['Partly cloudy', 'cloudy'];
  if (code === 3) return ['Overcast', 'cloudy'];
  if (code <= 48) return ['Fog', 'cloudy'];
  if (code <= 57) return ['Drizzle', 'rain'];
  if (code <= 67 || (code >= 80 && code <= 82)) return ['Rain', 'rain'];
  if (code <= 86) return ['Snow', 'snow'];
  return ['Thunderstorm', 'rain'];
}
function weatherIcon(code) {
  if (code === 0) return '☀';
  if (code <= 2) return '⛅';
  if (code === 3) return '☁';
  if (code <= 48) return '🌫';
  if (code <= 57) return '🌦';
  if (code <= 67 || (code >= 80 && code <= 82)) return '🌧';
  if (code <= 86) return '❄';
  return '⛈';
}
const skeletonCard = () => card(
  h('span', { className:'skeleton title', 'aria-hidden':'true' }),
  h('span', { className:'skeleton', 'aria-hidden':'true' }),
  h('span', { className:'skeleton short', 'aria-hidden':'true' })
);
const clock = tz => h('span', { 'data-tz':tz }, timeIn(tz));
const timeIn = tz => { try { return new Date().toLocaleString('en-GB', { timeZone:tz, weekday:'short', hour:'2-digit', minute:'2-digit', second:'2-digit' }); } catch { return 'Time unavailable'; } };

function currencyInfoText(countryCode, fx) {
  const localCur = CUR[countryCode] || '';
  if (!localCur) return 'Local currency: unavailable';
  if (localCur === 'INR') return 'Local currency: INR (base currency)';
  if (fx) return `Local currency: ${localCur} · 1 INR = ${fx.rate} ${localCur} (updated ${fx.date})`;
  return `Local currency: ${localCur}`;
}

function results(key) {
  const s = state[key], box = h('div', { id:'results-' + key, 'aria-live':'polite' });
  if (s.searching) box.append(h('p', null, 'Searching destinations…'), h('div', { className:'grid', 'aria-hidden':'true' }, skeletonCard(), skeletonCard(), skeletonCard()));
  else if (s.searchError) box.append(h('p', { className:'error' }, s.searchError, ' ', s.q.trim().length > 1 && btn('Retry', 'retry-search', key)));
  else if (s.searched && !s.results.length) box.append(h('p', null, 'No destinations found. Try another name.'));
  else box.append(h('div', { className:'grid' }, s.results.map((r, i) =>
    h('section', {
      className:'card',
      'data-name':r.name,
      'data-country':r.country || '',
      'data-region':r.admin1 || '',
      'data-lat':r.latitude,
      'data-lon':r.longitude,
      'data-timezone':r.timezone || '',
      'data-country-code':r.country_code || '',
    }, h('b', null, r.name), h('p', null, [r.country, r.admin1].filter(Boolean).join(', ')), btn('Select', 'select', i, { 'data-slot':key })))));
  return box;
}
function renderResults(key) { const old = $('#results-' + key); if (old) old.replaceWith(results(key)); }

function destView(key) {
  const s = state[key], d = s.dest;
  if (!d) return card('No destination selected. Search for a city to see its weather.');
  const saved = isFav(d);
  const actions = key === 'main' && h('div', { className:'hero-actions' },
    btn('✈ Plan My Trip', 'new-trip', '', { className:'cta-primary' }),
    btn(saved ? '★ Saved to Favourites' : '☆ Save to Favourites', 'toggle-fav', '', {
      className: saved ? 'cta-fav is-fav' : 'cta-fav',
      'aria-pressed': String(saved),
    }));
  const head = h('div', { className:'hero' },
    h('div', { className:'hero-top' },
      h('div', { className:'hero-info' },
        h('h2', null, `${d.name}, ${d.country || ''}`),
        h('div', { className:'hero-time' }, 'Local time: ', clock(d.timezone))),
      actions));
  if (s.loading) return h('div', null, head, h('p', null, 'Loading weather information…'),
    h('div', { className:'grid', 'aria-hidden':'true' }, skeletonCard(), skeletonCard()),
    h('div', { className:'forecast', 'aria-hidden':'true' }, Array.from({ length:7 }, () => skeletonCard())));
  const activeTrip = trip();
  const info = card(
    h('b', null, 'Destination'),
    h('p', null, `Region: ${d.admin1 || 'n/a'} · ${d.latitude}, ${d.longitude} · ${d.timezone} · Population: ${d.population?.toLocaleString() || 'n/a'}`),
    h('p', null, currencyInfoText(d.country_code, s.fx)),
    s.fxError && h('p', { className:'error' }, s.fxError),
    key === 'main' && activeTrip && (inTrip(activeTrip, d)
      ? h('p', { className:'in-trip-note' }, `✓ Included in "${activeTrip.name}"`)
      : h('div', { className:'row' }, btn(`+ Add to "${activeTrip.name}"`, 'add-trip-dest', activeTrip.id)))
  );
  if (s.error) return h('div', null, head, card(h('p', { className:'error' }, s.error), btn('Retry', 'retry', key)), info);
  const c = s.weather.current, w = s.weather.daily, [label, cls] = condition(c.weather_code);
  const now = h('section', { className:'card ' + cls }, h('h3', null, `${weatherIcon(c.weather_code)} ${c.temperature_2m}°C, ${label}`),
    h('p', null, `Wind ${c.wind_speed_10m} km/h · Humidity ${c.relative_humidity_2m}% · Rain ${c.precipitation_probability ?? 0}%`),
    h('p', null, `Sunrise ${w.sunrise?.[0]?.slice(11) || 'n/a'} · Sunset ${w.sunset?.[0]?.slice(11) || 'n/a'}`));
  const days = h('div', { className:'forecast' }, w.time.map((t, i) => {
    const [l, k] = condition(w.weather_code[i]);
    return h('section', { className:'card ' + k }, h('b', null, new Date(t + 'T00:00').toLocaleDateString('en-GB', { weekday:'long' })),
      h('div', null, `${weatherIcon(w.weather_code[i])} ${l}`), h('div', null, `Max ${w.temperature_2m_max[i]}°C`), h('div', null, `Min ${w.temperature_2m_min[i]}°C`), h('div', null, `Rain ${w.precipitation_probability_max[i] ?? 0}%`));
  }));
  return h('div', null, head, h('div', { className:'grid' }, now, info), h('h3', null, 'Seven-day forecast'), days);
}

function currencyView() {
  const c = state.cur, list = currencyList([c.from, c.to]);
  return card(h('h3', null, 'Currency converter'),
    state.curError && h('p', { className:'error' }, state.curError, ' ', btn('Retry', 'retry-currencies')),
    h('form', { id:'cur-form', className:'row', noValidate:true },
      input('amount', 'text', c.amount, { placeholder:'Amount', inputMode:'decimal', 'data-cur':'1', 'aria-label':'Amount' }),
      select('from', list, c.from, { 'data-cur':'1', 'aria-label':'From' }),
      select('to', list, c.to, { 'data-cur':'1', 'aria-label':'To' }),
      h('button', { type:'submit', disabled:c.loading, className:'primary' }, c.loading ? 'Calculating…' : 'Convert')),
    h('p', { id:'cur-error', className:'error', hidden:!c.error }, c.error),
    h('p', { id:'cur-result' }, c.result || 'No conversion yet.'));
}

function budgetView(t) {
  if (!t) return card('No active trip. Create one to track a budget.');
  const spent = t.activities.reduce((n, a) => n + a.cost, 0), pct = t.budget ? spent / t.budget * 100 : 0;
  const days = Math.max(1, (new Date(t.end) - new Date(t.start)) / 864e5 + 1);
  const money = n => fmtMoney(t.currency, n);
  return card(h('h3', null, `Budget: ${t.name}`), h('p', null, `Total ${money(t.budget)} · Spent ${money(spent)} · Remaining ${money(t.budget - spent)} · Daily average ${money(spent / days)}`),
    h('progress', { max:100, value:Math.min(pct, 100), 'aria-label':'Budget used' }), h('p', { className:pct > 100 ? 'error' : '' }, `${pct.toFixed(1)}% used${pct > 100 ? ' — over budget!' : ''}`),
    h('ul', null, Object.entries(BUDGET).map(([name, cats]) => h('li', null, `${name}: ${money(t.activities.filter(a => cats.includes(a.category)).reduce((n, a) => n + a.cost, 0))}`))));
}

function itineraryView() {
  const t = trip();
  if (!t) return card(h('p', null, 'No active trip yet.'), btn('Create trip', 'new-trip'));
  const list = t.activities.filter(a => (!state.activeDate || a.date === state.activeDate) && (!state.category || a.category === state.category))
    .sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start));
  const dates = [...new Set(list.map(a => a.date))];
  return h('div', null, h('h2', null, `Itinerary: ${t.name}`),
    h('div', { className:'row' }, btn('Add activity', 'activity', '', { className:'primary' }),
      input('date', 'date', state.activeDate, { 'data-filter':'activeDate', min:t.start, max:t.end, 'aria-label':'Filter by date' }),
      select('category', ['', ...CATS], state.category, { 'data-filter':'category', 'aria-label':'Filter by category' }), btn('Clear filters', 'clear'),
      h('span', null, `${list.length} activities (blank category = all)`)),
    !list.length && card('No activities for this selection.'),
    dates.map(d => {
      const day = list.filter(a => a.date === d);
      return h('section', null, h('h3', null, `${d} · ${day.length} activities · ${fmtMoney(t.currency, day.reduce((n, a) => n + a.cost, 0))}`),
        day.map(a => {
          const clashes = findConflicts(t.activities, a, a.id);
          return h('section', { className: clashes.length ? 'card conflict' : 'card' },
            h('b', null, `${a.start}–${a.end} ${a.title}`),
            h('p', null, `${a.location} · ${a.category} · ${fmtMoney(t.currency, a.cost)}`),
            clashes.length > 0 && h('p', { className:'error', role:'alert' }, `⚠ Overlaps: ${clashes.map(x => `${x.title} (${x.start}–${x.end})`).join(', ')}`),
            h('details', null, h('summary', null, 'View details'), h('p', null, a.notes || 'No notes.')),
            h('div', { className:'row' }, btn('Edit', 'activity', a.id), btn('Delete', 'delete-activity', a.id)));
        }));
    }));
}

function favouritesView() {
  return h('div', null, h('h2', null, 'Favourite destinations'),
    !state.favourites.length && card('No favourite destinations saved yet. Search for a city and click Save to Favourites.'),
    h('div', { className:'grid' }, state.favourites.map(d => card(
      h('h3', null, d.name),
      h('p', null, [d.country, d.admin1].filter(Boolean).join(', ') || 'Location details unavailable'),
      h('p', null, `${d.latitude}, ${d.longitude} · ${d.timezone || 'n/a'}`),
      h('div', { className:'row' }, btn('Open', 'open-fav', favKey(d), { className:'primary' }), btn('Remove', 'remove-fav', favKey(d)))))));
}

function savedView() {
  return h('div', null, h('h2', null, 'Saved trips'), btn('New trip', 'new-trip', '', { className:'primary' }),
    !state.trips.length && card('You have not created any trips yet.'),
    h('div', { className:'grid' }, state.trips.map(t => {
      const dests = tripDests(t);
      const destLabel = dests.length ? dests.map(d => d.name).join(', ') : 'No destination';
      return card(
        h('h3', null, t.name),
        h('p', null, `${destLabel} · ${t.start} to ${t.end}`),
        dests.length > 0 && h('div', { className:'dest-tags' }, dests.map(d =>
          h('span', { className:'dest-tag' },
            btn(d.name, 'open-trip-dest', t.id, { className:'dest-chip-open', 'data-key':favKey(d), 'aria-label':`Open ${d.name} weather` }),
            btn('×', 'remove-trip-dest', t.id, { className:'dest-chip-remove', 'data-key':favKey(d), 'aria-label':`Remove ${d.name} from ${t.name}` })))),
        h('p', null, `Budget ${fmtMoney(t.currency, t.budget)} · ${t.activities.length} activities`),
        h('p', null, `Created ${t.created}`),
        t.notes && h('p', null, t.notes),
        h('div', { className:'row' }, btn('Open', 'open', t.id), btn('Edit / Rename', 'edit-trip', t.id), btn('Duplicate', 'duplicate', t.id), btn('Delete', 'delete-trip', t.id)));
    })));
}

function compareSide(key) {
  const s = state[key], d = s.dest;
  const form = h('div', { className:'row' }, input(key, 'search', s.q, { id:'q-' + key, placeholder:`City ${key.toUpperCase()}`, 'data-compare':key, 'aria-label':'Compare city ' + key }));
  const box = h('div', null, form, results(key));
  if (!d) box.append(card('Pick a city to compare.'));
  else if (s.loading) box.append(h('p', null, `Loading ${d.name}…`), skeletonCard());
  else {
    const lines = [`Coordinates: ${d.latitude}, ${d.longitude}`, `Timezone: ${d.timezone}`];
    if (s.weather) {
      const c = s.weather.current, w = s.weather.daily;
      lines.push(`Temperature: ${c.temperature_2m}°C`, `Condition: ${condition(c.weather_code)[0]}`, `Rain probability: ${c.precipitation_probability ?? 0}%`,
        `7 days: ${Math.min(...w.temperature_2m_min)}°C to ${Math.max(...w.temperature_2m_max)}°C`);
    }
    lines.push(currencyInfoText(d.country_code, s.fx));
    box.append(card(h('h3', null, d.name), h('p', null, 'Local time: ', clock(d.timezone)), lines.map(l => h('p', null, l)),
      (s.error || s.fxError) && h('p', { className:'error' }, [s.error, s.fxError].filter(Boolean).join(' '), ' ', btn('Retry', 'retry', key))));
  }
  return box;
}

const VIEWS = {
  dashboard: () => [h('h1', null, 'TripWise Dashboard'), results('main'), destView('main'), currencyView(), budgetView(trip()),
    trip() ? card(h('h3', null, 'Upcoming itinerary'), trip().activities.filter(a => a.date >= today()).sort((x, y) => (x.date + x.start).localeCompare(y.date + y.start)).slice(0, 4).map(a => h('p', null, `${a.date} ${a.start} ${a.title}`)), btn('Open itinerary', 'view', 'itinerary')) : card('No upcoming activities.')],
  search: () => [h('h2', null, 'Search destinations'), h('p', null, 'Type in the search box at the top.'), results('main')],
  saved: () => [savedView(), favouritesView()],
  compare: () => [h('h2', null, 'Compare destinations'), h('div', { className:'grid' }, compareSide('a'), compareSide('b'))],
  itinerary: () => [itineraryView(), budgetView(trip())],
  settings: () => [h('h2', null, 'Settings'), card(btn(`Switch to ${state.theme === 'dark' ? 'light' : 'dark'} theme`, 'theme'), h('p', null, 'Data: Open-Meteo and Frankfurter. Trips stay in this browser.'))],
};
function renderWeatherStrip() {
  const strip = $('#weather-strip');
  if (!strip) return;
  const s = state.main, d = s.dest;
  if (!d) {
    strip.className = 'weather-strip idle';
    strip.replaceChildren(h('span', { className:'strip-icon', 'aria-hidden':'true' }, '✈'), 'Select a destination to see live weather here.');
    return;
  }
  if (s.loading) {
    strip.className = 'weather-strip loading';
    strip.replaceChildren(h('span', { className:'strip-icon', 'aria-hidden':'true' }, '⏳'), `Loading live weather for ${d.name}…`);
    return;
  }
  if (s.error || !s.weather) {
    strip.className = 'weather-strip strip-error';
    strip.replaceChildren(h('span', { className:'strip-icon', 'aria-hidden':'true' }, '⚠'), `Live weather unavailable for ${d.name}.`);
    return;
  }
  const c = s.weather.current, [label, cls] = condition(c.weather_code);
  strip.className = `weather-strip ${cls}`;
  strip.replaceChildren(
    h('span', { className:'strip-icon', 'aria-hidden':'true' }, weatherIcon(c.weather_code)),
    h('strong', null, `${d.name}: ${c.temperature_2m}°C`),
    h('span', null, `· ${label} · Rain ${c.precipitation_probability ?? 0}%`)
  );
}
function render() {
  const focused = document.activeElement?.id, pos = document.activeElement?.selectionStart;
  $('#main').replaceChildren(...VIEWS[state.view]());
  if (focused?.startsWith('q-')) { const el = $('#' + focused); el?.focus(); if (typeof pos === 'number') el?.setSelectionRange(pos, pos); }
  document.body.classList.toggle('dark', state.theme === 'dark');
  document.querySelectorAll('[data-view]').forEach(b => {
    const active = b.dataset.view === state.view && !b.classList.contains('logo');
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  const busy = ['main','a','b'].some(k => state[k].loading) || state.cur.loading;
  $('#loading').hidden = !busy;
  $('#selected').textContent = state.main.dest?.name || 'No destination';
  $('#refresh').disabled = busy || !(state.view === 'compare' ? state.a.dest || state.b.dest : state.main.dest);
  renderWeatherStrip();
}

// ---------- Dialogs and validation ----------
function openDialog(title, fields, onSave) {
  const error = h('p', { className:'error', role:'alert' });
  const form = h('form', { noValidate:true }, h('h3', null, title), fields, error,
    h('div', { className:'row' }, h('button', { type:'submit', className:'primary' }, 'Save'), btn('Cancel', 'close')));
  let warned = '';
  form.addEventListener('submit', e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const stamp = JSON.stringify(data);
    const result = onSave(data, warned === stamp);
    if (result?.warn) { warned = stamp; error.textContent = result.warn; form.querySelector('[type=submit]').textContent = 'Save anyway'; }
    else if (result) { error.textContent = result; form.querySelector('[type=submit]').textContent = 'Save'; }
    else { $('#dialog').close(); save(); render(); toast('Saved'); }
  });
  $('#dialog').replaceChildren(form);
  $('#dialog').showModal();
}
function tripDialog(t) {
  const d = t ? t.dest : state.main.dest;
  openDialog(t ? 'Edit trip' : 'New trip', [
    field('Trip name', input('name', 'text', t?.name || (d ? `${d.name} trip` : ''))),
    field('Start date', input('start', 'date', t?.start)), field('End date', input('end', 'date', t?.end)),
    field('Total budget', input('budget', 'text', t?.budget, { inputMode:'decimal' })),
    field('Budget currency', select('currency', currencyList([t?.currency]), t?.currency || 'INR')),
    field('Notes', h('textarea', { name:'notes', value:t?.notes || '' })),
  ], v => {
    const budget = Number(v.budget);
    if (!v.name.trim()) return 'Trip name is required.';
    if (!v.start || !v.end) return 'Start and end dates are required.';
    if (v.end < v.start) return 'End date cannot be before the start date.';
    if (!v.budget.trim() || !Number.isFinite(budget) || budget <= 0) return 'Budget must be a number greater than zero.';
    if (!v.currency) return 'Select a currency.';
    if (t?.activities.some(a => a.date < v.start || a.date > v.end)) return 'Some activities fall outside these dates.';
    const data = { ...v, name:v.name.trim(), notes:(v.notes || '').trim(), budget };
    if (t) Object.assign(t, data);
    else {
      const destinations = d ? [cleanDest(d)] : [];
      const fresh = { id:uid(), ...data, destinations, dest:destinations[0] || null, activities:[], created:today() };
      state.trips.push(fresh); state.activeId = fresh.id; state.view = 'itinerary'; state.activeDate = state.category = '';
    }
  });
}
function activityDialog(id) {
  const t = trip(), a = t.activities.find(x => x.id === id);
  openDialog(a ? 'Edit activity' : 'Add activity', [
    field('Title', input('title', 'text', a?.title)),
    field('Date', input('date', 'date', a?.date || state.activeDate || t.start, { min:t.start, max:t.end })),
    field('Start time', input('start', 'time', a?.start)), field('End time', input('end', 'time', a?.end)),
    field('Location', input('location', 'text', a?.location)), field('Category', select('category', CATS, a?.category || CATS[0])),
    field(`Estimated cost (${t.currency})`, input('cost', 'text', a?.cost, { inputMode:'decimal' })),
    field('Notes', h('textarea', { name:'notes', value:a?.notes || '' })),
  ], (v, confirmed) => {
    const title = v.title.trim(), location = v.location.trim(), notes = (v.notes || '').trim();
    const costRaw = v.cost.trim(), cost = costRaw ? Number(costRaw) : 0;
    if (!title) return 'Title is required.';
    if (!v.date || v.date < t.start || v.date > t.end) return 'Pick a date within the trip.';
    if (!v.start || !v.end) return 'Start and end times are required.';
    if (v.end <= v.start) return 'End time must be after start time.';
    if (!location) return 'Location is required.';
    if (!Number.isFinite(cost) || cost < 0) return 'Cost must be zero or more.';
    const clashes = findConflicts(t.activities, v, id);
    if (clashes.length && !confirmed) {
      const list = clashes.map(x => `"${x.title}" (${x.start}–${x.end})`).join(', ');
      return { warn: clashes.length === 1 ? `This overlaps ${list}.` : `This overlaps ${clashes.length} activities: ${list}.` };
    }
    const data = { ...v, id:a?.id || uid(), title, location, notes, cost };
    if (a) Object.assign(a, data); else t.activities.push(data);
  });
}

// ---------- Events (delegation: one listener handles all buttons) ----------
function updateCurField(el) {
  state.cur[el.name] = el.value;
  state.cur.result = null;
  state.cur.error = '';
  const res = $('#cur-result'), err = $('#cur-error');
  if (res) res.textContent = 'No conversion yet.';
  if (err) { err.textContent = ''; err.hidden = true; }
}
const ACTIONS = {
  close: () => $('#dialog').close(),
  view: id => { state.view = id; },
  select: (i, el) => { const k = el.dataset.slot; if (k === 'main') { state.view = 'dashboard'; $('#q').value = ''; } selectDest(k, state[k].results[i]); return false; },
  retry: k => { loadDest(k); return false; },
  'retry-search': k => { queueSearch(k, state[k].q, true); return false; },
  'retry-currencies': () => { loadCurrencies(); return false; },
  convert: () => { convert(); return false; },
  clear: () => { state.activeDate = state.category = ''; },
  theme: () => { state.theme = state.theme === 'dark' ? 'light' : 'dark'; save(); },
  'new-trip': () => tripDialog(),
  'edit-trip': id => tripDialog(state.trips.find(t => t.id === id)),
  activity: id => activityDialog(id),
  'delete-activity': id => { if (confirm('Delete this activity?')) { trip().activities = trip().activities.filter(a => a.id !== id); save(); } },
  open: id => {
    state.activeId = id; state.view = 'dashboard'; state.activeDate = state.category = ''; save();
    const first = tripDests(trip())[0];
    if (first) { selectDest('main', first); return false; }
    resetSlot('main');
  },
  duplicate: id => {
    const copy = structuredClone(state.trips.find(t => t.id === id));
    Object.assign(copy, { id:uid(), name:copy.name + ' (copy)', created:today() });
    copy.activities.forEach(a => a.id = uid());
    state.trips.push(copy); save(); toast('Trip duplicated');
  },
  'delete-trip': id => {
    if (confirm('Delete this trip?')) {
      state.trips = state.trips.filter(t => t.id !== id);
      if (state.activeId === id) { state.activeId = null; state.activeDate = state.category = ''; resetSlot('main'); }
      save();
    }
  },
  'add-trip-dest': id => {
    const t = state.trips.find(x => x.id === id), d = state.main.dest;
    if (!t || !d) return;
    if (inTrip(t, d)) { toast(`${d.name} is already in "${t.name}".`); return; }
    t.destinations = [...tripDests(t), cleanDest(d)];
    t.dest = t.destinations[0] || null;
    save();
    toast(`Added ${d.name} to "${t.name}"`);
  },
  'open-trip-dest': (id, el) => {
    const t = state.trips.find(x => x.id === id);
    const d = t && tripDests(t).find(x => favKey(x) === el.dataset.key);
    if (!d) return;
    state.activeId = t.id; state.view = 'dashboard'; state.activeDate = state.category = ''; save();
    selectDest('main', d);
    return false;
  },
  'remove-trip-dest': (id, el) => {
    const t = state.trips.find(x => x.id === id);
    if (!t) return;
    const before = tripDests(t);
    const removed = before.find(x => favKey(x) === el.dataset.key);
    t.destinations = before.filter(x => favKey(x) !== el.dataset.key);
    t.dest = t.destinations[0] || null;
    save();
    if (removed) toast(`Removed ${removed.name} from "${t.name}"`);
  },
  'toggle-fav': () => {
    const d = state.main.dest;
    if (!d) return;
    const key = favKey(d);
    if (isFav(d)) {
      state.favourites = state.favourites.filter(f => favKey(f) !== key);
      toast('Removed from favourites');
    } else {
      state.favourites.push(cleanDest(d));
      toast('Added to favourites');
    }
    save();
  },
  'open-fav': key => {
    const fav = state.favourites.find(f => favKey(f) === key);
    if (!fav) return;
    state.view = 'dashboard';
    selectDest('main', fav);
    return false;
  },
  'remove-fav': key => {
    state.favourites = state.favourites.filter(f => favKey(f) !== key);
    save();
    toast('Removed from favourites');
  },
};
document.addEventListener('click', e => {
  const nav = e.target.closest('[data-view]');
  if (nav) { state.view = nav.dataset.view; $('#nav').classList.remove('open'); $('#menu').setAttribute('aria-expanded', 'false'); render(); return; }
  const el = e.target.closest('[data-action]');
  if (el && ACTIONS[el.dataset.action](el.dataset.id, el) !== false) render();
});
document.addEventListener('input', e => {
  const el = e.target;
  if (el.id === 'q') { if (!['dashboard','search'].includes(state.view)) { state.view = 'search'; render(); } queueSearch('main', el.value); }
  if (el.dataset.compare) queueSearch(el.dataset.compare, el.value);
  if (el.dataset.cur) updateCurField(el);
});
document.addEventListener('change', e => {
  const el = e.target, f = el.dataset.filter;
  if (f) { state[f] = el.value; render(); }
  if (el.dataset.cur) updateCurField(el);
});
document.addEventListener('submit', e => {
  if (e.target.id === 'cur-form') { e.preventDefault(); convert(); }
});
$('#search').addEventListener('submit', e => { e.preventDefault(); if (!['dashboard','search'].includes(state.view)) { state.view = 'search'; render(); } queueSearch('main', $('#q').value, true); });
$('#menu').addEventListener('click', () => {
  const open = $('#nav').classList.toggle('open');
  $('#menu').setAttribute('aria-expanded', String(open));
});
$('#theme').addEventListener('click', () => { ACTIONS.theme(); render(); });
$('#refresh').addEventListener('click', () => (state.view === 'compare' ? ['a','b'] : ['main']).forEach(loadDest));
setInterval(() => document.querySelectorAll('[data-tz]').forEach(el => el.textContent = timeIn(el.dataset.tz)), 1000);

// ---------- Start ----------
load();
render();
loadCurrencies();
const firstDest = tripDests(trip())[0];
if (firstDest) selectDest('main', firstDest);