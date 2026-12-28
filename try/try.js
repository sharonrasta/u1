// The trial: a slicer that runs in the phone, how the model sites feel in a window over the app, and whether a file from there
// can be opened and sliced here. The page has no connection to a printer and sends nothing anywhere. What it found out stays on
// the phone until somebody copies it.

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
    sample: 'פורסים דגם לדוגמה',
    sampleHint: 'הסלייסר של Snapmaker רץ כאן, בתוך הדף. בפעם הראשונה יורדים 4MB.',
    begin: 'פריסה',
    anew: 'פריסה נוספת',
    beginFile: 'פריסה ל־U1',
    stop: 'עצירה',
    stopping: 'עוצר…',
    steps: { load: 'מוריד את הסלייסר', open: 'פותח את הדגם', slice: 'פורס', check: 'בודק את התוצאה' },
    far: (step, percent) => `${step}, ${percent}%`,
    hours: (h, min) => `הדפסה של ${h}:${min} שעות`,
    minutes: (min) => `הדפסה של ${min} דקות`,
    facts: (grams, layers, changes) => `${grams} גרם, ${layers} שכבות${changes ? `, ${changes} החלפות ראש` : ''}`,
    took: (seconds, mb) => `נפרס ב־${seconds} שניות, עם ${mb}MB זיכרון.`,
    good: 'הקובץ שיצא נבדק ומתאים ל־U1.',
    same: 'הקובץ שיצא זהה לזה שיצא במחשב.',
    differs: 'הקובץ שיצא תקין, אבל לא זהה לזה שיצא במחשב.',
    bad: 'הקובץ שיצא לא מתאים ל־U1. העתיקו את התוצאות.',
    joined: (from, to) => `${from} צבעים אוחדו ל־${to}, כי ב־U1 ארבעה ראשים.`,
    plate: (n, of) => `זה משטח ${n} מתוך ${of}.`,
    fails: 'הפריסה לא הסתיימה',
    why: {
      closed: 'הדף נסגר באמצע. כנראה אין בטלפון מספיק זיכרון לדגם הזה.',
      memory: 'אין בטלפון מספיק זיכרון לדגם הזה.',
      large: 'הדגם גדול מה־U1.',
      tower: 'לא נשאר על המשטח מקום למגדל שמנקה את הראשים.',
      empty: 'אין בקובץ דגם שאפשר להדפיס.',
      broken: 'הסלייסר לא הצליח לפתוח את הקובץ.',
      alone: 'הדפדפן הזה לא נותן לסלייסר את סוג הזיכרון שהוא צריך.',
      other: 'משהו השתבש. העתיקו את התוצאות.',
    },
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
    // The marks around the name keep a number that follows it from changing places with it.
    madeFor: (printer) => `הוכן ל־\u2068${printer}\u2069`,
    noPrinter: 'דגם בלי הגדרות של מדפסת',
    plates: (n) => (n === 1 ? 'משטח אחד' : n === 2 ? 'שני משטחים' : `${n} משטחים`),
    triangles: (n) => `${n} משולשים`,
    millimetres: (box) => `${box} מ״מ`,
    ready: 'מתאים ל־U1. נשאר רק לפרוס אותו.',
    convert: 'הפריסה כאן תתאים אותו ל־U1.',
    done: 'הוא כבר פרוס ל־U1.',
    sliced: 'הקובץ כבר פרוס למדפסת הזאת, ואין בו דגם שאפשר להמיר. חפשו באתר את קובץ הפרויקט.',
    many: (n) => `יש בו ${n} צבעים, וב־U1 ארבעה ראשים.`,
    slice: 'אפשר לפרוס אותו ל־U1.',
    unknown: 'זה לא קובץ 3MF או STL.',
    broken: 'הקובץ לא נקרא. אולי ההורדה לא הסתיימה.',
    phone: 'בודקים כמה זיכרון יש',
    phoneHint: 'הבדיקה מראה כמה זיכרון הטלפון נותן לסלייסר, ונמשכת כמה שניות. אם הדף נסגר באמצע, פתחו אותו שוב.',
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
    source: 'קוד המקור והרישיונות',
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
    sample: 'Slice a sample',
    sampleHint: 'Snapmaker’s slicer runs right here, in the page. The first time it downloads 4 MB.',
    begin: 'Slice',
    anew: 'Slice again',
    beginFile: 'Slice for the U1',
    stop: 'Stop',
    stopping: 'Stopping…',
    steps: { load: 'Downloading the slicer', open: 'Opening the model', slice: 'Slicing', check: 'Checking the result' },
    far: (step, percent) => `${step}, ${percent}%`,
    hours: (h, min) => `A print of ${h}:${min} hours`,
    minutes: (min) => `A print of ${min} minutes`,
    facts: (grams, layers, changes) => `${grams} g, ${layers} layers${changes ? `, ${changes} head changes` : ''}`,
    took: (seconds, mb) => `Sliced in ${seconds} seconds, with ${mb} MB of memory.`,
    good: 'The finished file was checked and fits the U1.',
    same: 'The finished file is the same as the one from a computer.',
    differs: 'The finished file is good, but not the same as the one from a computer.',
    bad: 'The finished file does not fit the U1. Copy the results.',
    joined: (from, to) => `${from} colours were joined to ${to}, because the U1 has four heads.`,
    plate: (n, of) => `This is plate ${n} of ${of}.`,
    fails: 'The slicing was not finished',
    why: {
      closed: 'The page was closed in the middle. The phone probably has not enough memory for this model.',
      memory: 'The phone has not enough memory for this model.',
      large: 'The model is larger than the U1.',
      tower: 'There is no room left on the plate for the tower that cleans the heads.',
      empty: 'The file holds no model that can be printed.',
      broken: 'The slicer could not open the file.',
      alone: 'This browser does not give the slicer the kind of memory that it needs.',
      other: 'Something went wrong. Copy the results.',
    },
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
    convert: 'Slicing it here makes it fit the U1.',
    done: 'It is already sliced for the U1.',
    sliced: 'The file is already sliced for that printer and holds no model that could be converted. Look for the project file on the site.',
    many: (n) => `It has ${n} colours, and the U1 has four heads.`,
    slice: 'It can be sliced for the U1.',
    unknown: 'This is not a 3MF or STL file.',
    broken: 'The file could not be read. Maybe the download was not finished.',
    phone: 'See how much memory there is',
    phoneHint: 'This shows how much memory the phone gives to the slicer, and takes a few seconds. If the page closes meanwhile, open it again.',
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
    source: 'Source code and licences',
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
/** @type {{lang?: string, sites?: Record<string, {at: number, by: string, back?: number, lost?: boolean}>, file?: object, memory?: {by: string, shared: boolean, most: number, filled: number, ms: number, end?: 'closed' | 'refused' | 'enough'}, sample?: Slice, sliced?: Slice}} */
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
for (const what of ['sample', 'sliced']) if (log[what] && !log[what].end) keep({ [what]: { ...log[what], end: 'failed', why: 'closed' } });
for (const visit of Object.values(log.sites ?? {})) if (!visit.back && visit.by !== now) visit.lost = true;

let t = WORDS[log.lang] ?? WORDS.he;
/** What is shown of the chosen file. A picture cannot be kept, so this ends with the page. */
let shown = null;
/** What is going on: 'file', 'memory', or one of the two things to slice. */
let busy = '';
/** The slicer was asked to stop, and has not answered yet. */
let stopping = false;
/** The page just opened for the first time, and will open once more by itself: see the end of this file. */
let early = !self.crossOriginIsolated;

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

  drawSlice('sample');
  drawSlice('sliced');
  const stop = stopping ? t.stopping : t.stop;
  $('slice-sample').textContent = busy === 'sample' ? stop : log.sample ? t.anew : t.begin;
  $('slice-file').textContent = busy === 'sliced' ? stop : log.sliced ? t.anew : t.beginFile;
  const canSlice = !!shown?.model.shape;
  $('slice-file').hidden = !canSlice;

  // Blue is what comes next.
  const next = !log.sample ? 'slice-sample' : !log.sliced ? (canSlice ? 'slice-file' : 'pick') : !m ? 'check' : 'copy';
  const stops = !stopping && { sample: 'slice-sample', sliced: 'slice-file' }[busy];
  for (const id of ['slice-sample', 'slice-file', 'pick', 'check', 'copy']) {
    $(id).classList.toggle('is-main', id === next && id !== stops);
    $(id).setAttribute('aria-disabled', String((!!busy && id !== stops) || (early && id.startsWith('slice'))));
  }
}

/** The card of one of the two things to slice: how far it is, what came out, or why nothing did. */
function drawSlice(what) {
  const s = log[what];
  const card = CARDS[what];
  const part = (name) => card.querySelector(name);
  // Of a file whose own card is gone, only a page that was closed in the middle is still news.
  card.hidden = !s || (what === 'sliced' && !shown && s.why !== 'closed');
  if (card.hidden) return;
  const goes = busy === what;
  const done = s.end === 'done';
  part('canvas').hidden = !card.dataset.drawn || !done;
  part('.gauge').hidden = !goes;
  part('.gauge i').style.setProperty('--full', `${s.done * 100}%`);
  part('h3').textContent = goes ? t.far(t.steps[s.step], Math.round(s.done * 100)) : done ? lasts(s.seconds) : t.fails;
  part('.facts').textContent = goes ? '' : done ? t.facts(s.grams.toFixed(1), s.layers, s.changes) : (t.why[s.why] ?? t.why.other);
  const heads = done && s.heads.length > 1 ? s.heads : [];
  part('.heads').replaceChildren(
    ...heads.map((h) => {
      const one = document.createElement('li');
      one.append(Object.assign(document.createElement('i'), { style: `background:${h.colour}` }), `${h.grams.toFixed(1)}g`);
      return one;
    }),
  );
  // Every sentence on a line of its own: numbers and Latin letters at the seam of two would change places in Hebrew.
  const more = done
    ? [
        s.problems.length ? t.bad : s.same === undefined ? t.good : s.same ? t.same : t.differs,
        s.colours > s.heads.length && t.joined(s.colours, s.heads.length),
        s.plates > 1 && t.plate(s.plate, s.plates),
        t.took(Math.max(1, Math.round(s.ms / 1000)), s.memory),
      ].filter(Boolean)
    : [];
  part('.more').replaceChildren(...more.map((text) => Object.assign(document.createElement('span'), { textContent: text })));
}

const lasts = (seconds) => {
  const min = Math.max(1, Math.round(seconds / 60));
  return min < 60 ? t.minutes(min) : t.hours(Math.floor(min / 60), String(min % 60).padStart(2, '0'));
};

$('lang').onclick = () => {
  t = t === WORDS.he ? WORDS.en : WORDS.he;
  keep({ lang: t === WORDS.he ? 'he' : 'en' });
  $('copied').textContent = '';
  draw();
};

// --- The slicer ---

const CARDS = { sample: $('card-sample'), sliced: $('card-file') };
for (const card of Object.values(CARDS)) card.append($('result').content.cloneNode(true));

/**
 * @typedef {{by: string, step: string, done: number, ms: number, memory: number, gigas?: number, end?: 'done' | 'failed', why?: string, error?: string, seconds?: number, grams?: number,
 *   heads?: {head: number, colour: string, material: string, grams: number}[], layers?: number, changes?: number, plate?: number, plates?: number, colours?: number, size?: number[],
 *   problems?: string[], warnings?: string[], notes?: string[], bytes?: number, same?: boolean, took?: Record<string, number>, threads?: number}} Slice
 */

let slicer = null;
/** Ends when the slicer before this one has given its memory back. */
let gone = null;
/** Where the slicer looks whether it should stop. */
let cells = null;
let awake = null;
/** Counts what was started and ended, so that nothing goes on that was stopped while it waited. */
let turn = 0;

/** Slices the sample, or the chosen file. The second touch stops it. */
async function slice(what) {
  if (busy === what) return halt(what);
  if (busy) return;
  busy = what;
  const mine = ++turn;
  const from = performance.now();
  const file = what === 'sliced' ? shown.file : null;
  let state = { by: now, step: 'load', done: 0, ms: 0, memory: 0 };
  // Written down at every step: the next one can be the one that closes the page.
  const tell = (news) => keep({ [what]: (state = { ...state, ...news, ms: Math.round(performance.now() - from) }) });
  delete CARDS[what].dataset.drawn;
  tell({});
  draw();
  CARDS[what].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  navigator.wakeLock?.request('screen').then((lock) => (mine === turn ? (awake = lock) : lock.release()), () => {});
  await Promise.all([settled, gone]);
  if (mine !== turn) return;
  if (!self.crossOriginIsolated) return ended(what, tell({ end: 'failed', why: 'alone', error: 'The page is not isolated' }));
  slicer = new Worker('./slicer/worker.js');
  slicer.onerror = (e) => ended(what, tell({ end: 'failed', why: 'other', error: e.message || 'The slicer did not start' }));
  slicer.onmessage = ({ data: { picture, cells: where, ...news } }) => {
    cells = where ?? cells;
    if (picture) {
      const canvas = CARDS[what].querySelector('canvas');
      [canvas.width, canvas.height] = [picture.wide, picture.high];
      canvas.getContext('2d').putImageData(new ImageData(picture.pixels, picture.wide, picture.high), 0, 0);
      CARDS[what].dataset.drawn = 'yes';
    }
    if (news.step === 'done') ended(what, tell({ ...news, end: 'done' }));
    else if (news.step === 'failed') ended(what, news.why === 'stopped' || tell({ ...news, step: state.step, end: 'failed' }));
    else (tell(news), drawSlice(what));
  };
  slicer.postMessage({ file });
}

/** Asks the slicer to stop, so that it puts everything away. When it does not listen, it is ended without asking. */
function halt(what) {
  if (!cells) return ended(what);
  Atomics.store(cells, 0, 1);
  stopping = true;
  draw();
  const mine = turn;
  setTimeout(() => mine === turn && ended(what), 4000);
}

/** Its thread goes, and with it all of its memory. What was stopped leaves nothing behind. */
function ended(what) {
  turn += 1;
  if (slicer) {
    const old = slicer;
    old.onmessage = old.onerror = null;
    old.postMessage('end');
    // It ends its helpers, and Chrome takes two seconds for that, during which it has to be there itself.
    gone = pause(2500).then(() => old.terminate());
  }
  slicer = cells = null;
  stopping = false;
  awake?.release();
  awake = null;
  busy = '';
  if (!log[what].end) keep({ [what]: undefined });
  draw();
  if (log[what]) CARDS[what].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

$('slice-sample').onclick = () => slice('sample');
$('slice-file').onclick = () => slice('sliced');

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
    shown = { file, model, picture: model.picture && URL.createObjectURL(model.picture) };
    keep({ file: { type: file.name.match(/(\.gcode)?\.\w+$/i)?.[0] ?? '', kind: model.kind, size: file.size, printer: model.printer, app: model.app, plates: model.plates, colours: colours(model).length, sliced: model.sliced, shape: model.shape, picture: !!model.picture, ms: Math.round(performance.now() - start) } });
  } catch (err) {
    shown = { model: { kind: 'other', name: file.name, size: file.size }, wrong: true };
    keep({ file: { type: file.name.match(/\.\w+$/)?.[0] ?? '', size: file.size, error: String(err) } });
  }
  // What was sliced before was another file.
  keep({ sliced: undefined });
  busy = '';
  draw();
};
/** The same file can be chosen again. Not earlier than here, because a phone may let go of a file that no field holds. */
$('input').onclick = () => ($('input').value = '');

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
  const slice = (name, s) => {
    if (!s) return `${name}: not tried`;
    const how = s.end === 'done' ? 'done' : `${s.why === 'closed' ? 'page closed' : `failed, ${s.why}: ${s.error}`} at ${Math.round(s.done * 100)}% (${s.step})`;
    const out = s.end === 'done' && [`${s.seconds} s of printing`, `${s.grams.toFixed(2)} g`, `${s.layers} layers`, `${s.changes} changes`, s.heads.map((h) => `${h.head} ${h.colour} ${h.material} ${h.grams.toFixed(1)} g`).join(' / '), s.size?.join(' x '), `plate ${s.plate} of ${s.plates}`, `${s.colours} colours`, megas(s.bytes), s.same !== undefined && (s.same ? 'same as on a computer' : 'NOT the same as on a computer'), s.problems.length ? `PROBLEMS: ${s.problems.join('; ')}` : 'good for the U1', ...s.notes, ...s.warnings.map((w) => `warning: ${w}`)];
    return [`${name}: ${how}`, `${(s.ms / 1000).toFixed(1)} s${s.took ? ` (${Object.entries(s.took).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(', ')})` : ''}`, `${s.memory} MB of ${s.gigas ?? '?'} GB`, s.threads && `${s.threads} threads`, ...(out || [])].filter(Boolean).join(', ');
  };
  const visit = (name, v) => `${name}: ${!v ? 'not opened' : v.back ? `opened, back after ${v.back} s` : v.lost ? 'opened, and the page was gone afterwards' : 'opened'}`;
  return [
    `U1 trial 2, ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
    `Opened from: ${fromHome ? 'home screen' : 'browser'}, ${innerWidth}x${innerHeight}, touch ${navigator.maxTouchPoints}`,
    slice('Sample', log.sample),
    visit('Space', sites.space),
    visit('MakerWorld', sites.world),
    `File: ${!file ? 'none' : file.error ? `${file.type} ${megas(file.size)}, ${file.error}` : [file.type, megas(file.size), file.printer ?? 'no printer', file.app, file.plates && `${file.plates} plates`, `${file.colours} colours`, file.sliced && 'sliced', !file.shape && 'no model', file.picture ? 'picture' : 'no picture', `${file.ms} ms`].filter(Boolean).join(', ')}`,
    slice('File sliced', log.sliced),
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

// --- The headers that sw.js adds count from the next opening of the page, so it opens once more by itself. ---

const settled = headers().catch(() => {}).then(() => ((early = false), draw()));

/** Ends when the newest sw.js is in charge, because it also gives the slicer its rules. */
async function headers() {
  const AGAIN = 'u1-try-again';
  const once = () => {
    if (self.crossOriginIsolated || busy || sessionStorage.getItem(AGAIN)) return;
    sessionStorage.setItem(AGAIN, '1');
    location.reload();
  };
  const { serviceWorker } = navigator;
  serviceWorker.addEventListener('controllerchange', once);
  const registration = await serviceWorker.register('./sw.js');
  if (serviceWorker.controller?.scriptURL.endsWith('/try/sw.js')) once();
  // Without a network the one that is here stays.
  await registration.update().catch(() => {});
  const coming = registration.installing ?? registration.waiting;
  if (coming) await new Promise((done) => coming.addEventListener('statechange', () => ['activated', 'redundant'].includes(coming.state) && done()));
}

draw();
