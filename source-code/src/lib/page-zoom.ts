/**
 * Large screens at 100% system scaling get a CSS `zoom` on <html> (see the
 * "Large screens" block in experience.css). Pointer coordinates stay in screen
 * pixels, so code that turns them into CSS lengths divides by this factor.
 */
export function pageZoom() {
  const zoom = Number.parseFloat(
    getComputedStyle(document.documentElement).zoom,
  );
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}
/** Where an element is, in the CSS pixels that `left`, `height` or `transform` need. */
export function cssBox(element: Element) {
  const box = element.getBoundingClientRect(),
    zoom = pageZoom();
  return new DOMRect(box.x / zoom, box.y / zoom, box.width / zoom, box.height / zoom);
}
