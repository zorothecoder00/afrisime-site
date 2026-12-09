// Rendu Markdown des textes du back-office (articles, descriptions, FAQ…), saisis avec la barre
// d'outils de mise en forme (src/scripts/rich-text.ts) : **gras**, *italique*, ++souligné++,
// ~~barré~~, intertitres, listes, citations, liens. Le HTML brut est désactivé et les liens
// dangereux (javascript:, data:…) sont refusés : un éditeur ne peut pas injecter de script.
// Module utilisable aussi dans le navigateur (aperçu de l'éditeur).
import MarkdownIt from 'markdown-it';
import ins from 'markdown-it-ins';

function create(breaks: boolean) {
  const md = new MarkdownIt({ html: false, linkify: true, typographer: true, breaks }).use(ins);

  // Liens externes : nouvel onglet, sans transmettre la page d'origine.
  const defaultLink = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const href = String(tokens[idx].attrGet('href') ?? '');
    // Liens visibles partout où le texte est inséré (global.css › .rich-link).
    tokens[idx].attrJoin('class', 'rich-link');
    if (/^https?:\/\//i.test(href)) {
      tokens[idx].attrSet('target', '_blank');
      tokens[idx].attrSet('rel', 'noopener noreferrer');
    }
    return defaultLink(tokens, idx, options, env, self);
  };

  // Images : chargement différé.
  const defaultImage = md.renderer.rules.image!;
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    tokens[idx].attrSet('loading', 'lazy');
    tokens[idx].attrSet('decoding', 'async');
    return defaultImage(tokens, idx, options, env, self);
  };
  return md;
}

/** Articles : un retour à la ligne simple ne coupe pas le paragraphe (Markdown classique). */
const md = create(false);
/** Autres textes (descriptions, réponses, mot de bienvenue…) : chaque retour à la ligne est conservé. */
const mdBreaks = create(true);

export function renderMarkdown(source: string): string {
  return md.render(source ?? '');
}

/** Texte mis en forme d'un champ du back-office autre qu'un article (retours à la ligne conservés). */
export function renderRichText(source: string): string {
  return mdBreaks.render(source ?? '');
}

/**
 * Texte d'une page mis en forme dans « Textes du site » : gras, italique, souligné, barré et liens,
 * sans paragraphe ni liste (le texte s'insère dans la mise en page). Retours à la ligne conservés.
 */
export function renderInlineText(source: string): string {
  return mdBreaks.renderInline(source ?? '');
}

/** Texte brut (pour les extraits et les données structurées). */
export function plainText(source: string, max = 300): string {
  const text = md
    .render(source ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
