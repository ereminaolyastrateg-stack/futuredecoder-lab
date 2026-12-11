// Язык игр: ?lang=en (бот добавляет его к ссылкам англоязычных людей). По умолчанию русский.
// t('рус', 'eng') — выбрать строку; withLang(url) — добавить язык к ссылке, которой делятся.
(function () {
  var p = new URLSearchParams(location.search).get('lang');
  var L = p === 'en' ? 'en' : 'ru';
  window.FD_LANG = L;
  window.FD_EN = L === 'en';
  window.t = function (ru, en) { return L === 'en' ? en : ru; };
  window.withLang = function (url) { return L === 'en' ? url + (url.indexOf('?') < 0 ? '?' : '&') + 'lang=en' : url; };
  if (L === 'en') document.documentElement.lang = 'en';
})();
