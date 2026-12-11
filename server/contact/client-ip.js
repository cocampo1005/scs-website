import { BlockList, isIP } from "node:net";

/**
 * The address ranges of Hostinger's front proxy are not published, but the app
 * only ever receives connections from it over a private network. Loopback and
 * private ranges are therefore trusted to say who the visitor is, and nothing
 * else is: a request reaching the app directly can't spoof its address.
 */
export const DEFAULT_TRUSTED_PROXIES = ["127.0.0.0/8", "::1/128", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "fc00::/7", "169.254.0.0/16"];

/** IPv4-mapped IPv6 (::ffff:10.0.0.1) as plain IPv4 */
const unmap = (/** @type {string} */ ip) => (ip.startsWith("::ffff:") && isIP(ip.slice(7)) === 4 ? ip.slice(7) : ip);

/** @param {string} range An address or CIDR */
export function isValidRange(range) {
  const [net, bits, extra] = range.split("/");
  const family = isIP(net ?? "");
  if (!family || extra !== undefined) return false;
  if (bits === undefined) return true;
  return /^\d+$/.test(bits) && Number(bits) <= (family === 4 ? 32 : 128);
}

/** @param {readonly string[]} ranges */
export function blockListOf(ranges) {
  const list = new BlockList();
  for (const range of ranges) {
    const [net, bits] = range.split("/");
    const type = isIP(/** @type {string} */ (net)) === 4 ? "ipv4" : "ipv6";
    if (bits === undefined) list.addAddress(/** @type {string} */ (net), type);
    else list.addSubnet(/** @type {string} */ (net), Number(bits), type);
  }
  return list;
}

/**
 * The visitor's address: the connection's peer, unless that peer is a trusted
 * proxy and its header carries a valid address. Anyone can send the header,
 * so it is ignored from untrusted peers.
 *
 * @param {string} peer The socket's remote address
 * @param {string | string[] | undefined} header e.g. X-Forwarded-For
 * @param {BlockList} trusted
 */
export function clientIp(peer, header, trusted) {
  const remote = unmap(peer ?? "");
  const value = Array.isArray(header) ? header.join(",") : header;
  const family = isIP(remote);
  if (!value || !family || !trusted.check(remote, family === 4 ? "ipv4" : "ipv6")) return remote;
  // In X-Forwarded-For style lists only the right-most entry, appended by the
  // proxy itself, can't be forged by the visitor
  const hops = value.split(",");
  const ip = unmap((hops[hops.length - 1] ?? "").trim());
  return isIP(ip) ? ip : remote;
}
