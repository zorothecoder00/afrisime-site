// Petits comportements des formulaires du back-office : lignes répétées (formats, caractéristiques,
// liens de menu), confirmation des actions destructives, adresse (slug) déduite du titre.

function slugify(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Renumérote les champs `prefix[i][champ]` d'un conteneur après ajout ou suppression. */
function renumber(container: HTMLElement) {
  const prefix = container.dataset.rows!;
  container.querySelectorAll<HTMLElement>('[data-row]').forEach((row, i) => {
    row.querySelectorAll<HTMLInputElement>('[name]').forEach((input) => {
      input.name = input.name.replace(new RegExp(`^${prefix}\\[\\d+\\]`), `${prefix}[${i}]`);
    });
  });
}

export function initAdminForms(root: ParentNode = document) {
  initBatchUploads(root);
  root.querySelectorAll<HTMLButtonElement>('[data-add-row]').forEach((button) =>
    button.addEventListener('click', () => {
      const container = root.querySelector<HTMLElement>(`[data-rows="${button.dataset.addRow}"]`)!;
      const rows = container.querySelectorAll<HTMLElement>('[data-row]');
      const clone = rows[rows.length - 1].cloneNode(true) as HTMLElement;
      clone.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select, textarea').forEach((input) => {
        if (input instanceof HTMLInputElement && (input.type === 'checkbox' || input.type === 'radio')) input.checked = false;
        else input.value = '';
      });
      container.appendChild(clone);
      renumber(container);
      clone.querySelector<HTMLInputElement>('input')?.focus();
    }),
  );

  root.addEventListener('click', (event) => {
    const target = event.target as HTMLElement;
    const remove = target.closest<HTMLButtonElement>('[data-remove-row]');
    if (remove) {
      const container = remove.closest<HTMLElement>('[data-rows]')!;
      const row = remove.closest<HTMLElement>('[data-row]')!;
      if (container.querySelectorAll('[data-row]').length > 1) row.remove();
      else row.querySelectorAll<HTMLInputElement>('input, textarea').forEach((i) => (i.value = ''));
      renumber(container);
    }
    const confirmButton = target.closest<HTMLElement>('[data-confirm]');
    if (confirmButton && !confirm(confirmButton.dataset.confirm)) event.preventDefault();
  });

  // Adresse déduite du titre tant qu'elle n'a pas été modifiée à la main (création uniquement).
  const source = root.querySelector<HTMLInputElement>('[data-slug-source]');
  const target = root.querySelector<HTMLInputElement>('[data-slug-target]');
  if (source && target) {
    let touched = !!target.value;
    target.addEventListener('input', () => (touched = true));
    source.addEventListener('input', () => {
      if (!touched) target.value = slugify(source.value);
    });
  }

  // Copie dans le presse-papiers (ex. code Markdown d'une image).
  root.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(b.dataset.copy!);
        const label = b.textContent;
        b.textContent = 'Copié ✓';
        setTimeout(() => (b.textContent = label), 1500);
      } catch {
        prompt('Copiez ce texte :', b.dataset.copy);
      }
    }),
  );
}

// ── Plusieurs photos d'un coup ────────────────────────────────────────────────────────────
// Champ <input type="file" multiple data-batch-upload> : les photos choisies (en une ou plusieurs
// fois, ou glissées sur le champ) s'affichent en vignettes. À l'enregistrement, elles partent une
// par une vers /api/admin/media (l'hébergeur limite chaque requête à 4,5 Mo), réduites au besoin,
// puis le formulaire n'envoie que leurs identifiants (champ « <nom>Ids », src/lib/media.ts).
// Sans JavaScript, le champ s'envoie normalement avec le formulaire.

/** Au-delà, la photo est réduite dans le navigateur avant l'envoi (le site la ramène à 1600 px). */
const MAX_SEND_BYTES = 3.5 * 1024 * 1024;
const MAX_SIDE = 2400;

async function shrink(file: File): Promise<File> {
  if (file.size <= MAX_SEND_BYTES || file.type === 'image/gif') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const ratio = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * ratio);
    canvas.height = Math.round(bitmap.height * ratio);
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file; // image illisible ici : le serveur donnera le message d'erreur
  }
}

const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} Mo` : `${Math.round(n / 1024)} Ko`);

function initBatchUploads(root: ParentNode) {
  root.querySelectorAll<HTMLInputElement>('input[type="file"][data-batch-upload]').forEach((input) => {
    const form = input.form;
    if (!form || input.dataset.batchReady) return;
    input.dataset.batchReady = '1';
    let pending: File[] = [];
    let busy = false;
    let bypass = false;

    const list = document.createElement('ul');
    list.className = 'mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5';
    list.hidden = true;
    input.insertAdjacentElement('afterend', list);

    const syncInput = () => {
      const dt = new DataTransfer();
      pending.forEach((f) => dt.items.add(f));
      input.files = dt.files;
    };

    const render = () => {
      list.hidden = pending.length === 0;
      list.replaceChildren(
        ...pending.map((file, i) => {
          const li = document.createElement('li');
          li.className = 'relative rounded-lg bg-white p-1 text-[11px] ring-1 ring-line';
          const img = document.createElement('img');
          img.className = 'aspect-square w-full rounded bg-canvas object-cover';
          img.alt = '';
          img.src = URL.createObjectURL(file);
          img.onload = () => URL.revokeObjectURL(img.src);
          const name = document.createElement('p');
          name.className = 'mt-1 truncate';
          name.title = file.name;
          name.textContent = file.name;
          const state = document.createElement('p');
          state.className = 'text-muted';
          state.dataset.state = '';
          state.textContent = kb(file.size);
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-white/90 text-base font-bold text-danger shadow ring-1 ring-line';
          remove.setAttribute('aria-label', `Retirer ${file.name}`);
          remove.textContent = '×';
          remove.addEventListener('click', () => {
            if (busy) return;
            pending.splice(i, 1);
            syncInput();
            render();
          });
          li.append(img, name, state, remove);
          return li;
        }),
      );
    };

    // Chaque nouvelle sélection s'ajoute aux précédentes (au lieu de les remplacer).
    input.addEventListener('change', () => {
      // Le navigateur a remplacé la liste par la nouvelle sélection : on y remet les photos déjà choisies.
      const added = [...(input.files ?? [])].filter((f) => !pending.some((p) => p.name === f.name && p.size === f.size && p.lastModified === f.lastModified));
      pending = [...pending, ...added];
      syncInput();
      render();
    });

    form.addEventListener('submit', async (event) => {
      if (bypass || !pending.length) return;
      const submitter = (event as SubmitEvent).submitter as HTMLButtonElement | null;
      // Suppression ou autre action du même formulaire : pas d'envoi de photos.
      if (submitter?.value === 'delete') return;
      event.preventDefault();
      if (busy) return;
      busy = true;
      const buttons = [...form.querySelectorAll<HTMLButtonElement>('button[type="submit"], button:not([type])')];
      buttons.forEach((b) => (b.disabled = true));
      const altField = input.dataset.batchAlt ? (form.elements.namedItem(input.dataset.batchAlt) as HTMLInputElement | null) : null;
      const failed: File[] = [];

      for (const [i, file] of pending.entries()) {
        const state = list.children[i]?.querySelector<HTMLElement>('[data-state]');
        if (state) state.textContent = `Envoi ${i + 1}/${pending.length}…`;
        const data = new FormData();
        data.set('file', await shrink(file));
        data.set('alt', altField?.value ?? '');
        try {
          const res = await fetch('/api/admin/media', { method: 'POST', body: data });
          const body = await res.json().catch(() => ({}));
          if (!res.ok || !body.id) throw new Error(res.status === 413 ? 'Fichier trop lourd' : body.error || 'Échec');
          const hidden = document.createElement('input');
          hidden.type = 'hidden';
          hidden.name = `${input.name}Ids`;
          hidden.value = body.id;
          form.append(hidden);
          if (state) {
            state.textContent = '✓ Envoyée';
            state.className = 'font-semibold text-brand-700';
          }
        } catch (err) {
          failed.push(file);
          if (state) {
            state.textContent = `✗ ${(err as Error).message || 'Échec'}`;
            state.className = 'font-semibold text-danger';
          }
        }
      }

      busy = false;
      buttons.forEach((b) => (b.disabled = false));
      if (failed.length) {
        // Les photos envoyées restent acquises (identifiants dans le formulaire) ; seules les
        // photos en échec restent dans la liste, à retirer ou à renvoyer.
        const done = pending.filter((f) => !failed.includes(f));
        pending = failed;
        syncInput();
        render();
        list.querySelectorAll<HTMLElement>('[data-state]').forEach((s) => {
          s.textContent = '✗ Non envoyée';
          s.className = 'font-semibold text-danger';
        });
        alert(`${failed.length} photo${failed.length > 1 ? 's' : ''} n'${failed.length > 1 ? 'ont' : 'a'} pas pu être envoyée${failed.length > 1 ? 's' : ''}${done.length ? ` (${done.length} envoyée${done.length > 1 ? 's' : ''})` : ''}. Retirez-la${failed.length > 1 ? 's' : ''} ou réessayez, puis enregistrez.`);
        return;
      }
      pending = [];
      syncInput();
      bypass = true;
      if (submitter) form.requestSubmit(submitter);
      else form.requestSubmit();
      bypass = false;
    });
  });
}
