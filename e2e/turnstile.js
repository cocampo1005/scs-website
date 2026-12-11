// Cloudflare Turnstile for browser tests: the contact page's request for
// Cloudflare's script is answered with a small stand-in, so tests never touch
// the network and can drive the widget (pass, expire, fail, or never load).

export const TURNSTILE_SCRIPT = "https://challenges.cloudflare.com/**";

// Runs in the page. Mirrors the parts of window.turnstile the site uses, and
// issues a fresh token on render and after every reset, as Cloudflare does.
const STUB = `
  (() => {
    let issued = 0;
    const state = (window.__turnstile = { renders: 0, resets: 0, options: null, auto: true });
    const later = (fn) => setTimeout(fn, 30);
    window.turnstile = {
      render(container, options) {
        state.renders += 1;
        state.options = { sitekey: options.sitekey, action: options.action, theme: options.theme, size: options.size };
        // Like the real widget in "interaction-only" mode: on the page, showing nothing
        container.innerHTML = '<div data-testid="turnstile-stub" style="display:none"></div>';
        state.options.appearance = options.appearance;
        state.pass = () => options.callback("e2e-token-" + ++issued);
        state.expire = () => options["expired-callback"]();
        state.fail = () => options["error-callback"]("300030");
        if (state.auto) later(state.pass);
        return "widget-1";
      },
      reset() {
        state.resets += 1;
        if (state.auto) later(state.pass);
      },
      remove() {},
    };
  })();
`;

/** Serves the stand-in instead of Cloudflare's script. Call before page.goto(). */
export async function stubTurnstile(page) {
  await page.route(TURNSTILE_SCRIPT, (route) => route.fulfill({ status: 200, contentType: "application/javascript", body: STUB }));
}

/** Makes Cloudflare unreachable, as a content blocker or an outage would. */
export async function blockTurnstile(page) {
  await page.route(TURNSTILE_SCRIPT, (route) => route.abort());
}

export const turnstileState = (page) =>
  page.evaluate(() => {
    const { renders, resets, options } = window.__turnstile ?? {};
    return { renders, resets, options };
  });
