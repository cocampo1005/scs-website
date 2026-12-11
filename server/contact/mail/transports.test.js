import { Buffer } from "node:buffer";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { FileTransport, MailFailure, SmtpTransport } from "./transports.js";

const PASSWORD = "correct-horse";

/**
 * Scripted SMTP server on a free local port. It records what the client did
 * (command verbs, the AUTH line, "AUTH-RESULT ok|fail") and the message data.
 * Credentials are checked, not recorded. It advertises what
 * smtp.hostinger.com does: AUTH PLAIN LOGIN.
 *
 * @param {string} expected The password it accepts
 */
async function fakeSmtp(expected) {
  /** @type {string[]} */
  const log = [];
  /** @type {string[]} */
  const data = [];
  const server = createServer((socket) => {
    const say = (/** @type {string} */ reply) => socket.write(`${reply}\r\n`);
    let state = "";
    let buffer = "";
    say("220 fake.test ESMTP");
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      buffer += chunk.toString("latin1");
      let end;
      while ((end = buffer.indexOf("\r\n")) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        if (state === "data") {
          if (line === ".") {
            state = "";
            say("250 2.0.0 Ok: queued");
          } else data.push(line);
          continue;
        }
        if (state === "user") {
          state = "pass";
          say("334 UGFzc3dvcmQ6");
          continue;
        }
        if (state === "pass") {
          state = "";
          const ok = Buffer.from(line, "base64").toString() === expected;
          log.push(`AUTH-RESULT ${ok ? "ok" : "fail"}`);
          // The reply text carries base64 on purpose: it must never reach a log
          say(ok ? "235 2.7.0 Authentication successful" : "535 5.7.8 Error: authentication failed: UGFzc3dvcmQ6");
          continue;
        }
        const verb = (line.split(" ")[0] ?? "").toUpperCase();
        log.push(verb === "AUTH" ? line.toUpperCase() : verb);
        switch (verb) {
          case "EHLO":
            say("250-fake.test\r\n250-PIPELINING\r\n250-AUTH PLAIN LOGIN\r\n250-ENHANCEDSTATUSCODES\r\n250 8BITMIME");
            break;
          case "AUTH":
            if (line.toUpperCase() === "AUTH LOGIN") {
              state = "user";
              say("334 VXNlcm5hbWU6");
            } else say("504 5.5.4 Unrecognized authentication type");
            break;
          case "MAIL":
          case "RCPT":
            say("250 2.1.0 Ok");
            break;
          case "DATA":
            state = "data";
            say("354 End data with <CR><LF>.<CR><LF>");
            break;
          case "QUIT":
            say("221 2.0.0 Bye");
            socket.end();
            break;
          default:
            say("502 5.5.2 Error: command not recognized");
        }
      }
    });
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", () => done(undefined)));
  const port = /** @type {import("node:net").AddressInfo} */ (server.address()).port;
  servers.push(server);
  return { port, log, data };
}

/** @type {import("node:net").Server[]} */
const servers = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((s) => new Promise((done) => s.close(() => done(undefined)))));
});

/** @param {number} port @param {string} password */
const transport = (port, password) =>
  new SmtpTransport(
    { host: "127.0.0.1", port, encryption: "none", username: "christian@example.com", password, timeout: 5 },
    { address: "christian@example.com", name: "Website" },
    { address: "christian@example.com" },
  );

/** @type {import("../inquiry.js").ContactMessage} */
const MESSAGE = { subject: "Website inquiry from Jane", textBody: "Hello", replyToAddress: "jane@example.com", replyToName: "Jane" };

/** @param {() => Promise<unknown>} work */
async function failure(work) {
  try {
    await work();
  } catch (err) {
    expect(err).toBeInstanceOf(MailFailure);
    return /** @type {MailFailure} */ (err).message;
  }
  throw new Error("expected a MailFailure");
}

describe("SmtpTransport", () => {
  it("authenticates with LOGIN and sends", async () => {
    const smtp = await fakeSmtp(PASSWORD);
    await transport(smtp.port, PASSWORD).send(MESSAGE);
    const log = smtp.log.join("\n");

    expect(log).toContain("AUTH LOGIN\nAUTH-RESULT ok\nMAIL\nRCPT\nDATA");
    expect(log).not.toContain("AUTH PLAIN");
  });

  it("sends HTML with a plain-text alternative and the right headers", async () => {
    const smtp = await fakeSmtp(PASSWORD);
    const html = `<!DOCTYPE html><html><body><p>${"A long paragraph without a single line break. ".repeat(60)}Zoë</p></body></html>`;
    await transport(smtp.port, PASSWORD).send({
      subject: "[SCS] New Project Inquiry | Custom Software | Zoë Ångström",
      textBody: "NEW PROJECT INQUIRY\nplain text part",
      replyToAddress: "jane@example.com",
      replyToName: "Jane Doe",
      htmlBody: html,
    });
    const data = smtp.data.join("\n");

    expect(data).toMatch(/^Content-Type: multipart\/alternative;/m);
    expect(data).toMatch(/^Content-Type: text\/plain; charset=utf-8/im);
    expect(data).toMatch(/^Content-Type: text\/html; charset=utf-8/im);
    expect(data).toContain("plain text part");
    // From is the authenticated mailbox, Reply-To the visitor, and nobody else is addressed
    expect(data).toMatch(/^From: Website <christian@example\.com>$/m);
    expect(data).toMatch(/^To: <?christian@example\.com>?$/m);
    expect(data).toMatch(/^Reply-To: Jane Doe <jane@example\.com>$/m);
    expect(data).not.toMatch(/^(Cc|Bcc|X-Mailer):/im);
    // Non-ASCII subjects are encoded, never sent raw
    expect(data).toMatch(/^Subject: .*=\?UTF-8\?[BQ]\?/im);
    expect(data).not.toContain("Ångström");
    // However long the HTML's lines are, what goes over the wire stays within SMTP's limit
    for (const line of data.split("\n")) expect(line.length).toBeLessThanOrEqual(998);
  });

  it("reports rejected credentials with codes and no secrets", async () => {
    const smtp = await fakeSmtp(PASSWORD);
    const message = await failure(() => transport(smtp.port, "wrong-password").send(MESSAGE));

    expect(message).toBe(`smtp_auth,reply:535,cfg:127.0.0.1:${smtp.port}:none,user:example.com,pw:set`);
    for (const secret of ["wrong-password", Buffer.from("wrong-password").toString("base64"), "UGFzc3dvcmQ6", "VXNlcm5hbWU6", "christian", "jane"]) {
      expect(message).not.toContain(secret);
    }
    expect(smtp.log.join("\n")).toContain("AUTH LOGIN\nAUTH-RESULT fail");
  });

  it("verifies the login without sending a message", async () => {
    const smtp = await fakeSmtp(PASSWORD);
    const summary = await transport(smtp.port, PASSWORD).verify();
    const log = smtp.log.join("\n");

    expect(summary).toBe(`ok,cfg:127.0.0.1:${smtp.port}:none,user:example.com,pw:set`);
    expect(log).toContain("AUTH-RESULT ok");
    expect(log).not.toContain("MAIL");
    expect(log).not.toContain("DATA");
  });

  it("reports a password with surrounding whitespace", async () => {
    const smtp = await fakeSmtp(PASSWORD);
    expect(await failure(() => transport(smtp.port, `${PASSWORD} `).verify())).toMatch(/,pw:whitespace$/);
  });

  it("reports an unreachable server as a connection failure", async () => {
    // A port that was free a moment ago: nothing is listening there
    const probe = createServer();
    await new Promise((done) => probe.listen(0, "127.0.0.1", () => done(undefined)));
    const port = /** @type {import("node:net").AddressInfo} */ (probe.address()).port;
    await new Promise((done) => probe.close(() => done(undefined)));

    const unreachable = new SmtpTransport(
      { host: "127.0.0.1", port, encryption: "none", username: "a@example.com", password: "x", timeout: 3 },
      { address: "a@example.com" },
      { address: "a@example.com" },
    );
    const message = await failure(() => unreachable.verify());
    expect(message).toBe(`smtp_connect,cfg:127.0.0.1:${port}:none,user:example.com,pw:set`);
  }, 15_000);

  it("maps library error codes to safe reasons", () => {
    expect(SmtpTransport.reason("EAUTH")).toBe("smtp_auth");
    for (const code of ["ECONNECTION", "ETIMEDOUT", "ESOCKET", "EDNS", "ETLS"]) expect(SmtpTransport.reason(code)).toBe("smtp_connect");
    expect(SmtpTransport.reason("EENVELOPE")).toBe("smtp_recipient");
    expect(SmtpTransport.reason("EMESSAGE")).toBe("smtp_data");
    expect(SmtpTransport.reason(undefined)).toBe("smtp_error");
    expect(SmtpTransport.reason("Invalid login: christian@example.com")).toBe("smtp_error");
  });

  it("never copies the library's error text, which can hold addresses", () => {
    const t = transport(25, "hunter2");
    const err = Object.assign(new Error("Mail command failed: 554 jane@example.com rejected, pass hunter2"), { code: "EENVELOPE", responseCode: 554 });
    expect(t.failure(err).message).toBe("smtp_recipient,reply:554,cfg:127.0.0.1:25:none,user:example.com,pw:set");
    expect(t.failure(null).message).toBe("smtp_error,cfg:127.0.0.1:25:none,user:example.com,pw:set");
  });

  it("summarises the settings without secrets", () => {
    expect(transport(465, "").configSummary()).toBe("cfg:127.0.0.1:465:none,user:example.com,pw:empty");
    const noDomain = new SmtpTransport({ host: "h", port: 1, encryption: "smtps", username: "christian", password: "p" }, { address: "" }, { address: "" });
    expect(noDomain.configSummary()).toBe("cfg:h:1:smtps,user:no_domain,pw:set");
  });
});

describe("FileTransport", () => {
  /** @type {string} */
  let dir;
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it("writes the text and HTML parts to the outbox", async () => {
    dir = mkdtempSync(join(tmpdir(), "scs-outbox-"));
    const outbox = join(dir, "outbox");
    await new FileTransport(outbox).send({ ...MESSAGE, htmlBody: "<!DOCTYPE html><p>Hello</p>" });

    const files = readdirSync(outbox).sort();
    expect(files).toHaveLength(2);
    const [html, txt] = /** @type {[string, string]} */ (files);
    expect(html).toMatch(/^\d{8}-\d{6}-[0-9a-f]{6}\.html$/);
    expect(txt).toBe(html.replace(/\.html$/, ".txt"));
    expect(readFileSync(join(outbox, txt), "utf8")).toBe("Subject: Website inquiry from Jane\nReply-To: Jane <jane@example.com>\n\nHello");
    expect(readFileSync(join(outbox, html), "utf8")).toBe("<!DOCTYPE html><p>Hello</p>");
  });

  it("writes only a text file when there is no HTML", async () => {
    dir = mkdtempSync(join(tmpdir(), "scs-outbox-"));
    await new FileTransport(dir).send(MESSAGE);
    expect(readdirSync(dir).map((f) => f.slice(-4))).toEqual([".txt"]);
  });

  it("reports an unwritable outbox as a MailFailure", async () => {
    dir = mkdtempSync(join(tmpdir(), "scs-outbox-"));
    const file = join(dir, "not-a-folder");
    writeFileSync(file, "");
    expect(await failure(() => new FileTransport(join(file, "outbox")).send(MESSAGE))).toBe("outbox_unwritable");
    expect(existsSync(join(file, "outbox"))).toBe(false);
  });
});
