const app = document.querySelector('#app');
const storageKey = 'future-decoder-small-choices-world';
const chapters = ['Сейчас','2036 · Как будет','2036 · Как хочу','Взгляд назад'];
const API = 'https://futuredecoder-bot.futuredecoder.workers.dev';
const TG = window.Telegram && Telegram.WebApp && Telegram.WebApp.initData ? Telegram.WebApp : null;
const TGID = TG && TG.initDataUnsafe && TG.initDataUnsafe.user ? TG.initDataUnsafe.user.id : null;
// id для расписания: из Telegram, а если кнопка его не передала — из ссылки бота (?u=)
const LOCKID = TGID || (new URLSearchParams(location.search).get('u') || '').replace(/\D/g, '') || null;
let game = readProgress();
let active = null;
let step = 0;
let picks = [];
let plan = null, day = null;
const totalSteps = () => active && active.past ? 4 : 3; // расписание открытия сценок в Telegram

function uid() {
  if (TGID) return 'tg' + TGID;
  try {
    let u = localStorage.getItem('fd-uid');
    if (!u) { u = Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem('fd-uid', u); }
    return u;
  } catch { return 'anon'; }
}
function send(path, data) {
  try { fetch(API + path, {method:'POST', mode:'no-cors', headers:{'content-type':'text/plain'}, body:JSON.stringify({...data, u:uid(), tg:TGID||undefined})}); } catch {}
}
const ev = (e, s) => send('/ev', {g:'melochi', e, s});

function readProgress() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) || {};
  } catch {
    return {};
  }
}

function persist() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(game));
    return true;
  } catch {
    return false;
  }
}

function draw(html) {
  app.innerHTML = html;
  const heading = app.querySelector('h1');
  heading.tabIndex = -1;
  heading.focus({preventScroll:true});
  window.scrollTo(0,0);
}

function waitDays(id) {
  if (!plan || day == null || id === scenes[0].id) return 0; // первая сценка открыта сразу
  const p = plan.find(x => x.id === id);
  return p ? Math.max(0, p.day - day) : 0;
}
function daysWord(n) {
  if (n === 1) return 'откроется завтра';
  const w = n%10===1&&n%100!==11 ? 'день' : (n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)) ? 'дня' : 'дней';
  return 'откроется через ' + n + ' ' + w;
}
const isOpen = s => !waitDays(s.id);

function home() {
  active = null;
  const next = scenes.find(scene => isOpen(scene) && !game[scene.id]?.picks) ?? scenes.find(isOpen) ?? scenes[0];
  draw(`<section class="hero">
    <div class="hero-copy"><p class="caption">Одна сценка · четыре хода</p>
    <h1>Будущее в мелочах</h1>
    <p>Вспомни свой последний выбор, загляни в 2036-й и угадай, что уже было раньше. Все варианты будущего — то, что ещё не норма, но уже появляется.</p>
    <button class="btn" type="button" data-scene="${next.id}">${Object.keys(game).length === 0 ? 'Начать: ' + next.title : 'Следующая сценка'}</button></div>
    <div class="hero-visual" aria-hidden="true">
      <div class="doodles"><span>🧾</span><span>🔧</span></div>
      <img src="../2036/hero.webp" alt="" width="960" height="540">
    </div></section>
    <h2 class="scene-list-title">Выбери момент из жизни</h2>
    ${plan ? '<p class="caption">Новая сценка приходит в бот раз в несколько дней.</p>' : ''}
    <div class="scene-grid">${scenes.map(scene => { const w = waitDays(scene.id);
      return w ? `<div class="scene-card locked" style="--tone:#eee">
      <span class="big-icon" aria-hidden="true">${scene.icon}</span>
      <span><strong>${scene.title}</strong><small>Скоро · ${daysWord(w)}</small></span></div>` :
      `<button class="scene-card" type="button" style="--tone:${scene.color}" data-scene="${scene.id}">
      <span class="big-icon" aria-hidden="true">${scene.icon}</span>
      <span><strong>${scene.title}</strong><small>${game[scene.id]?.picks ? 'Пройдено · результат' : scene.place}</small></span></button>`}).join('')}</div>
    <p class="caption more">Ещё одна игра лаборатории: <a href="../2036/">Мой проект 2036 · путь назад</a></p>`);
}

function start(id, replay = false) {
  active = scenes.find(scene => scene.id === id);
  if (!active || !isOpen(active)) return home();
  step = 0;
  picks = !replay && game[id]?.picks ? [...game[id].picks] : [];
  if (picks.length >= totalSteps()) result();
  else { ev('start', id); question(); }
}

function futureOrder(scene) {
  // свой порядок вариантов в каждой сценке, чтобы логика не угадывалась по месту
  const seed = scene.id.split('').reduce((x, c) => x + c.charCodeAt(0), 0);
  return LOGIC_ORDER.map((k, i) => [k, (i * 7 + seed) % 11]).sort((p, q) => p[1] - q[1]).map(p => p[0]);
}
const DONT_KNOW = 4;
const logicOf = i => LOGIC_ORDER[i];

function question() {
  const prompts = ['Как было в последний похожий раз?',
    'Как, по-твоему, это будет устроено в 2036 году?',
    'А как бы тебе хотелось в 2036 году?', active.past];
  let options;
  if (step === 3) options = [...active.guesses, 'Не знаю'].map((text, i) => ['', text, i]);
  else if (step === 0) options = [...active.choices, ['✦', 'По-другому / не помню']].map(([e, t], i) => [e, t, i]);
  else options = [...futureOrder(active).map(k => [active.future[k][0], active.future[k][1], LOGIC_ORDER.indexOf(k)]), ['✦', 'Пока не знаю', DONT_KNOW]];
  draw(`<section class="narrow question">
    <button class="breadcrumb" type="button" data-action="home">Все сценки</button>
    <div class="step-banner" style="--tone:${active.color}"><span class="big-icon" aria-hidden="true">${active.icon}</span>
      <div><strong>${active.title}</strong>${step === 0 ? `<p>${active.story}</p>` : ''}</div></div>
    <div class="progress" aria-hidden="true">${chapters.slice(0, totalSteps()).map((_,i)=>`<span class="${i <= step ? 'active' : ''}"></span>`).join('')}</div>
    <p class="caption">Ход ${step+1} из ${totalSteps()} · ${chapters[step]}</p><h1>${prompts[step]}</h1>
    <div class="answer-list${step === 1 || step === 2 ? ' future' : ''}">${options.map(([emoji,text,v]) =>
      `<button class="answer" type="button" data-answer="${v}" aria-pressed="${picks[step] === v}">
      ${emoji ? `<span class="answer-icon" aria-hidden="true">${emoji}</span>` : ''}${text}</button>`).join('')}</div>
    ${step > 0 ? '<button class="btn secondary" type="button" data-action="back">Назад</button>' : ''}
    </section>`);
}

function connection(now, expected, wanted) {
  const E = LOGICS[logicOf(expected)], W = LOGICS[logicOf(wanted)];
  if (!W && !E) return 'Будущее этой сценки пока не сложилось. Посмотри на четыре логики ниже: какая из них тебе ближе?';
  if (!W) return `Ты ждёшь, что в 2036-м здесь победит логика «${E.name}». А чего хочется тебе, пока не ясно — посмотри, как устроены остальные три.`;
  if (!E) return `Тебе хочется, чтобы здесь работала логика «${W.name}». ${W.rule}`;
  if (expected === wanted) return `Ты и ждёшь, и хочешь одного — логики «${W.name}». ${W.rule} Значит, мир движется туда, куда тебе нужно, и можно начинать уже сейчас.`;
  return `Ты ждёшь логику «${E.name}», а хочешь — «${W.name}». Этот разрыв и есть твой маленький проект будущего: будущее не наступит само так, как хочется тебе, его придётся собирать. ${W.rule}`;
}

function link([label,url]) {
  return `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
}

function pct(a, n) { return n ? Math.round(a / n * 100) + '%' : '—'; }
function loadPoll(expected, wanted) {
  const box = document.querySelector('#poll');
  if (!box) return;
  fetch(API + '/poll?s=' + active.id).then(r => r.json()).then(p => {
    if (!p.n) { box.innerHTML = '<p>Ответов пока нет. Твой — первый.</p>'; return; }
    const rows = LOGIC_ORDER.map((k, i) => `<div class="poll-row"><span style="color:${LOGICS[k].color}">${LOGICS[k].name}</span><span>ждут ${pct(p.exp[i] || 0, p.n)}</span><span>хотят ${pct(p.want[i] || 0, p.n)}</span></div>`).join('');
    box.innerHTML = rows + `<p class="caption">Ответы игроков · всего ${p.n}</p>`;
    // «Так видишь не только ты»: сколько ещё людей хотят того же будущего в этой сценке
    if (wanted != null && wanted < 4) fetch(API + '/same?g=melochi&k=' + active.id + '.' + wanted + '&u=' + encodeURIComponent(uid())).then(r => r.json()).then(j => {
      const n = j.n || 0; if (!n) return;
      const ppl = n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'человек' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'человека' : 'человек');
      box.insertAdjacentHTML('afterbegin', `<p class="same">Так видишь не только ты: ещё ${ppl} хотят такого же будущего.</p>`);
    }).catch(() => {});
  }).catch(() => { box.innerHTML = '<p>Не получилось загрузить ответы других. Попробуй позже.</p>'; });
}

function signalCard(k, label) {
  const L = LOGICS[k], [title, text, url] = active.signals[k];
  return `<article class="panel signal-card" style="border-top:6px solid ${L.color}">
    <p class="place" style="color:${L.color}">${label} · ${L.name}</p>
    <h3>${title}</h3><p>Уже есть в мире: ${text}</p>${link(['Сигнал в саду Декодера', url])}</article>`;
}

function result() {
  const [now, expected, wanted, past] = picks;
  const fresh = !game[active.id]?.picks || game[active.id].picks.join() !== picks.join();
  game[active.id] = {...game[active.id],picks:[...picks]};
  persist();
  if (fresh) { send('/vote', {s:active.id, p:picks}); ev('finish', active.id); }
  const kE = logicOf(expected), kW = logicOf(wanted);
  const title = kE && kW ? (kE === kW ? 'Твои ожидания и желания совпали' : 'Твои ожидания и желания разошлись') : 'Как выглядит твой 2036-й';
  const guess = active.guesses ? active.guesses[past] : null;
  const tip = !guess ? 'Разгадка' : past === active.correct ? 'В точку' : `Твоя догадка: «${guess}»`;
  const history = active.history;
  const open = scenes.filter(isOpen);
  const next = open.find(scene => !game[scene.id]?.picks) ?? open[(open.indexOf(active)+1)%open.length];
  const cur = active.choices[now];
  const cell = (key, k, plain) => `<div><span>${key}</span><strong>${k ? `<em style="color:${LOGICS[k].color};font-style:normal">${LOGICS[k].name}</em><br>${active.future[k][0]} ${active.future[k][1]}` : plain}</strong></div>`;
  const cards = [];
  if (kW) cards.push(signalCard(kW, 'Чего хочешь ты'));
  if (kE && kE !== kW) cards.push(signalCard(kE, 'Чего ты ждёшь'));
  draw(`<section class="narrow result">
    <button class="breadcrumb" type="button" data-action="home">Все сценки</button>
    <div class="result-hero" style="--tone:${active.color}"><p class="caption">${active.icon} ${active.title} · Твой результат</p>
      <h1>${title}</h1><p>${connection(now, expected, wanted)}</p></div>
    <div class="triplet">
      <div><span>Сейчас</span><strong>${cur ? cur.slice(0,2).join(' ') : 'По-другому'}</strong></div>
      ${cell('Жду в 2036', kE, 'Пока не знаю')}
      ${cell('Хочу в 2036', kW, 'Пока не знаю')}
    </div>
    ${cards.length ? `<section class="signal-section"><h2>Это уже есть в мире</h2><div class="signal-grid">${cards.join('')}</div></section>` : ''}
    <article class="panel logics-card"><h2>Четыре логики в этой сценке</h2>
      ${LOGIC_ORDER.map(k => `<div class="logic-row" style="border-left:5px solid ${LOGICS[k].color}"><strong style="color:${LOGICS[k].color}">${LOGICS[k].name}</strong><p>${active.future[k][1]}</p><p class="caption">${LOGICS[k].ask}</p></div>`).join('')}
      <p class="caption">От тебя зависит, в каких пропорциях смешивать логики. Авторская методология «Декодер будущего» Ольги Ерёминой.</p></article>
    <article class="panel"><h2>Что выбирают другие</h2><div id="poll"><p>Загружаю ответы игроков…</p></div></article>
    ${history ? `<article class="panel history-card">
      <p class="caption">${tip}</p><h2>${history.headline}</h2><p>${history.body}</p>
      ${link(history.source)}${history.extra ? link(history.extra) : ''}
    </article>` : ''}
    <article class="panel"><h2>Поймай сигнал</h2><p>${active.hunt}</p>
      <details id="signal-details"><summary class="summary">Мне тоже такое попадалось</summary>
        <form id="signal"><label class="signal-label" for="observation">Что попалось на глаза и где?</label>
          <textarea id="observation" name="observation" maxlength="300" required></textarea>
          <button type="submit" class="btn secondary">Отправить наблюдение</button>
          <p id="status" class="status" role="status"></p></form></details></article>
    <div class="actions">${next && next !== active ? `<button type="button" class="btn" data-scene="${next.id}">Дальше · ${next.title}</button>` : ''}
      <button type="button" class="btn secondary" data-action="replay">Пройти заново</button>
      <a class="btn secondary" href="../2036/">Мой проект 2036</a></div>
    </section>`);
  loadPoll(expected, wanted);
  if (game[active.id].note) {
    document.querySelector('#signal-details').open = true;
    document.querySelector('#observation').value = game[active.id].note;
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.scene) start(button.dataset.scene);
  if (button.dataset.action === 'home') home();
  if (button.dataset.action === 'replay') start(active.id,true);
  if (button.dataset.action === 'back') {
    step--;
    question();
  }
  if (button.dataset.answer !== undefined) {
    picks[step] = Number(button.dataset.answer);
    step++;
    if (step >= totalSteps()) result();
    else question();
  }
});

app.addEventListener('submit', event => {
  if (event.target.id !== 'signal') return;
  event.preventDefault();
  const note = new FormData(event.target).get('observation').trim();
  const status = document.querySelector('#status');
  if (!note) {
    status.textContent = 'Напиши пару слов о том, что попалось на глаза.';
    return;
  }
  game[active.id].note = note;
  persist();
  send('/note', {s:active.id, t:note.slice(0,300)});
  status.textContent = 'Спасибо! Наблюдение отправлено в лабораторию.';
});

(function boot() {
  if (TG) { try { TG.ready(); TG.expand(); } catch {} }
  const q = new URLSearchParams(location.search).get('s') || (TG && TG.initDataUnsafe && (TG.initDataUnsafe.start_param||'').replace(/^m_/,''));
  ev('open');
  const go = () => { if (q && scenes.some(s => s.id === q)) start(q); else home(); };
  if (LOCKID) {
    fetch(API + '/open?id=' + LOCKID).then(r => r.json()).then(j => { day = j.d; plan = (j.plan||[]).filter(p => p.t === 'm'); }).catch(() => {}).finally(go);
  } else go();
})();
