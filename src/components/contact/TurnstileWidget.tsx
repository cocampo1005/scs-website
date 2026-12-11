import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { cn } from "../ui/cn";
import cloudflareMark from "../../assets/logos/cloudflare.svg";
import { CONTACT } from "../../content/site";
import { loadTurnstile, TURNSTILE_ACTION, turnstileSiteKey, type TurnstileApi } from "../../utils/turnstile";
import { useIsClient } from "../../hooks/useIsClient";

export type TurnstileHandle = {
  /** Discards the current token and asks Cloudflare for a new one (tokens are single use) */
  reset: () => void;
};

type Status =
  | "loading" // Cloudflare's script is on its way
  | "checking" // the check is running, no token yet
  | "interactive" // Cloudflare wants the visitor to do something; its widget is showing
  | "verified"
  | "expired" // the token timed out; a new one is being fetched
  | "failed" // the check ran and did not pass
  | "blocked" // the script could not be loaded at all
  | "unconfigured"; // this build has no site key

const MESSAGE: Record<Status, string> = {
  loading: "Loading the security check…",
  checking: "Checking your browser…",
  interactive: "Please complete the check below.",
  verified: "Verified",
  expired: "The security check expired and is being refreshed.",
  failed: "The security check didn't complete.",
  blocked: "The security check couldn't load. A content blocker or a network problem may be stopping it.",
  unconfigured: "",
};

const TEXT_LINK = "text-link underline underline-offset-2 hover:text-white";

/**
 * The Cloudflare Turnstile check for the contact form, drawn as a row of the
 * form itself: the same border, surface and type as the inputs, with the
 * state on the left and who runs the check on the right. Cloudflare's own
 * widget (an iframe whose colours can't be changed) is rendered in
 * "interaction-only" mode, so it appears, under the row, only on the rare
 * visit where Cloudflare needs the visitor to do something.
 *
 * Reports the current token through `onToken` (null whenever there isn't a
 * usable one).
 */
export function TurnstileWidget({
  onToken,
  error,
  ref,
}: {
  onToken: (token: string | null) => void;
  /** A message from the form, e.g. after sending without a token */
  error?: string;
  ref?: Ref<TurnstileHandle>;
}) {
  // The key is only known in the browser (the server puts it in the page at
  // runtime), so the prerendered page shows the neutral "loading" row
  const isClient = useIsClient();
  const siteKey = isClient ? turnstileSiteKey() : null;
  const [loadStatus, setStatus] = useState<Status>("loading");
  const status: Status = siteKey === "" ? "unconfigured" : loadStatus;
  // Bumped by "Try again" when the script itself failed to load
  const [attempt, setAttempt] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<TurnstileApi | null>(null);
  const widgetIdRef = useRef<string | undefined>(undefined);
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  const reset = useCallback(() => {
    onTokenRef.current(null);
    if (apiRef.current && widgetIdRef.current !== undefined) {
      setStatus("checking");
      apiRef.current.reset(widgetIdRef.current);
    }
  }, []);
  useImperativeHandle(ref, () => ({ reset }), [reset]);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    setStatus("loading");

    loadTurnstile()
      .then((api) => {
        const container = containerRef.current;
        if (cancelled || !container) return;
        apiRef.current = api;
        setStatus("checking");
        const withdraw = (next: Status) => () => {
          setStatus(next);
          onTokenRef.current(null);
        };
        widgetIdRef.current = api.render(container, {
          sitekey: siteKey,
          action: TURNSTILE_ACTION,
          theme: "dark",
          // Cloudflare's widget stays out of sight unless it has something to ask
          appearance: "interaction-only",
          // "flexible" fills the row but needs 300px; the narrowest phones get the compact widget
          size: container.clientWidth > 0 && container.clientWidth < 300 ? "compact" : "flexible",
          retry: "auto",
          "refresh-expired": "auto",
          // The token goes into the JSON body; no hidden form field is needed
          "response-field": false,
          callback: (token) => {
            setStatus("verified");
            onTokenRef.current(token);
          },
          "before-interactive-callback": () => setStatus("interactive"),
          "after-interactive-callback": () => setStatus((current) => (current === "interactive" ? "checking" : current)),
          "expired-callback": withdraw("expired"),
          "timeout-callback": withdraw("failed"),
          "unsupported-callback": withdraw("failed"),
          "error-callback": () => {
            withdraw("failed")();
            return true; // handled here; keeps Turnstile from logging to the console
          },
        });
      })
      .catch(() => {
        if (!cancelled) setStatus("blocked");
      });

    return () => {
      cancelled = true;
      onTokenRef.current(null);
      if (apiRef.current && widgetIdRef.current !== undefined) apiRef.current.remove(widgetIdRef.current);
      widgetIdRef.current = undefined;
    };
  }, [siteKey, attempt]);

  const retry = () => (status === "blocked" ? setAttempt((n) => n + 1) : reset());

  if (status === "unconfigured") {
    return (
      <p role="alert" className="m-0 rounded-[var(--radius-control)] border border-danger/50 bg-danger/[0.06] px-3.5 py-3 text-sm text-ink-soft">
        The form can&apos;t accept messages right now. Please email us at{" "}
        <a href={`mailto:${CONTACT.email}`} className={TEXT_LINK}>
          {CONTACT.email}
        </a>
        .
      </p>
    );
  }

  const stuck = status === "failed" || status === "blocked";
  const busy = status === "loading" || status === "checking" || status === "expired";
  const flagged = stuck || Boolean(error && status !== "verified");

  return (
    <div
      role="group"
      aria-label="Security check"
      aria-describedby={error && status !== "verified" ? "err-verification" : undefined}
      className="flex flex-col"
    >
      <div
        className={cn(
          "flex min-h-12 items-center justify-between gap-3 rounded-[var(--radius-control)] border bg-bg/60 px-3.5 py-2.5 transition-colors",
          flagged ? "border-danger" : "border-[rgb(196_181_253/0.5)]",
        )}
      >
        <p role="status" aria-live="polite" className={cn("m-0 flex min-w-0 items-center gap-2.5 text-[15px]", stuck ? "text-danger" : "text-ink")}>
          {busy && <LoaderCircle className="size-[18px] shrink-0 text-ink-subtle motion-safe:animate-spin" aria-hidden />}
          {status === "verified" && <CircleCheck className="size-[18px] shrink-0 text-success" aria-hidden />}
          {(stuck || status === "interactive") && <CircleAlert className={cn("size-[18px] shrink-0", stuck ? "text-danger" : "text-accent")} aria-hidden />}
          <span>{MESSAGE[status]}</span>
        </p>
        {/* Cloudflare's own widget carries its name while it is showing */}
        {status !== "interactive" && !stuck && (
          <span className="flex shrink-0 items-center gap-1.5 font-sans text-[11px] font-bold tracking-[0.08em] text-ink-soft uppercase max-[360px]:hidden">
            <img src={cloudflareMark} alt="" width="24" height="24" className="size-6" />
            Cloudflare
          </span>
        )}
      </div>

      {/* Cloudflare's widget: empty, and so no taller than nothing, unless a challenge is shown */}
      <div ref={containerRef} data-testid="turnstile" className={cn("w-full overflow-hidden rounded-[var(--radius-control)]", status === "interactive" && "mt-2")} />

      {error && status !== "verified" && (
        <p id="err-verification" className="m-0 mt-2 text-[13px] text-danger">
          {error}
        </p>
      )}
      {stuck && (
        <p className="m-0 mt-2 text-[13px] text-ink-subtle">
          <button type="button" onClick={retry} className={`${TEXT_LINK} cursor-pointer border-0 bg-transparent p-0 font-sans font-medium`}>
            Try again
          </button>{" "}
          or email us at{" "}
          <a href={`mailto:${CONTACT.email}`} className={TEXT_LINK}>
            {CONTACT.email}
          </a>
          .
        </p>
      )}
    </div>
  );
}
