// Défilement continu et sans fin d'une liste horizontale (accueil : « Nos rayons », offres du moment).
// La liste est doublée pour reprendre au début sans à-coup. En pause au survol, au toucher, à la
// molette, au focus clavier et quand l'onglet est caché ; immobile si le système demande moins
// d'animations. Flèches facultatives : elles avancent d'une largeur visible.
export function continuousGlide(list: HTMLElement, options: { speed?: number; zone?: HTMLElement; prev?: HTMLButtonElement | null; next?: HTMLButtonElement | null } = {}) {
  const { speed = 40, zone = list, prev, next } = options;
  const moving = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const originals = [...list.children] as HTMLElement[];
  if (!originals.length) return;
  // Inutile de faire défiler une liste qui tient entièrement à l'écran.
  const needed = () => list.scrollWidth > list.clientWidth + 4;
  if (moving && needed()) {
    for (const li of originals) {
      const copy = li.cloneNode(true) as HTMLElement;
      copy.setAttribute('aria-hidden', 'true');
      copy.dataset.copy = '';
      copy.querySelectorAll('a, button, input, select, textarea').forEach((el) => el.setAttribute('tabindex', '-1'));
      list.append(copy);
    }
  }
  const copied = list.children.length > originals.length;
  const loop = () => (copied ? (list.children[originals.length] as HTMLElement).offsetLeft - originals[0].offsetLeft : 0);
  const wrap = (x: number) => {
    const w = loop();
    return w > 0 ? ((x % w) + w) % w : x;
  };
  const step = () => Math.max(list.clientWidth * 0.8, 160);

  let pos = list.scrollLeft;
  let paused = false;
  let resumeTimer: number | undefined;
  const pause = () => {
    paused = true;
    clearTimeout(resumeTimer);
  };
  const resume = (delay = 0) => {
    clearTimeout(resumeTimer);
    resumeTimer = window.setTimeout(() => {
      pos = list.scrollLeft;
      paused = false;
    }, delay);
  };

  const slide = (delta: number) => {
    paused = true;
    let from = list.scrollLeft;
    // Au début, on se place d'abord sur la copie de la liste pour pouvoir reculer.
    if (copied && from + delta < 0) {
      from += loop();
      list.scrollTo({ left: from, behavior: 'instant' });
    }
    list.scrollTo({ left: from + delta, behavior: 'smooth' });
    resume(1200);
  };
  prev?.addEventListener('click', () => slide(-step()));
  next?.addEventListener('click', () => slide(step()));

  zone.addEventListener('mouseenter', pause);
  zone.addEventListener('mouseleave', () => resume());
  zone.addEventListener('focusin', pause);
  zone.addEventListener('focusout', () => resume());
  list.addEventListener('touchstart', pause, { passive: true });
  list.addEventListener('touchend', () => resume(3000), { passive: true });
  list.addEventListener('wheel', () => {
    pause();
    resume(1500);
  }, { passive: true });

  if (copied) {
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(now - last, 100) / 1000;
      last = now;
      if (!paused && !document.hidden) {
        pos = wrap(pos + speed * dt);
        list.scrollLeft = pos;
      }
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  } else if (prev && next) {
    // Sans défilement automatique : flèches grisées aux bouts de la liste.
    const update = () => {
      prev.disabled = list.scrollLeft <= 4;
      next.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 4;
    };
    list.addEventListener('scroll', update, { passive: true });
    addEventListener('resize', update);
    update();
  }
}
