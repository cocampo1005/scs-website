/** Reloads the page. In its own module so tests can replace it (jsdom can't navigate) */
export function reloadPage() {
  window.location.reload();
}
