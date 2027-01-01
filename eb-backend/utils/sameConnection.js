// Whether two requests came from the same internet connection, to warn
// someone who is about to approve a device that is somewhere else.
const { BlockList, isIPv4, isIPv6 } = require("node:net");

// Addresses that aren't on the internet: a home network, Docker, Tailscale
const local = new BlockList();
for (const [network, bits] of [["10.0.0.0", 8], ["172.16.0.0", 12], ["192.168.0.0", 16], ["127.0.0.0", 8], ["169.254.0.0", 16], ["100.64.0.0", 10]])
  local.addSubnet(network, bits, "ipv4");
for (const [network, bits] of [["::1", 128], ["fc00::", 7], ["fe80::", 10]]) local.addSubnet(network, bits, "ipv6");

// Node writes an IPv4 address on an IPv6 socket as ::ffff:1.2.3.4
const plain = (ip) => String(ip ?? "").replace(/^::ffff:(?=\d+\.)/i, "");

/**
 * "same", "different", or "unknown" when the addresses can't tell: one is
 * IPv4 and the other IPv6, or either is a local one. Two equal local
 * addresses are "unknown" too: behind a proxy the server isn't told about
 * (TRUST_PROXY_HOPS), every visitor has the proxy's address, strangers too.
 */
function compareConnections(first, second) {
  const [a, b] = [plain(first), plain(second)];
  const family = isIPv4(a) && isIPv4(b) ? "ipv4" : isIPv6(a) && isIPv6(b) ? "ipv6" : null;
  if (!family || local.check(a, family) || local.check(b, family)) return "unknown";
  if (family === "ipv4") return a === b ? "same" : "different";
  // A home gets at least a /64, and each device in it its own address
  const home = new BlockList();
  home.addSubnet(a, 64, "ipv6");
  return home.check(b, "ipv6") ? "same" : "different";
}

module.exports = { compareConnections };
