import { describe, expect, it } from "vitest";
import { DEFAULT_TRUSTED_PROXIES, blockListOf, clientIp, isValidRange } from "./client-ip.js";
import { sourceOrigin } from "./handler.js";

const PROXIES = blockListOf(["10.0.0.0/8", "2001:db8::/32"]);

/** @param {string} ip @param {string} range */
const matches = (ip, range) => clientIp(ip, "203.0.113.99", blockListOf([range])) === "203.0.113.99";

describe("clientIp", () => {
  it("uses the peer address without a header", () => {
    expect(clientIp("203.0.113.7", undefined, blockListOf([]))).toBe("203.0.113.7");
    expect(clientIp("10.1.2.3", "", PROXIES)).toBe("10.1.2.3");
  });

  it("trusts the header only from a proxy", () => {
    expect(clientIp("10.1.2.3", "198.51.100.1, 203.0.113.7", PROXIES)).toBe("203.0.113.7"); // right-most entry
    expect(clientIp("192.0.2.50", "203.0.113.7", PROXIES)).toBe("192.0.2.50"); // spoofed by a visitor
    expect(clientIp("2001:db8::1", "203.0.113.7", PROXIES)).toBe("203.0.113.7");
    expect(clientIp("2001:db9::1", "203.0.113.7", PROXIES)).toBe("2001:db9::1");
  });

  it("joins a header that arrived more than once and still takes the right-most hop", () => {
    expect(clientIp("10.1.2.3", ["198.51.100.1", "203.0.113.7"], PROXIES)).toBe("203.0.113.7");
  });

  it("ignores an invalid forwarded address", () => {
    expect(clientIp("10.1.2.3", "not-an-ip", PROXIES)).toBe("10.1.2.3");
    expect(clientIp("10.1.2.3", "203.0.113.7,", PROXIES)).toBe("10.1.2.3");
  });

  it("treats IPv4-mapped IPv6 addresses as IPv4", () => {
    expect(clientIp("::ffff:10.1.2.3", "203.0.113.7", PROXIES)).toBe("203.0.113.7");
    expect(clientIp("::ffff:192.0.2.50", "203.0.113.7", PROXIES)).toBe("192.0.2.50");
    expect(clientIp("10.1.2.3", "::ffff:203.0.113.7", PROXIES)).toBe("203.0.113.7");
  });

  it("forwards IPv6 visitor addresses", () => {
    expect(clientIp("10.1.2.3", "2001:db8:ffff::7", PROXIES)).toBe("2001:db8:ffff::7");
  });

  it("matches CIDR ranges", () => {
    expect(matches("10.255.0.1", "10.0.0.0/8")).toBe(true);
    expect(matches("11.0.0.1", "10.0.0.0/8")).toBe(false);
    expect(matches("192.168.1.130", "192.168.1.128/25")).toBe(true);
    expect(matches("192.168.1.127", "192.168.1.128/25")).toBe(false);
    expect(matches("203.0.113.7", "203.0.113.7")).toBe(true);
    expect(matches("2001:db8:1::5", "2001:db8::/32")).toBe(true);
    expect(matches("10.0.0.1", "2001:db8::/32")).toBe(false); // IPv4 never matches an IPv6 range
  });

  it("validates ranges", () => {
    expect(isValidRange("10.0.0.0/33")).toBe(false);
    expect(isValidRange("example.com")).toBe(false);
    expect(isValidRange("10.0.0.0/8/1")).toBe(false);
    expect(isValidRange("10.0.0.0/x")).toBe(false);
    expect(isValidRange("2001:db8::/129")).toBe(false);
    expect(isValidRange("2001:db8::/128")).toBe(true);
    expect(isValidRange("203.0.113.7")).toBe(true);
    for (const range of DEFAULT_TRUSTED_PROXIES) expect(isValidRange(range)).toBe(true);
  });

  it("trusts loopback and private peers by default, nothing public", () => {
    const trusted = blockListOf(DEFAULT_TRUSTED_PROXIES);
    for (const peer of ["127.0.0.1", "::1", "10.0.0.5", "172.16.4.4", "192.168.1.1", "fd00::1"]) {
      expect(clientIp(peer, "203.0.113.7", trusted)).toBe("203.0.113.7");
    }
    for (const peer of ["8.8.8.8", "172.32.0.1", "2606:4700::1"]) expect(clientIp(peer, "203.0.113.7", trusted)).toBe(peer);
  });
});

describe("sourceOrigin", () => {
  it("prefers the Origin header, without a trailing slash", () => {
    expect(sourceOrigin("https://solidcodesolutionsllc.com/", "https://evil.example/")).toBe("https://solidcodesolutionsllc.com");
    expect(sourceOrigin("https://solidcodesolutionsllc.com", "")).toBe("https://solidcodesolutionsllc.com");
  });

  it("treats an opaque origin as none, without falling back to the Referer", () => {
    expect(sourceOrigin("null", "https://solidcodesolutionsllc.com/contact")).toBe("");
  });

  it("falls back to the Referer's scheme, host and port", () => {
    expect(sourceOrigin("", "https://staging.solidcodesolutionsllc.com/contact?x=1")).toBe("https://staging.solidcodesolutionsllc.com");
    expect(sourceOrigin("", "http://localhost:5173/contact#form")).toBe("http://localhost:5173");
    expect(sourceOrigin(undefined, "https://solidcodesolutionsllc.com")).toBe("https://solidcodesolutionsllc.com");
  });

  it("returns nothing without a usable Referer", () => {
    expect(sourceOrigin("", "")).toBe("");
    expect(sourceOrigin()).toBe("");
    expect(sourceOrigin("", "/contact")).toBe("");
    expect(sourceOrigin("", "not a url")).toBe("");
  });
});
