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
