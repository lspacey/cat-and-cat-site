// Читалка «Дело Ф. М.» — постраничная книга поверх inkjs.
(() => {
'use strict';
let ACT = 1; // акт текущей главы (из тега #act у заголовка)
const ROMAN = ['Пролог', 'Акт I', 'Акт II', 'Акт III', 'Акт IV', 'Акт V'];
const SAVE_KEY = 'pi_save_v1', PREF_KEY = 'pi_prefs_v1';
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- справочники ----------
const VOICES = { idea: 'Голос Идеи', mother: 'Голос Матери', sonya: 'Голос Сони', svidr: 'Голос Свидригайлова', podpolie: 'Голос Подполья',
  ivan: 'Голос Ивана', fp: 'Голос Фёдора Павловича', grigory: 'Голос Григория', inquisitor: 'Голос Инквизитора', chort: 'Голос Чёрта',
  sodom: 'Идеал содомский', madonna: 'Идеал Мадонны' };
const STATS = { fever: 'Лихорадка', napoleon_pct: 'Близость к Наполеону', boredom: 'Скука', offense: 'Обида', breadth: 'Широта', awkward: 'Неловкость' };
const UI_VAR = { fever: 'fever', napoleon_up: 'napoleon_pct', napoleon_down: 'napoleon_pct', boredom: 'boredom', offense: 'offense', breadth: 'breadth', awkward: 'awkward' };
// испытания: название, сложность d20, от чего зависит модификатор
const TRIALS = {
  notice_boulevard: ['Заметить неладное на бульваре', 'Внимание', 10, 'fever'],
  eavesdrop_sennaya: ['Подслушать, оставшись незамеченным', 'Незаметность', 11, 'fever'],
  take_axe: ['Взять топор из дворницкой', 'Незаметность', 11, 'fever'],
  enter_quietly: ['Войти без шума', 'Самообладание', 11, 'fever'],
  strike: ['Решиться', 'Воля', 10, 'napoleon'],
  escape_stairs: ['Уйти по лестнице незамеченным', 'Незаметность', 12, 'fever'],
  hide_evidence: ['Спрятать улики, пока не постучали', 'Сноровка', 11, 'fever'],
  compose_self: ['Привести себя в приличный вид', 'Самообладание', 10, 'fever'],
  enter_unseen: ['Войти в сад незамеченным', 'Незаметность', 12, 'napoleon'],
  stealth_landlady: ['Пройти мимо хозяйки', 'Незаметность', 11, 'fever'],
  stealth_knock: ['Не выдать себя стуком', 'Незаметность', 12, 'fever'],
  rhythm_lebyadkin: ['Попасть в такт', 'Самообладание', 11, 'fever'],
  landlady_bargain: ['Торг', 'Красноречие', 12, 'napoleon'],
  arithmetic_game: ['Взвесить «сто жизней» против одной', 'Рассудок', 10, 'fever'],
  bluff_game: ['Блеф', 'Самообладание', 12, 'napoleon'],
  carry_marmeladov: ['Донести Мармеладова', 'Сила', 10, 'fever'],
  distant_shot: ['Расслышать выстрел', 'Внимание', 10, 'fever'],
  calm_scandal: ['Унять скандал на поминках', 'Красноречие', 12, 'napoleon'],
  dream_sequence: ['Не проснуться раньше времени', 'Воля', 10, 'fever'],
  duel_porfiry_round1: ['Дуэль с Порфирием', 'Рассудок', 13, 'napoleon'],
  faint_mechanic: ['Не упасть в обморок', 'Самообладание', 11, 'fever'],
  highlight_letter: ['Прочесть между строк', 'Внимание', 10, null],
  // II акт (Мышкин): модификатор — Неловкость
  hold_focus: ['Удержать ясность перед припадком', 'Воля', 11, 'awkward'],
  keep_composure_hall: ['Не растеряться в передней', 'Самообладание', 10, 'awkward'],
  speak_sincerely: ['Говорить искренне и не смутить общество', 'Искренность', 11, 'awkward'],
  follow_rogozhin: ['Не потерять Рогожина в толпе', 'Внимание', 12, 'awkward'],
  pass_lizaveta: ['Проскользнуть мимо Лизаветы Прокофьевны', 'Незаметность', 12, 'awkward'],
  nod_lebedev: ['Поддакивать Лебедеву впопад', 'Самообладание', 11, 'awkward'],
  explain_hedgehog: ['Объяснить, что значит ёж', 'Красноречие', 12, 'awkward'],
  // III акт (Ставрогин): модификатор — Скука
  card_reading: ['Выдержать гадание Марьи Тимофеевны', 'Самообладание', 11, 'boredom'],
  the_slap: ['Не ответить на пощёчину', 'Самообладание', 13, 'boredom'],
  stay_awake: ['Не задремать на чтении Кармазинова', 'Терпение', 12, 'boredom'],
  spider_on_geranium: ['Заметить паука на листке', 'Внимание', 11, 'boredom'],
  sneak_garden: ['Пройти через сад незамеченным', 'Незаметность', 12, 'boredom'],
  hide_shatov: ['Шатову — укрыться в парке', 'Удача', 14, null],
  await_shot: ['Дождаться выстрела', 'Терпение', 11, 'boredom'],
  // IV акт (Смердяков): модификатор — Обида
  debate_grigory: ['Переспорить Григория о Писании', 'Красноречие', 12, 'offense'],
  hide_envelope: ['Незаметно перепрятать конверт', 'Незаметность', 12, 'offense'],
  guitar_rhythm: ['Не сбиться в серенаде', 'Самообладание', 10, 'offense'],
  rumor_exchange: ['Выгодно обменять слухи', 'Хитрость', 12, 'offense'],
  stay_unnoticed: ['Остаться «при деле» и незамеченным', 'Незаметность', 11, 'offense'],
  see_ivan_off: ['Проводить Ивана, не выдав себя', 'Самообладание', 12, 'offense'],
  listen_garden: ['Узнать по шагам, кто в саду', 'Внимание', 12, 'offense'],
  stealth_strike: ['Решиться на удар', 'Воля', 12, 'offense'],
  // V акт (Митя): модификатор — Широта
  get_money: ['Достать денег, не превратившись в зверя', 'Красноречие', 13, 'breadth'],
  run_through_garden: ['Добежать через сад вовремя', 'Сила', 11, 'breadth'],
  devil_riddle: ['Ответить чёрту', 'Рассудок', 13, null],
  duel_porfiry_mitya: ['Выдержать допрос Порфирия', 'Самообладание', 13, 'breadth'],
  board_of_versions: ['Свести версии в одну', 'Рассудок', 12, null],
  reading_lazarus: ['Дослушать до конца', 'Терпение', 9, 'fever'],
};
const CRIT3 = new Set(['follow_rogozhin', 'pass_lizaveta', 'explain_hedgehog', // «Глаза», «Ёж»
  'debate_grigory', 'hide_envelope', 'guitar_rhythm', 'stay_unnoticed', 'see_ivan_off', 'get_money', 'devil_riddle', 'board_of_versions']);
const NOT_SPEAKERS = new Set(['Задача', 'Цель', 'Итог', 'Примечание', 'Внимание', 'Результат', 'Подсказка', 'Выбор', 'Улика', 'Время', 'Место']);
const SYS_SMALL = new Set(['stat', 'status', 'sys', 'chosen']);
const NAT20 = ['Сам Наполеон позавидовал бы.', 'Судьба на минуту отвлеклась.', 'Хроникёр отказывается в это верить.'];
const NAT1 = ['Бывает. С бывшими студентами — особенно.', 'Кубик тоже читал Достоевского.', 'Даже Лебезятников справился бы лучше.'];

// ---------- состояние ----------
let story, icons, matchers = [], TOC = [];
const ACT_NAMES = ['Хроникёр', 'Раскольников', 'Князь Мышкин', 'Ставрогин', 'Смердяков', 'Митя Карамазов'];
let prefs = Object.assign({ theme: 'paper', fs: 18, canon: 0 }, JSON.parse(localStorage.getItem(PREF_KEY) || '{}'));
let S = null; // { pages: [[items]], cur, buffer, seen: {id:1}, chapter, chosen }
let view = 0; // индекс просматриваемой страницы

function budget() { const h = $('#sheet').clientHeight || 600, w = Math.min($('#sheet').clientWidth || 600, 620); return Math.max(450, Math.round(h * w / (prefs.fs * prefs.fs * 1.05))); }

// ---------- разбор строк ----------
function parseLine(text, tags) {
  text = text.replace(/\s+$/, '');
  const T = {}; for (const t of tags) { const i = t.indexOf(':'); if (i < 0) T[t.trim()] = true; else T[t.slice(0, i).trim()] = t.slice(i + 1).trim(); }
  const out = [];
  const em = text.match(/^@end\b\s*a?(\d)?/); if (em) return [{ t: 'end', next: em[1] ? +em[1] : 0 }];
  if (/^@game\s/.test(text)) return [{ t: 'game', id: text.split(/\s+/)[1] }];
  const canon = 'canon' in T;
  const str = v => typeof v === 'string' ? v : '';
  if (T.title) out.push({ t: 'title', text, time: str(T.time), loc: str(T.loc), act: T.act !== undefined ? +T.act : ACT, knot: str(T.knot) });
  else if (text) {
    let m;
    if (T.sys) out.push({ t: 'sys', text });
    else if (T.note || /^\(Хроникёр:/.test(text)) out.push({ t: 'note', text: text.replace(/^\(Хроникёр:\s*/, '').replace(/\)\s*$/, '') });
    else if ((m = text.match(/^\((Голос [^)]+)\)\s*(.*)$/))) out.push({ t: 'voice', who: m[1], text: m[2], canon });
    // мысли героя: «Имя (про себя): текст» или старое «Имя: (внутренний голос) текст»
    else if ((m = text.match(/^([А-ЯЁ][А-Яа-яЁё.\- ]{1,38}?)\s*\(про себя\):\s+(.+)$/)) || (m = text.match(/^([А-ЯЁ][А-Яа-яЁё.\- ]{1,38}?):\s*\(внутренний голос\)\s*(.+)$/))) out.push({ t: 'thought', who: m[1].trim(), text: m[2], canon });
    else if ((m = text.match(/^([А-ЯЁ][А-Яа-яЁё.\- ]{1,38}?):\s+(.+)$/)) && m[1].split(' ').length <= 4 && !NOT_SPEAKERS.has(m[1].trim())) out.push({ t: 'say', who: m[1].trim(), text: m[2], canon });
    else out.push({ t: 'p', text, canon });
  }
  for (const t of tags) {
    const [k, v] = t.split(':').map(s => s && s.trim());
    if (k === 'ui' && v) {
      if (UI_VAR[v] && T.sys && out.length && out[out.length - 1].t === 'sys') out[out.length - 1].text += ' Всего: ' + story.variablesState[UI_VAR[v]] + (UI_VAR[v] === 'napoleon_pct' ? '%' : '') + '.';
      // показатель показываем, только если он изменился с прошлого показа
      else if (UI_VAR[v] && (S.stat ||= {})[UI_VAR[v]] === story.variablesState[UI_VAR[v]]) { /* без изменений */ }
      else if (UI_VAR[v] && ((S.stat[UI_VAR[v]] = story.variablesState[UI_VAR[v]]), true)) out.push({ t: 'stat', key: UI_VAR[v], val: story.variablesState[UI_VAR[v]], dir: v.endsWith('_down') ? -1 : v.endsWith('_up') ? 1 : 0 });
      else if (v.startsWith('item_')) { const id = itemById(v.slice(5)); if (id) S.seen[id] = 1;
        out.push({ t: 'status', text: 'В деле новая улика: ' + (id ? icons.icons[id].name.toLowerCase() : ITEM_FALLBACK[v.slice(5)] || v.slice(5).replace(/_/g, ' ')) + '.' }); }
      // голос открывается один раз за прохождение, повторные теги молчат
      else if (v.startsWith('voice_unlock_') && !S.seen['voice:' + v.slice(13)] && (S.seen['voice:' + v.slice(13)] = 1)) out.push({ t: 'status', text: 'Открыт новый голос: ' + (VOICES[v.slice(13)] || v.slice(13)) });
    }
    if (k === 'game' && v && !/^@game/.test(text)) out.push({ t: 'game', id: v });
  }
  return out;
}
// item_<транслит> -> иконка по названию (петля -> petlya)
const TR = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya' };
const translit = s => s.toLowerCase().split('').map(c => c in TR ? TR[c] : /[a-z0-9]/.test(c) ? c : '_').join('').replace(/_+/g, '_').replace(/^_|_$/g, '');
const ITEM_FALLBACK = {}; // если в атласе нет иконки: { 'id': 'русское название' }
let _itemIdx = null;
function itemById(slug) {
  if (!_itemIdx) { _itemIdx = {}; for (const [id, v] of Object.entries(icons.icons)) if (v.cls !== 'character') for (const n of [v.name, ...(v.aliases || [])]) _itemIdx[translit(n)] = id; }
  return _itemIdx[slug] || null;
}
const itemLen = it => (it.text ? it.text.length * (SYS_SMALL.has(it.t) ? 0.6 : 1) : 0) + (it.t === 'title' ? 260 : it.t === 'game' ? 420 : 40);

// ---------- иконки ----------
const norm = s => s.toLowerCase().replace(/ё/g, 'е');
const stem = w => w.length >= 7 ? w.slice(0, w.length - 2) : w.length >= 5 ? w.slice(0, w.length - 1) : w;
function buildMatchers() {
  const list = Object.entries(icons.icons).filter(([, v]) => (ACT === 0 || (v.acts || []).includes(ACT)) && v.name !== 'Хроникёр');
  const words = new Map();
  const termsOf = v => [...new Set([v.name, ...(v.aliases || [])])].map(t => t.replace(/\(.*?\)/g, '')).map(t => norm(t).split(/[^а-яa-z0-9]+/).filter(w => w.length >= 4));
  for (const [id, v] of list) for (const ws of termsOf(v)) for (const w of ws) { const s = stem(w); words.set(s, (words.get(s) || new Set()).add(id)); }
  matchers = list.map(([id, v]) => {
    const groups = termsOf(v).map(ws => { const u = ws.filter(w => words.get(stem(w)).size === 1).map(stem); return u.length ? [u] : [ws.map(stem)]; }).flat();
    return { id, cls: v.cls, groups: groups.filter(g => g.length) };
  });
}
function findIcons(items) {
  const text = items.map(it => [it.who, it.text].filter(Boolean).join(' ')).join(' ');
  const toks = norm(text).split(/[^а-яa-z0-9]+/).filter(Boolean);
  const pos = new Map();
  for (const m of matchers) {
    let best = Infinity;
    for (const g of m.groups) {
      if (g.length === 1) { const i = toks.findIndex(t => t.startsWith(g[0]) && t.length <= g[0].length + 4); if (i >= 0) best = Math.min(best, i); }
      else { const idx = g.map(s => toks.findIndex(t => t.startsWith(s) && t.length <= s.length + 4)); if (idx.every(i => i >= 0)) best = Math.min(best, Math.max(...idx)); }
    }
    if (best < Infinity) pos.set(m.id, best);
  }
  const ids = [...pos.keys()].sort((a, b) => pos.get(a) - pos.get(b));
  const ch = ids.filter(i => icons.icons[i].cls === 'character'), it = ids.filter(i => icons.icons[i].cls !== 'character');
  return [...ch.slice(0, 5), ...it.slice(0, 7)];
}
function icoHtml(id, size) {
  const v = icons.icons[id]; if (!v) return '';
  const k = size / icons.tile, W = icons.cols * icons.tile * k;
  return `<button class="ico" data-id="${id}" aria-label="${esc(v.name)}" style="width:${size}px;height:${size}px;background-image:url(data/icons.png);background-size:${W}px auto;background-position:-${v.x * k}px -${v.y * k}px"></button>`;
}

// ---------- движок страниц ----------
function nextItems() {
  if (S.buffer && S.buffer.length) return S.buffer.splice(0);
  if (!story.canContinue) return null;
  const text = story.Continue();
  return parseLine(text, story.currentTags || []);
}
function buildPage() {
  const page = { items: [], kind: 'next' }; let chars = 0; const B = budget();
  outer: while (true) {
    const got = nextItems(); if (!got) break;
    for (let i = 0; i < got.length; i++) {
      const it = got[i];
      if ((it.t === 'title' && page.items.some(x => x.t !== 'chosen')) || (chars + itemLen(it) > B && page.items.length && !SYS.has(it.t))) { S.buffer = got.slice(i); break outer; }
      page.items.push(it); chars += itemLen(it);
      if (it.t === 'title') { S.chapter = { title: it.text, time: it.time, act: it.act, knot: it.knot }; if (it.act !== ACT) { ACT = it.act; buildMatchers(); } }
      if (it.t === 'game') { page.kind = 'game'; page.game = { id: it.id, done: false }; S.buffer = got.slice(i + 1); break outer; }
      if (it.t === 'end') { page.kind = 'end'; break outer; }
    }
  }
  if (page.kind === 'next' && !(S.buffer && S.buffer.length) && !story.canContinue) {
    page.kind = story.currentChoices.length ? 'choice' : 'end';
    if (page.kind === 'end' && !page.items.some(i => i.t === 'end')) page.items.push({ t: 'end' });
  }
  page.icons = findIcons(page.items);
  for (const id of page.icons) { S.seen[id] = 1; (S.first ||= {})[id] ||= S.chapter ? S.chapter.title : ''; }
  return page;
}
function advance() {
  const page = buildPage();
  S.pages.push(page); if (S.pages.length > 4000) S.pages.shift();
  view = S.pages.length - 1; save(); render(true);
}

// ---------- отрисовка ----------
function itemHtml(it) {
  const cn = it.canon ? ' canon' : '';
  switch (it.t) {
    case 'title': { const m = it.text.match(/^(Глава[^,]*?)(,\s*в которой.*)?$/i);
      return `<header class="chapter fade"><div class="n">${ROMAN[it.act ?? 1]}</div><h1>${esc(it.text)}</h1>${it.time ? `<div class="meta">${esc(it.time)}</div>` : ''}<div class="orn">* * *</div></header>`; }
    case 'say': return `<p class="say fade${cn}"><span class="who">${esc(it.who)}.</span> ${esc(it.text)}</p>`;
    case 'thought': return `<p class="thought fade${cn}"><span class="who">${esc(it.who)}, про себя.</span> ${esc(it.text)}</p>`;
    case 'voice': return `<p class="voice fade${cn}"><span class="who">${esc(it.who)}.</span> ${esc(it.text)}</p>`;
    case 'note': return `<p class="note fade">${esc(it.text)}</p>`;
    case 'stat': return `<div>${esc(STATS[it.key] || it.key)}: <b>${esc(it.val)}</b></div>`;
    case 'status': case 'sys': return `<div>${esc(it.text)}</div>`;
    case 'end': { const ACT = ['', 'первого', 'второго', 'третьего', 'четвёртого', 'пятого'];
      return it.next > 1 ? `<div class="end fade">Конец ${ACT[it.next - 1]} акта<small>Продолжение следует. Хроникёр уже записывает.</small></div>`
        : `<div class="end fade">Конец хроники<small>Дело Ф. М. закрыто. Хроникёр сдал перо, но оставил за собой право на опровержение.</small></div>`; }
    case 'chosen': return `<p class="chosen fade"><span>Ваш выбор</span>${esc(it.text)}</p>`;
    case 'game': return '';
    default: return `<p class="fade${cn}">${esc(it.text)}</p>`;
  }
}
const SYS = new Set(['stat', 'status', 'sys']);
function groupSys(items) {
  let h = '', run = [];
  const flush = () => { if (run.length) h += `<aside class="sys fade" aria-label="Игровые события">${run.join('')}</aside>`; run = []; };
  for (const it of items) { if (SYS.has(it.t)) run.push(itemHtml(it)); else { flush(); h += itemHtml(it); } }
  flush(); return h;
}
function trialHtml(g, live) {
  const t = TRIALS[g.id] || [g.id.replace(/_/g, ' '), 'Испытание', 11, null];
  const mods = modsFor(t[3]); const total = mods.reduce((a, m) => a + m[1], 0);
  let h = `<section class="trial fade"><h3>${esc(t[0])}</h3><div class="sub">Испытание: ${esc(t[1])}. Нужно выбросить на d20 не меньше <b>${t[2]}</b> с учётом модификаторов.</div>`;
  h += `<ul class="mods">${mods.length ? mods.map(m => `<li><span>${esc(m[0])}</span><span>${m[1] > 0 ? '+' : ''}${m[1]}</span></li>`).join('') : '<li><span>Модификаторов нет</span><span>0</span></li>'}</ul>`;
  if (g.done) h += dieHtml(g.roll, g.total, t[2], g.ok, false);
  else if (live) h += `<div class="acts"><button class="btn" id="roll">Бросить кубик</button></div>`;
  return h + '</section>';
}
function modsFor(kind) {
  const v = n => story.variablesState[n] || 0, m = [];
  if (kind === 'fever') { const f = v('fever'); if (f >= 70) m.push(['Сильная лихорадка', -3]); else if (f >= 45) m.push(['Лихорадка', -1]); else if (f <= 15) m.push(['Ясная голова', 1]); }
  if (kind === 'awkward') { const a = v('awkward'); if (a >= 60) m.push(['Сильная неловкость', -2]); else if (a >= 30) m.push(['Неловкость', -1]); else if (a <= 10) m.push(['Простодушие', 1]); }
  if (kind === 'boredom') { const b = v('boredom'); if (b >= 70) m.push(['Смертельная скука', -2]); else if (b >= 40) m.push(['Скука', -1]); else if (b <= 15) m.push(['Проблеск интереса', 1]); }
  if (kind === 'offense') { const o = v('offense'); if (o >= 70) m.push(['Жгучая обида', -2]); else if (o >= 40) m.push(['Обида', -1]); else if (o <= 15) m.push(['Хладнокровие', 1]); }
  if (kind === 'breadth') { const w = v('breadth'); if (w >= 70) m.push(['Разгул', -2]); else if (w >= 40) m.push(['Широта натуры', -1]); else if (w <= 15) m.push(['Трезвость', 1]); }
  if (kind === 'napoleon') { const p = v('napoleon_pct'); if (p >= 50) m.push(['Наполеоновская уверенность', 2]); else if (p >= 20) m.push(['Немного Наполеона', 1]); else m.push(['Совсем не Наполеон', -1]); }
  return m;
}
function dieHtml(roll, total, dc, ok, anim) {
  const quip = roll === 20 ? NAT20[total % 3] : roll === 1 ? NAT1[total % 3] : '';
  return `<div class="die${anim ? ' rolling' : ''}"><svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="32,3 59,18 59,46 32,61 5,46 5,18"/><text x="32" y="32" text-anchor="middle" dominant-baseline="central">${roll}</text></svg>
    <div class="res">Выпало ${roll}${total !== roll ? `, с модификаторами ${total}` : ''} против ${dc}: <b>${ok ? 'удалось' : 'не удалось'}</b>.${quip ? `<br>${esc(quip)}` : ''}</div></div>`;
}
function render(fresh) {
  const page = S.pages[view]; const live = view === S.pages.length - 1;
  const root = $('#page');
  let h = groupSys(page.items);
  if (page.kind === 'game') h += trialHtml(page.game, live);
  if (page.kind === 'choice' && live) h += `<div class="choices">${story.currentChoices.map((c, i) => {
    const vt = (c.tags || []).map(t => t.match(/^voice:(\w+)/)).find(Boolean);
    return `<button class="choice fade" data-i="${i}">${vt ? `<span class="v">${esc(VOICES[vt[1]] || vt[1])}</span>` : ''}${esc(c.text.replace(/\s*#\S+/g, ''))}</button>`; }).join('')}</div>`;
  if (page.kind === 'choice' && !live && page.picked) h += `<p class="chosen"><span>Ваш выбор</span>${esc(page.picked)}</p>`;
  root.innerHTML = h;
  root.classList.toggle('canon-on', !!prefs.canon);
  if (fresh) $('#sheet').scrollTop = 0;
  $('#strip').innerHTML = (page.icons || []).map(id => icoHtml(id, 32)).join('');
  const ch = S.chapter; $('#where').textContent = ch ? `${ch.time || ''}` : '';
  $('#pno').textContent = `стр. ${view + 1}`;
  $('#btn-back').disabled = view === 0;
  const nx = $('#btn-next');
  if (!live) { nx.disabled = false; nx.textContent = 'Вперёд'; }
  else if (page.kind === 'next' || (page.kind === 'game' && page.game.done)) { nx.disabled = false; nx.textContent = 'Далее'; }
  else { nx.disabled = true; nx.textContent = page.kind === 'end' ? 'Конец' : 'Далее'; }
  root.querySelectorAll('.choice').forEach(b => b.onclick = () => choose(+b.dataset.i));
  const r = $('#roll'); if (r) r.onclick = () => roll(page);
}
function choose(i) {
  const page = S.pages[S.pages.length - 1]; const c = story.currentChoices[i];
  page.picked = c.text.replace(/\s*#\S+/g, '');
  story.ChooseChoiceIndex(i);
  S.buffer = [{ t: 'chosen', text: page.picked }];
  advance();
}
function roll(page) {
  const t = TRIALS[page.game.id] || [0, 0, 11, null];
  const r = 1 + Math.floor(Math.random() * 20), mod = modsFor(t[3]).reduce((a, m) => a + m[1], 0), total = r + mod;
  const ok = r === 20 || (r !== 1 && total >= t[2]);
  // у некоторых испытаний есть третий исход (game_result = 2) — он выпадает на броске 1
  story.variablesState['game_result'] = ok ? 1 : (r === 1 && CRIT3.has(page.game.id) ? 2 : 0);
  Object.assign(page.game, { done: true, roll: r, total, ok });
  save();
  const sec = $('#page .trial'); sec.querySelector('.acts').outerHTML = dieHtml(r, total, t[2], ok, true);
  const nx = $('#btn-next'); nx.disabled = false; nx.textContent = 'Далее'; nx.focus();
}
function next() {
  if (view < S.pages.length - 1) { view++; render(true); return; }
  const page = S.pages[view];
  if (page.kind === 'next' || (page.kind === 'game' && page.game.done)) advance();
}
function back() { if (view > 0) { view--; render(true); } }

// ---------- дело, настройки, сохранение ----------
function renderCase() {
  const ids = Object.keys(S.seen).filter(id => icons.icons[id]);
  const grp = cls => ids.filter(id => (icons.icons[id].cls === 'character') === (cls === 'character'));
  const block = (title, list) => `<div class="case-h">${title}</div>` + (list.length ? `<div class="case-grid">${list.map(id => `<div class="it">${icoHtml(id, 40)}${esc(icons.icons[id].name)}</div>`).join('')}</div>` : '<p class="empty">Пока пусто.</p>');
  const st = Object.entries(STATS).filter(([k]) => story.variablesState[k] !== undefined && story.variablesState[k] !== null)
    .map(([k, n]) => `<div><span>${n}</span><b>${story.variablesState[k]}</b></div>`).join('');
  $('#case-body').innerHTML = `<div class="case-h">Состояние</div><div class="stats">${st}</div>` + block('Лица', grp('character')) + block('Предметы', grp('item'));
}
function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, state: story.state.toJson(), S })); } catch (e) { /* место кончилось */ } }
function applyPrefs() {
  document.documentElement.dataset.theme = prefs.theme;
  document.documentElement.style.setProperty('--fs', prefs.fs + 'px');
  document.querySelectorAll('[data-theme]').forEach(b => b.classList.toggle('on', b.dataset.theme === prefs.theme));
  document.querySelectorAll('[data-canon]').forEach(b => b.classList.toggle('on', +b.dataset.canon === +prefs.canon));
  document.querySelectorAll('[data-review]').forEach(b => b.classList.toggle('on', +b.dataset.review === +(prefs.review || 0)));
  localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
}
function restart() { localStorage.removeItem(SAVE_KEY); story.ResetState(); S = { pages: [], buffer: [], seen: {}, chapter: null }; ACT = 1; buildMatchers(); advance(); }

// ---------- оглавление ----------
// прочитанные главы — переход к их первой странице; в режиме «все главы открыты» — переход к любой главе
function firstPageOf(knot, title) { return S.pages.findIndex(p => p.items.some(it => it.t === 'title' && (it.knot ? it.knot === knot : it.text === title))); }
function renderToc() {
  const cur = S.chapter && S.chapter.knot;
  let h = '', act = -1;
  for (const c of TOC) {
    if (c.act !== act) { if (act >= 0) h += '</ol>'; act = c.act; h += `<div class="case-h">${ROMAN[act]}${ACT_NAMES[act] ? ' — ' + ACT_NAMES[act] : ''}</div><ol class="toc">`; }
    const pg = firstPageOf(c.knot, c.title), read = pg >= 0, open = read || prefs.review;
    h += `<li><button class="toc-it${read ? ' read' : ''}${c.knot === cur ? ' cur' : ''}" data-knot="${c.knot}" ${open ? '' : 'disabled'}><span class="t">${esc(c.title)}</span><span class="m">${esc(c.time)}${read ? ` · стр. ${pg + 1}` : prefs.review ? ' · не прочитано' : ''}</span></button></li>`;
  }
  $('#toc-body').innerHTML = (prefs.review ? '' : '<p class="hint">Доступны прочитанные главы. Чтобы открыть любую, включите в настройках «Все главы открыты».</p>') + h + '</ol>';
  $('#toc-body').querySelectorAll('.toc-it').forEach(b => b.onclick = () => gotoChapter(b.dataset.knot));
  const c = $('#toc-body .cur'); if (c) c.scrollIntoView({ block: 'center' });
}
function gotoChapter(knot) {
  const c = TOC.find(x => x.knot === knot); const pg = firstPageOf(knot, c && c.title);
  $('#dlg-toc').close();
  if (pg >= 0) { view = pg; render(true); return; }
  // непрочитанная глава: продолжаем книгу с неё (показатели и улики остаются такими, какие есть)
  story.ChoosePathString(knot); S.buffer = []; advance();
}
// ---------- карточка лица или предмета ----------
function showCard(id) {
  const v = icons.icons[id]; if (!v) return;
  const n = S.pages.filter(p => (p.icons || []).includes(id)).length;
  $('#card-body').innerHTML = `<div class="card">${icoHtml(id, 96)}<div><h3>${esc(v.name)}</h3><div class="kind">${v.cls === 'character' ? 'Лицо' : v.cls === 'env' ? 'Место' : 'Предмет'}</div></div></div>`
    + (v.desc ? `<p class="desc">${esc(v.desc)}</p>` : '') + (!v.desc && v.look && !/флешб|участник|игр|сцен/i.test(v.look) ? `<p class="look">Приметы: ${esc(v.look)}.</p>` : '')
    + ((S.first || {})[id] ? `<p class="look">Впервые в деле: «${esc(S.first[id])}».</p>` : '') + (n ? `<p class="look">Встречается на страницах: ${n}.</p>` : '');
  $('#dlg-card').showModal();
}
function tipShow(el) { const v = icons.icons[el.dataset.id]; if (!v) return; const t = $('#tip'); t.textContent = v.name; t.hidden = false; const r = el.getBoundingClientRect(); t.style.left = Math.max(6, Math.min(innerWidth - t.offsetWidth - 6, r.left + r.width / 2 - t.offsetWidth / 2)) + 'px'; t.style.top = (r.top - t.offsetHeight - 6) + 'px'; }
function tipHide() { $('#tip').hidden = true; }

async function boot() {
  const [sj, ij, tj] = await Promise.all([fetch('data/story.json').then(r => r.text()), fetch('data/icons.json').then(r => r.json()), fetch('data/toc.json').then(r => r.json()).catch(() => [])]);
  story = new inkjs.Story(sj); icons = ij; TOC = tj;
  story.onError = (msg) => console.warn('ink:', msg);
  applyPrefs();
  const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
  if (saved && saved.v === 1) { try { story.state.LoadJson(saved.state); S = saved.S; ACT = (S.chapter && S.chapter.act) ?? 1; buildMatchers(); view = S.pages.length - 1; render(true); } catch (e) { restart(); } }
  else { buildMatchers(); restart(); }

  $('#btn-next').onclick = next; $('#btn-back').onclick = back;
  document.addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]')) return;
    if (e.key === 'ArrowRight' || (e.key === ' ' && !e.target.closest('button'))) { e.preventDefault(); if (!$('#btn-next').disabled) next(); }
    else if (e.key === 'ArrowLeft') back();
    else if (/^[1-9]$/.test(e.key)) { const b = document.querySelectorAll('.choice')[+e.key - 1]; b && b.click(); }
  });
  $('#btn-case').onclick = () => { renderCase(); $('#dlg-case').showModal(); };
  $('#btn-settings').onclick = () => $('#dlg-settings').showModal();
  $('#btn-toc').onclick = () => { $('#dlg-toc').showModal(); renderToc(); };
  document.querySelectorAll('[data-review]').forEach(b => b.onclick = () => { prefs.review = +b.dataset.review; applyPrefs(); });
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = () => b.closest('dialog').close());
  document.querySelectorAll('dialog').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));
  document.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { prefs.theme = b.dataset.theme; applyPrefs(); });
  document.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => { prefs.fs = Math.max(15, Math.min(24, prefs.fs + +b.dataset.fs)); applyPrefs(); });
  document.querySelectorAll('[data-canon]').forEach(b => b.onclick = () => { prefs.canon = +b.dataset.canon; applyPrefs(); render(false); });
  $('#btn-restart').onclick = () => { $('#dlg-settings').close(); restart(); };
  document.addEventListener('pointerover', e => { const el = e.target.closest('.ico'); if (el) tipShow(el); });
  document.addEventListener('pointerout', e => { if (e.target.closest('.ico')) tipHide(); });
  document.addEventListener('click', e => { const el = e.target.closest('.ico'); if (el && !el.closest('#dlg-card')) { tipHide(); showCard(el.dataset.id); } });
}
boot().catch(e => { $('#page').innerHTML = `<p>Не удалось загрузить книгу: ${esc(e.message)}</p>`; });
})();
