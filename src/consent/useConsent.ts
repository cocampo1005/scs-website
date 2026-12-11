import { createContext, useContext } from "react";
import type { ConsentChoices, ConsentRecord } from "./consent";

export type ConsentContextValue = {
  /** The stored choice, or null while nothing valid is stored */
  consent: ConsentRecord | null;
  /** True once storage has been read (after mount, so prerendered HTML and hydration agree) */
  ready: boolean;
  /** The browser sends a Global Privacy Control signal */
  gpc: boolean;
  acceptAll: () => void;
  rejectAll: () => void;
  /** Saves a choice made in the settings dialog */
  save: (choices: ConsentChoices) => void;
  openSettings: () => void;
};

const NOOP = () => {};

/** Outside a provider (isolated component tests) nothing is stored and nothing opens */
const FALLBACK: ConsentContextValue = {
  consent: null,
  ready: false,
  gpc: false,
  acceptAll: NOOP,
  rejectAll: NOOP,
  save: NOOP,
  openSettings: NOOP,
};

export const ConsentContext = createContext<ConsentContextValue>(FALLBACK);

export function useConsent(): ConsentContextValue {
  return useContext(ConsentContext);
}
