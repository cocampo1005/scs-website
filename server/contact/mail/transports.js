import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import nodemailer from "nodemailer";

/** A send failed. The message is a short reason code that is safe to log. */
export class MailFailure extends Error {
  name = "MailFailure";
}

/**
 * @typedef {{ host: string; port: number; encryption: "smtps" | "starttls" | "none"; username: string; password: string; timeout?: number }} SmtpSettings
 *   encryption "none" is for tests against a local fake server only; the config refuses it
 * @typedef {{ address: string; name?: string }} Mailbox
 */

/** Authenticated SMTP through the company mailbox (Hostinger Email). */
export class SmtpTransport {
  /**
   * smtp.hostinger.com advertises "AUTH PLAIN LOGIN". Pinned so the mechanism
   * never depends on the library's automatic choice.
   */
  static AUTH_METHOD = "LOGIN";

  /**
   * @param {SmtpSettings} smtp
   * @param {Mailbox} from
   * @param {Mailbox} to
   */
  constructor(smtp, from, to) {
    this.smtp = smtp;
    this.from = from;
    this.to = to;
  }

  mailer() {
    const timeout = (this.smtp.timeout ?? 10) * 1000;
    return nodemailer.createTransport({
      host: this.smtp.host,
      port: this.smtp.port,
      secure: this.smtp.encryption === "smtps",
      requireTLS: this.smtp.encryption === "starttls",
      ignoreTLS: this.smtp.encryption === "none",
      auth: { user: this.smtp.username, pass: this.smtp.password },
      authMethod: SmtpTransport.AUTH_METHOD,
      connectionTimeout: timeout,
      greetingTimeout: timeout,
      socketTimeout: timeout,
      // Never log the session: it carries the credentials and the message
      logger: false,
      debug: false,
    });
  }

  /** @param {import("../inquiry.js").ContactMessage} message */
  async send(message) {
    const mailer = this.mailer();
    try {
      await mailer.sendMail({
        from: { name: this.from.name ?? "", address: this.from.address },
        to: { name: this.to.name ?? "", address: this.to.address },
        replyTo: { name: message.replyToName, address: message.replyToAddress },
        subject: message.subject,
        text: message.textBody,
        // multipart/alternative: clients that can't or won't show HTML get the text
        ...(message.htmlBody ? { html: message.htmlBody } : {}),
        // Keeps every line short however long the HTML is (SMTP allows 998 characters)
        textEncoding: "quoted-printable",
        // Message content never loads files or URLs
        disableFileAccess: true,
        disableUrlAccess: true,
      });
    } catch (err) {
      throw this.failure(err);
    } finally {
      mailer.close();
    }
  }

  /**
   * Connects, starts TLS and authenticates, then quits: no message is sent.
   * Returns a safe session summary; throws MailFailure like send().
   */
  async verify() {
    const mailer = this.mailer();
    try {
      await mailer.verify();
      return `ok,${this.configSummary()}`;
    } catch (err) {
      throw this.failure(err);
    } finally {
      mailer.close();
    }
  }

  /** @param {unknown} err */
  failure(err) {
    const e = /** @type {{ code?: string; responseCode?: number }} */ (err ?? {});
    const response = typeof e.responseCode === "number" ? `,reply:${e.responseCode}` : "";
    return new MailFailure(`${SmtpTransport.reason(e.code)}${response},${this.configSummary()}`);
  }

  /**
   * Which settings were loaded, without secrets: endpoint, the username's
   * domain, and whether the password is set or has surrounding whitespace.
   */
  configSummary() {
    const { host, port, encryption, username, password } = this.smtp;
    const domain = username.includes("@") ? username.slice(username.lastIndexOf("@") + 1) : "no_domain";
    const pw = password === "" ? "empty" : password !== password.trim() ? "whitespace" : "set";
    return `cfg:${host}:${port}:${encryption},user:${domain},pw:${pw}`;
  }

  /**
   * Maps the library's error code (its messages can contain addresses) to ours.
   *
   * @param {string | undefined} code
   */
  static reason(code) {
    switch (code) {
      case "EAUTH":
        return "smtp_auth";
      case "ECONNECTION":
      case "ETIMEDOUT":
      case "ESOCKET":
      case "EDNS":
      case "ETLS":
        return "smtp_connect";
      case "EENVELOPE":
        return "smtp_recipient";
      case "EMESSAGE":
        return "smtp_data";
      default:
        return "smtp_error";
    }
  }
}

/**
 * Local development and tests: writes each message to the outbox instead of
 * sending it, as a .txt file (headers and the plain-text part) and, when the
 * message has one, an .html file with the same name that opens in a browser.
 */
export class FileTransport {
  /** @param {string} dir */
  constructor(dir) {
    this.dir = dir;
  }

  /** @param {import("../inquiry.js").ContactMessage} message */
  async send(message) {
    const stamp = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
    const file = join(this.dir, `${stamp}-${randomBytes(3).toString("hex")}`);
    try {
      await mkdir(this.dir, { recursive: true, mode: 0o700 });
      const head = `Subject: ${message.subject}\nReply-To: ${message.replyToName} <${message.replyToAddress}>\n\n`;
      await writeFile(`${file}.txt`, head + message.textBody);
      if (message.htmlBody) await writeFile(`${file}.html`, message.htmlBody);
    } catch {
      throw new MailFailure("outbox_unwritable");
    }
  }
}
