// The setup code carried in the address after "#setup=", in the link and QR
// code scripts/tailscale.sh prints: Login.jsx fills the registration's code
// field with it and takes it out of the address bar. The part of an address
// after "#" never reaches a server.

/** The code in a location's hash ("#setup=K7QM-3XPD-9TWA"), else "" */
export function setupCodeFromHash(hash) {
  const match = /^#setup=([A-Za-z0-9-]{1,64})$/.exec(hash ?? "");
  return match ? match[1] : "";
}
