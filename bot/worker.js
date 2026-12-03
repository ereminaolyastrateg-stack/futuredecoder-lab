// Telegram-бот лаборатории «Архитектура человека» — @futuredecoderlab_bot
// Cloudflare Worker. Нужны: KV-привязка BOT, база D1 с привязкой DB, секреты BOT_TOKEN и WEBHOOK_SECRET, переменная ADMIN_ID.
// Кроны: "*/5 * * * *" (разносит очередь рассылок) и "0 8 * * *" (каждый день: сферы и сигнал недели по понедельникам).

const GAME = 'https://lab.futuredecoder.org/2036/';
const LAB = 'https://lab.futuredecoder.org/';
const SIGNALS = 'https://lab.futuredecoder.org/2036/signals.json';
const MELOCHI = 'https://lab.futuredecoder.org/melochi/';
const VOPROS = 'https://lab.futuredecoder.org/vopros/';
const PISMO = 'https://lab.futuredecoder.org/pismo/';
const VQ = [['learn', 'Чему и как я буду учиться, чтобы не отстать?'], ['kids', 'Как будет учиться мой ребёнок?'], ['work', 'Что будет с моей работой, когда ИИ заберёт часть задач?'], ['ai', 'Как я буду жить рядом с ИИ?'], ['trust', 'Кому я буду доверять, когда всё может сделать ИИ?'], ['value', 'Что будет по-настоящему ценным, когда всё можно сгенерировать?']];
const EVERY_DAYS = 3;     // что-то новое раз в 3 дня: сферы игры 2036 и сценки «Будущего в мелочах» по очереди
const PER_RUN = 40;       // сколько сообщений за один запуск (лимит бесплатного Cloudflare — 50 запросов)

// Порядок сфер. Первая приходит сразу после /start, дальше по одной раз в EVERY_DAYS дней.
const SPHERES = [
  ['eda', 'Еда и быт', 'Ужин в 2036 году. Кто его вырастил, кто приготовил и как поделили?\n\nОткрываем первую сферу — «Еда и быт». Выбери мечту в одной из четырёх логик и пройди к ней назад, год за годом, до шага, который можно сделать уже сейчас.'],
  ['dom', 'Дом и место жизни', 'Где ты просыпаешься в 2036 году? В городе, в горах, у моря или в старой усадьбе, которую собрали заново?\n\nОткрылась сфера «Дом и место жизни».'],
  ['rab', 'Работа', 'Чем ты занимаешься днём в 2036 году и с кем? Сколько часов, кто решает, что делать, и кому принадлежит результат?\n\nОткрылась сфера «Работа».'],
  ['fin', 'Деньги', 'Откуда деньги в 2036 году и на что опора? И сколько на самом деле достаточно, чтобы никто не жадничал и никто не ехал на халяву?\n\nОткрылась сфера «Деньги».'],
  ['obr', 'Учёба и развитие', 'Чему и как ты учишься в 2036 году? Кто учит, кто платит и что остаётся от старой школы?\n\nОткрылась сфера «Учёба и развитие».'],
  ['zdr', 'Здоровье', 'Кто и как бережёт твоё здоровье в 2036 году: алгоритм, врач, сообщество или ты сам по себе?\n\nОткрылась сфера «Здоровье».'],
  ['sem', 'Семья и близкие', 'Как устроена жизнь с близкими в 2036 году?\n\nОткрылась сфера «Семья и близкие». Здесь особенно интересно позвать кого-то из них пройти тот же проект — и посмотреть, где ваши картинки совпадают.'],
  ['sml', 'Смысл и вклад', 'Ради чего ты всё это делаешь?\n\nОткрылась последняя сфера — «Смысл и вклад».'],
];
// Сценки «Будущего в мелочах»
const SCENES = [
  ['dela', 'Кто разберёт вечерние дела?', 'Новая игра лаборатории — «Будущее в мелочах». Короткие сценки из обычной жизни, а варианты будущего — то, что ещё не норма, но уже появляется.\n\nПервая сценка: вечер, счета, покупки и домашка ребёнка. Кто всё это разберёт в 2036-м?'],
  ['zadachi', 'Откуда у тебя задачи?', 'Понедельник, 9:00. Откуда у тебя сегодня задачи — и откуда они будут браться в 2036-м?\n\nСценка «Откуда у тебя задачи?».'],
  ['stena', 'Что повесить на стену?', 'Над диваном пустая стена. Что на ней появится в 2036-м и кто это выберет?\n\nСценка «Что повесить на стену?».'],
  ['uchus', 'Как научиться чинить?', 'Сломалась кофемашина. Как в 2036-м люди будут учиться чинить вещи?\n\nСценка «Как научиться чинить?».'],
  ['detsad', 'Чем занят ребёнок днём?', 'Утро буднего дня, ребёнок уходит учиться. Чем будет занят его день в 2036-м?\n\nСценка «Чем занят ребёнок днём?».'],
  ['kino', 'Что посмотреть вечером?', 'Пятница, 21:00. Что ты будешь смотреть в 2036-м — и кто это снимет?\n\nСценка «Что посмотреть вечером?».'],
  ['feik', 'Это правда твой знакомый?', 'Пришло видео: знакомый просит срочно перевести денег. Голос похож, лицо похоже. Как в 2036-м понять, что это он?\n\nСценка «Это правда твой знакомый?».'],
  ['prof', 'Куда идти учиться?', 'Подросток заканчивает школу и не понимает, кем быть. Как он будет выбирать в 2036-м?\n\nСценка «Куда идти учиться?».'],
  ['prognoz', 'Как понять, что будет дальше?', 'Новостей столько, что непонятно, куда всё идёт. Как в 2036-м люди будут понимать, к чему готовиться?\n\nСценка «Как понять, что будет дальше?».'],
  ['datacentr', 'Рядом строят дата-центр', 'За домом огородили пустырь: будут строить огромный дата-центр. Кто и как это решит?\n\nСценка «Рядом строят дата-центр».'],
  ['domashka', 'Домашка с ИИ', 'Ребёнок делает домашку, а ИИ может решить её за минуту. Как это будет устроено в 2036-м?\n\nСценка «Домашка с ИИ».'],
  ['umeyu', 'Как показать, что умеешь?', 'Зовут на собеседование. Диплом старый, а умеешь ты гораздо больше. Как это будут показывать в 2036-м?\n\nСценка «Как показать, что умеешь?».'],
  ['pravila', 'Как договориться с соседями?', 'В доме спорят, что делать с пустующим подвалом. Как соседи будут договариваться в 2036-м?\n\nСценка «Как договориться с соседями?».'],
  ['offline', 'Неделя без интернета', 'Связь пропала на неделю: мессенджеры, карты, сервисы. Как справиться?\n\nСценка «Неделя без интернета» — последняя из «Будущего в мелочах».'],
];

// Расписание: раз в EVERY_DAYS дней что-то одно. Сначала сферы и сценки по очереди, потом оставшиеся сферы.
const PLAN = (() => {
  const p = [], sp = SPHERES.map((x, i) => ({ t: 's', i, id: x[0] })), sc = SCENES.map((x, i) => ({ t: 'm', i, id: x[0] }));
  while (sp.length || sc.length) { if (sp.length) p.push(sp.shift()); if (sc.length) p.push(sc.shift()); }
  p.forEach((x, k) => x.day = k * EVERY_DAYS);
  p.push({ t: 'f', id: 'jok', day: p.length * EVERY_DAYS });
  return p;
})();

const FINAL = 'Все восемь сфер открыты. Можно возвращаться в любую и собирать другие пути.\n\nЕсли хочется проверить проект на прочность, есть трудные сценарии: война рядом, обвал денег, ИИ забрал профессию, болезнь.\n\nА собрать свой проект будущего целиком, со своими сигналами и людьми, можно в лаборатории «Архитектура человека».';

const WELCOME = 'Привет! Это бот лаборатории «Архитектура человека». Здесь можно поиграть в будущее, поделиться своим образом будущего с близкими и узнать про лабораторию.\n\n' +
  '<b>Игры</b>\n' +
  '• <b>Мой проект 2036</b> — выбери мечту и пройди к ней назад, год за годом, до шага, который можно сделать уже сейчас.\n' +
  '• <b>Будущее в мелочах</b> — короткие сценки из обычной жизни: кофе, ужин, лампочка. Как это может быть устроено в 2036-м.\n' +
  '• <b>Вопрос другу</b> — один вопрос о жизни через десять лет и четыре ответа, которые уже появляются в мире. Выбери свой и спроси близкого.\n' +
  '• <b>Письмо себе из 2036</b> — шаблон с примерами. Бот пришлёт письмо тебе через полгода.\n\n' +
  '<b>Поделиться с близкими</b>\n' +
  'Позови близкого пройти тот же путь в 2036 или ответить на твой вопрос из будущего — и сравните ваши картинки будущего.\n\n' +
  '<b>Что будет приходить</b>\n' +
  '• раз в три дня — новая сфера жизни или сценка\n' +
  '• по понедельникам — сигнал недели: это уже есть в мире\n' +
  '• по четвергам — вопрос из будущего, чтобы спросить друга\n' +
  '• иногда — анонсы игр Декодера и лаборатории\n\n' +
  '<b>Лаборатория «Архитектура человека»</b>\n' +
  'Пять онлайн-встреч, старт 10 января. Даты, форматы и запись — кнопка «Лаборатория».\n\n' +
  'Все кнопки — внизу, под полем ввода.';

const KEYBOARD = { keyboard: [
  [{ text: 'Мой проект 2036', web_app: { url: GAME } }, { text: 'Будущее в мелочах', web_app: { url: MELOCHI } }],
  [{ text: 'Вопрос другу', web_app: { url: VOPROS } }, { text: 'Письмо себе', web_app: { url: PISMO } }],
  [{ text: 'Лаборатория' }, { text: 'Что здесь есть' }],
], resize_keyboard: true, is_persistent: true };

const HELP = WELCOME + '\n\nКоманды: /play, /melochi, /vopros, /pismo, /signal, /lab, /stop.';

const LAB_TEXT = '<b>Лаборатория «Архитектура человека»</b>\n\n' +
  'Смотрим на свою жизнь как на систему из восьми сфер, находим рычаги — решения, которые двигают сразу несколько сфер, — и проверяем первый шаг в жизни. Это не коучинг и не марафон: сначала смотрим, как по-разному мир уже даёт важное для тебя, потом выбираешь своё.\n\n' +
  '<b>Когда</b>\nПять онлайн-встреч по 2 часа, воскресенья в 10:00: 10, 17, 24, 31 января и 14 февраля 2027. Между встречами — задания, онлайн-лаборатория и общий чат. В потоке 10 мест.\n\n' +
  '<b>Форматы</b>\n• Базовый — 35 000 ₽ до 15 декабря, потом 45 000 ₽\n• Профи — 55 000 ₽ до 15 декабря, потом 65 000 ₽: плюс личный разбор с Олей по каждому заданию\n\n' +
  'Сейчас оплата не нужна: оставь заявку, и место будет за тобой.\n\nАвторская методология «Декодер будущего» Ольги Ерёминой.';

// ---------- Telegram ----------
async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json();
}
const gameBtn = (text, sp) => ({ text, web_app: { url: GAME + (sp ? '?sp=' + sp : '') } });
const kb = rows => ({ inline_keyboard: rows });
const isAdmin = (env, id) => String(env.ADMIN_ID || '').split(',').map(s => s.trim()).includes(String(id));

// ---------- пользователи ----------
// Ключ u:<chat_id>, в metadata: t — день старта (мс), off — отписан.
async function getUser(env, id) {
  const r = await env.BOT.getWithMetadata('u:' + id);
  return r.value ? r.metadata : null;
}
const putUser = (env, id, meta, extra) => env.BOT.put('u:' + id, JSON.stringify(extra || {}), { metadata: meta });

function dayIndex(t, now) {
  const d = x => Math.floor(x / 86400000);
  return d(now) - d(t);
}

function sphereMsg(n) {
  const [id, name, text] = SPHERES[n];
  return { text, reply_markup: kb([[gameBtn('Открыть: ' + name, id)]]) };
}
function sceneMsg(n) {
  const [id, name, text] = SCENES[n];
  return { text, reply_markup: kb([[{ text: 'Сыграть: ' + name, web_app: { url: MELOCHI + '?s=' + id } }]]) };
}
function planMsg(p) {
  if (p.t === 's') return sphereMsg(p.i);
  if (p.t === 'm') return sceneMsg(p.i);
  return { text: FINAL, reply_markup: kb([[gameBtn('Трудные сценарии', 'jok')], [{ text: 'Лаборатория', url: LAB }]]) };
}

async function getSignals() {
  const r = await fetch(SIGNALS, { cf: { cacheTtl: 3600 } });
  return r.ok ? r.json() : [];
}
// Сигнал как упражнение спекулятивного дизайна: факт → «прошло десять лет, это норма» → человек придумывает артефакт из будущего
const PROMPTS = [
  'Придумай заголовок новости 2036 года — в мире, где это стало обычным делом.',
  'Что лежит у тебя в кармане или на кухне в 2036-м, если это стало нормой? Опиши вещь в паре слов.',
  'Какое объявление висит на двери твоего подъезда в 2036-м? Напиши его.',
  'Какая новая профессия выросла из этого к 2036 году? Назови её и чем она занята.',
  'Что ребёнок в 2036-м скажет про это бабушке? Одна фраза.',
  'Какое правило или закон появилось из-за этого к 2036 году? Сформулируй.',
  'За что ты платишь в 2036-м, если это стало нормой? Напиши строчку из чека.',
];
const pickPrompt = k => PROMPTS[Math.abs(k) % PROMPTS.length];
function signalMsg(s, title, prompt) {
  const text = `<b>${title}</b>\n\n<b>${esc(s.n)}</b>\nУже есть в мире: ${esc(s.p)}\n\n<b>Теперь представь:</b> прошло десять лет, и это стало нормой.\n${prompt}\n\n<i>Просто напиши ответ сюда, в паре слов. А я покажу, что придумали другие.</i>`;
  const rows = [[{ text: 'Хочу такое будущее', callback_data: 'r:y' }, { text: 'Тревожно', callback_data: 'r:n' }, { text: 'Странно', callback_data: 'r:s' }]];
  if (s.u) rows.push([{ text: 'Источник сигнала', url: s.u }]);
  return { text, parse_mode: 'HTML', reply_markup: kb(rows), disable_web_page_preview: true };
}
const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// что сейчас ждёт ответа: свой сигнал по /signal или общий сигнал недели (3 дня)
async function currentSignal(env, chat) {
  const own = await env.BOT.get('sig:' + chat, 'json');
  if (own) return own;
  const wk = await env.BOT.get('sig:week', 'json');
  if (wk && Date.now() - wk.ts < 3 * 86400000) return wk;
  return null;
}
async function onArtifact(env, chat, text, sig) {
  await initDb(env);
  const t = text.slice(0, 200);
  await env.DB.prepare('INSERT INTO arts (ts, sig, prompt, u, t, hidden) VALUES (?, ?, ?, ?, ?, 0)').bind(Date.now(), sig.s.n, sig.prompt, String(chat), t).run();
  await env.BOT.delete('sig:' + chat);
  const r = await env.DB.prepare('SELECT t FROM arts WHERE sig = ? AND u != ? AND hidden = 0 ORDER BY ts DESC LIMIT 3').bind(sig.s.n, String(chat)).all();
  const others = r.results.map(x => '— ' + esc(x.t)).join('\n');
  const msg = `Твой артефакт из 2036 года сохранён:\n<b>«${esc(t)}»</b>\n\n` +
    (others ? `<b>Что придумали другие:</b>\n${others}\n\n` : 'Твой вариант здесь первый — следующие игроки увидят его.\n\n') +
    'Так работает спекулятивный дизайн: из сигнала сегодняшнего дня собираешь вещь из будущего — и сразу видно, хочешь ли ты в такой мир.';
  await tg(env, 'sendMessage', { chat_id: chat, text: msg, parse_mode: 'HTML', reply_markup: kb([[{ text: 'Отправить этот сигнал другу', url: 'https://t.me/share/url?url=' + encodeURIComponent('https://t.me/futuredecoderlab_bot') + '&text=' + encodeURIComponent('Сигнал из будущего: ' + sig.s.n + '. Мой артефакт из 2036: «' + t + '». А что придумаешь ты?') }], [gameBtn('Собрать свой проект 2036')]]) });
}

// ---------- входящие сообщения ----------
async function onMessage(env, m) {
  const chat = m.chat.id;
  if (m.chat.type !== 'private') return;
  const text = (m.text || '').trim();
  const cmd = text.split(/[\s@]/)[0].toLowerCase();

  if (cmd === '/start') {
    const u = await getUser(env, chat);
    const t = u && !u.off ? u.t : Date.now();
    await putUser(env, chat, { t, off: false }, { name: m.from.first_name || '', src: text.split(' ')[1] || '' });
    await tg(env, 'sendMessage', { chat_id: chat, text: WELCOME, parse_mode: 'HTML', reply_markup: KEYBOARD });
    if (!u || u.off) await tg(env, 'sendMessage', { chat_id: chat, ...sphereMsg(0) });
    const pl = text.split(' ')[1] || '';
    if (pl.startsWith('L_')) {
      await initDb(env);
      const k = pl.slice(2).replace(/[^a-z0-9]/g, '');
      const l = await env.DB.prepare('SELECT due FROM letters WHERE k = ?').bind(k).first();
      if (l) {
        await env.DB.prepare('UPDATE letters SET tg = ? WHERE k = ? AND tg IS NULL').bind(String(chat), k).run();
        const d = new Date(l.due).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '');
        await tg(env, 'sendMessage', { chat_id: chat, text: `Письмо себе из 2036 сохранено. Пришлю его ${d}.` });
      }
    }
    return;
  }
  if (cmd === '/play') return tg(env, 'sendMessage', { chat_id: chat, text: 'Игры лаборатории:\n\n«Мой проект 2036» — выбери мечту и пройди к ней назад.\n«Будущее в мелочах» — короткие сценки из обычной жизни.\n«Вопрос другу» — один вопрос из будущего, сравни ответы с близким.\n«Письмо себе из 2036» — бот пришлёт его через полгода.', reply_markup: kb([[gameBtn('Мой проект 2036')], [{ text: 'Будущее в мелочах', web_app: { url: MELOCHI } }], [{ text: 'Вопрос другу', web_app: { url: VOPROS } }], [{ text: 'Письмо себе из 2036', web_app: { url: PISMO } }]]) });
  if (cmd === '/vopros') return tg(env, 'sendMessage', { chat_id: chat, text: 'Вопрос из будущего: один вопрос о жизни через десять лет и четыре ответа, которые уже появляются в мире. Выбери свой и спроси друга.', reply_markup: kb([[{ text: 'Выбрать вопрос', web_app: { url: VOPROS } }]]) });
  if (cmd === '/pismo') return tg(env, 'sendMessage', { chat_id: chat, text: 'Письмо себе из 2036 года: шаблон и примеры. Бот пришлёт письмо тебе через полгода или год.', reply_markup: kb([[{ text: 'Написать письмо', web_app: { url: PISMO } }]]) });
  if (cmd === '/melochi') return tg(env, 'sendMessage', { chat_id: chat, text: 'Будущее в мелочах: вспомни свой последний выбор, загляни в 2036-й и угадай, что уже было десять лет назад.', reply_markup: kb([[{ text: 'Играть', web_app: { url: MELOCHI } }]]) });
  if (cmd === '/help' || text === 'Что здесь есть') return tg(env, 'sendMessage', { chat_id: chat, text: HELP, parse_mode: 'HTML', reply_markup: KEYBOARD });
  if (cmd === '/lab' || text === 'Лаборатория') return tg(env, 'sendMessage', { chat_id: chat, text: LAB_TEXT, parse_mode: 'HTML', reply_markup: kb([[{ text: 'Оставить заявку', url: 'https://futuredecoder.ru/lab' }], [{ text: 'Подробнее на сайте', url: LAB }], [{ text: 'Написать Оле Ерёминой', url: 'https://t.me/Olya_v_trende' }]]) });
  if (cmd === '/id') return tg(env, 'sendMessage', { chat_id: chat, text: 'Твой id: ' + chat });
  if (cmd === '/signal') {
    const all = await getSignals();
    if (!all.length) return;
    const k = Math.floor(Math.random() * all.length), s = all[k], prompt = pickPrompt(k + Date.now() % 7);
    await env.BOT.put('sig:' + chat, JSON.stringify({ s, prompt, ts: Date.now() }), { expirationTtl: 3 * 86400 });
    return tg(env, 'sendMessage', { chat_id: chat, ...signalMsg(s, 'Сигнал из будущего', prompt) });
  }
  if (cmd === '/stop') {
    const u = await getUser(env, chat);
    if (u) await putUser(env, chat, { ...u, off: true });
    return tg(env, 'sendMessage', { chat_id: chat, text: 'Готово, больше не пишу. Вернуться — /start.' });
  }

  // ----- админка -----
  if (isAdmin(env, chat)) {
    if (cmd === '/stats') {
      let n = 0, off = 0, cursor;
      do {
        const l = await env.BOT.list({ prefix: 'u:', cursor });
        l.keys.forEach(k => { n++; if (k.metadata && k.metadata.off) off++; });
        cursor = l.list_complete ? null : l.cursor;
      } while (cursor);
      const q = JSON.parse((await env.BOT.get('jobs')) || '[]');
      let extra = '';
      try { extra = await gameStats(env); } catch (e) { extra = '\n\nСтатистика игр недоступна: ' + e.message; }
      return tg(env, 'sendMessage', { chat_id: chat, text: `Бот\nВсего: ${n}\nПодписаны: ${n - off}\nОтписались: ${off}\nВ очереди рассылок: ${q.length}` + extra });
    }
    if (cmd === '/arts') {
      await initDb(env);
      const r = await env.DB.prepare('SELECT rowid id, ts, sig, t FROM arts WHERE hidden = 0 ORDER BY ts DESC LIMIT 20').all();
      const lines = r.results.map(x => `#${x.id} · ${x.sig}\n${x.t}`);
      return tg(env, 'sendMessage', { chat_id: chat, text: lines.length ? 'Артефакты из будущего (скрыть: /hide номер):\n\n' + lines.join('\n\n') : 'Артефактов пока нет.' });
    }
    if (cmd === '/hide') {
      await initDb(env);
      const n = parseInt(text.split(' ')[1], 10);
      if (n) await env.DB.prepare('UPDATE arts SET hidden = 1 WHERE rowid = ?').bind(n).run();
      return tg(env, 'sendMessage', { chat_id: chat, text: n ? 'Скрыто: #' + n + '.' : 'Напиши номер: /hide 12' });
    }
    if (cmd === '/notes') {
      await initDb(env);
      const r = await env.DB.prepare('SELECT ts, s, t FROM notes ORDER BY ts DESC LIMIT 15').all();
      const lines = r.results.map(x => `${new Date(x.ts).toISOString().slice(0, 10)} · ${x.s}\n${x.t}`);
      return tg(env, 'sendMessage', { chat_id: chat, text: lines.length ? 'Последние наблюдения игроков:\n\n' + lines.join('\n\n') : 'Наблюдений пока нет.' });
    }
    if ((cmd === '/test' || cmd === '/broadcast') && !m.reply_to_message) {
      return tg(env, 'sendMessage', { chat_id: chat, text: 'Напиши пост (можно с картинкой), потом ответь на него командой /test — пришлю только тебе, или /broadcast — разошлю всем подписчикам.' });
    }
    if (cmd === '/test') return tg(env, 'copyMessage', { chat_id: chat, from_chat_id: chat, message_id: m.reply_to_message.message_id });
    if (cmd === '/broadcast') {
      await addJob(env, { kind: 'copy', from: chat, mid: m.reply_to_message.message_id, admin: chat });
      return tg(env, 'sendMessage', { chat_id: chat, text: 'Рассылка поставлена в очередь. Начнётся в течение 5 минут, по 40 человек за раз. Когда закончится — напишу.' });
    }
  }

  if (text && !text.startsWith('/')) {
    const sig = await currentSignal(env, chat);
    if (sig) return onArtifact(env, chat, text, sig);
  }
  return tg(env, 'sendMessage', { chat_id: chat, text: 'Выбери игру или раздел на кнопках внизу. А /signal пришлёт сигнал из будущего, с которым можно поиграть.', reply_markup: KEYBOARD });
}

async function onCallback(env, cq) {
  const chat = cq.message && cq.message.chat.id, d = cq.data || '';
  if (d.startsWith('r:') && chat) {
    const sig = await currentSignal(env, chat);
    const name = sig ? sig.s.n : ((cq.message.text || '').split('\n')[2] || '').slice(0, 120);
    await initDb(env);
    await env.DB.prepare('INSERT OR REPLACE INTO reacts VALUES (?, ?, ?, ?)').bind(name, String(chat), d.slice(2), Date.now()).run();
    const r = await env.DB.prepare("SELECT COUNT(*) c, SUM(r='y') y, SUM(r='n') n, SUM(r='s') s FROM reacts WHERE sig = ?").bind(name).first();
    const pct = x => r.c ? Math.round((x || 0) / r.c * 100) : 0;
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: `Хотят такое будущее ${pct(r.y)}% · тревожно ${pct(r.n)}% · странно ${pct(r.s)}%. А теперь придумай артефакт — просто напиши.`, show_alert: true });
    return;
  }
  await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id });
}

// ---------- очередь рассылок ----------
async function addJob(env, job) {
  const q = JSON.parse((await env.BOT.get('jobs')) || '[]');
  q.push({ ...job, cursor: null, sent: 0, at: Date.now() });
  await env.BOT.put('jobs', JSON.stringify(q));
}

async function runJobs(env) {
  const q = JSON.parse((await env.BOT.get('jobs')) || '[]');
  if (!q.length) return;
  const job = q[0];
  const now = Date.now();
  let budget = PER_RUN;
  while (budget > 0) {
    const l = await env.BOT.list({ prefix: 'u:', cursor: job.cursor || undefined, limit: budget });
    for (const k of l.keys) {
      const meta = k.metadata || {};
      if (meta.off) continue;
      const id = k.name.slice(2);
      let res = null;
      if (job.kind === 'copy') {
        res = await tg(env, 'copyMessage', { chat_id: id, from_chat_id: job.from, message_id: job.mid });
      } else if (job.kind === 'question') {
        res = await tg(env, 'sendMessage', { chat_id: id, text: `Вопрос недели:\n\n«${job.q.ask}»\n\nЧетыре ответа — всё это ещё не норма, но уже появляется в мире. Выбери свой и спроси близкого: совпадёт ли ваше будущее?`, reply_markup: kb([[{ text: 'Ответить и спросить друга', web_app: { url: VOPROS + '?q=' + job.q.id } }]]) });
      } else if (job.kind === 'signal') {
        res = await tg(env, 'sendMessage', { chat_id: id, ...signalMsg(job.signal, 'Сигнал недели', job.prompt) });
      } else if (job.kind === 'drip') {
        const d = dayIndex(meta.t, now);
        const p = d > 0 && PLAN.find(x => x.day === d);
        if (p) res = await tg(env, 'sendMessage', { chat_id: id, ...planMsg(p) });
      }
      if (res) {
        budget--;
        if (res.ok) job.sent++;
        else if (res.error_code === 403) await putUser(env, id, { ...meta, off: true }); // заблокировал бота
      }
    }
    job.cursor = l.list_complete ? null : l.cursor;
    if (l.list_complete) {
      q.shift();
      if (job.admin) await tg(env, 'sendMessage', { chat_id: job.admin, text: `Рассылка закончена. Доставлено: ${job.sent}` });
      break;
    }
    if (!l.keys.length) break;
  }
  await env.BOT.put('jobs', JSON.stringify(q));
}

async function daily(env) {
  await addJob(env, { kind: 'drip' });
  const now = new Date();
  if (now.getUTCDay() === 4) { // четверг — вопрос из будущего, чтобы спросить друга
    const q = VQ[Math.floor(now.getTime() / (7 * 86400000)) % VQ.length];
    await addJob(env, { kind: 'question', q: { id: q[0], ask: q[1] } });
  }
  await sendLetters(env);
  if (now.getUTCDay() === 1) { // понедельник
    const all = await getSignals();
    if (all.length) {
      const week = Math.floor(now.getTime() / (7 * 86400000));
      const prompt = pickPrompt(week), signal = all[week % all.length];
      await env.BOT.put('sig:week', JSON.stringify({ s: signal, prompt, ts: Date.now() }));
      await addJob(env, { kind: 'signal', signal, prompt });
    }
  }
}

// ---------- статистика игр (D1) ----------
let dbReady = false;
async function initDb(env) {
  if (dbReady) return;
  await env.DB.batch([
    env.DB.prepare('CREATE TABLE IF NOT EXISTS ev (ts INTEGER, g TEXT, e TEXT, s TEXT, u TEXT)'),
    env.DB.prepare('CREATE INDEX IF NOT EXISTS ev_ts ON ev(ts)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS votes (s TEXT, u TEXT, p TEXT, ts INTEGER, PRIMARY KEY (s, u))'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS notes (ts INTEGER, s TEXT, u TEXT, t TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS arts (ts INTEGER, sig TEXT, prompt TEXT, u TEXT, t TEXT, hidden INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS letters (k TEXT PRIMARY KEY, tg TEXT, t TEXT, due INTEGER, ts INTEGER, sent INTEGER)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS reacts (sig TEXT, u TEXT, r TEXT, ts INTEGER, PRIMARY KEY (sig, u))'),
  ]);
  dbReady = true;
}
const GAMES = { p2036: ['open', 'dream', 'finish', 'share', 'friend', 'compare', 'edit'], melochi: ['open', 'start', 'finish'], polotno: ['open', 'q', 'duel', 'duelans', 'dil', 'signal'], vopros: ['open', 'q', 'pick', 'share', 'friend', 'compare'], pismo: ['open', 'write', 'save'] };
const EV_RU = { open: 'открыли', dream: 'выбрали мечту', finish: 'дошли до результата', share: 'позвали близкого', friend: 'пришли по приглашению', compare: 'сравнили пути', edit: 'поправили слои', start: 'начали сценку', q: 'открыли вопрос', duel: 'вызвали друга на дуэль', duelans: 'ответили на дуэль', dil: 'играли в дилеммы', signal: 'открыли сигнал дня', pick: 'выбрали ответ', write: 'собрали письмо', save: 'отправили письмо себе в будущее' };
const clean = (x, n) => String(x == null ? '' : x).slice(0, n);

async function gameStats(env) {
  await initDb(env);
  const week = Date.now() - 7 * 86400000;
  const r = await env.DB.prepare('SELECT g, e, COUNT(*) c, COUNT(DISTINCT u) uu, SUM(ts > ?) w FROM ev GROUP BY g, e').bind(week).all();
  const v = await env.DB.prepare('SELECT COUNT(*) c FROM votes').first();
  const nt = await env.DB.prepare('SELECT COUNT(*) c FROM notes').first();
  const ar = await env.DB.prepare('SELECT COUNT(*) c FROM arts').first();
  const rc = await env.DB.prepare("SELECT SUM(r='y') y, SUM(r='n') n, SUM(r='s') s FROM reacts").first();
  const by = {};
  r.results.forEach(x => { (by[x.g] = by[x.g] || {})[x.e] = x; });
  const block = (g, title) => {
    const rows = GAMES[g].filter(e => by[g] && by[g][e]).map(e => `${EV_RU[e]}: ${by[g][e].uu} чел. (за 7 дней событий: ${by[g][e].w})`);
    return `\n\n${title}\n` + (rows.length ? rows.join('\n') : 'пока никого');
  };
  return block('p2036', 'Мой проект 2036') + block('melochi', 'Будущее в мелочах') + block('vopros', 'Вопрос другу') + block('pismo', 'Письмо себе') + `\nответов в общий опрос: ${v.c}\nнаблюдений: ${nt.c} (смотреть — /notes)\n\nСигналы\nартефактов из будущего: ${ar.c} (смотреть — /arts)\nреакции: хочу ${rc.y || 0} · тревожно ${rc.n || 0} · странно ${rc.s || 0}`;
}

async function onApi(env, path, body) {
  await initDb(env);
  const u = clean(body.u, 40), now = Date.now();
  if (!u) return;
  if (path === '/ev') {
    const g = clean(body.g, 10), e = clean(body.e, 10);
    if (!GAMES[g] || !GAMES[g].includes(e)) return;
    await env.DB.prepare('INSERT INTO ev VALUES (?, ?, ?, ?, ?)').bind(now, g, e, clean(body.s, 30), u).run();
  } else if (path === '/vote') {
    const p = Array.isArray(body.p) ? body.p.slice(0, 4).map(n => Math.max(0, Math.min(9, n | 0))) : null;
    if (!p) return;
    await env.DB.prepare('INSERT OR REPLACE INTO votes VALUES (?, ?, ?, ?)').bind(clean(body.s, 20), u, JSON.stringify(p), now).run();
  } else if (path === '/letter') {
    const k = clean(body.k, 40).replace(/[^a-z0-9]/g, ''), t = clean(body.t, 2500).trim(), m = body.m === 12 ? 12 : 6;
    if (!k || !t) return;
    let tgid = String(body.tg || '').replace(/\D/g, '');
    if (tgid && !(await getUser(env, tgid))) tgid = '';
    await env.DB.prepare('INSERT OR IGNORE INTO letters VALUES (?, ?, ?, ?, ?, 0)').bind(k, tgid || null, t, now + m * 30 * 86400000, now).run();
  } else if (path === '/note') {
    const t = clean(body.t, 300).trim();
    if (t) await env.DB.prepare('INSERT INTO notes VALUES (?, ?, ?, ?)').bind(now, clean(body.s, 20), u, t).run();
  }
}

async function poll(env, s) {
  await initDb(env);
  const r = await env.DB.prepare('SELECT p FROM votes WHERE s = ?').bind(clean(s, 20)).all();
  const out = { n: 0, exp: {}, want: {} };
  r.results.forEach(x => { const p = JSON.parse(x.p); out.n++; out.exp[p[1]] = (out.exp[p[1]] || 0) + 1; out.want[p[2]] = (out.want[p[2]] || 0) + 1; });
  return out;
}

async function sendLetters(env) {
  await initDb(env);
  const r = await env.DB.prepare('SELECT k, tg, t, ts FROM letters WHERE tg IS NOT NULL AND sent = 0 AND due <= ? LIMIT 30').bind(Date.now()).all();
  for (const l of r.results) {
    const d = new Date(l.ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '');
    await tg(env, 'sendMessage', { chat_id: l.tg, text: `Письмо тебе из 2036 года. Оно написано здесь ${d}:\n\n${l.t}\n\nЧто из этого уже начало сбываться? А что хочется поменять?`, reply_markup: kb([[{ text: 'Написать новое письмо', web_app: { url: PISMO } }], [gameBtn('Собрать свой проект 2036')]]) });
    await env.DB.prepare('UPDATE letters SET sent = 1 WHERE k = ?').bind(l.k).run();
  }
}

// ---------- настройка ----------
async function setup(env, origin) {
  const out = {};
  await tg(env, 'deleteWebhook', {});
  out.webhook = await tg(env, 'setWebhook', { url: origin + '/', secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message', 'callback_query'] });
  out.commands = await tg(env, 'setMyCommands', { commands: [
    { command: 'play', description: 'Игры лаборатории' },
    { command: 'melochi', description: 'Будущее в мелочах' },
    { command: 'vopros', description: 'Вопрос из будущего: спроси друга' },
    { command: 'pismo', description: 'Письмо себе из 2036' },
    { command: 'signal', description: 'Сигнал из будущего: придумай вещь из 2036' },
    { command: 'lab', description: 'Лаборатория «Архитектура человека»' },
    { command: 'help', description: 'Что здесь есть' },
    { command: 'stop', description: 'Отписаться' },
  ] });
  out.menu = await tg(env, 'setChatMenuButton', { menu_button: { type: 'commands' } });
  out.short = await tg(env, 'setMyShortDescription', { short_description: 'Игра «Мой проект 2036»: выбери мечту и пройди к ней назад. Лаборатория «Архитектура человека».' });
  out.descr = await tg(env, 'setMyDescription', { description: 'Бот лаборатории «Архитектура человека». Игры про будущее: «Мой проект 2036», «Будущее в мелочах», «Вопрос другу» и «Письмо себе из 2036». Делись своим образом будущего с близкими. Раз в три дня — новая сфера или сценка, по понедельникам — сигнал недели.' });
  return out;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/setup') {
      if (url.searchParams.get('key') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 });
      return new Response(JSON.stringify(await setup(env, url.origin), null, 2), { headers: { 'content-type': 'application/json; charset=utf-8' } });
    }
    const J = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
    if (req.method === 'GET' && url.pathname === '/open') {
      // сколько дней прошло с /start и расписание — игры по ним решают, что уже открыто
      const id = (url.searchParams.get('id') || '').replace(/\D/g, '');
      const u = id ? await getUser(env, id) : null;
      const d = u ? dayIndex(u.t, Date.now()) : 0;
      return new Response(JSON.stringify({ d, plan: PLAN.map(({ t, id, day }) => ({ t, id, day })) }), { headers: J });
    }
    if (req.method === 'GET' && url.pathname === '/poll') {
      return new Response(JSON.stringify(await poll(env, url.searchParams.get('s'))), { headers: J });
    }
    if (req.method === 'POST' && ['/ev', '/vote', '/note', '/letter'].includes(url.pathname)) {
      try { await onApi(env, url.pathname, JSON.parse((await req.text()).slice(0, 6000))); } catch (e) { console.log(e.stack); }
      return new Response('ok', { headers: J });
    }
    if (req.method === 'POST') {
      if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 });
      const u = await req.json();
      if (u.message) { try { await onMessage(env, u.message); } catch (e) { console.log(e.stack); } }
      if (u.callback_query) { try { await onCallback(env, u.callback_query); } catch (e) { console.log(e.stack); } }
      return new Response('ok');
    }
    return new Response('futuredecoderlab bot');
  },
  async scheduled(event, env, ctx) {
    if (event.cron === '0 8 * * *') await daily(env);
    else await runJobs(env);
  },
};
