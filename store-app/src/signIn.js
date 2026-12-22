// Signing in. Passkeys don't work in a web view for addresses the app can't
// know in advance, so the site's /app-sign-in page opens in the phone's
// browser and hands back a one-time code. The code only works with the secret
// made here (PKCE), so another app that sees it can't use it.
import * as Crypto from "expo-crypto";
import * as WebBrowser from "expo-web-browser";
import { codeFrom, toBase64Url } from "./address";
import { SIGNED_IN_LINK } from "./siteLinks";

const newSecret = () => toBase64Url(btoa(String.fromCharCode(...Crypto.getRandomBytes(32))));

/** The page that signs the web view in, or null when the person gave up */
export async function signInThroughBrowser(address) {
  const verifier = newSecret();
  const challenge = toBase64Url(
    await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
      encoding: Crypto.CryptoEncoding.BASE64,
    }),
  );
  const result = await WebBrowser.openAuthSessionAsync(
    `${address}/app-sign-in?challenge=${challenge}`,
    SIGNED_IN_LINK,
  );
  const code = result.type === "success" ? codeFrom(result.url) : null;
  return code && `${address}/app-sign-in#code=${code}&verifier=${verifier}`;
}
