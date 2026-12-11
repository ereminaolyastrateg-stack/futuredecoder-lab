// Плашка «бот в Telegram» на страницах игр, открытых в браузере (например, по ссылке от друга).
// Внутри Telegram не показывается. start=from_<игра> — чтобы видеть, откуда пришли.
(function () {
  var T = window.Telegram && window.Telegram.WebApp;
  if (T && T.platform && T.platform !== 'unknown') return;
  function add() {
    var g = (location.pathname.split('/')[1] || 'lab').replace(/[^a-z0-9]/gi, '') || 'lab';
    var a = document.createElement('a');
    a.href = 'https://t.me/futuredecoderlab_bot?start=from_' + g;
    a.target = '_blank'; a.rel = 'noopener';
    a.setAttribute('style', 'position:fixed;left:12px;right:12px;bottom:12px;z-index:50;display:flex;align-items:center;justify-content:space-between;gap:12px;max-width:616px;margin:0 auto;background:#161819;color:#fff;border-radius:16px;padding:12px 16px;font:600 15px/1.3 "Fira Sans",system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 24px rgba(0,0,0,.25)');
    var en = window.FD_EN || new URLSearchParams(location.search).get('lang') === 'en';
    a.innerHTML = en
      ? '<span>The Future Decoder bot in Telegram: something new about the future every day, and someone to discuss it with</span><b style="flex:none;background:#f2b81c;color:#161819;border-radius:10px;padding:8px 12px">Open</b>'
      : '<span>Бот «Декодера будущего» в Telegram: каждый день что-то новое о будущем — и с кем его обсудить</span><b style="flex:none;background:#f2b81c;color:#161819;border-radius:10px;padding:8px 12px">Открыть</b>';
    document.body.appendChild(a);
    document.body.style.paddingBottom = '110px';
  }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
