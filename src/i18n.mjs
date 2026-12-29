// Browser preferences affect only this app. The server uses explicit request
// languages to keep concurrent jobs independent of each other.
const key = 'chat-map-language';
const browser = typeof document !== 'undefined';
let preference = null;
let system = browser ? globalThis.navigator?.language : 'zh';

if (browser) {
  try {
    const saved = localStorage.getItem(key);
    if (saved === 'zh' || saved === 'en') preference = saved;
  } catch {
    /* Restricted iframes can still switch in memory. */
  }
}

export function language() {
  return preference || (/^zh(?:[-_]|$)/i.test(system) ? 'zh' : 'en');
}

export function setHostLocale(locale) {
  if (locale) system = locale;
}

export function setLanguage(lang) {
  if (lang !== 'zh' && lang !== 'en') throw new RangeError('Unsupported language');
  preference = lang;
  if (browser) {
    try {
      localStorage.setItem(key, lang);
    } catch {
      /* Keep this selection for the session. */
    }
  }
}

export function t(zh, en, lang = language()) {
  return lang === 'en' ? en : zh;
}
