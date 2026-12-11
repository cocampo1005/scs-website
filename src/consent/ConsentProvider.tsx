import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { setAnalyticsConsent } from "../analytics";
import {
  analyticsAllowed,
  consentExpired,
  DENIED,
  GRANTED,
  hasGlobalPrivacyControl,
  readConsent,
  subscribeConsent,
  writeConsent,
  type ConsentChoices,
  type ConsentRecord,
} from "./consent";
import { CookieBanner } from "./CookieBanner";
import { BANNER_TIMING } from "./assemblyLayout";
import { useReducedMotion } from "../hooks/useMediaQuery";
import { reloadPage } from "./reload";
import { CookieSettingsDialog } from "./CookieSettingsDialog";
import { ConsentContext, type ConsentContextValue } from "./useConsent";

/**
 * Owns the visitor's privacy choice. Reads it after mount (the prerendered
 * HTML and the first browser render never include the banner), keeps the
 * analytics facade in line with it, shows the banner until a choice exists,
 * and the settings dialog on request (the footer's "Privacy settings").
 *
 * While a Global Privacy Control signal is on, analytics stay off and the
 * banner is not shown; Privacy settings explains why.
 *
 * The banner's animation never holds up a choice: Accept and Reject apply at
 * once, and the banner only stays on screen while its pieces drop away.
 */
export function ConsentProvider({ children }: { children: ReactNode }) {
  const [consent, setConsent] = useState<ConsentRecord | null>(null);
  const [ready, setReady] = useState(false);
  const [gpc, setGpc] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    setConsent(readConsent());
    setGpc(hasGlobalPrivacyControl());
    setReady(true);
    // Also a choice made, changed or cleared in another tab
    return subscribeConsent(setConsent);
  }, []);

  // A choice that expires during a visit is asked again at the next page
  const { pathname } = useLocation();
  useEffect(() => {
    setConsent((c) => (c && consentExpired(c) ? null : c));
  }, [pathname]);

  // Analytics follow the choice: load once granted, go quiet when withdrawn.
  // A withdrawal after the providers' scripts loaded reloads the page, the one
  // sure way to stop them (Clarity can keep measuring without cookies); the
  // stored choice means the new page loads neither.
  const allowed = analyticsAllowed(consent, gpc);
  useEffect(() => {
    if (ready && setAnalyticsConsent(allowed)) reloadPage();
  }, [ready, allowed]);

  const save = useCallback((choices: ConsentChoices, method: "accept_all" | "reject_all" | "custom" = "custom") => {
    setConsent(writeConsent(choices, method));
    setSettingsOpen(false);
  }, []);
  const acceptAll = useCallback(() => save(GRANTED, "accept_all"), [save]);
  const rejectAll = useCallback(() => save(DENIED, "reject_all"), [save]);
  const saveCustom = useCallback((choices: ConsentChoices) => save(choices, "custom"), [save]);
  const openSettings = useCallback(() => setSettingsOpen(true), []);

  const reducedMotion = useReducedMotion();
  const showBanner = ready && !consent && !gpc && !settingsOpen;
  // The entrance plays once per page load, not again if the banner returns
  // (Customize, then closing the dialog without choosing)
  const [introPlayed, setIntroPlayed] = useState(false);
  useEffect(() => {
    if (showBanner) setIntroPlayed(true);
  }, [showBanner]);
  // Accept / Reject: the choice is applied first, then the pieces drop away
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(() => setLeaving(false), BANNER_TIMING.exit);
    return () => window.clearTimeout(t);
  }, [leaving]);
  const choose = useCallback(
    (apply: () => void) => {
      apply();
      if (!reducedMotion) setLeaving(true);
    },
    [reducedMotion],
  );

  const value = useMemo<ConsentContextValue>(
    () => ({ consent, ready, gpc, acceptAll, rejectAll, save: saveCustom, openSettings }),
    [consent, ready, gpc, acceptAll, rejectAll, saveCustom, openSettings],
  );

  return (
    <ConsentContext.Provider value={value}>
      {/* First in the page, so keyboard and screen-reader users reach it
          early without the banner ever taking focus */}
      {(showBanner || leaving) && (
        <CookieBanner
          intro={!introPlayed && !reducedMotion}
          leaving={leaving && !showBanner}
          onAccept={() => choose(acceptAll)}
          onReject={() => choose(rejectAll)}
          onCustomize={openSettings}
        />
      )}
      {children}
      {settingsOpen && <CookieSettingsDialog onClose={() => setSettingsOpen(false)} />}
    </ConsentContext.Provider>
  );
}
