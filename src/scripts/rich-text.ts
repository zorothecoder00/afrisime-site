// Barre d'outils de mise en forme des zones de texte du back-office, façon traitement de texte :
// gras, italique, souligné, barré, intertitres, listes, citation, lien, et un aperçu du rendu.
// S'applique à chaque <textarea data-rich> (data-rich="article" : intertitres et rendu des articles ;
// data-rich="inline" : textes des pages, sans liste ni citation).
// Le texte reste enregistré en Markdown (src/lib/markdown.ts), affiché mis en forme sur le site.
// Raccourcis : Ctrl+B (gras), Ctrl+I (italique), Ctrl+U (souligné), Ctrl+K (lien).
import { renderInlineText, renderMarkdown, renderRichText } from '../lib/markdown';

type Tool = {
  label: string;
  title: string;
  /** Style du bouton (rendu visuel de l'outil). */
  style?: string;
  run: (area: HTMLTextAreaElement) => void;
  articleOnly?: boolean;
  /** Outil de bloc (liste, citation, intertitre) : absent des textes de pages. */
  block?: boolean;
};

/** Remplace la sélection en gardant l'historique d'annulation (Ctrl+Z) quand le navigateur le permet. */
function replaceSelection(area: HTMLTextAreaElement, text: string, selectStart: number, selectEnd: number) {
  const start = area.selectionStart;
  area.focus();
  const ok = document.execCommand?.('insertText', false, text);
  if (!ok) area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
  area.setSelectionRange(start + selectStart, start + selectEnd);
  area.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Entoure la sélection (ou le mot « texte » à remplacer) de marques, ou les retire si déjà présentes. */
function wrap(marker: string, placeholder = 'texte') {
  return (area: HTMLTextAreaElement) => {
    const { selectionStart: s, selectionEnd: e, value } = area;
    const selected = value.slice(s, e);
    const m = marker.length;
    // Déjà entouré : on retire la mise en forme.
    if (value.slice(s - m, s) === marker && value.slice(e, e + m) === marker) {
      area.setSelectionRange(s - m, e + m);
      replaceSelection(area, selected, 0, selected.length);
      return;
    }
    const inner = selected || placeholder;
    replaceSelection(area, `${marker}${inner}${marker}`, m, m + inner.length);
  };
}

/** Préfixe chaque ligne sélectionnée (listes, citation, intertitres). */
function prefixLines(prefix: (i: number) => string) {
  return (area: HTMLTextAreaElement) => {
    const { value } = area;
    const start = value.lastIndexOf('\n', area.selectionStart - 1) + 1;
    const endIndex = value.indexOf('\n', area.selectionEnd);
    const end = endIndex === -1 ? value.length : endIndex;
    area.setSelectionRange(start, end);
    const lines = value.slice(start, end).split('\n');
    const text = lines.map((line, i) => `${prefix(i)}${line.replace(/^(#{1,3} |[-*] |\d+\. |> )/, '')}`).join('\n');
    replaceSelection(area, text, 0, text.length);
  };
}

function link(area: HTMLTextAreaElement) {
  const url = prompt('Adresse du lien (ex. https://exemple.com ou /boutique) :', 'https://');
  if (!url || url === 'https://') return;
  const selected = area.value.slice(area.selectionStart, area.selectionEnd) || 'texte du lien';
  replaceSelection(area, `[${selected}](${url.trim()})`, 1, 1 + selected.length);
}

const TOOLS: Tool[] = [
  { label: 'G', title: 'Gras (Ctrl+B)', style: 'font-weight:800', run: wrap('**') },
  { label: 'I', title: 'Italique (Ctrl+I)', style: 'font-style:italic;font-family:serif', run: wrap('*') },
  { label: 'S', title: 'Souligné (Ctrl+U)', style: 'text-decoration:underline', run: wrap('++') },
  { label: 'ab', title: 'Barré', style: 'text-decoration:line-through', run: wrap('~~') },
  { label: 'T1', title: 'Intertitre', run: prefixLines(() => '## '), articleOnly: true, block: true },
  { label: 'T2', title: 'Sous-intertitre', run: prefixLines(() => '### '), articleOnly: true, block: true },
  { label: '•', title: 'Liste à puces', run: prefixLines(() => '- '), block: true },
  { label: '1.', title: 'Liste numérotée', run: prefixLines((i) => `${i + 1}. `), block: true },
  { label: '❝', title: 'Citation', run: prefixLines(() => '> '), block: true },
  { label: '🔗', title: 'Lien (Ctrl+K)', run: link },
];

const SHORTCUTS: Record<string, Tool['run']> = { b: wrap('**'), i: wrap('*'), u: wrap('++'), k: link };

function enhance(area: HTMLTextAreaElement) {
  if (area.dataset.richReady) return;
  area.dataset.richReady = '1';
  const article = area.dataset.rich === 'article';
  const inline = area.dataset.rich === 'inline';

  const bar = document.createElement('div');
  bar.className = 'mb-1 flex flex-wrap items-center gap-1 rounded-lg border border-line bg-canvas p-1';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Mise en forme du texte');
  for (const tool of TOOLS.filter((t) => (article || !t.articleOnly) && !(inline && t.block))) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = tool.label;
    button.title = tool.title;
    button.setAttribute('aria-label', tool.title);
    button.className = 'grid h-8 min-w-8 place-items-center rounded-md px-2 text-sm text-ink hover:bg-white hover:shadow-sm';
    if (tool.style) button.setAttribute('style', tool.style);
    // Garde la sélection dans la zone de texte au clic.
    button.addEventListener('mousedown', (e) => e.preventDefault());
    button.addEventListener('click', () => tool.run(area));
    bar.append(button);
  }

  const preview = document.createElement('div');
  preview.className = 'rich-text min-h-24 rounded-xl border border-line bg-white p-4 text-sm';
  preview.hidden = true;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'ml-auto rounded-md px-3 py-1 text-xs font-semibold text-brand-700 hover:bg-white';
  toggle.textContent = 'Aperçu';
  toggle.addEventListener('click', () => {
    const show = preview.hidden === true;
    const render = article ? renderMarkdown : inline ? renderInlineText : renderRichText;
    if (show) preview.innerHTML = render(area.value) || '<p class="text-muted">Rien à afficher.</p>';
    preview.hidden = !show;
    area.hidden = show;
    toggle.textContent = show ? 'Modifier' : 'Aperçu';
    bar.querySelectorAll<HTMLButtonElement>('button:not(:last-child)').forEach((b) => (b.disabled = show));
  });
  bar.append(toggle);

  area.before(bar);
  area.after(preview);
  area.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const run = SHORTCUTS[e.key.toLowerCase()];
    if (!run) return;
    e.preventDefault();
    run(area);
  });
}

export function initRichText(root: ParentNode = document) {
  root.querySelectorAll<HTMLTextAreaElement>('textarea[data-rich]').forEach(enhance);
}
