const app = document.querySelector('#app');
const storageKey = 'future-decoder-small-choices-world';
const chapters = ['Сейчас','2036 · Как будет','2036 · Как хочу','Взгляд в 2016-й'];
const API = 'https://futuredecoder-bot.futuredecoder.workers.dev';
const TG = window.Telegram && Telegram.WebApp && Telegram.WebApp.initData ? Telegram.WebApp : null;
const TGID = TG && TG.initDataUnsafe && TG.initDataUnsafe.user ? TG.initDataUnsafe.user.id : null;
let game = readProgress();
let active = null;
let step = 0;
let picks = [];
let plan = null, day = null; // расписание открытия сценок в Telegram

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
    <p>Вспомни свой последний выбор, загляни в 2036-й и угадай, что уже было десять лет назад.</p>
    <button class="btn" type="button" data-scene="${next.id}">${Object.keys(game).length === 0 ? 'Начать: ' + next.title : 'Следующая сценка'}</button></div>
    <div class="hero-visual" aria-hidden="true">
      <div class="doodles"><span>☕</span><span>🥐</span></div>
      <img src="hero.webp" alt="" width="900" height="600">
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
  if (picks.length === chapters.length) result();
  else { ev('start', id); question(); }
}

function question() {
  const prompts = ['Как было в последний похожий раз?',
    'Как, по-твоему, люди обычно будут решать это в 2036 году?',
    'А как бы тебе хотелось решать это в 2036 году?', active.past];
  const options = step === 3 ? [...active.guesses, 'Не знаю'].map(text => ['',text]) :
    [...active.choices,['✦',step === 0 ? 'По-другому / не помню' : 'Другой вариант / пока не знаю']];
  draw(`<section class="narrow question">
    <button class="breadcrumb" type="button" data-action="home">Все сценки</button>
    <div class="step-banner" style="--tone:${active.color}"><span class="big-icon" aria-hidden="true">${active.icon}</span>
      <div><strong>${active.title}</strong>${step === 0 ? `<p>${active.story}</p>` : ''}</div></div>
    <div class="progress" aria-hidden="true">${chapters.map((_,i)=>`<span class="${i <= step ? 'active' : ''}"></span>`).join('')}</div>
    <p class="caption">Ход ${step+1} из 4 · ${chapters[step]}</p><h1>${prompts[step]}</h1>
    <div class="answer-list">${options.map(([emoji,text],i) =>
      `<button class="answer" type="button" data-answer="${i}" aria-pressed="${picks[step] === i}">
      ${emoji ? `<span class="answer-icon" aria-hidden="true">${emoji}</span>` : ''}${text}</button>`).join('')}</div>
    ${step > 0 ? '<button class="btn secondary" type="button" data-action="back">Назад</button>' : ''}
    </section>`);
}

function connection(now, expected, wanted) {
  const current = active.choices[now];
  const desire = active.choices[wanted];
  if (!current) return 'Твой последний случай не попал в готовые варианты. В сигналах ниже может встретиться что-то ближе к твоему опыту.';
  if (desire && now === wanted) return 'Твой последний поступок совпал с тем, чего хочется на 2036 год. Опыт такого выбора у тебя уже есть.';
  if (desire && now === expected) return 'В последний раз всё было так, как, по-твоему, люди будут действовать в 2036-м. А для себя на будущее отмечен другой вариант. Если в следующий раз он будет доступен, можно дать ему шанс.';
  if (desire) return 'В последний раз был один вариант, а для себя в 2036-м отмечен другой. В следующий раз можно посмотреть, реально ли попробовать желаемый вариант уже сейчас.';
  return 'Твой последний выбор уже показывает один из способов, которым можно пользоваться сегодня.';
}

function link([label,url]) {
  return `<a href="${url}" target="_blank" rel="noopener">${label}</a>`;
}

function pct(a, n) { return n ? Math.round(a / n * 100) + '%' : '—'; }
function loadPoll(expected, wanted) {
  const box = document.querySelector('#poll');
  if (!box) return;
  fetch(API + '/poll?s=' + active.id).then(r => r.json()).then(p => {
    const lines = [];
    if (!p.n) { box.innerHTML = '<p>Ответов пока нет. Твой — первый.</p>'; return; }
    const e = active.choices[expected], w = active.choices[wanted];
    if (e) lines.push(`<p><strong>${pct(p.exp[expected]||0, p.n)}</strong> ответивших тоже ждут в 2036-м: «${e[1]}».</p>`);
    if (w) lines.push(`<p><strong>${pct(p.want[wanted]||0, p.n)}</strong> сами хотели бы: «${w[1]}».</p>`);
    lines.push(`<p class="caption">Ответы игроков · всего ${p.n}</p>`);
    box.innerHTML = lines.join('');
  }).catch(() => { box.innerHTML = '<p>Не получилось загрузить ответы других. Попробуй позже.</p>'; });
}

function result() {
  const [now, expected, wanted, past] = picks;
  const fresh = !game[active.id]?.picks || game[active.id].picks.join() !== picks.join();
  game[active.id] = {...game[active.id],picks:[...picks]};
  persist();
  if (fresh) { send('/vote', {s:active.id, p:picks}); ev('finish', active.id); }
  const hasExpected = Boolean(active.choices[expected]);
  const hasWanted = Boolean(active.choices[wanted]);
  const title = expected === wanted && hasWanted ? 'Твои ожидания и желания совпали' :
    hasExpected && hasWanted ? 'Твои ожидания и желания разошлись' : 'Как выглядит твой 2036-й';
  const guess = active.guesses[past];
  const tip = !guess ? 'Разгадка' :
    past === active.correct ? 'В точку' : `Твоя догадка: «${guess}»`;
  const history = active.history;
  const open = scenes.filter(isOpen);
  const next = open.find(scene => !game[scene.id]?.picks) ??
    open[(open.indexOf(active)+1)%open.length];
  const options = ['Я делаю','Я жду','Я хочу'].map((key,i) => {
    const value = active.choices[picks[i]];
    return `<div><span>${key}</span><strong>${value ? value.slice(0,2).join(' ') : 'Другой вариант / не знаю'}</strong></div>`;
  }).join('');
  draw(`<section class="narrow result">
    <button class="breadcrumb" type="button" data-action="home">Все сценки</button>
    <div class="result-hero" style="--tone:${active.color}"><p class="caption">${active.icon} ${active.title} · Твой результат</p>
      <h1>${title}</h1><p>${connection(now,expected,wanted)}</p></div>
    <div class="triplet">${options}</div>
    <article class="panel history-card">
      <p class="caption">${tip}</p><h2>${history.headline}</h2><p>${history.body}</p>
      ${link(history.source)}${history.extra ? link(history.extra) : ''}
    </article>
    <section class="signal-section">
      <h2>Как ещё уже можно</h2>
      <div class="signal-grid">${active.signals.map(([icon,title,region,text,url])=>
        `<article class="panel signal-card"><div class="signal-top">
          <span class="big-icon" aria-hidden="true">${icon}</span><p class="place">${region}</p></div>
          <h3>${title}</h3><p>${text}</p>${link(['Источник',url])}</article>`).join('')}</div>
    </section>
    <article class="panel"><h2>Что выбирают другие</h2><div id="poll"><p>Загружаю ответы игроков…</p></div></article>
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
    if (step === chapters.length) result();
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
  if (TGID) {
    fetch(API + '/open?id=' + TGID).then(r => r.json()).then(j => { day = j.d; plan = (j.plan||[]).filter(p => p.t === 'm'); }).catch(() => {}).finally(go);
  } else go();
})();
