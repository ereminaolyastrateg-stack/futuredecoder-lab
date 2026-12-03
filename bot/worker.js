// Telegram-бот лаборатории «Архитектура человека» — @futuredecoderlab_bot
// Cloudflare Worker. Нужны: KV-привязка BOT, секреты BOT_TOKEN и WEBHOOK_SECRET, переменная ADMIN_ID.
// Кроны: "*/5 * * * *" (разносит очередь рассылок) и "0 8 * * *" (каждый день: сферы и сигнал недели по понедельникам).

const GAME = 'https://lab.futuredecoder.org/2036/';
const LAB = 'https://lab.futuredecoder.org/';
const SIGNALS = 'https://lab.futuredecoder.org/2036/signals.json';
const EVERY_DAYS = 3;     // новая сфера раз в 3 дня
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
const FINAL = 'Все восемь сфер открыты. Можно возвращаться в любую и собирать другие пути.\n\nЕсли хочется проверить проект на прочность, есть трудные сценарии: война рядом, обвал денег, ИИ забрал профессию, болезнь.\n\nА собрать свой проект будущего целиком, со своими сигналами и людьми, можно в лаборатории «Архитектура человека».';

const WELCOME = 'Привет! Это бот лаборатории «Архитектура человека».\n\nЗдесь игра «Мой проект 2036: путь назад». Ты выбираешь мечту — какой хочешь видеть свою жизнь в 2036 году — и идёшь от неё назад: 2032, 2029, 2027. На каждом шаге четыре варианта в четырёх логиках, и у каждого есть сигнал: это уже есть в мире.\n\nРаз в три дня я буду открывать новую сферу жизни. По понедельникам — сигнал недели. Иногда — анонсы игр и лаборатории.\n\nПредставления о будущем — это обычно продлённое настоящее. Давай посмотрим шире.';

const HELP = 'Что я умею:\n/play — открыть игру\n/signal — случайный сигнал из будущего, которое уже наступило\n/lab — о лаборатории «Архитектура человека»\n/stop — отписаться от сообщений\n/start — подписаться снова';

const LAB_TEXT = '«Архитектура человека» — лаборатория, где мы проектируем свою жизнь на горизонте 10 лет: по сферам, в четырёх логиках, с опорой на сигналы, которые уже есть в мире.\n\nАвторская методология «Декодер будущего» Ольги Ерёминой.';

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

async function getSignals() {
  const r = await fetch(SIGNALS, { cf: { cacheTtl: 3600 } });
  return r.ok ? r.json() : [];
}
function signalMsg(s, title) {
  const text = `${title}\n\n${s.n}\n\nУже есть в мире: ${s.p}`;
  const rows = [];
  if (s.u) rows.push([{ text: 'Источник', url: s.u }]);
  rows.push([gameBtn('Куда это может привести? Играть')]);
  return { text, reply_markup: kb(rows), disable_web_page_preview: true };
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
    await tg(env, 'sendMessage', { chat_id: chat, text: WELCOME, reply_markup: kb([[gameBtn('Играть')]]) });
    if (!u || u.off) await tg(env, 'sendMessage', { chat_id: chat, ...sphereMsg(0) });
    return;
  }
  if (cmd === '/play') return tg(env, 'sendMessage', { chat_id: chat, text: 'Мой проект 2036: путь назад', reply_markup: kb([[gameBtn('Играть')]]) });
  if (cmd === '/help') return tg(env, 'sendMessage', { chat_id: chat, text: HELP });
  if (cmd === '/lab') return tg(env, 'sendMessage', { chat_id: chat, text: LAB_TEXT, reply_markup: kb([[{ text: 'Лаборатория', url: LAB }]]) });
  if (cmd === '/id') return tg(env, 'sendMessage', { chat_id: chat, text: 'Твой id: ' + chat });
  if (cmd === '/signal') {
    const all = await getSignals();
    if (!all.length) return;
    return tg(env, 'sendMessage', { chat_id: chat, ...signalMsg(all[Math.floor(Math.random() * all.length)], 'Сигнал из будущего, которое уже наступило') });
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
      return tg(env, 'sendMessage', { chat_id: chat, text: `Всего: ${n}\nПодписаны: ${n - off}\nОтписались: ${off}\nВ очереди рассылок: ${q.length}` });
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

  return tg(env, 'sendMessage', { chat_id: chat, text: 'Открой игру или выбери команду в меню.', reply_markup: kb([[gameBtn('Играть')]]) });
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
      } else if (job.kind === 'signal') {
        res = await tg(env, 'sendMessage', { chat_id: id, ...signalMsg(job.signal, 'Сигнал недели') });
      } else if (job.kind === 'drip') {
        const d = dayIndex(meta.t, now);
        if (d > 0 && d % EVERY_DAYS === 0) {
          const n = d / EVERY_DAYS;
          if (n < SPHERES.length) res = await tg(env, 'sendMessage', { chat_id: id, ...sphereMsg(n) });
          else if (n === SPHERES.length) res = await tg(env, 'sendMessage', { chat_id: id, text: FINAL, reply_markup: kb([[gameBtn('Трудные сценарии', 'jok')], [{ text: 'Лаборатория', url: LAB }]]) });
        }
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
  if (now.getUTCDay() === 1) { // понедельник
    const all = await getSignals();
    if (all.length) {
      const week = Math.floor(now.getTime() / (7 * 86400000));
      await addJob(env, { kind: 'signal', signal: all[week % all.length] });
    }
  }
}

// ---------- настройка ----------
async function setup(env, origin) {
  const out = {};
  out.webhook = await tg(env, 'setWebhook', { url: origin + '/', secret_token: env.WEBHOOK_SECRET, allowed_updates: ['message'] });
  out.commands = await tg(env, 'setMyCommands', { commands: [
    { command: 'play', description: 'Играть: Мой проект 2036' },
    { command: 'signal', description: 'Сигнал из будущего' },
    { command: 'lab', description: 'Лаборатория «Архитектура человека»' },
    { command: 'help', description: 'Что умеет бот' },
    { command: 'stop', description: 'Отписаться' },
  ] });
  out.menu = await tg(env, 'setChatMenuButton', { menu_button: { type: 'web_app', text: 'Играть', web_app: { url: GAME } } });
  out.short = await tg(env, 'setMyShortDescription', { short_description: 'Игра «Мой проект 2036»: выбери мечту и пройди к ней назад. Лаборатория «Архитектура человека».' });
  out.descr = await tg(env, 'setMyDescription', { description: 'Выбери, какой хочешь видеть свою жизнь в 2036 году, и пройди путь назад — до шага, который можно сделать уже сейчас. Раз в три дня открывается новая сфера жизни.' });
  return out;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'GET' && url.pathname === '/setup') {
      if (url.searchParams.get('key') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 });
      return new Response(JSON.stringify(await setup(env, url.origin), null, 2), { headers: { 'content-type': 'application/json; charset=utf-8' } });
    }
    if (req.method === 'GET' && url.pathname === '/open') {
      // сколько дней прошло с /start — игра по этому числу решает, какие сферы уже открыты
      const id = (url.searchParams.get('id') || '').replace(/\D/g, '');
      const u = id ? await getUser(env, id) : null;
      const d = u ? dayIndex(u.t, Date.now()) : 0;
      return new Response(JSON.stringify({ d }), { headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
    }
    if (req.method === 'POST') {
      if (req.headers.get('X-Telegram-Bot-Api-Secret-Token') !== env.WEBHOOK_SECRET) return new Response('no', { status: 403 });
      const u = await req.json();
      if (u.message) { try { await onMessage(env, u.message); } catch (e) { console.log(e.stack); } }
      return new Response('ok');
    }
    return new Response('futuredecoderlab bot');
  },
  async scheduled(event, env, ctx) {
    if (event.cron === '0 8 * * *') await daily(env);
    else await runJobs(env);
  },
};
