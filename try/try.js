// The trial: how the model sites feel in a window over the app, whether a file from there can be opened here, and how much
// memory this phone would give to a slicer. The page has no connection to a printer and sends nothing anywhere. What it found
// out stays on the phone until somebody copies it.

import { readModel } from './model.js';

const WORDS = {
  he: {
    dir: 'rtl',
    title: 'דגמים',
    lead: 'דף ניסיון. הוא לא מחובר למדפסת ולא שולח אליה כלום.',
    scan: 'סרקו עם מצלמת הטלפון',
    scanWhy: 'הניסיון נעשה בטלפון.',
    first: 'קודם מוסיפים למסך הבית',
    apple: 'הקישו על ״···״ ואז על ״שיתוף״, ובחרו ״הוספה למסך הבית״. אם אין ״···״, הקישו על כפתור השיתוף.',
    menu: 'פתחו את תפריט הדפדפן ובחרו ״הוספה למסך הבית״.',
    firstWhy: 'אחר כך פתחו את הדף מהאייקון החדש. רק משם האתרים עולים בחלון מעל הדף.',
    sites: 'מורידים דגם',
    space: 'סנאפמייקר ספייס',
    world: 'מייקר וורלד',
    over: 'האתר נפתח בחלון מעל הדף. כשסוגרים אותו חוזרים לכאן.',
    beside: 'מתוך הדפדפן האתר נפתח בלשונית נפרדת.',
    file: 'בוחרים את הקובץ שירד',
    pick: 'בחירת קובץ',
    other: 'בחירת קובץ אחר',
    reading: 'קורא את הקובץ…',
    fileHint: 'קובץ 3MF או STL. הוא נשאר בטלפון.',
    madeFor: (printer) => `הוכן ל־${printer}`,
    noPrinter: 'דגם בלי הגדרות של מדפסת',
    plates: (n) => (n === 1 ? 'משטח אחד' : n === 2 ? 'שני משטחים' : `${n} משטחים`),
    triangles: (n) => `${n} משולשים`,
    millimetres: (box) => `${box} מ״מ`,
    ready: 'מתאים ל־U1. נשאר רק לפרוס אותו.',
    convert: 'לפני הפריסה צריך להמיר אותו ל־U1.',
    done: 'הוא כבר פרוס ל־U1.',
    sliced: 'הקובץ כבר פרוס למדפסת הזאת, ואין בו דגם שאפשר להמיר. חפשו באתר את קובץ הפרויקט.',
    many: (n) => `יש בו ${n} צבעים, וב־U1 ארבעה ראשים.`,
    slice: 'אפשר לפרוס אותו ל־U1.',
    unknown: 'זה לא קובץ 3MF או STL.',
    broken: 'הקובץ לא נקרא. אולי ההורדה לא הסתיימה.',
    phone: 'בודקים התאמה לסלייסר',
    phoneHint: 'הסלייסר עצמו עוד לא בדף. הבדיקה מראה כמה זיכרון יהיה לו בטלפון הזה, ונמשכת כמה שניות. אם הדף נסגר באמצע, פתחו אותו שוב.',
    check: 'בדיקת הטלפון',
    again: 'בדיקה נוספת',
    checking: 'בודק…',
    amount: (gb) => `הטלפון נותן ${gb}GB`,
    amountMore: (gb) => `הטלפון נותן לפחות ${gb}GB`,
    heavy: 'אמור להספיק גם לדגמים כבדים.',
    most: 'אמור להספיק לרוב הדגמים, אבל לא לכבדים מאוד.',
    small: 'אמור להספיק רק לדגמים פשוטים.',
    little: 'זה לא מספיק לסלייסר.',
    alone: 'הדפדפן הזה לא נותן לסלייסר את סוג הזיכרון שהוא צריך.',
    copy: 'העתקת התוצאות',
    copied: 'הועתק. אפשר להדביק בצ׳אט.',
    lang: 'English',
  },
  en: {
    dir: 'ltr',
    title: 'Models',
    lead: 'A trial page. It has no connection to the printer and sends nothing to it.',
    scan: 'Scan with the phone’s camera',
    scanWhy: 'The trial is for the phone.',
    first: 'Add it to the home screen first',
    apple: 'Tap “···”, then “Share”, and choose “Add to Home Screen”. If there is no “···”, tap the share button.',
    menu: 'Open the browser’s menu and choose “Add to Home Screen”.',
    firstWhy: 'Then open the page with the new icon. Only from there do the sites open in a window over the page.',
    sites: 'Download a model',
    space: 'Snapmaker Space',
    world: 'MakerWorld',
    over: 'The site opens in a window over this page. Close it to come back.',
    beside: 'From a browser the site opens in a separate tab.',
    file: 'Choose the downloaded file',
    pick: 'Choose a file',
    other: 'Choose another file',
    reading: 'Reading the file…',
    fileHint: 'A 3MF or STL file. It stays on the phone.',
    madeFor: (printer) => `Made for ${printer}`,
    noPrinter: 'A model without printer settings',
    plates: (n) => (n === 1 ? 'one plate' : `${n} plates`),
    triangles: (n) => `${n} triangles`,
    millimetres: (box) => `${box} mm`,
    ready: 'It fits the U1. Only slicing is left.',
    convert: 'It has to be converted for the U1 before slicing.',
    done: 'It is already sliced for the U1.',
    sliced: 'The file is already sliced for that printer and holds no model that could be converted. Look for the project file on the site.',
    many: (n) => `It has ${n} colours, and the U1 has four heads.`,
    slice: 'It can be sliced for the U1.',
    unknown: 'This is not a 3MF or STL file.',
    broken: 'The file could not be read. Maybe the download was not finished.',
    phone: 'See if the slicer would fit',
    phoneHint: 'The slicer itself is not on this page yet. This shows how much memory it would have on this phone, and takes a few seconds. If the page closes meanwhile, open it again.',
    check: 'Check the phone',
    again: 'Check again',
    checking: 'Checking…',
    amount: (gb) => `The phone gives ${gb} GB`,
    amountMore: (gb) => `The phone gives at least ${gb} GB`,
    heavy: 'That should be enough for heavy models as well.',
    most: 'That should be enough for most models, but not for very heavy ones.',
    small: 'That should be enough for simple models only.',
    little: 'That is not enough for the slicer.',
    alone: 'This browser does not give the slicer the kind of memory that it needs.',
    copy: 'Copy the results',
    copied: 'Copied. You can paste it into the chat.',
    lang: 'עברית',
  },
};

const $ = (id) => document.getElementById(id);
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const phone = apple || /Android/.test(navigator.userAgent);
const fromHome = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

// --- What was found out so far. It has to outlive the page: a phone closes a page that takes too much. ---

const PLACE = 'u1-try';
/** This opening of the page. */
const now = Math.random().toString(36).slice(2);
/** @type {{lang?: string, sites?: Record<string, {at: number, by: string, back?: number, lost?: boolean}>, file?: object, memory?: {by: string, shared: boolean, most: number, filled: number, ms: number, end?: 'closed' | 'refused' | 'enough'}}} */
let log = {};
try {
  log = JSON.parse(localStorage.getItem(PLACE)) ?? {};
} catch {
  // Nothing yet, or this browser keeps nothing.
}
const keep = (news) => {
  Object.assign(log, news);
  try {
    localStorage.setItem(PLACE, JSON.stringify(log));
  } catch {
    // Then it is only known until the page closes.
  }
};
if (log.memory && !log.memory.end) keep({ memory: { ...log.memory, end: 'closed' } });
for (const visit of Object.values(log.sites ?? {})) if (!visit.back && visit.by !== now) visit.lost = true;

let t = WORDS[log.lang] ?? WORDS.he;
/** What is shown of the chosen file. A picture cannot be kept, so this ends with the page. */
let shown = null;
let busy = '';

// --- The page ---

const gigas = (mb) => (Math.floor((mb / 1024) * 10) / 10).toFixed(1);
const megas = (bytes) => (bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1048576).toFixed(1)}MB`);
const colours = (model) => [...new Set((model.colours ?? []).map((c) => c.toUpperCase()))];
const isOurs = (model) => /^Snapmaker U1\b/.test(model.printer ?? '');

function whatNext(model) {
  if (model.kind === 'other') return t.unknown;
  if (model.kind === 'stl') return t.slice;
  if (!model.shape) return isOurs(model) ? t.done : t.sliced;
  const many = colours(model).length > 4 ? ` ${t.many(colours(model).length)}` : '';
  return (isOurs(model) ? t.ready : model.printer ? t.convert : t.slice) + many;
}

function about(model) {
  const facts = [];
  if (model.kind === '3mf') facts.push(model.printer ? t.madeFor(model.printer) : t.noPrinter, t.plates(model.plates));
  if (model.box) facts.push(t.millimetres(`\u2066${model.box.map((n) => +n.toFixed(1)).join(' × ')}\u2069`));
  if (model.triangles) facts.push(t.triangles(model.triangles.toLocaleString('en')));
  return [...facts, megas(model.size)].join(', ');
}

function draw() {
  document.documentElement.lang = t === WORDS.he ? 'he' : 'en';
  document.documentElement.dir = t.dir;
  for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t];
  $('lang').textContent = t.lang;
  $('scan').hidden = phone;
  $('first').hidden = !phone || fromHome;
  $('how').textContent = apple ? t.apple : t.menu;
  $('opens').textContent = fromHome ? t.over : t.beside;

  $('model').hidden = !shown;
  if (shown) {
    const { model, picture, wrong } = shown;
    $('picture').hidden = !picture;
    if (picture && $('picture').src !== picture) $('picture').src = picture;
    $('name').textContent = model.name;
    $('about').textContent = about(model);
    $('next').textContent = wrong ? t.broken : whatNext(model);
    $('colours').replaceChildren(...colours(model).map((c) => Object.assign(document.createElement('li'), { style: `background:${c}` })));
  }
  $('picks').textContent = busy === 'file' ? t.reading : shown ? t.other : t.pick;

  const m = log.memory;
  $('found').hidden = !m;
  if (m) {
    // The gauge ends where even the heaviest models would fit.
    $('gauge').style.setProperty('--full', `${Math.min(100, (m.filled / ENOUGH) * 100)}%`);
    $('amount').textContent = m.end === 'enough' ? t.amountMore(gigas(m.filled)) : t.amount(gigas(m.filled));
    $('means').textContent = !m.end ? t.checking : !m.shared || !m.most ? t.alone : m.end === 'enough' ? t.heavy : m.filled >= 1200 ? t.most : m.filled >= 600 ? t.small : t.little;
  }
  $('checks').textContent = busy === 'memory' ? t.checking : m ? t.again : t.check;

  // Blue is what comes next.
  const next = !log.file ? 'pick' : !m ? 'check' : 'copy';
  for (const id of ['pick', 'check', 'copy']) {
    $(id).classList.toggle('is-main', id === next);
    $(id).setAttribute('aria-disabled', String(!!busy));
  }
}

$('lang').onclick = () => {
  t = t === WORDS.he ? WORDS.en : WORDS.he;
  keep({ lang: t === WORDS.he ? 'he' : 'en' });
  $('copied').textContent = '';
  draw();
};

// --- The sites ---

let away = null;
for (const site of ['space', 'world']) {
  $(site).onclick = () => {
    away = { site, at: Date.now() };
    keep({ sites: { ...log.sites, [site]: { at: away.at, by: now } } });
  };
}
/** Not every phone tells the page that somebody is back. The next touch tells it at the latest. */
const back = () => {
  if (!away || Date.now() - away.at < 1500) return;
  keep({ sites: { ...log.sites, [away.site]: { at: away.at, by: now, back: Math.round((Date.now() - away.at) / 1000) } } });
  away = null;
};
addEventListener('focus', back);
addEventListener('pageshow', back);
addEventListener('pointerdown', back);
document.addEventListener('visibilitychange', () => document.hidden || back());

// --- The file ---

$('input').onchange = async () => {
  const file = $('input').files[0];
  if (!file || busy) return;
  busy = 'file';
  draw();
  if (shown?.picture) URL.revokeObjectURL(shown.picture);
  const start = performance.now();
  try {
    const model = await readModel(file);
    shown = { model, picture: model.picture && URL.createObjectURL(model.picture) };
    keep({ file: { type: file.name.match(/(\.gcode)?\.\w+$/i)?.[0] ?? '', kind: model.kind, size: file.size, printer: model.printer, app: model.app, plates: model.plates, colours: colours(model).length, sliced: model.sliced, shape: model.shape, picture: !!model.picture, ms: Math.round(performance.now() - start) } });
  } catch (err) {
    shown = { model: { kind: 'other', name: file.name, size: file.size }, wrong: true };
    keep({ file: { type: file.name.match(/\.\w+$/)?.[0] ?? '', size: file.size, error: String(err) } });
  }
  // The same file can be chosen again.
  $('input').value = '';
  busy = '';
  draw();
};

// --- The phone's memory ---

/** The heaviest models that were measured take 2.6 GB. A phone that gives more than that need not show how much. */
const ENOUGH = 2816;
const PIECE = 64;

$('check').onclick = async () => {
  if (busy) return;
  busy = 'memory';
  const worker = new Worker('./memory.js');
  const ask = (what) => new Promise((done, failed) => ((worker.onmessage = (e) => done(e.data)), (worker.onerror = failed), worker.postMessage(what)));
  const start = performance.now();
  const memory = { by: now, shared: false, most: 0, filled: 0, ms: 0 };
  const tell = (news) => (keep({ memory: Object.assign(memory, news, { ms: Math.round(performance.now() - start) }) }), draw());
  try {
    tell(await ask('open'));
    let end = memory.most ? 'enough' : 'refused';
    while (end === 'enough' && memory.filled < ENOUGH) {
      // What is known so far has to be written down before the next piece: it can be the one that closes the page.
      await pause(16);
      if (await ask('fill')) tell({ filled: memory.filled + PIECE });
      else end = 'refused';
    }
    tell({ end });
  } catch {
    tell({ end: 'refused' });
  }
  worker.terminate();
  busy = '';
  draw();
};

// --- What to copy ---

function results() {
  const { file, memory: m, sites = {} } = log;
  const visit = (name, v) => `${name}: ${!v ? 'not opened' : v.back ? `opened, back after ${v.back} s` : v.lost ? 'opened, and the page was gone afterwards' : 'opened'}`;
  return [
    `U1 trial 1, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    `Opened from: ${fromHome ? 'home screen' : 'browser'}, ${innerWidth}x${innerHeight}, touch ${navigator.maxTouchPoints}`,
    visit('Space', sites.space),
    visit('MakerWorld', sites.world),
    `File: ${!file ? 'none' : file.error ? `${file.type} ${megas(file.size)}, ${file.error}` : [file.type, megas(file.size), file.printer ?? 'no printer', file.app, file.plates && `${file.plates} plates`, `${file.colours} colours`, file.sliced && 'sliced', !file.shape && 'no model', file.picture ? 'picture' : 'no picture', `${file.ms} ms`].filter(Boolean).join(', ')}`,
    `Memory: ${!m ? 'not checked' : `${m.filled} MB, ${m.end ?? 'running'}, may grow to ${m.most} GB, shared ${m.shared ? 'yes' : 'no'}, ${m.ms} ms`}`,
    `Threads: ${navigator.hardwareConcurrency ?? 'unknown'}, page isolated: ${self.crossOriginIsolated ? 'yes' : 'no'}`,
    navigator.userAgent,
  ].join('\n');
}

$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(results());
    $('copied').textContent = t.copied;
  } catch {
    // Then it stands there, to be marked and copied by hand.
    $('copied').textContent = results();
  }
  $('copied').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
};

draw();

// --- The headers that sw.js adds count from the next opening of the page, so it opens once more by itself. ---

if ('serviceWorker' in navigator) {
  const AGAIN = 'u1-try-again';
  const once = () => {
    if (self.crossOriginIsolated || busy || sessionStorage.getItem(AGAIN)) return;
    sessionStorage.setItem(AGAIN, '1');
    location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', once);
  navigator.serviceWorker.register('./sw.js').then(() => navigator.serviceWorker.controller?.scriptURL.endsWith('/try/sw.js') && once());
}
