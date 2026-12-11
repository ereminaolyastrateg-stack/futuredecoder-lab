// «Своими словами»: в играх с готовыми вариантами человек может поправить любой вариант или написать свой.
// Подключение: <script src="/own.js" data-sel=".answer" data-keep=".logics-card" defer></script>
//   data-sel  — кнопки-варианты (клик по кнопке = выбор);
//   data-keep — блоки, где текст вариантов не подменяем (например, справочник всех логик);
//   data-skip — варианты, которые не трогаем (например, «Не знаю»).
// Логика игры не меняется: свой ответ привязывается к самому близкому варианту, а в результате
// показываются слова человека. Тексты анонимно уходят в бот (/note), их видно по команде /notes.
(function () {
  var me = document.currentScript;
  var SEL = me.getAttribute('data-sel');
  var KEEP = me.getAttribute('data-keep') || '';
  var SKIP = me.getAttribute('data-skip') || '';
  var GAME = (location.pathname.split('/')[1] || 'lab').replace(/[^a-z0-9]/gi, '').slice(0, 10) || 'lab';
  var KEY = 'fd-own-' + GAME;
  var API = 'https://futuredecoder-bot.futuredecoder.workers.dev/note';
  var EN = window.FD_EN || new URLSearchParams(location.search).get('lang') === 'en';
  var T = function (ru, en) { return EN ? en : ru; };
  var map = {};
  try { map = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) {}
  var save = function () { try { localStorage.setItem(KEY, JSON.stringify(map)); } catch (e) {} };
  var norm = function (s) { return (s || '').replace(/\s+/g, ' ').trim(); };

  var css = document.createElement('style');
  css.textContent =
    '.own-open[hidden],.own-box [hidden]{display:none!important}' +
    '.own-open{display:block;width:100%;margin:10px 0 4px;padding:12px 14px;border:2px dashed #b9b2a3;border-radius:14px;background:transparent;font:inherit;font-weight:600;color:#3a3530;cursor:pointer;text-align:left}' +
    '.own-open:hover{border-color:#3a3530}' +
    '.own-box{margin:10px 0 6px;padding:14px;border:2px solid #3a3530;border-radius:14px;background:#fffdf7}' +
    '.own-box p{margin:0 0 8px;font-size:15px;color:#5b544c}' +
    '.own-box textarea{width:100%;box-sizing:border-box;min-height:84px;padding:10px;border:1px solid #cfc7b8;border-radius:10px;font:inherit;font-size:16px;resize:vertical}' +
    '.own-base{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}' +
    '.own-base button{border:1px solid #cfc7b8;background:#fff;border-radius:999px;padding:6px 12px;font:inherit;font-size:14px;cursor:pointer;text-align:left}' +
    '.own-base button.on{background:#3a3530;color:#fff;border-color:#3a3530}' +
    '.own-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}' +
    '.own-row button{padding:10px 16px;border-radius:12px;border:2px solid #3a3530;font:inherit;font-weight:700;cursor:pointer;background:#ffcf2e;color:#2a1f1a}' +
    '.own-row button.alt{background:#fff;font-weight:600}' +
    '.own-hint{font-size:13px!important;color:#8a8278!important;margin-top:8px!important}';
  document.head.appendChild(css);

  function optText(btn) {
    var t = btn.querySelector('.t');
    if (t) return norm(t.textContent);
    var c = btn.cloneNode(true);
    c.querySelectorAll('[aria-hidden],.answer-icon').forEach(function (x) { x.remove(); });
    return norm(c.textContent);
  }

  var made = [];  // [список, кнопка] — чтобы убирать кнопку, когда варианты со страницы исчезли
  function addControls(list) {
    if (made.some(function (m) { return m[0] === list && document.contains(m[1]); })) return;
    var all = Array.prototype.slice.call(list.querySelectorAll(SEL));
    var btns = all.filter(function (b) { return !(SKIP && b.matches(SKIP)) && !/не знаю|не помню|по-другому|don.t know|don.t remember|something else/i.test(optText(b)); });
    if (!btns.length) return;
    var open = document.createElement('button');
    open.type = 'button'; open.className = 'own-open';
    open.textContent = T('✎ Поправить вариант или написать своё', '✎ Edit an option or write your own');
    var anchor = btns[btns.length - 1];
    anchor.parentNode.insertBefore(open, anchor.nextSibling);
    made.push([list, open]);
    open.addEventListener('click', function () {
      open.hidden = true;
      var base = null;
      var box = document.createElement('div');
      box.className = 'own-box';
      box.innerHTML = '<p>' + T('Возьми вариант за основу и поправь его, или напиши своими словами.', 'Take an option as a base and edit it, or write in your own words.') + '</p>' +
        '<div class="own-base"></div><textarea maxlength="300" placeholder="' + T('Как у тебя', 'How it is for you') + '"></textarea>' +
        '<p class="own-hint" hidden>' + T('Отметь, на какой вариант это больше всего похоже: так сработают подсказки и результат.', 'Mark which option this is closest to, so the hints and the result work.') + '</p>' +
        '<div class="own-row"><button type="button" class="own-ok">' + T('Готово', 'Done') + '</button><button type="button" class="alt own-no">' + T('Отмена', 'Cancel') + '</button></div>';
      var chips = box.querySelector('.own-base'), ta = box.querySelector('textarea'), hint = box.querySelector('.own-hint');
      btns.forEach(function (b) {
        var c = document.createElement('button');
        c.type = 'button';
        var tx = optText(b);
        c.textContent = tx.length > 70 ? tx.slice(0, 68) + '…' : tx;
        c.addEventListener('click', function () {
          var was = ta.value.trim();
          chips.querySelectorAll('button').forEach(function (x) { x.classList.remove('on'); });
          c.classList.add('on'); base = b; hint.hidden = true;
          if (!was || btns.some(function (o) { return optText(o) === was; })) ta.value = tx;
          ta.focus();
        });
        chips.appendChild(c);
      });
      open.parentNode.insertBefore(box, open.nextSibling);
      ta.focus();
      box.querySelector('.own-no').addEventListener('click', function () { box.remove(); open.hidden = false; });
      box.querySelector('.own-ok').addEventListener('click', function () {
        var mine = norm(ta.value);
        if (!mine) { ta.focus(); return; }
        if (!base) { hint.hidden = false; hint.scrollIntoView({ block: 'nearest' }); return; }
        var orig = optText(base);
        if (mine !== orig) {
          map[orig] = mine; save();
          try {
            fetch(API, { method: 'POST', mode: 'no-cors', headers: { 'content-type': 'text/plain' },
              body: JSON.stringify({ s: 'own-' + GAME, u: 'own', t: (EN ? '[en] ' : '') + mine + ' ← вместо: ' + orig }) });
          } catch (e) {}
        }
        base.click();
      });
    });
  }

  // в результатах показываем слова человека вместо исходного текста варианта
  function swap(root) {
    var keys = Object.keys(map);
    if (!keys.length) return;
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var n, hit = [];
    while ((n = w.nextNode())) {
      var p = n.parentElement;
      if (!p || p.closest('.own-box,.own-base,script,style,textarea') || (KEEP && p.closest(KEEP))) continue;
      if (SEL && p.closest(SEL)) continue; // сами варианты не трогаем: можно выбрать заново
      var v = n.nodeValue;
      for (var i = 0; i < keys.length; i++) if (keys[i].length > 3 && v.indexOf(keys[i]) >= 0 && v.indexOf(map[keys[i]]) < 0) { hit.push([n, keys[i]]); break; }
    }
    hit.forEach(function (h) { h[0].nodeValue = h[0].nodeValue.split(h[1]).join(map[h[1]]); });
  }

  function scan() {
    made = made.filter(function (m) {
      var alive = document.contains(m[1]) && document.contains(m[0]) && m[0].querySelector(SEL);
      if (!alive) { var nx = m[1].nextSibling; if (nx && nx.classList && nx.classList.contains('own-box')) nx.remove(); m[1].remove(); }
      return alive;
    });
    var seen = [];
    document.querySelectorAll(SEL).forEach(function (b) {
      var l = b.parentElement;
      if (l && seen.indexOf(l) < 0) seen.push(l);
    });
    seen.forEach(addControls);
    swap(document.body);
  }
  var busy = false;
  new MutationObserver(function () {
    if (busy) return; busy = true;
    requestAnimationFrame(function () { scan(); busy = false; });
  }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState !== 'loading') scan(); else document.addEventListener('DOMContentLoaded', scan);
})();
