import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { Button } from "../components/ui/Button";
import { cn } from "../components/ui/cn";
import { CONSENT_KEY, CONSENT_MAX_AGE_DAYS, analyticsAllowed } from "./consent";
import { useConsent } from "./useConsent";

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), [tabindex]:not([tabindex="-1"])';

const linkClass = "text-link underline underline-offset-2 hover:text-white";

function Switch({ id, checked, disabled, onChange, label }: { id: string; checked: boolean; disabled?: boolean; onChange?: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      id={id}
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!checked)}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-200 motion-reduce:transition-none disabled:cursor-not-allowed",
        checked ? "border-transparent bg-[linear-gradient(90deg,var(--color-fuchsia-strong),var(--color-violet-strong))]" : "border-line-strong bg-white/[0.06]",
        disabled && "opacity-70",
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute top-0.5 size-[22px] rounded-full bg-white shadow transition-transform duration-200 motion-reduce:transition-none", checked ? "translate-x-[22px]" : "translate-x-0.5")}
      />
    </button>
  );
}

/**
 * Modal settings: each category with what it uses, a switch for the optional
 * one, and Save / Accept / Reject. Focus is trapped while open, Escape closes,
 * and focus returns to the opener.
 */
export function CookieSettingsDialog({ onClose }: { onClose: () => void }) {
  const { consent, save, acceptAll, rejectAll, gpc } = useConsent();
  const [analytics, setAnalytics] = useState(analyticsAllowed(consent, gpc));
  const dialogRef = useRef<HTMLDivElement>(null);
  const base = useId();

  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const t = window.setTimeout(() => dialogRef.current?.querySelector<HTMLElement>("h2")?.focus(), 0);
    // Escape closes the dialog wherever focus is, including before focus has
    // moved into it
    const onEscape = (e: globalThis.KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      closeRef.current();
    };
    document.addEventListener("keydown", onEscape);
    return () => {
      window.clearTimeout(t);
      document.removeEventListener("keydown", onEscape);
      document.body.style.overflow = overflow;
      opener?.focus?.();
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== "Tab" || !dialogRef.current) return;
    const items = [...dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const first = items[0];
    const last = items[items.length - 1];
    if (!first || !last) return;
    if (e.shiftKey && (document.activeElement === first || !dialogRef.current.contains(document.activeElement))) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const decided = consent ? new Date(consent.decidedAt) : null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-bg/70 p-0 backdrop-blur-sm sm:items-center sm:p-6" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${base}-title`}
        aria-describedby={`${base}-desc`}
        data-testid="cookie-settings"
        onKeyDown={onKeyDown}
        onClick={(e) => e.stopPropagation()}
        className="tile tile-feature relative max-h-[92svh] w-full max-w-[640px] overflow-y-auto rounded-b-none bg-[linear-gradient(180deg,rgb(27_21_41/0.99),rgb(14_10_22/0.99))] sm:rounded-b-[var(--radius-tile)] motion-safe:animate-panel-in"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close privacy settings"
          className="absolute top-4 right-4 inline-flex size-10 cursor-pointer items-center justify-center rounded-full border border-line bg-bg/60 text-ink-soft transition-colors hover:border-focus/60 hover:text-white"
        >
          <X className="size-4" aria-hidden="true" />
        </button>

        <div className="flex flex-col gap-5 p-5 sm:p-8">
          <div className="flex flex-col gap-2 pr-12">
            <p className="label m-0 text-fuchsia">Privacy settings</p>
            <h2 id={`${base}-title`} tabIndex={-1} className="display m-0 text-[24px] outline-none sm:text-[28px]">
              Choose what this site may use
            </h2>
            <p id={`${base}-desc`} className="m-0 text-sm leading-relaxed text-ink-muted">
              Nothing optional runs until you turn it on, and the site works the same without it. You can change or withdraw your
              choice at any time from “Privacy settings” in the footer. A choice is kept in this browser for{" "}
              {Math.round(CONSENT_MAX_AGE_DAYS / 30)} months, then we ask again.
              {decided && <> Your current choice is from {decided.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })}.</>}
            </p>
          </div>

          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            <li className="tile flex items-start justify-between gap-4 p-4 sm:p-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${base}-necessary`} className="display text-base sm:text-lg">
                  Strictly necessary <span className="label ml-2 text-ink-subtle">Always on</span>
                </label>
                <p className="m-0 text-[13px] leading-relaxed text-ink-muted">
                  What the site needs to work: this choice (<code className="font-mono text-ink-soft">{CONSENT_KEY}</code>, in local
                  storage) and the contact form’s security check (Cloudflare Turnstile, on the contact page only). Once you solve the
                  homepage puzzle, the site also remembers that for the current tab. No analytics, no advertising.
                </p>
              </div>
              <Switch id={`${base}-necessary`} checked disabled label="Strictly necessary, always on" />
            </li>
            <li className="tile flex items-start justify-between gap-4 p-4 sm:p-5">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${base}-analytics`} className="display text-base sm:text-lg">
                  Analytics
                </label>
                <p className="m-0 text-[13px] leading-relaxed text-ink-muted">
                  Google Analytics counts visits and which pages and actions are used; Microsoft Clarity records how pages are used
                  (clicks, scrolling, pointer movement) as heatmaps and session recordings, with forms masked. Turning this on loads
                  their scripts and lets them set cookies such as <code className="font-mono text-ink-soft">_ga</code> and{" "}
                  <code className="font-mono text-ink-soft">_clck</code>. Clarity also sets cookies on Microsoft’s own domains, which
                  Microsoft says it uses for purposes that include advertising, and Microsoft may use Clarity data for its own purposes.
                  We don’t use this data for advertising. Providers: Google LLC (
                  <a href="https://policies.google.com/technologies/partner-sites" target="_blank" rel="noopener noreferrer" className={linkClass}>
                    how Google uses this data
                  </a>
                  ) and Microsoft Corporation (
                  <a href="https://www.microsoft.com/privacy/privacystatement" target="_blank" rel="noopener noreferrer" className={linkClass}>
                    Microsoft privacy statement
                  </a>
                  ).
                </p>
                {gpc && (
                  <p className="m-0 text-[13px] leading-relaxed text-ink-soft">
                    Your browser sends a Global Privacy Control signal, so analytics stay off while the signal is on. To allow them, turn
                    the signal off in your browser first.
                  </p>
                )}
              </div>
              <Switch id={`${base}-analytics`} checked={analytics} disabled={gpc} onChange={setAnalytics} label="Analytics" />
            </li>
          </ul>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-2 gap-2.5 sm:flex">
              <Button variant="secondary" onClick={rejectAll}>
                Reject
              </Button>
              <Button variant="secondary" onClick={acceptAll} disabled={gpc}>
                Accept
              </Button>
            </div>
            <Button onClick={() => save({ analytics })}>Save preferences</Button>
          </div>
          <p className="m-0 text-[13px] text-ink-subtle">
            Details in the{" "}
            <Link to="/privacy" onClick={onClose} className={linkClass}>
              privacy policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
