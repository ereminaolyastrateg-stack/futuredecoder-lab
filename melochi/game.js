const app = document.querySelector('#app');
const storageKey = 'future-decoder-small-choices-world';
const chapters = FD_EN ? ['Now','2036 · How it will be','2036 · How I want it','Looking back'] : ['Сейчас','2036 · Как будет','2036 · Как хочу','Взгляд назад'];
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
  if (FD_EN) return n === 1 ? 'opens tomorrow' : 'opens in ' + n + ' days';
  if (n === 1) return 'откроется завтра';
  const w = n%10===1&&n%100!==11 ? 'день' : (n%10>=2&&n%10<=4&&(n%100<10||n%100>=20)) ? 'дня' : 'дней';
  return 'откроется через ' + n + ' ' + w;
}
const isOpen = s => !waitDays(s.id);

function home() {
  active = null;
  const next = scenes.find(scene => isOpen(scene) && !game[scene.id]?.picks) ?? scenes.find(isOpen) ?? scenes[0];
  draw(`<section class="hero">
    <div class="hero-copy"><p class="caption">${t('Одна сценка · четыре хода','One scene · four moves')}</p>
    <h1>${t('Будущее в мелочах','Future in small things')}</h1>
    <p>${t('Вспомни свой последний выбор, загляни в 2036-й и угадай, что уже было раньше. Все варианты будущего — то, что ещё не норма, но уже появляется.','Remember your last choice, look into 2036 and guess what already existed before. Every version of the future is something that isn\'t the norm yet but is already appearing.')}</p>
    <button class="btn" type="button" data-scene="${next.id}">${Object.keys(game).length === 0 ? t('Начать: ','Start: ') + next.title : t('Следующая сценка','Next scene')}</button></div>
    <div class="hero-visual" aria-hidden="true">
      <div class="doodles"><span>🧾</span><span>🔧</span></div>
      <img src="../2036/hero.webp" alt="" width="960" height="540">
    </div></section>
    <h2 class="scene-list-title">${t('Выбери момент из жизни','Choose a moment from life')}</h2>
    ${plan ? '<p class="caption">'+t('Новая сценка приходит в бот раз в несколько дней.','A new scene arrives in the bot every few days.')+'</p>' : ''}
    <div class="scene-grid">${scenes.map(scene => { const w = waitDays(scene.id);
      return w ? `<div class="scene-card locked" style="--tone:#eee">
      <span class="big-icon" aria-hidden="true">${scene.icon}</span>
      <span><strong>${scene.title}</strong><small>${t('Скоро','Soon')} · ${daysWord(w)}</small></span></div>` :
      `<button class="scene-card" type="button" style="--tone:${scene.color}" data-scene="${scene.id}">
      <span class="big-icon" aria-hidden="true">${scene.icon}</span>
      <span><strong>${scene.title}</strong><small>${game[scene.id]?.picks ? t('Пройдено · результат','Done · result') : scene.place}</small></span></button>`}).join('')}</div>
    <p class="caption more">${t('Ещё одна игра лаборатории:','Another lab game:')} <a href="${withLang('../2036/')}">${t('Мой проект 2036 · путь назад','My project 2036 · the path back')}</a></p>`);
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
  const prompts = FD_EN ? ['How was it the last time something similar happened?', 'How do you think this will work in 2036?', 'And how would you like it to be in 2036?', active.past] : ['Как было в последний похожий раз?',
    'Как, по-твоему, это будет устроено в 2036 году?',
    'А как бы тебе хотелось в 2036 году?', active.past];
  let options;
  if (step === 3) options = [...active.guesses, t('Не знаю','I don\'t know')].map((text, i) => ['', text, i]);
  else if (step === 0) options = [...active.choices, ['✦', t('По-другому / не помню','Something else / don\'t remember')]].map(([e, t], i) => [e, t, i]);
  else options = [...futureOrder(active).map(k => [active.future[k][0], active.future[k][1], LOGIC_ORDER.indexOf(k)]), ['✦', t('Пока не знаю','Don\'t know yet'), DONT_KNOW]];
  draw(`<section class="narrow question">
    <button class="breadcrumb" type="button" data-action="home">${t('Все сценки','All scenes')}</button>
    <div class="step-banner" style="--tone:${active.color}"><span class="big-icon" aria-hidden="true">${active.icon}</span>
      <div><strong>${active.title}</strong>${step === 0 ? `<p>${active.story}</p>` : ''}</div></div>
    <div class="progress" aria-hidden="true">${chapters.slice(0, totalSteps()).map((_,i)=>`<span class="${i <= step ? 'active' : ''}"></span>`).join('')}</div>
    <p class="caption">${t('Ход','Move')} ${step+1} ${t('из','of')} ${totalSteps()} · ${chapters[step]}</p><h1>${prompts[step]}</h1>
    <div class="answer-list${step === 1 || step === 2 ? ' future' : ''}">${options.map(([emoji,text,v]) =>
      `<button class="answer" type="button" data-answer="${v}" aria-pressed="${picks[step] === v}">
      ${emoji ? `<span class="answer-icon" aria-hidden="true">${emoji}</span>` : ''}${text}</button>`).join('')}</div>
    ${step > 0 ? '<button class="btn secondary" type="button" data-action="back">'+t('Назад','Back')+'</button>' : ''}
    </section>`);
}

function connection(now, expected, wanted) {
  const E = LOGICS[logicOf(expected)], W = LOGICS[logicOf(wanted)];
  if (FD_EN) {
    if (!W && !E) return 'The future of this scene hasn\'t taken shape yet. Look at the four logics below: which one is closer to you?';
    if (!W) return `You expect the logic «${E.name}» to win here in 2036. What you want isn\'t clear yet: look at how the other three work.`;
    if (!E) return `You want the logic «${W.name}» to work here. ${W.rule}`;
    if (expected === wanted) return `You both expect and want the same thing: the logic «${W.name}». ${W.rule} So the world is moving where you need it, and you can start right now.`;
    return `You expect the logic «${E.name}», but you want «${W.name}». This gap is your small future project: the future won\'t arrive by itself the way you want it, you\'ll have to build it. ${W.rule}`;
  }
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
    if (!p.n) { box.innerHTML = '<p>'+t('Ответов пока нет. Твой — первый.','No answers yet. Yours is the first.')+'</p>'; return; }
    const rows = LOGIC_ORDER.map((k, i) => `<div class="poll-row"><span style="color:${LOGICS[k].color}">${LOGICS[k].name}</span><span>${t('ждут','expect')} ${pct(p.exp[i] || 0, p.n)}</span><span>${t('хотят','want')} ${pct(p.want[i] || 0, p.n)}</span></div>`).join('');
    box.innerHTML = rows + `<p class="caption">${t('Ответы игроков · всего','Players\' answers · total')} ${p.n}</p>`;
    // «Так видишь не только ты»: сколько ещё людей хотят того же будущего в этой сценке
    if (wanted != null && wanted < 4) fetch(API + '/same?g=melochi&k=' + active.id + '.' + wanted + '&u=' + encodeURIComponent(uid())).then(r => r.json()).then(j => {
      const n = j.n || 0; if (!n) return;
      const ppl = FD_EN ? n + (n === 1 ? ' person' : ' people') : n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'человек' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'человека' : 'человек');
      box.insertAdjacentHTML('afterbegin', `<p class="same">${t('Так видишь не только ты: ещё '+ppl+' хотят такого же будущего.','You\'re not the only one: '+ppl+' more want the same future.')}</p>`);
    }).catch(() => {});
  }).catch(() => { box.innerHTML = '<p>'+t('Не получилось загрузить ответы других. Попробуй позже.','Couldn\'t load other people\'s answers. Try again later.')+'</p>'; });
}

function signalCard(k, label) {
  const L = LOGICS[k], [title, text, url] = active.signals[k];
  return `<article class="panel signal-card" style="border-top:6px solid ${L.color}">
    <p class="place" style="color:${L.color}">${label} · ${L.name}</p>
    <h3>${title}</h3><p>${t('Уже есть в мире:','Already in the world:')} ${text}</p>${url ? link([t('Сигнал в саду Декодера','The signal in the Decoder garden'), url]) : ''}</article>`;
}

function result() {
  const [now, expected, wanted, past] = picks;
  const fresh = !game[active.id]?.picks || game[active.id].picks.join() !== picks.join();
  game[active.id] = {...game[active.id],picks:[...picks]};
  persist();
  if (fresh) { send('/vote', {s:active.id, p:picks}); ev('finish', active.id); }
  const kE = logicOf(expected), kW = logicOf(wanted);
  const title = kE && kW ? (kE === kW ? t('Твои ожидания и желания совпали','Your expectations and wishes match') : t('Твои ожидания и желания разошлись','Your expectations and wishes differ')) : t('Как выглядит твой 2036-й','What your 2036 looks like');
  const guess = active.guesses ? active.guesses[past] : null;
  const tip = !guess ? t('Разгадка','The answer') : past === active.correct ? t('В точку','Spot on') : t('Твоя догадка: ','Your guess: ') + `«${guess}»`;
  const history = active.history;
  const open = scenes.filter(isOpen);
  const next = open.find(scene => !game[scene.id]?.picks) ?? open[(open.indexOf(active)+1)%open.length];
  const cur = active.choices[now];
  const cell = (key, k, plain) => `<div><span>${key}</span><strong>${k ? `<em style="color:${LOGICS[k].color};font-style:normal">${LOGICS[k].name}</em><br>${active.future[k][0]} ${active.future[k][1]}` : plain}</strong></div>`;
  const cards = [];
  if (kW) cards.push(signalCard(kW, t('Чего хочешь ты','What you want')));
  if (kE && kE !== kW) cards.push(signalCard(kE, t('Чего ты ждёшь','What you expect')));
  draw(`<section class="narrow result">
    <button class="breadcrumb" type="button" data-action="home">${t('Все сценки','All scenes')}</button>
    <div class="result-hero" style="--tone:${active.color}"><p class="caption">${active.icon} ${active.title} · ${t('Твой результат','Your result')}</p>
      <h1>${title}</h1><p>${connection(now, expected, wanted)}</p></div>
    <div class="triplet">
      <div><span>${t('Сейчас','Now')}</span><strong>${cur ? cur.slice(0,2).join(' ') : t('По-другому','Something else')}</strong></div>
      ${cell(t('Жду в 2036','I expect in 2036'), kE, t('Пока не знаю','Don\'t know yet'))}
      ${cell(t('Хочу в 2036','I want in 2036'), kW, t('Пока не знаю','Don\'t know yet'))}
    </div>
    ${cards.length ? `<section class="signal-section"><h2>${t('Это уже есть в мире','This already exists in the world')}</h2><div class="signal-grid">${cards.join('')}</div></section>` : ''}
    <article class="panel logics-card"><h2>${t('Четыре логики в этой сценке','The four logics in this scene')}</h2>
      ${LOGIC_ORDER.map(k => `<div class="logic-row" style="border-left:5px solid ${LOGICS[k].color}"><strong style="color:${LOGICS[k].color}">${LOGICS[k].name}</strong><p>${active.future[k][1]}</p><p class="caption">${LOGICS[k].ask}</p></div>`).join('')}
      <p class="caption">${t('От тебя зависит, в каких пропорциях смешивать логики. Авторская методология «Декодер будущего» Ольги Ерёминой.','It\'s up to you in what proportions to mix the logics. An original methodology by Olga Eremina, Future Decoder.')}</p></article>
    <article class="panel"><h2>${t('Что выбирают другие','What others choose')}</h2><div id="poll"><p>${t('Загружаю ответы игроков…','Loading players\' answers…')}</p></div></article>
    ${history ? `<article class="panel history-card">
      <p class="caption">${tip}</p><h2>${history.headline}</h2><p>${history.body}</p>
      ${link(history.source)}${history.extra ? link(history.extra) : ''}
    </article>` : ''}
    <article class="panel"><h2>${t('Поймай сигнал','Catch a signal')}</h2><p>${active.hunt}</p>
      <details id="signal-details"><summary class="summary">${t('Мне тоже такое попадалось','I\'ve come across this too')}</summary>
        <form id="signal"><label class="signal-label" for="observation">${t('Что попалось на глаза и где?','What did you notice, and where?')}</label>
          <textarea id="observation" name="observation" maxlength="300" required></textarea>
          <button type="submit" class="btn secondary">${t('Отправить наблюдение','Send the observation')}</button>
          <p id="status" class="status" role="status"></p></form></details></article>
    <div class="actions">${next && next !== active ? `<button type="button" class="btn" data-scene="${next.id}">${t('Дальше','Next')} · ${next.title}</button>` : ''}
      <button type="button" class="btn secondary" data-action="replay">${t('Пройти заново','Play again')}</button>
      <a class="btn secondary" href="${withLang('../2036/')}">${t('Мой проект 2036','My project 2036')}</a></div>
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
    status.textContent = t('Напиши пару слов о том, что попалось на глаза.','Write a few words about what you noticed.');
    return;
  }
  game[active.id].note = note;
  persist();
  send('/note', {s:active.id, t:note.slice(0,300)});
  status.textContent = t('Спасибо! Наблюдение отправлено в лабораторию.','Thank you! The observation has been sent to the lab.');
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
