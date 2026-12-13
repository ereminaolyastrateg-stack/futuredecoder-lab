// Telegram-бот лаборатории «Архитектура человека» — @futuredecoderlab_bot
// Cloudflare Worker. Нужны: KV-привязка BOT, база D1 с привязкой DB, секреты BOT_TOKEN и WEBHOOK_SECRET, переменная ADMIN_ID.
// Кроны: "*/5 * * * *" (разносит очередь рассылок) и "0 8 * * *" (каждый день: новое по расписанию; потом среда — вопрос, четверг — новость, суббота — сценка).

const GAME = 'https://lab.futuredecoder.org/2036/';
const LAB = 'https://lab.futuredecoder.org/';
const SIGNALS = 'https://lab.futuredecoder.org/signal/signals.json';
const SIGNAL_PAGE = 'https://lab.futuredecoder.org/signal/';
const MELOCHI = 'https://lab.futuredecoder.org/melochi/';
const VOPROS = 'https://lab.futuredecoder.org/vopros/';
const PISMO = 'https://lab.futuredecoder.org/pismo/';
const ZERKALO = 'https://lab.futuredecoder.org/zerkalo/';
const MIRY = 'https://lab.futuredecoder.org/miry/';
const VQ = [['learn', 'Чему и как я буду учиться, чтобы не отстать?'], ['kids', 'Как будет учиться мой ребёнок?'], ['work', 'Что будет с моей работой, когда ИИ заберёт часть задач?'], ['ai', 'Как я буду жить рядом с ИИ?'], ['trust', 'Кому я буду доверять, когда всё может сделать ИИ?'], ['master', 'Кому я поверю, когда выбираю мастера или врача?'], ['value', 'Что будет по-настоящему ценным, когда всё можно сгенерировать?']];
const VQ_EN = { learn: 'What and how will I learn so I don\'t fall behind?', kids: 'How will my child learn?', work: 'What happens to my job when AI takes over part of it?', ai: 'How will I live alongside AI?', trust: 'Who will I trust when AI can do anything?', master: 'Who will I believe when I choose a craftsman or a doctor?', value: 'What will be truly valuable when anything can be generated?' };
const PROJECT_DAY = 10;   // «Мой проект 2036» открывается на десятый день
const PER_RUN = 30;       // сколько сообщений за один запуск (лимит бесплатного Cloudflare — 50 запросов, нужен запас)
const PAGE = 10;          // прогресс рассылки сохраняем после каждых 10 человек

// Сферы «Моего проекта 2036». Первая открывается на PROJECT_DAY день, дальше по очереди с остальными играми.
const SPHERES = [
  ['eda', 'Еда и быт', 'Открылся «Мой проект 2036» — тренажёр. Выбираешь мечту в одной из четырёх логик и идёшь к ней назад, год за годом, до шага, который можно сделать уже сейчас. Ответы готовые: это тренировка увидеть, что к любой мечте ведут разные пути. А можно собрать и свой проект — с подсказками по твоей теме.\n\nОтправь близкому — он выберет свой путь, потом сравните. На чужом примере о будущем говорить проще: не больно, если не совпало.\n\nПервая сфера — «Еда и быт»: ужин в 2036 году. Кто его вырастил, кто приготовил и как поделили?'],
  ['dom', 'Дом и место жизни', 'Где ты просыпаешься в 2036 году? В городе, в горах, у моря или в старой усадьбе, которую собрали заново?\n\nОткрылась сфера «Дом и место жизни».'],
  ['rab', 'Работа', 'Чем ты занимаешься днём в 2036 году и с кем? Сколько часов, кто решает, что делать, и кому принадлежит результат?\n\nОткрылась сфера «Работа».'],
  ['fin', 'Деньги', 'Откуда деньги в 2036 году и на что опора? И сколько на самом деле достаточно, чтобы никто не жадничал и никто не ехал на халяву?\n\nОткрылась сфера «Деньги».'],
  ['obr', 'Учёба и развитие', 'Чему и как ты учишься в 2036 году? Кто учит, кто платит и что остаётся от старой школы?\n\nОткрылась сфера «Учёба и развитие».'],
  ['zdr', 'Здоровье', 'Кто и как бережёт твоё здоровье в 2036 году: алгоритм, врач, сообщество или ты своими силами?\n\nОткрылась сфера «Здоровье».'],
  ['sem', 'Семья и близкие', 'Как устроена жизнь с близкими в 2036 году?\n\nОткрылась сфера «Семья и близкие». Здесь особенно интересно позвать кого-то из них пройти тот же проект — и посмотреть, где ваши картинки совпадают.'],
  ['sml', 'Смысл и вклад', 'Ради чего ты всё это делаешь?\n\nОткрылась сфера «Смысл и вклад».'],
  ['dov', 'Доверие', 'Как ты будешь выбирать, кому доверять, в 2036 году? Няня, врач, мастер, новый человек в команде: кто за него поручится — система, общие правила, твоя проверка или свои люди?\n\nОткрылась последняя сфера — «Доверие». Пройди её и позови друга: интересно сравнить, кому вы верите.'],
];
const SPHERES_EN = {
  eda: ['Food and home', '«My project 2036» is open. It\'s a trainer: you pick a dream in one of the four logics and walk back to it, year by year, down to a step you can take right now. The answers are ready-made: it\'s practice in seeing that different paths lead to any dream. You can also build your own project, with prompts for your topic.\n\nSend it to someone close: they choose their path, then you compare. It\'s easier to talk about the future through an example: nothing hurts if you don\'t match.\n\nThe first sphere is «Food and home»: dinner in 2036. Who grew it, who cooked it and how was it shared?'],
  dom: ['Home and place', 'Where do you wake up in 2036? In a city, in the mountains, by the sea or in an old manor rebuilt from scratch?\n\nThe sphere «Home and place» is open.'],
  rab: ['Work', 'What do you do during the day in 2036, and with whom? How many hours, who decides what to do, and who owns the result?\n\nThe sphere «Work» is open.'],
  fin: ['Money', 'Where does money come from in 2036 and what do you rely on? And how much is really enough, so that nobody is greedy and nobody gets a free ride?\n\nThe sphere «Money» is open.'],
  obr: ['Learning and growth', 'What and how do you learn in 2036? Who teaches, who pays, and what is left of the old school?\n\nThe sphere «Learning and growth» is open.'],
  zdr: ['Health', 'Who takes care of your health in 2036, and how: an algorithm, a doctor, a community or you yourself?\n\nThe sphere «Health» is open.'],
  sem: ['Family and close ones', 'How does life with your close ones work in 2036?\n\nThe sphere «Family and close ones» is open. It\'s especially interesting to invite one of them to do the same project and see where your pictures match.'],
  sml: ['Meaning and contribution', 'What are you doing all this for?\n\nThe sphere «Meaning and contribution» is open.'],
  dov: ['Trust', 'How will you choose whom to trust in 2036? A nanny, a doctor, a craftsman, a new person on the team: who vouches for them — a system, shared rules, your own check or your people?\n\nThe last sphere, «Trust», is open. Do it and invite a friend: it\'s interesting to compare whom you each believe.'],
};
// Сценки «Будущего в мелочах»
const SCENES = [
  ['dela', 'Кто разберёт вечерние дела?', 'Вечер, счета, покупки и домашка ребёнка. Кто всё это разберёт в 2036-м?'],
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

const SCENES_EN = {
  dela: ['Who will handle the evening chores?', 'Evening, bills, shopping and a child\'s homework. Who will handle all this in 2036?'],
  zadachi: ['Where do your tasks come from?', 'Monday, 9:00. Where do your tasks come from today, and where will they come from in 2036?\n\nScene «Where do your tasks come from?».'],
  stena: ['What to hang on the wall?', 'There\'s an empty wall above the sofa. What will appear on it in 2036, and who will choose it?\n\nScene «What to hang on the wall?».'],
  uchus: ['How to learn to fix things?', 'The coffee machine broke. How will people learn to fix things in 2036?\n\nScene «How to learn to fix things?».'],
  detsad: ['What does a child do all day?', 'A weekday morning, a child leaves to study. What will their day look like in 2036?\n\nScene «What does a child do all day?».'],
  kino: ['What to watch tonight?', 'Friday, 9 pm. What will you watch in 2036, and who will make it?\n\nScene «What to watch tonight?».'],
  feik: ['Is it really your friend?', 'A video comes in: a friend urgently asks for money. The voice and face look right. How will you know it\'s really them in 2036?\n\nScene «Is it really your friend?».'],
  prof: ['Where to study?', 'A teenager is finishing school and doesn\'t know who to become. How will they choose in 2036?\n\nScene «Where to study?».'],
  prognoz: ['How to know what comes next?', 'There\'s so much news that it\'s unclear where everything is going. How will people in 2036 know what to prepare for?\n\nScene «How to know what comes next?».'],
  datacentr: ['A data centre next door', 'The empty lot behind your house is fenced off: a huge data centre is coming. Who decides, and how?\n\nScene «A data centre next door».'],
  domashka: ['Homework with AI', 'A child is doing homework, and AI could solve it in a minute. How will this work in 2036?\n\nScene «Homework with AI».'],
  umeyu: ['How to show what you can do?', 'You\'re invited to an interview. Your diploma is old, and you can do much more. How will people show this in 2036?\n\nScene «How to show what you can do?».'],
  pravila: ['How to agree with the neighbours?', 'Residents argue about what to do with the empty basement. How will neighbours agree in 2036?\n\nScene «How to agree with the neighbours?».'],
  offline: ['A week without internet', 'The connection is gone for a week: messengers, maps, services. How do you cope?\n\nScene «A week without internet», the last one in «Future in small things».'],
};
// Расписание. День 0: по одной штуке из «Мелочей», «Вопроса другу» и «Новости из будущего» (+ «Письмо себе» открыто всегда).
// Дальше одно новое по кругу: две недели каждый день, потом через день; на PROJECT_DAY — «Мой проект 2036», потом его сферы идут в общем круге.
// t: m — сценка, v — вопрос другу, g — новость из будущего (номер в signals.json), s — сфера 2036, f — финал.
const PLAN = (() => {
  const q = { m: SCENES.map((x, i) => ({ t: 'm', i, id: x[0] })), v: VQ.map((x, i) => ({ t: 'v', i, id: x[0] })),
    g: Array.from({ length: 20 }, (_, i) => ({ t: 'g', i, id: 'g' + i })), s: SPHERES.map((x, i) => ({ t: 's', i, id: x[0] })) };
  const p = [];
  ['m', 'v', 'g'].forEach(k => p.push({ ...q[k].shift(), day: 0 }));
  let day = 1;
  const take = k => { if (!q[k].length) return false; p.push({ ...q[k].shift(), day }); day += day < 14 ? 1 : 2; return true; };  // первые две недели каждый день, потом через день
  while (day < PROJECT_DAY) ['m', 'v', 'g'].forEach(k => day < PROJECT_DAY && take(k));
  take('s');
  while (q.m.length || q.s.length || q.v.length) ['m', 's', 'g', 'v'].forEach(take);
  p.push({ t: 'f', id: 'jok', day });
  return p;
})();
const PLAN_END = PLAN[PLAN.length - 1].day;
const LANGS = ['ru', 'en'];
const isEn = L => L === 'en';
const tr = (L, ru, en) => isEn(L) ? en : ru;
// ссылка на игру с языком: игры читают ?lang=en
const W = (url, L) => isEn(L) ? url + (url.includes('?') ? '&' : '?') + 'lang=en' : url;
const LAB_EN = 'https://lab.futuredecoder.org/en/';
const MAIL = 'ereminaolya.strateg@gmail.com';

const FINAL_RU = 'Все девять сфер открыты. Можно возвращаться в любую и собирать другие пути.\n\nЕсли хочется проверить проект на прочность, есть трудные сценарии: война рядом, обвал денег, ИИ забрал профессию, болезнь.\n\nА собрать свой проект будущего целиком, со своими сигналами и людьми, можно в лаборатории «Архитектура человека».';

const FINAL_EN = 'All nine spheres are open. You can come back to any of them and build other paths.\n\nIf you want to stress-test your project, there are hard scenarios: war nearby, a money crash, AI took your profession, illness.\n\nAnd to build your whole future project, with your own signals and people, there\'s the online lab.';
const FINAL = L => tr(L, FINAL_RU, FINAL_EN);

const WELCOME_RU = 'Привет! Это Оля Ерёмина. Этот бот — тренажёр, чтобы проектировать своё будущее, а не угадывать его. Он собран на базе игр «Декодера будущего»: всё здесь — то, как люди на играх видят будущее и говорят о нём.\n\n' +
  'Будущее — наша общая ответственность, и начинается оно с картинок, которые мы держим в голове. Поэтому здесь всё можно отправить близкому: сначала ответь, потом он ответит, не видя твоих ответов, — и вы сравните.\n\n' +
  'Каждый день открываем что-то одно новое, а открытое обновляется после новых игр.';
const WELCOME_EN = 'Hi! This is Olya Eremina. This bot is a trainer for designing your future instead of guessing it. It is built on the «Future Decoder» games: everything here is how people at the games see the future and talk about it.\n\n' +
  'The future is our shared responsibility, and it starts with the pictures we hold in our heads. So everything here can be sent to someone close: you answer first, then they answer without seeing yours, and you compare.\n\n' +
  'Every day something new opens, and what\'s open gets updated after new games.';
const WELCOME = L => tr(L, WELCOME_RU, WELCOME_EN);

// Подход «Декодера будущего»: четыре логики и манифест — человек знакомится с ними на старте
const PHOTO = 'https://lab.futuredecoder.org/img/olya.jpg';
const APPROACH_RU = '<b>На чём строится «Декодер будущего»</b>\n\n' +
  'Любую часть жизни — еду, работу, деньги, дом — можно устроить по-разному. Мы видим четыре логики:\n\n' +
  '• <b>Автоматизация</b> — из цепочки исчезает ещё один посредник: процесс делает система, время остаётся тебе.\n' +
  '• <b>Автономия</b> — результат получаешь своими силами, тем, чем распоряжаешься ты.\n' +
  '• <b>Принадлежность</b> — появляется новая общая норма: опираешься на то, что стало обычным для людей вокруг.\n' +
  '• <b>Соучастие</b> — возникает новый совместный процесс: ты и другой — сосед, мастер или ИИ — вносите каждый своё.\n\n' +
  'Ни одна не правильная: каждая что-то даёт и за что-то берёт плату. Будущее не приходит само — его смешивают. От тебя зависит, в каких пропорциях.\n\n' +
  '<i>Я не угадываю будущее. Я его проектирую: сначала образ, от которого тепло, потом путь назад — к шагу, который можно сделать сегодня.</i>';
const APPROACH_EN = '<b>What «Future Decoder» is built on</b>\n\n' +
  'Any part of life — food, work, money, home — can be arranged in different ways. We see four logics:\n\n' +
  '• <b>Automation</b> — one more intermediary disappears from the chain: a system does the process, and the time stays with you.\n' +
  '• <b>Autonomy</b> — you get the result with your own hands, with what you control.\n' +
  '• <b>Belonging</b> — a new shared norm appears: you rely on what has become normal for the people around you.\n' +
  '• <b>Participation</b> — a new joint process emerges: you and someone else — a neighbour, a craftsman or AI — each bring your part.\n\n' +
  'None of them is right: each gives something and charges for something. The future doesn\'t just arrive — it gets mixed. The proportions are up to you.\n\n' +
  '<i>I don\'t guess the future. I design it: first an image that feels warm, then the path back, to a step you can take today.</i>';
const APPROACH = L => tr(L, APPROACH_RU, APPROACH_EN);

// Нижняя клавиатура. Кнопки клавиатуры не всегда передают странице, кто её открыл, поэтому id чата идёт в ссылке (?u=) —
// по нему игры узнают день от /start и показывают «Скоро · откроется через N дней».
const KEYBOARD = (chat, L) => { const u = url => W(url + '?u=' + chat, L); return { keyboard: isEn(L) ? [
  [{ text: 'Future in small things', web_app: { url: u(MELOCHI) } }, { text: 'Ask a friend', web_app: { url: u(VOPROS) } }],
  [{ text: 'News from the future', web_app: { url: u(SIGNAL_PAGE) } }, { text: 'Letter to myself', web_app: { url: u(PISMO) } }],
  [{ text: 'My project 2036', web_app: { url: u(GAME) } }, { text: 'Looking-glass', web_app: { url: u(ZERKALO) } }],
  [{ text: 'Worlds 2036', web_app: { url: u(MIRY) } }],
  [{ text: 'About the method' }, { text: 'Online lab' }],
] : [
  [{ text: 'Будущее в мелочах', web_app: { url: u(MELOCHI) } }, { text: 'Вопрос другу', web_app: { url: u(VOPROS) } }],
  [{ text: 'Новость из будущего', web_app: { url: u(SIGNAL_PAGE) } }, { text: 'Письмо себе', web_app: { url: u(PISMO) } }],
  [{ text: 'Мой проект 2036', web_app: { url: u(GAME) } }, { text: 'Зазеркалье', web_app: { url: u(ZERKALO) } }],
  [{ text: 'Миры 2036', web_app: { url: u(MIRY) } }],
  [{ text: 'Про метод' }, { text: 'Лаборатория' }],
], resize_keyboard: true, is_persistent: true }; };

const HELP_RU = '<b>Что здесь есть</b>\n' +
  '• Будущее в мелочах — сценка из обычной жизни: как это будет устроено через десять лет\n' +
  '• Вопрос другу — один вопрос о будущем, четыре ответа, сравни с близким\n' +
  '• Новость из будущего — что уже происходит в мире и как бы мы так жили\n' +
  '• Письмо себе — бот пришлёт его в день, который ты выберешь\n' +
  '• Зазеркалье — переверни привычную мысль вроде «время — деньги» и сравни с другом\n' +
  '• Мой проект 2036 — тренажёр: путь к мечте назад, год за годом\n' +
  '• Миры 2036 — 16 сценариев будущего: кто ты в этом мире и с какого шага начать\n\n' +
  '<b>Что приходит</b>\n' +
  '• первые две недели — каждый день что-то одно новое, потом через день\n' +
  '• потом: по средам — вопрос другу, по четвергам — новость из будущего, по субботам — новая сценка\n' +
  '• когда после игр что-то обновилось — короткое сообщение\n\n' +
  'Все кнопки — внизу, под полем ввода. Язык — /language. Отписаться — /stop.';
const HELP_EN = '<b>What\'s here</b>\n' +
  '• Future in small things — a scene from everyday life: how will it work in ten years\n' +
  '• Ask a friend — one question about the future, four answers, compare with someone close\n' +
  '• News from the future — what is already happening in the world, and how we would live if it were everywhere\n' +
  '• Letter to myself — the bot sends it to you on the day you choose\n' +
  '• Looking-glass — flip a familiar idea like «time is money» and compare with a friend\n' +
  '• My project 2036 — a trainer: the path to a dream, backwards, year by year\n' +
  '• Worlds 2036 — 16 future scenarios: who you are in this world and where to start\n\n' +
  '<b>What you\'ll receive</b>\n' +
  '• the first two weeks — something new every day, then every other day\n' +
  '• after that: Wednesdays — a question for a friend, Thursdays — news from the future, Saturdays — a new scene\n' +
  '• a short message when something was updated after the games\n\n' +
  'All buttons are at the bottom, under the input field. Language — /language. Unsubscribe — /stop.';
const HELP = L => tr(L, HELP_RU, HELP_EN);

const LAB_TEXT_RU = '<b>Лаборатория «Архитектура человека»</b>\n\n' +
  'Смотрим на свою жизнь как на систему из восьми сфер, находим рычаги — решения, которые двигают сразу несколько сфер, — и проверяем первый шаг в жизни. Это не коучинг и не марафон: сначала смотрим, как по-разному мир уже даёт важное для тебя, потом выбираешь своё.\n\n' +
  '<b>Когда</b>\nПять онлайн-встреч по 2 часа, воскресенья в 10:00: 10, 17, 24, 31 января и 14 февраля 2027. Между встречами — задания, онлайн-лаборатория и общий чат. В потоке 10 мест.\n\n' +
  '<b>Форматы</b>\n• Базовый — 35 000 ₽ до 15 декабря, потом 45 000 ₽\n• Профи — 55 000 ₽ до 15 декабря, потом 65 000 ₽: плюс личный разбор с Олей по каждому заданию\n\n' +
  'Сейчас оплата не нужна: оставь заявку, и место будет за тобой.\n\nАвторская методология «Декодер будущего» Ольги Ерёминой.';
const LAB_TEXT_EN = '<b>The online lab «Design your future»</b>\n\n' +
  'You look at your life as a system of eight spheres, build an image of your life ten years ahead, test it against four future scenarios and turn it into steps, down to the first one you can take this week. It runs in your browser, at your own pace, with real examples from the world and quotes from people at the Future Decoder games.\n\n' +
  '<b>Price</b>\n€50, one-time access.\n\n' +
  'To get access, write to Olya: ' + MAIL + ' — she will reply with payment details and the link.\n\nAn original methodology by Olga Eremina, Future Decoder.';
const LAB_TEXT = L => tr(L, LAB_TEXT_RU, LAB_TEXT_EN);
const labButtons = L => isEn(L)
  ? kb([[{ text: 'More about the lab', url: LAB_EN }], [{ text: 'Write to Olya in Telegram', url: 'https://t.me/Olya_v_trende' }]])
  : kb([[{ text: 'Оставить заявку', url: 'https://futuredecoder.ru/lab' }], [{ text: 'Подробнее на сайте', url: LAB }], [{ text: 'Написать Оле Ерёминой', url: 'https://t.me/Olya_v_trende' }]]);

// ---------- Telegram ----------
async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return r.json();
}
const gameBtn = (text, sp, L) => ({ text, web_app: { url: W(GAME + (sp ? '?sp=' + sp : ''), L) } });
const kb = rows => ({ inline_keyboard: rows });

// ---------- отзывы о боте ----------
const FB_TEXT_RU = 'Привет! Это Оля, автор бота.\n\nСобираю отзывы: как тебе бот? Нажми кнопку, а потом, если хочется, напиши пару слов одним сообщением: что зацепило, что было непонятно, чего не хватает. Ответы анонимные: я вижу только текст, без имени. Каждый читаю сама.';
const FB_TEXT_EN = 'Hi! This is Olya, the author of the bot.\n\nI\'m collecting feedback: how do you like the bot? Tap a button and then, if you feel like it, write a few words in one message: what caught you, what was unclear, what\'s missing. Answers are anonymous: I see only the text, without a name. I read every one myself.';
const FB_RATE = { '3': 'Нравится', '2': 'Так себе', '1': 'Не зашло', '0': 'Хочу просто написать' };
const FB_RATE_EN = { '3': 'I like it', '2': 'So-so', '1': 'Not for me', '0': 'I just want to write' };
const fbMsg = L => { const R = isEn(L) ? FB_RATE_EN : FB_RATE; return { text: tr(L, FB_TEXT_RU, FB_TEXT_EN), reply_markup: kb([[{ text: R['3'], callback_data: 'fb:3' }, { text: R['2'], callback_data: 'fb:2' }, { text: R['1'], callback_data: 'fb:1' }], [{ text: R['0'], callback_data: 'fb:0' }]]) }; };
// В базе отзывов нет ни имени, ни id чата: только необратимый хэш, чтобы повторный ответ дописывался к своему.
const fbKey = async chat => { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fb-salt-2026:' + chat)); return [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join(''); };
async function notifyAdmins(env, text) {
  for (const a of String(env.ADMIN_ID || '').split(',').map(s => s.trim()).filter(Boolean)) await tg(env, 'sendMessage', { chat_id: a, text });
}
const isAdmin = (env, id) => String(env.ADMIN_ID || '').split(',').map(s => s.trim()).includes(String(id));

// ---------- пользователи ----------
// Ключ u:<chat_id>, в metadata: t — день старта (мс), off — отписан.
async function getUser(env, id) {
  const r = await env.BOT.getWithMetadata('u:' + id);
  return r.value ? r.metadata : null;
}
const putUser = (env, id, meta, extra) => env.BOT.put('u:' + id, JSON.stringify(extra || {}), { metadata: meta });
const langOf = u => (u && LANGS.includes(u.lang) ? u.lang : 'ru');
async function userLang(env, id) { return langOf(await getUser(env, id)); }

function dayIndex(t, now) {
  const d = x => Math.floor(x / 86400000);
  return d(now) - d(t);
}

async function startMsg(L) {
  const all = await getSignals(), s = all[0];
  if (isEn(L)) {
    const rows = [[{ text: '1. Future in small things', web_app: { url: W(MELOCHI + '?s=' + SCENES[0][0], L) } }],
      [{ text: '2. Ask a friend', web_app: { url: W(VOPROS + '?q=' + VQ[0][0], L) } }]];
    if (s) rows.push([{ text: '3. News from the future', web_app: { url: W(SIGNAL_PAGE + '?s=' + s.id, L) } }]);
    rows.push([{ text: '4. Letter to myself from 2036', web_app: { url: W(PISMO, L) } }]);
    rows.push([{ text: '5. My project 2036: trainer or your own', web_app: { url: W(GAME, L) } }]);
    return { text: '<b>Where to start</b> — in order, five minutes each:\n\n1. A scene from everyday life: who will handle the evening chores in ten years?\n2. A question you\'ll want to ask a friend.\n3. News from the future: it\'s already happening in the world.\n4. A letter to yourself from 2036.\n5. My project 2036: practise on ready-made dreams or build your own, from the dream back to a step for this week.\n\nTomorrow the next one opens.', parse_mode: 'HTML', reply_markup: kb(rows) };
  }
  const rows = [[{ text: '1. Будущее в мелочах', web_app: { url: MELOCHI + '?s=' + SCENES[0][0] } }],
    [{ text: '2. Вопрос другу', web_app: { url: VOPROS + '?q=' + VQ[0][0] } }]];
  if (s) rows.push([{ text: '3. Новость из будущего', web_app: { url: SIGNAL_PAGE + '?s=' + s.id } }]);
  rows.push([{ text: '4. Письмо себе из 2036', web_app: { url: PISMO } }]);
  rows.push([{ text: '5. Мой проект 2036: тренажёр или свой', web_app: { url: GAME } }]);
  return { text: '<b>С чего начать</b> — по порядку, по пять минут:\n\n1. Сценка из обычной жизни: кто разберёт вечерние дела через десять лет?\n2. Вопрос, который хочется задать другу.\n3. Новость из будущего: это уже происходит в мире.\n4. Письмо себе из 2036 года.\n5. Мой проект 2036: потренироваться на готовых мечтах или собрать свой — от мечты назад до шага на этой неделе.\n\nЗавтра откроется следующее.', parse_mode: 'HTML', reply_markup: kb(rows) };
}
// вопросы с полотна игр (vopros/extra.json): после основного курса — по одному каждую среду
async function getExtra() {
  const r = await fetch(VOPROS + 'extra.json', { cf: { cacheTtl: 3600 } });
  return r.ok ? r.json() : [];
}
function extraIndex(d, wd) { // какой по счёту вопрос с полотна открывается у человека в его день d (wd — сегодняшний день недели)
  const wdOf = x => ((wd + (x - d)) % 7 + 7) % 7;
  let b = PLAN_END + 1; while (wdOf(b) !== 3) b++;
  return d >= b && (d - b) % 7 === 0 ? (d - b) / 7 : -1;
}
function questionMsg(i, title, q, L) {
  let [id, ask] = q ? [q.id, q.ask] : VQ[i % VQ.length];
  if (isEn(L)) ask = q ? (q.ask_en || q.ask) : (VQ_EN[id] || ask);
  const body = tr(L, 'Четыре ответа — всё это уже появляется в мире. Выбери свой и спроси близкого: совпадёт ли ваше будущее?', 'Four answers, all of them already appearing in the world. Pick yours and ask someone close: will your futures match?');
  return { text: `<b>${title}</b>\n\n«${ask}»\n\n${body}`, parse_mode: 'HTML', reply_markup: kb([[{ text: tr(L, 'Ответить и спросить друга', 'Answer and ask a friend'), web_app: { url: W(VOPROS + '?q=' + id, L) } }]]) };
}
function sphereMsg(n, L) {
  let [id, name, text] = SPHERES[n];
  if (isEn(L) && SPHERES_EN[id]) [name, text] = SPHERES_EN[id];
  return { text, reply_markup: kb([[gameBtn(tr(L, 'Открыть: ', 'Open: ') + name, id, L)]]) };
}
function sceneMsg(n, L) {
  let [id, name, text] = SCENES[n % SCENES.length];
  if (isEn(L) && SCENES_EN[id]) [name, text] = SCENES_EN[id];
  return { text: tr(L, '<b>Будущее в мелочах</b>\n\n', '<b>Future in small things</b>\n\n') + text, parse_mode: 'HTML', reply_markup: kb([[{ text: tr(L, 'Сыграть: ', 'Play: ') + name, web_app: { url: W(MELOCHI + '?s=' + id, L) } }]]) };
}
async function planMsg(p, L) {
  if (p.t === 's') return sphereMsg(p.i, L);
  if (p.t === 'm') return sceneMsg(p.i, L);
  if (p.t === 'v') return questionMsg(p.i, tr(L, 'Вопрос из будущего', 'A question from the future'), null, L);
  if (p.t === 'g') { const all = await getSignals(); return all.length ? signalMsg(all[p.i % all.length], tr(L, 'Новость из будущего', 'News from the future'), L) : null; }
  return { text: FINAL(L), reply_markup: kb([[gameBtn(tr(L, 'Трудные сценарии', 'Hard scenarios'), 'jok', L)], [isEn(L) ? { text: 'Online lab', url: LAB_EN } : { text: 'Лаборатория', url: LAB }]]) };
}

let SIG_CACHE = null, SIG_AT = 0; // один запрос на запуск: каждый fetch идёт в лимит 50 запросов бесплатного Cloudflare
async function getSignals() {
  if (SIG_CACHE && Date.now() - SIG_AT < 600000) return SIG_CACHE;
  const r = await fetch(SIGNALS, { cf: { cacheTtl: 3600 } });
  if (!r.ok) return [];
  SIG_CACHE = await r.json(); SIG_AT = Date.now();
  return SIG_CACHE;
}
// Сигнал как расследование (протокол из игры «Мирайгочи»): улика → нормой станет → сфера → плюс и цена →
// что забираю → карта-поворот → рычаг на 30 дней. Сам протокол — на странице SIGNAL_PAGE.
const esc = t => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function signalMsg(s, title, L) {
  const page = W(SIGNAL_PAGE + '?s=' + s.id, L);
  if (isEn(L)) {
    const n = s.n_en || s.n, pp = s.p_en || s.p;
    const text = `<b>${title}</b>\n\nThis is already happening in the world, but still rarely:\n<b>${esc(n)}</b>\n${esc(pp)}\n\n` +
      'Imagine that in ten years everyone lives like this. What does an ordinary day look like? What\'s good about it, and what\'s worrying? What small step can you take right now?\n\nSeven short questions, five minutes. Alone, with a friend or with a group.';
    const share = 'https://t.me/share/url?url=' + encodeURIComponent(page) + '&text=' + encodeURIComponent('News from the future: «' + n + '». Imagine that in ten years everyone lives like this. Answer these questions and let\'s compare.');
    return { text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: kb([
      [{ text: 'Answer the questions', web_app: { url: page } }],
      [{ text: 'Ask a friend', url: share }, { text: 'How we know this', url: s.u_en || s.u }],
    ]) };
  }
  const text = `<b>${title}</b>\n\nЭто уже происходит в мире, но пока редко:\n<b>${esc(s.n)}</b>\n${esc(s.p)}\n\n` +
    'Представь, что через десять лет так живут все. Как будет выглядеть обычный день? Что в этом хорошего, а что настораживает? Какой маленький шаг можно сделать уже сейчас?\n\nСемь коротких вопросов, пять минут. Можно одному, с другом или компанией.';
  const share = 'https://t.me/share/url?url=' + encodeURIComponent(page) + '&text=' + encodeURIComponent('Новость из будущего: «' + s.n + '». Представь, что через десять лет так живут все. Ответь на эти вопросы — сравним.');
  return { text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: kb([
    [{ text: 'Ответить на вопросы', web_app: { url: page } }],
    [{ text: 'Спросить друга', url: share }, { text: 'Откуда это известно', url: s.u }],
  ]) };
}

// через неделю спрашиваем про рычаг (только тех, кто разбирал сигнал в Telegram)
async function sendLevers(env) {
  await initDb(env);
  const r = await env.DB.prepare("SELECT id, s, tg, a FROM inv WHERE tg IS NOT NULL AND rem = 0 AND hidden = 0 AND ts <= ? LIMIT 30").bind(Date.now() - 7 * 86400000).all();
  const all = r.results.length ? await getSignals() : [];
  for (const x of r.results) {
    await env.DB.prepare('UPDATE inv SET rem = 1 WHERE id = ?').bind(x.id).run();
    const lever = (JSON.parse(x.a || '{}').lever || '').trim();
    if (!lever) continue;
    const s = all.find(y => y.id === x.s);
    const L = await userLang(env, x.tg);
    const text = isEn(L)
      ? `A week ago, after the news from the future${s ? ' «' + (s.n_en || s.n) + '»' : ''}, your step was:\n\n«${lever}»\n\nIs it working?`
      : `Неделю назад, после новости из будущего${s ? ' «' + s.n + '»' : ''}, твой шаг был такой:\n\n«${lever}»\n\nПолучается?`;
    await tg(env, 'sendMessage', { chat_id: x.tg, text, reply_markup: kb([[{ text: tr(L, 'Да, делаю', 'Yes, I\'m doing it'), callback_data: 'l:y:' + x.id }, { text: tr(L, 'Пока нет', 'Not yet'), callback_data: 'l:n:' + x.id }]]) });
  }
}

// ---------- входящие сообщения ----------
async function onMessage(env, m) {
  const chat = m.chat.id;
  if (m.chat.type !== 'private') return;
  const text = (m.text || '').trim();
  const cmd = text.split(/[\s@]/)[0].toLowerCase();

  if (cmd === '/start') {
    // сначала выбор языка; метку из ссылки (?start=...) держим до выбора
    const pl = text.split(' ')[1] || '';
    await env.BOT.put('st:' + chat, JSON.stringify({ pl, name: (m.from && m.from.first_name) || '' }), { expirationTtl: 86400 });
    // подписываем сразу (язык по Telegram), кнопка выбора языка его уточнит
    if (!(await getUser(env, chat))) await putUser(env, chat, { t: Date.now(), off: false, lang: /^(ru|uk|be|kk)/.test((m.from && m.from.language_code) || 'ru') ? 'ru' : 'en' }, { name: (m.from && m.from.first_name) || '', src: pl });
    return tg(env, 'sendMessage', { chat_id: chat, text: 'Выбери язык · Choose your language', reply_markup: kb([[{ text: 'Русский', callback_data: 'lang:ru' }, { text: 'English', callback_data: 'lang:en' }]]) });
  }
  if (cmd === '/language' || cmd === '/lang' || text === 'Язык' || text === 'Language') {
    return tg(env, 'sendMessage', { chat_id: chat, text: 'Выбери язык · Choose your language', reply_markup: kb([[{ text: 'Русский', callback_data: 'setlang:ru' }, { text: 'English', callback_data: 'setlang:en' }]]) });
  }
  const L = await userLang(env, chat);
  if (cmd === '/play') return tg(env, 'sendMessage', { chat_id: chat, ...(await startMsg(L)) });
  if (cmd === '/vopros') return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Вопрос из будущего: один вопрос о жизни через десять лет и четыре ответа, которые уже появляются в мире. Выбери свой и спроси друга.', 'A question from the future: one question about life in ten years and four answers that are already appearing in the world. Pick yours and ask a friend.'), reply_markup: kb([[{ text: tr(L, 'Выбрать вопрос', 'Choose a question'), web_app: { url: W(VOPROS, L) } }]]) });
  if (cmd === '/miry') return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Миры 2036: шестнадцать сценариев будущего — четыре мира Декодера и двенадцать больших сдвигов. Выбери мир, ответь на пару вопросов и узнай, кто ты в нём и с какого шага начать. Потом позови близкого сравнить.', 'Worlds 2036: sixteen future scenarios — the four Decoder worlds and twelve big shifts. Pick a world, answer a couple of questions and find out who you are in it and where to start. Then invite someone close to compare.'), reply_markup: kb([[{ text: tr(L, 'Открыть миры', 'Open the worlds'), web_app: { url: W(MIRY, L) } }]]) });
  if (cmd === '/zerkalo') return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Зазеркалье: тренажёр, где ты переворачиваешь привычные мысли вроде «время — деньги» или «диплом — значит знает». Вспомни, когда это было правдой, переверни и спроси друга.', 'Looking-glass: a trainer where you flip familiar ideas like «time is money» or «a diploma means they know». Remember when it was true, flip it and ask a friend.'), reply_markup: kb([[{ text: tr(L, 'Перевернуть мысль', 'Flip an idea'), web_app: { url: W(ZERKALO, L) } }]]) });
  if (cmd === '/pismo') return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Письмо себе из 2036 года. Бот пришлёт его в день, который ты выберешь. Письмо видишь только ты.', 'A letter to yourself from 2036. The bot will send it on the day you choose. Only you see the letter.'), reply_markup: kb([[{ text: tr(L, 'Написать письмо', 'Write a letter'), web_app: { url: W(PISMO, L) } }]]) });
  if (cmd === '/melochi') return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Будущее в мелочах: вспомни свой последний выбор, загляни в 2036-й и угадай, что уже было десять лет назад.', 'Future in small things: remember your last choice, look into 2036 and guess what already existed ten years ago.'), reply_markup: kb([[{ text: tr(L, 'Играть', 'Play'), web_app: { url: W(MELOCHI, L) } }]]) });
  if (cmd === '/method' || text === 'Про метод' || text === 'About the method') return tg(env, 'sendMessage', { chat_id: chat, text: APPROACH(L), parse_mode: 'HTML', reply_markup: kb([[{ text: tr(L, 'Четыре логики и манифест подробно', 'The four logics and the manifesto in detail'), web_app: { url: W(GAME + '?v=logics', L) } }], [isEn(L) ? { text: 'Online lab', url: LAB_EN } : { text: 'Лаборатория «Архитектура человека»', url: LAB }]]) });
  if (cmd === '/help' || text === 'Что здесь есть' || text === 'What\'s here') return tg(env, 'sendMessage', { chat_id: chat, text: HELP(L), parse_mode: 'HTML', reply_markup: KEYBOARD(chat, L) });
  if (cmd === '/lab' || text === 'Лаборатория' || text === 'Online lab') return tg(env, 'sendMessage', { chat_id: chat, text: LAB_TEXT(L), parse_mode: 'HTML', reply_markup: labButtons(L) });
  if (cmd === '/id') return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Твой id: ', 'Your id: ') + chat });
  if (cmd === '/signal') {
    const all = await getSignals();
    if (!all.length) return;
    const s = all[Math.floor(Math.random() * all.length)];
    return tg(env, 'sendMessage', { chat_id: chat, ...signalMsg(s, tr(L, 'Новость из будущего', 'News from the future'), L) });
  }
  if (cmd === '/stop') {
    const u = await getUser(env, chat);
    if (u) await putUser(env, chat, { ...u, off: true });
    return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Готово, больше не пишу. Вернуться — /start.', 'Done, I won\'t write anymore. To come back — /start.') });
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
      const r = await env.DB.prepare('SELECT rowid n, s, a FROM inv WHERE hidden = 0 ORDER BY ts DESC LIMIT 15').all();
      const lines = r.results.map(x => { const a = JSON.parse(x.a || '{}'); return `#${x.n} · ${x.s}\nнормой станет: ${a.norm || '—'}\nзабирает: ${a.take || '—'}\nрычаг: ${a.lever || '—'}`; });
      return tg(env, 'sendMessage', { chat_id: chat, text: lines.length ? 'Расследования сигналов (скрыть из общих ответов: /hide номер):\n\n' + lines.join('\n\n') : 'Протоколов пока нет.' });
    }
    if (cmd === '/hide') {
      await initDb(env);
      const n = parseInt(text.split(' ')[1], 10);
      if (n) await env.DB.prepare('UPDATE inv SET hidden = 1 WHERE rowid = ?').bind(n).run();
      return tg(env, 'sendMessage', { chat_id: chat, text: n ? 'Скрыто: #' + n + '.' : 'Напиши номер: /hide 12' });
    }
    if (cmd === '/notes') {
      await initDb(env);
      const r = await env.DB.prepare('SELECT ts, s, t FROM notes ORDER BY ts DESC LIMIT 15').all();
      const lines = r.results.map(x => `${new Date(x.ts).toISOString().slice(0, 10)} · ${x.s}\n${x.t}`);
      return tg(env, 'sendMessage', { chat_id: chat, text: lines.length ? 'Последние наблюдения игроков:\n\n' + lines.join('\n\n') : 'Наблюдений пока нет.' });
    }
    if (cmd === '/dubli') return tg(env, 'sendMessage', { chat_id: chat, text: await removeDups(env) });
    if (cmd === '/otzyv_test') return tg(env, 'sendMessage', { chat_id: chat, ...fbMsg(L) });
    if (cmd === '/otzyv_all') {
      await addJob(env, { kind: 'fb', admin: chat });
      return tg(env, 'sendMessage', { chat_id: chat, text: 'Просьба об отзыве поставлена в очередь. Начнётся в течение 5 минут, по 40 человек за раз. Ответы буду пересылать сюда, все сразу — /otzyvy.' });
    }
    if (cmd === '/otzyvy') {
      await initDb(env);
      const c = await env.DB.prepare('SELECT r, COUNT(*) k FROM fb GROUP BY r').all();
      const cnt = c.results.map(x => `${FB_RATE[x.r] || x.r}: ${x.k}`).join(' · ') || 'пока нет';
      const r = await env.DB.prepare("SELECT ts, r, t FROM fb WHERE t IS NOT NULL AND t != '' ORDER BY ts DESC LIMIT 20").all();
      const lines = r.results.map(x => `${new Date(x.ts).toISOString().slice(0, 10)} · ${FB_RATE[x.r] || '—'}\n${x.t}`);
      return tg(env, 'sendMessage', { chat_id: chat, text: `Отзывы о боте\n${cnt}\n\n` + (lines.join('\n\n') || 'Текстовых отзывов пока нет.') });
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

  if (text && !text.startsWith('/') && await env.BOT.get('fbw:' + chat)) {
    await initDb(env);
    const body = text.slice(0, 3000);
    await env.DB.prepare("INSERT INTO fb (u, ts, r, t) VALUES (?, ?, '0', ?) ON CONFLICT(u) DO UPDATE SET t = CASE WHEN fb.t IS NULL OR fb.t = '' THEN excluded.t ELSE fb.t || '\n' || excluded.t END, ts = excluded.ts").bind(await fbKey(chat), Date.now(), body).run();
    await env.BOT.delete('fbw:' + chat);
    const rr = await env.DB.prepare('SELECT r FROM fb WHERE u = ?').bind(await fbKey(chat)).first();
    const rate = rr && rr.r && rr.r !== '0' ? FB_RATE[rr.r] : 'без оценки';
    await notifyAdmins(env, `Новый отзыв о боте (анонимно). Оценка: ${rate}\n\n${body}`);
    return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Спасибо, дошло! Это правда помогает сделать бота лучше.', 'Thank you, got it! This really helps make the bot better.'), reply_markup: KEYBOARD(chat, L) });
  }

  return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Все игры — на кнопках внизу, под полем ввода. Что здесь есть и что приходит — /help.', 'All the games are on the buttons at the bottom, under the input field. What\'s here and what you\'ll receive — /help.'), reply_markup: KEYBOARD(chat, L) });
}

// приветствие после выбора языка
async function welcome(env, chat, L, st, from) {
  const u = await getUser(env, chat);
  const t = u && !u.off ? u.t : Date.now();
  await putUser(env, chat, { t, off: false, lang: L }, { name: st.name || (from && from.first_name) || '', src: st.pl || '' });
  const ph = await tg(env, 'sendPhoto', { chat_id: chat, photo: PHOTO, caption: WELCOME(L), parse_mode: 'HTML', reply_markup: KEYBOARD(chat, L) });
  if (!ph.ok) await tg(env, 'sendMessage', { chat_id: chat, text: WELCOME(L), parse_mode: 'HTML', reply_markup: KEYBOARD(chat, L) });
  await tg(env, 'sendMessage', { chat_id: chat, text: APPROACH(L), parse_mode: 'HTML', reply_markup: kb([[{ text: tr(L, 'Четыре логики и манифест подробно', 'The four logics and the manifesto in detail'), web_app: { url: W(GAME + '?v=logics', L) } }]]) });
  await tg(env, 'sendMessage', { chat_id: chat, ...(await startMsg(L)) });
  const pl = st.pl || '';
  if (pl.startsWith('L_')) {
    await initDb(env);
    const k = pl.slice(2).replace(/[^a-z0-9]/g, '');
    const l = await env.DB.prepare('SELECT due FROM letters WHERE k = ?').bind(k).first();
    if (l) {
      await env.DB.prepare('UPDATE letters SET tg = ? WHERE k = ? AND tg IS NULL').bind(String(chat), k).run();
      const d = new Date(l.due).toLocaleDateString(isEn(L) ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '');
      await tg(env, 'sendMessage', { chat_id: chat, text: tr(L, `Письмо себе из 2036 сохранено. Пришлю его ${d}.`, `Your letter from 2036 is saved. I\'ll send it on ${d}.`) });
    }
  }
}

async function onCallback(env, cq) {
  const chat = cq.message && cq.message.chat.id, d = cq.data || '';
  if (d.startsWith('lang:') && chat) {
    const L = d.slice(5) === 'en' ? 'en' : 'ru';
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id });
    const st = JSON.parse((await env.BOT.get('st:' + chat)) || '{}');
    await env.BOT.delete('st:' + chat);
    return welcome(env, chat, L, st, cq.from);
  }
  if (d.startsWith('setlang:') && chat) {
    const L = d.slice(8) === 'en' ? 'en' : 'ru';
    const u = await getUser(env, chat);
    await putUser(env, chat, { ...(u || { t: Date.now(), off: false }), lang: L }, {});
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id });
    return tg(env, 'sendMessage', { chat_id: chat, text: tr(L, 'Готово, теперь по-русски.', 'Done, English from now on.'), reply_markup: KEYBOARD(chat, L) });
  }
  const L = chat ? await userLang(env, chat) : 'ru';
  if (d.startsWith('l:') && chat) {
    const [, v, id] = d.split(':');
    await initDb(env);
    await env.DB.prepare('UPDATE inv SET rem = ? WHERE id = ? AND tg = ?').bind(v === 'y' ? 2 : 3, clean(id, 20), String(chat)).run();
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id });
    const text = isEn(L)
      ? (v === 'y' ? 'Great! So a piece of the future is already coming together. /signal sends new news from the future.' : 'That happens: often the step is too big. Try making it smaller: what can you do in ten minutes this week? Or take new news from the future: /signal')
      : v === 'y'
      ? 'Здорово! Значит, кусочек будущего уже складывается. Новую новость из будущего пришлёт /signal, а в понедельник придёт новость недели.'
      : 'Так бывает: часто шаг слишком большой. Попробуй уменьшить его — что можно сделать за десять минут на этой неделе? Или возьми новую новость из будущего: /signal';
    return tg(env, 'sendMessage', { chat_id: chat, text });
  }
  if (d.startsWith('fb:') && chat) {
    const v = d.slice(3);
    await initDb(env);
    await env.DB.prepare('INSERT INTO fb (u, ts, r) VALUES (?, ?, ?) ON CONFLICT(u) DO UPDATE SET r = excluded.r, ts = excluded.ts').bind(await fbKey(chat), Date.now(), FB_RATE[v] ? v : '0').run();
    await env.BOT.put('fbw:' + chat, '1', { expirationTtl: 3 * 86400 });
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: tr(L, 'Спасибо!', 'Thank you!') });
    if (v !== '0') await notifyAdmins(env, `Оценка бота (анонимно${isEn(L) ? ', EN' : ''}): ${FB_RATE[v]}`);
    return tg(env, 'sendMessage', { chat_id: chat, text: isEn(L)
      ? (v === '0' ? 'Write in one message, I\'m reading.' : 'Thank you! And if you feel like it, write a few words in one message: what caught you, what was unclear, what\'s missing.')
      : (v === '0' ? 'Пиши одним сообщением, я читаю.' : 'Спасибо! А если хочется, напиши одним сообщением пару слов: что зацепило, что было непонятно, чего не хватает.') });
  }
  await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id });
}

// ---------- картинка из мини-приложения ----------
// Проверяем подпись Telegram (initData), чтобы картинку можно было отправить только самому себе.
async function tgUser(env, initData) {
  const p = new URLSearchParams(initData || ''), hash = p.get('hash');
  if (!hash) return null;
  p.delete('hash');
  const check = [...p.entries()].sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => k + '=' + v).join('\n');
  const enc = new TextEncoder();
  const hmac = async (key, data) => new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), enc.encode(data)));
  const secret = await hmac(enc.encode('WebAppData'), env.BOT_TOKEN);
  const sig = [...await hmac(secret, check)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (sig !== hash) return null;
  if (Date.now() / 1000 - Number(p.get('auth_date') || 0) > 86400) return null;
  try { return JSON.parse(p.get('user')).id; } catch (e) { return null; }
}
// PDF «Миров 2036» → в личку (в Telegram на телефоне скачивание не работает). Не храним.
async function sendDoc(env, raw) {
  const b = JSON.parse(raw.slice(0, 9000000));
  const id = await tgUser(env, b.init);
  if (!id) return { ok: false, why: 'auth' };
  const m = /^data:application\/pdf;(?:filename=[^;]*;)?base64,(.+)$/.exec(b.pdf || '');
  if (!m) return { ok: false, why: 'pdf' };
  const bytes = Uint8Array.from(atob(m[1]), c => c.charCodeAt(0));
  const fd = new FormData();
  fd.append('chat_id', String(id));
  fd.append('caption', clean(b.cap || '', 900));
  fd.append('document', new Blob([bytes], { type: 'application/pdf' }), clean(b.name || 'miry-2036.pdf', 80).replace(/[\\/]/g, '-'));
  const r = await (await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendDocument`, { method: 'POST', body: fd })).json();
  return { ok: !!r.ok };
}
async function sendPic(env, raw) {
  const b = JSON.parse(raw.slice(0, 4500000));
  const id = await tgUser(env, b.init);
  if (!id) return { ok: false, why: 'auth' };
  const m = /^data:image\/(png|jpeg);base64,(.+)$/.exec(b.img || '');
  if (!m) return { ok: false, why: 'img' };
  const bytes = Uint8Array.from(atob(m[2]), c => c.charCodeAt(0));
  const fd = new FormData();
  fd.append('chat_id', String(id));
  fd.append('caption', clean(b.cap || '', 900));
  fd.append('photo', new Blob([bytes], { type: 'image/' + m[1] }), 'pic.' + (m[1] === 'png' ? 'png' : 'jpg'));
  const r = await (await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendPhoto`, { method: 'POST', body: fd })).json();
  return { ok: !!r.ok };
}

// ---------- «Мой проект 2036»: сверка с близким ----------
// Человек в Telegram делится своим путём: запоминаем только связку «метка → его чат» (на 60 дней, без имени и ответов).
// Когда близкий проходит тот же проект по ссылке, бот присылает автору процент совпадения и кнопку со сверкой.
async function pairNew(env, raw) {
  const b = JSON.parse(raw.slice(0, 20000));
  const id = await tgUser(env, b.init);
  if (!id) return { ok: false };
  const t = crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  await env.BOT.put('pair:' + t, JSON.stringify({ c: String(id), n: 0 }), { expirationTtl: 60 * 86400 });
  return { ok: true, t };
}
async function pairDone(env, raw) {
  const b = JSON.parse(raw.slice(0, 20000));
  const t = String(b.t || '').replace(/[^a-f0-9]/g, '');
  const v = t && await env.BOT.get('pair:' + t);
  if (!v) return { ok: false };
  const P = JSON.parse(v);
  if (P.n >= 20) return { ok: false }; // одна ссылка — не больше 20 сверок
  const link = String(b.url || '');
  if (!/^https:\/\/lab\.futuredecoder\.org\/2036\/\?[\w=&%.\-]+$/.test(link) || link.length > 3500) return { ok: false };
  const en = b.lang === 'en', who = clean(b.n, 30).trim(), pct = Math.max(0, Math.min(100, parseInt(b.pct, 10) || 0));
  const text = en
    ? `${who || 'Someone close to you'} went through your project «${clean(b.title, 120)}». Match: ${pct}%.`
    : `Твой проект «${clean(b.title, 120)}» прошёл ещё один человек${who ? ': ' + who : ''}. Совпадение: ${pct}%.`;
  const r = await tg(env, 'sendMessage', { chat_id: P.c, text, reply_markup: kb([[{ text: en ? 'See where we differ' : 'Посмотреть, где мы расходимся', web_app: { url: link } }]]) });
  P.n++;
  await env.BOT.put('pair:' + t, JSON.stringify(P), { expirationTtl: 60 * 86400 });
  return { ok: !!r.ok };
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
  try {
  while (budget > 0) {
    const l = await env.BOT.list({ prefix: 'u:', cursor: job.cursor || undefined, limit: Math.min(budget, PAGE) });
    for (const k of l.keys) {
      try { // ошибка на одном человеке не должна обрывать рассылку и запускать её заново
      const meta = k.metadata || {};
      if (meta.off) continue;
      const id = k.name.slice(2);
      const L = langOf(meta);
      let res = null;
      if (job.kind === 'copy') {
        res = await tg(env, 'copyMessage', { chat_id: id, from_chat_id: job.from, message_id: job.mid });
      } else if (['question', 'signal', 'scene'].includes(job.kind)) {
        // недельный ритм — только тем, у кого уже всё открыто (остальным и так каждый день новое)
        if (dayIndex(meta.t, now) > PLAN_END) {
          let msg = null;
          if (job.kind === 'question') {
            const j = extraIndex(dayIndex(meta.t, now), new Date(now).getUTCDay());
            if (j >= 0) { if (!job.extra) job.extra = await getExtra(); const q = job.extra[j]; if (q) msg = questionMsg(0, tr(L, 'Новый вопрос из будущего', 'A new question from the future'), q, L); }
          } else msg = job.kind === 'scene' ? sceneMsg(job.i, L) : signalMsg(job.signal, tr(L, 'Новость из будущего', 'News from the future'), L);
          if (msg) res = await tg(env, 'sendMessage', { chat_id: id, ...msg });
        }
      } else if (job.kind === 'sorry') {
        const d = dayIndex(meta.t, job.day);
        if (d > 0 && PLAN.find(x => x.day === d)) res = await tg(env, 'sendMessage', { chat_id: id, text: SORRY });
      } else if (job.kind === 'fb') {
        res = await tg(env, 'sendMessage', { chat_id: id, ...fbMsg(L) });
      } else if (job.kind === 'drip') {
        const d = dayIndex(meta.t, now);
        const p = d > 0 && PLAN.find(x => x.day === d);
        const msg = p && await planMsg(p, L);
        if (msg) {
          if (job.cnt == null) job.cnt = {};
          if (job.cnt[p.id] == null) job.cnt[p.id] = await answered(env, p);
          const n = job.cnt[p.id];
          if (n >= 3) msg.text += isEn(L) ? `\n\n${n} people have already answered here: afterwards you\'ll see who sees the future the way you do.` : `\n\nЗдесь уже ответили ${people(n)} — потом увидишь, кто видит будущее так же, как ты.`;
          res = await tg(env, 'sendMessage', { chat_id: id, ...msg });
        }
      }
      if (res) {
        budget--;
        if (res.ok) { job.sent++; if (res.result) (job.log = job.log || []).push([id, res.result.message_id]); }
        else if (res.error_code === 403) await putUser(env, id, { ...meta, off: true }); // заблокировал бота
      }
      } catch (e) { console.log('job', job.kind, e.stack); }
    }
    job.cursor = l.list_complete ? null : l.cursor;
    if (l.list_complete) {
      q.shift();
      if (job.log && job.log.length) await env.BOT.put('sent:' + job.at, JSON.stringify({ kind: job.kind, log: job.log }), { expirationTtl: 172800 });
      if (job.admin) await tg(env, 'sendMessage', { chat_id: job.admin, text: `Рассылка закончена. Доставлено: ${job.sent}` });
      break;
    }
    if (!l.keys.length) break;
    await env.BOT.put('jobs', JSON.stringify(q)); // если запуск оборвётся, следующий начнёт отсюда, а не с начала
  }
  } finally {
    await env.BOT.put('jobs', JSON.stringify(q));
  }
}

// дубли рассылок: в каждой рассылке у человека остаётся первое сообщение, остальные удаляются
async function removeDups(env) {
  const logs = [];
  const q = JSON.parse((await env.BOT.get('jobs')) || '[]');
  q.forEach(j => j.log && logs.push({ key: null, job: j }));
  const l = await env.BOT.list({ prefix: 'sent:' });
  for (const k of l.keys) { const v = await env.BOT.get(k.name); if (v) logs.push({ key: k.name, job: JSON.parse(v) }); }
  let removed = 0, left = 0, budget = 35; // лимит запросов за один запуск
  for (const x of logs) {
    const seen = new Set(), keep = [];
    for (const [id, mid] of x.job.log) {
      if (!seen.has(id)) { seen.add(id); keep.push([id, mid]); continue; }
      if (budget > 0) { budget--; await tg(env, 'deleteMessage', { chat_id: id, message_id: mid }); removed++; }
      else { keep.push([id, mid]); left++; }
    }
    x.job.log = keep;
    if (x.key) await env.BOT.put(x.key, JSON.stringify(x.job), { expirationTtl: 172800 });
  }
  if (logs.some(x => !x.key)) await env.BOT.put('jobs', JSON.stringify(q));
  return removed || left ? `Удалено повторов: ${removed}.` + (left ? ` Осталось ещё ${left}: отправь /dubli ещё раз.` : '') : 'Повторов не нашлось.';
}

// разовое извинение за утренние повторы 12 декабря: только тем, кому в этот день пришла рассылка
const SORRY = 'Утром бота заело, и он прислал одно и то же несколько раз. Извини, уже починили.';
async function sorryOnce(env) {
  if (await env.BOT.get('sorry-2026-12-12')) return;
  await env.BOT.put('sorry-2026-12-12', '1');
  await addJob(env, { kind: 'sorry', day: Date.UTC(2026, 11, 12, 12) });
}

async function daily(env) {
  await addJob(env, { kind: 'drip' });
  const now = new Date(), wd = now.getUTCDay(), week = Math.floor(now.getTime() / (7 * 86400000));
  if (wd === 3) await addJob(env, { kind: 'question', i: week });                 // среда — вопрос другу
  if (wd === 4) {                                                                  // четверг — новость из будущего
    const all = await getSignals();
    if (all.length) await addJob(env, { kind: 'signal', signal: all[(20 + week) % all.length] });
  }
  if (wd === 6) await addJob(env, { kind: 'scene', i: week });                    // суббота — сценка «Мелочей»
  await sendLetters(env);
  await sendLevers(env);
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
    env.DB.prepare('CREATE TABLE IF NOT EXISTS fb (u TEXT PRIMARY KEY, ts INTEGER, r TEXT, t TEXT)'),
    env.DB.prepare('CREATE TABLE IF NOT EXISTS inv (id TEXT PRIMARY KEY, ts INTEGER, s TEXT, L TEXT, sp TEXT, j INTEGER, m TEXT, u TEXT, tg TEXT, a TEXT, hidden INTEGER, rem INTEGER)'),
  ]);
  dbReady = true;
}
const GAMES = { p2036: ['open', 'dream', 'finish', 'own', 'ownfin', 'share', 'friend', 'compare', 'edit'], melochi: ['open', 'start', 'finish'], polotno: ['open', 'q', 'duel', 'duelans', 'dil', 'signal'], vopros: ['open', 'q', 'pick', 'share', 'friend', 'compare'], pismo: ['open', 'write', 'save', 'img'], zerkalo: ['open', 'm', 'flip', 'pick', 'share'], miry: ['open', 'w', 'type', 'pdf', 'say', 'share', 'friend'], signal: ['open', 'start', 'hint', 'finish', 'share', 'copy', 'compare'] };
const EV_RU = { m: 'открыли мысль', flip: 'перевернули мысль', open: 'открыли', dream: 'выбрали мечту', finish: 'дошли до результата', share: 'позвали близкого', friend: 'пришли по приглашению', compare: 'сравнили пути', edit: 'поправили слои', own: 'начали свой проект', ownfin: 'собрали свой проект', start: 'начали сценку', q: 'открыли вопрос', duel: 'вызвали друга на дуэль', duelans: 'ответили на дуэль', dil: 'играли в дилеммы', signal: 'открыли сигнал дня', pick: 'выбрали ответ', write: 'собрали письмо', save: 'отправили письмо себе в будущее', img: 'сохранили письмо картинкой', hint: 'подсмотрели подсказки с игр', copy: 'скопировали протокол', w: 'открыли мир', type: 'получили результат', pdf: 'сохранили PDF', say: 'слушали вслух' };
const clean = (x, n) => String(x == null ? '' : x).slice(0, n);

async function gameStats(env) {
  await initDb(env);
  const week = Date.now() - 7 * 86400000;
  const r = await env.DB.prepare('SELECT g, e, COUNT(*) c, COUNT(DISTINCT u) uu, SUM(ts > ?) w FROM ev GROUP BY g, e').bind(week).all();
  const v = await env.DB.prepare('SELECT COUNT(*) c FROM votes').first();
  const nt = await env.DB.prepare('SELECT COUNT(*) c FROM notes').first();
  const iv = await env.DB.prepare("SELECT COUNT(*) c, SUM(rem = 2) y, SUM(rem = 3) n FROM inv").first();
  const by = {};
  r.results.forEach(x => { (by[x.g] = by[x.g] || {})[x.e] = x; });
  const block = (g, title) => {
    const rows = GAMES[g].filter(e => by[g] && by[g][e]).map(e => `${EV_RU[e]}: ${by[g][e].uu} чел. (за 7 дней событий: ${by[g][e].w})`);
    return `\n\n${title}\n` + (rows.length ? rows.join('\n') : 'пока никого');
  };
  return block('p2036', 'Мой проект 2036') + block('melochi', 'Будущее в мелочах') + block('vopros', 'Вопрос другу') + block('pismo', 'Письмо себе') + block('zerkalo', 'Зазеркалье') + block('miry', 'Миры 2036') + block('signal', 'Новость из будущего (сигнал)') + `\nпротоколов: ${iv.c} (смотреть — /arts)\nрычаг через неделю: двигают ${iv.y || 0} · пока нет ${iv.n || 0}` + `\n\nответов в общий опрос «мелочей»: ${v.c}\nнаблюдений: ${nt.c} (смотреть — /notes)`;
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
    const k = clean(body.k, 40).replace(/[^a-z0-9]/g, ''), t = clean(body.t, 3000).trim(), m = body.m === 12 ? 12 : 6;
    // день доставки: свой (от недели до конца 2036 года) или через m месяцев
    const due = Math.min(Math.max(Number(body.due) || now + m * 30 * 86400000, now + 7 * 86400000), Date.UTC(2036, 11, 31, 12));
    if (!k || !t) return;
    let tgid = String(body.tg || '').replace(/\D/g, '');
    if (tgid && !(await getUser(env, tgid))) tgid = '';
    await env.DB.prepare('INSERT OR IGNORE INTO letters VALUES (?, ?, ?, ?, ?, 0)').bind(k, tgid || null, t, due, now).run();
  } else if (path === '/note') {
    const t = clean(body.t, 300).trim();
    if (t) await env.DB.prepare('INSERT INTO notes VALUES (?, ?, ?, ?)').bind(now, clean(body.s, 20), u, t).run();
  }
}

// протоколы расследования сигналов: сохранить, показать чужие ответы, показать протокол друга
const INV_KEYS = ['feel', 'clue', 'norm', 'change', 'plus', 'minus', 'take', 'joker', 'lever'];
async function inv(env, req, url) {
  await initDb(env);
  if (req.method === 'POST') {
    const b = JSON.parse((await req.text()).slice(0, 8000));
    const u = clean(b.u, 40), s = clean(b.s, 30).replace(/[^a-z0-9-]/g, '');
    if (!u || !s) return {};
    const a = {};
    INV_KEYS.forEach(k => { const v = clean((b.a || {})[k], 300).trim(); if (v) a[k] = v; });
    let tgid = String(b.tg || '').replace(/\D/g, '');
    if (tgid && !(await getUser(env, tgid))) tgid = '';
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await env.DB.prepare('INSERT INTO inv VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)').bind(id, Date.now(), s, clean(b.L, 2), clean(b.sp, 12), b.j | 0, clean(b.m, 6), u, tgid || null, JSON.stringify(a)).run();
    return { id };
  }
  const id = (url.searchParams.get('id') || '').replace(/[^a-z0-9]/g, '');
  if (id) {
    const x = await env.DB.prepare('SELECT a FROM inv WHERE id = ? AND hidden = 0').bind(id).first();
    if (!x) return {};
    const a = JSON.parse(x.a || '{}');
    return { a: { norm: a.norm || '', take: a.take || '', lever: a.lever || '' } };
  }
  const s = clean(url.searchParams.get('s'), 30), u = clean(url.searchParams.get('u'), 40);
  const r = await env.DB.prepare('SELECT a FROM inv WHERE s = ? AND u != ? AND hidden = 0 ORDER BY ts DESC LIMIT 10').bind(s, u).all();
  return { items: r.results.map(x => { const a = JSON.parse(x.a || '{}'); return { norm: a.norm || '', take: a.take || '' }; }) };
}

// «Так видишь не ты один»: сколько других людей выбрали то же самое (себя не считаем)
async function same(env, url) {
  await initDb(env);
  const g = url.searchParams.get('g'), k = clean(url.searchParams.get('k'), 40), u = clean(url.searchParams.get('u'), 40) || '-';
  const one = async (q, ...a) => ((await env.DB.prepare(q).bind(...a).first()) || {}).n || 0;
  if (g === 'vopros') return { n: await one("SELECT COUNT(DISTINCT u) n FROM ev WHERE g = 'vopros' AND e = 'pick' AND s = ? AND u != ?", k, u) };
  if (g === 'p2036') return { n: await one("SELECT COUNT(DISTINCT u) n FROM ev WHERE g = 'p2036' AND e = 'dream' AND s = ? AND u != ?", k, u) };
  if (g === 'own') return { n: await one("SELECT COUNT(DISTINCT u) n FROM ev WHERE g = 'p2036' AND e = 'ownfin' AND s = ? AND u != ?", k, u) };
  if (g === 'signal') return { n: await one('SELECT COUNT(DISTINCT u) n FROM inv WHERE s = ? AND u != ? AND hidden = 0', k, u) };
  if (g === 'miry') return { n: await one("SELECT COUNT(DISTINCT u) n FROM ev WHERE g = 'miry' AND e = 'type' AND s = ? AND u != ?", k, u) };
  if (g === 'pismo') return { n: Math.max(0, (await one('SELECT COUNT(*) n FROM letters')) - 1) };
  if (g === 'melochi') {
    const [s, w] = k.split('.'), r = await env.DB.prepare('SELECT p FROM votes WHERE s = ? AND u != ?').bind(s, u).all();
    return { n: r.results.filter(x => String(JSON.parse(x.p)[2]) === w).length };
  }
  return { n: 0 };
}
// сколько людей уже ответили — для ежедневных сообщений бота
async function answered(env, p) {
  try {
    await initDb(env);
    const one = async (q, ...a) => ((await env.DB.prepare(q).bind(...a).first()) || {}).n || 0;
    if (p.t === 'm') return one('SELECT COUNT(*) n FROM votes WHERE s = ?', p.id);
    if (p.t === 'v') return one("SELECT COUNT(DISTINCT u) n FROM ev WHERE g = 'vopros' AND e = 'pick' AND s LIKE ?", p.id + '.%');
    if (p.t === 's') return one("SELECT COUNT(DISTINCT u) n FROM ev WHERE g = 'p2036' AND e = 'dream' AND s LIKE ?", p.id + '-%');
  } catch (e) {}
  return 0;
}
const people = n => n + ' ' + (n % 10 === 1 && n % 100 !== 11 ? 'человек' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'человека' : 'человек');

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
    const L = await userLang(env, l.tg);
    const d = new Date(l.ts).toLocaleDateString(isEn(L) ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }).replace(' г.', '');
    const text = isEn(L)
      ? `A letter to you from 2036. You wrote it here on ${d}:\n\n${l.t}\n\nWhat of this has already started coming true? And what do you want to change?`
      : `Письмо тебе из 2036 года. Оно написано здесь ${d}:\n\n${l.t}\n\nЧто из этого уже начало сбываться? А что хочется поменять?`;
    await tg(env, 'sendMessage', { chat_id: l.tg, text, reply_markup: kb([[{ text: tr(L, 'Написать новое письмо', 'Write a new letter'), web_app: { url: W(PISMO, L) } }], [gameBtn(tr(L, 'Собрать свой проект 2036', 'Build your own project 2036'), '', L)]]) });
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
    { command: 'zerkalo', description: 'Зазеркалье: переверни привычную мысль' },
    { command: 'miry', description: 'Миры 2036: кто ты в будущем' },
    { command: 'signal', description: 'Новость из будущего: 7 вопросов за 5 минут' },
    { command: 'method', description: 'Про метод: четыре логики и манифест' },
    { command: 'lab', description: 'Лаборатория «Архитектура человека»' },
    { command: 'language', description: 'Язык · Language' },
    { command: 'help', description: 'Что здесь есть' },
    { command: 'stop', description: 'Отписаться' },
  ] });
  out.commands_en = await tg(env, 'setMyCommands', { language_code: 'en', commands: [
    { command: 'play', description: 'Lab games' },
    { command: 'melochi', description: 'Future in small things' },
    { command: 'vopros', description: 'A question from the future: ask a friend' },
    { command: 'pismo', description: 'Letter to myself from 2036' },
    { command: 'zerkalo', description: 'Looking-glass: flip a familiar idea' },
    { command: 'miry', description: 'Worlds 2036: who you are in the future' },
    { command: 'signal', description: 'News from the future: 7 questions in 5 minutes' },
    { command: 'method', description: 'About the method: four logics and the manifesto' },
    { command: 'lab', description: 'The online lab' },
    { command: 'language', description: 'Язык · Language' },
    { command: 'help', description: 'What\'s here' },
    { command: 'stop', description: 'Unsubscribe' },
  ] });
  out.short_en = await tg(env, 'setMyShortDescription', { language_code: 'en', short_description: 'Games about the future: design yours instead of guessing it. By Future Decoder.' });
  out.descr_en = await tg(env, 'setMyDescription', { language_code: 'en', description: 'The Future Decoder lab bot. Games about the future: «My project 2036», «Future in small things», «Ask a friend», «Letter to myself from 2036». Share your image of the future with people close to you. Press Start and choose your language.' });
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
    if (req.method === 'GET' && url.pathname === '/same') {
      try { return new Response(JSON.stringify(await same(env, url)), { headers: J }); }
      catch (e) { console.log(e.stack); return new Response('{"n":0}', { headers: J }); }
    }
    if (url.pathname === '/inv') {
      try { return new Response(JSON.stringify(await inv(env, req, url)), { headers: J }); }
      catch (e) { console.log(e.stack); return new Response('{}', { headers: J }); }
    }
    if (req.method === 'POST' && url.pathname === '/doc') {
      try { return new Response(JSON.stringify(await sendDoc(env, await req.text())), { headers: J }); }
      catch (e) { console.log(e.stack); return new Response('{"ok":false}', { headers: J }); }
    }
    if (req.method === 'POST' && (url.pathname === '/pair' || url.pathname === '/pairdone')) {
      try { return new Response(JSON.stringify(await (url.pathname === '/pair' ? pairNew : pairDone)(env, await req.text())), { headers: J }); }
      catch (e) { console.log(e.stack); return new Response('{"ok":false}', { headers: J }); }
    }
    if (req.method === 'POST' && url.pathname === '/pic') {
      // картинка из мини-приложения → в личку человеку (в Telegram на телефоне «Скачать» не работает). Не храним.
      try { return new Response(JSON.stringify(await sendPic(env, await req.text())), { headers: J }); }
      catch (e) { console.log(e.stack); return new Response('{"ok":false}', { headers: J }); }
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
    else {
      // после выкладки один раз обновляем команды и описания бота (в том числе английские)
      if (!(await env.BOT.get('setup-v2'))) { await env.BOT.put('setup-v2', '1'); console.log(JSON.stringify(await setup(env, 'https://futuredecoder-bot.futuredecoder.workers.dev'))); }
      if (Date.now() < Date.UTC(2026, 11, 13)) await sorryOnce(env);
      await runJobs(env);
    }
  },
};
