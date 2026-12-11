// Langue du site choisie par le visiteur (sélecteur de l'en-tête). Le site est en français ; pour une
// autre langue, la page est traduite automatiquement par Google Traduction, chargé seulement dans ce
// cas (aucun appel à Google pour les visiteurs qui restent en français). Le choix est gardé dans le
// cookie « googtrans » (/fr/en), celui que lit Google Traduction : il vaut pour toutes les pages.
import { isLanguage, LANGUAGES, SOURCE_LANGUAGE, type Language } from '../lib/languages';

const COOKIE = 'googtrans';

export function currentLanguage(): Language {
  const match = document.cookie.match(/(?:^|; )googtrans=\/[a-z-]+\/([a-z-]+)/i);
  return match && isLanguage(match[1]) ? match[1] : SOURCE_LANGUAGE;
}

/** Domaines où le cookie peut se trouver (Google le pose parfois sur le domaine parent). */
function cookieDomains(): (string | undefined)[] {
  const host = location.hostname;
  const parts = host.split('.');
  const parent = parts.length > 2 ? '.' + parts.slice(-2).join('.') : '.' + host;
  return [undefined, host, parent];
}

export function setLanguage(lang: Language) {
  for (const domain of cookieDomains()) {
    const d = domain ? `; domain=${domain}` : '';
    document.cookie = `${COOKIE}=; path=/${d}; max-age=0`;
  }
  if (lang !== SOURCE_LANGUAGE) {
    document.cookie = `${COOKIE}=/${SOURCE_LANGUAGE}/${lang}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }
  location.reload();
}

function loadGoogleTranslate() {
  if (document.getElementById('google-translate-script')) return;
  const holder = document.createElement('div');
  holder.id = 'google_translate_element';
  holder.hidden = true;
  document.body.append(holder);
  (window as unknown as Record<string, unknown>).googleTranslateElementInit = () => {
    const g = (window as unknown as { google?: { translate?: { TranslateElement: new (o: object, id: string) => unknown } } }).google;
    if (!g?.translate) return;
    new g.translate.TranslateElement(
      {
        pageLanguage: SOURCE_LANGUAGE,
        includedLanguages: LANGUAGES.map((l) => l.code).filter((c) => c !== SOURCE_LANGUAGE).join(','),
        autoDisplay: false,
      },
      'google_translate_element',
    );
  };
  const script = document.createElement('script');
  script.id = 'google-translate-script';
  script.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
  script.async = true;
  document.head.append(script);
}

/** Sélecteur de langue de l'en-tête, et traduction de la page si une autre langue est choisie. */
export function initTranslation() {
  const lang = currentLanguage();
  document.querySelectorAll<HTMLSelectElement>('[data-lang-select]').forEach((select) => {
    select.value = lang;
    select.addEventListener('change', () => {
      if (isLanguage(select.value) && select.value !== currentLanguage()) setLanguage(select.value);
    });
  });
  document.querySelectorAll<HTMLElement>('[data-lang-code]').forEach((el) => (el.textContent = lang.toUpperCase()));
  if (lang === SOURCE_LANGUAGE) return;
  document.documentElement.classList.add('is-translated');
  loadGoogleTranslate();
}
