import process from "node:process";

/**
 * One line per request: time, outcome, hashed client and a short reason code.
 * Never names, addresses, message text or credentials. Lines go to stdout,
 * which Hostinger keeps as the app's runtime log.
 */
export class ContactLog {
  /** @param {(line: string) => void} [write] Injected in tests */
  constructor(write = (line) => process.stdout.write(`${line}\n`)) {
    this.write = write;
  }

  /**
   * @param {string} outcome
   * @param {string} [client] Hashed client; only its first 12 characters are kept
   * @param {string} [detail] A reason code
   * @param {number} [now] Unix time in seconds
   */
  record(outcome, client = "-", detail = "", now = Math.floor(Date.now() / 1000)) {
    const time = new Date(now * 1000).toISOString().replace(/\.\d{3}Z$/, "Z");
    const safe = detail === "" ? "" : ` ${detail.replace(/[^\w.,:-]/g, "_")}`;
    try {
      this.write(`${time} contact ${outcome} client=${client.slice(0, 12) || "-"}${safe}`);
    } catch {
      // Logging must never break a request
    }
  }
}
