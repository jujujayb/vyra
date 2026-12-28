/** Dots and mouse dragging for a row that snaps one slide at a time. Touch and trackpad use the native scroll. */
export function slider(row: HTMLElement, marks: HTMLButtonElement[]) {
  const slides = row.children as HTMLCollectionOf<HTMLElement>;
  const step = () => (row.scrollWidth - row.clientWidth) / (slides.length - 1); // also right when several slides are visible at once
  const show = (i: number) => row.scrollTo({ left: i * step() });
  const now = () => Math.round(row.scrollLeft / step());
  marks.forEach((m, i) => m.addEventListener('click', () => show(i)));
  row.addEventListener('scroll', () => {
    const at = now();
    marks.forEach((m, i) => m.setAttribute('aria-current', String(i === at)));
  }, { passive: true });

  row.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button || row.scrollWidth <= row.clientWidth) return;
    e.preventDefault();
    const x = e.clientX, left = row.scrollLeft, from = now();
    const move = (m: PointerEvent) => {
      row.style.scrollSnapType = 'none';
      row.style.scrollBehavior = 'auto';
      row.scrollLeft = left - (m.clientX - x);
    };
    const end = (u: PointerEvent) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      row.style.scrollBehavior = '';
      const moved = x - u.clientX;
      const to = Math.abs(moved) > 40 ? from + Math.sign(moved) : from;
      show(Math.max(0, Math.min(slides.length - 1, to)));
      setTimeout(() => (row.style.scrollSnapType = ''), 600); // snapping at once would cut the slide short
    };
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  });
}
