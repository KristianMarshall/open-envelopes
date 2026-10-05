import base64url from "./base64url";
import { fetchWrapper } from "../../utils/api";
import { startAuthentication } from "@simplewebauthn/browser";

let abortController;

export default class Login {
  static pendingLogin = false;

  async init(event, loginSuccess) {
    if (Login.pendingLogin) return;
    Login.pendingLogin = true;
    abortController = new AbortController();
    try {
      const email = event.target[0].value;
      const options = await this.getPasskeyOptions(email);
      let loginResponse;

      if (options.legacy) {
        const challenge = await this.getChallenge(email);
        const credential = await this.authenticateUserWith(challenge);
        if (!credential) return;
        loginResponse = await this.loginWithLegacyCredential(credential);
      } else {
        const credential = await startAuthentication({
          optionsJSON: options.options,
        });
        loginResponse = await fetchWrapper({
          method: "POST",
          url: "login/passkey/verify",
          body: credential,
        });
      }

      this.redirect(loginResponse, loginSuccess);
    } finally {
      Login.pendingLogin = false;
    }
  }

  async getPasskeyOptions(email) {
    return fetchWrapper({
      method: "POST",
      url: "login/passkey/options",
      body: { email },
    });
  }

  async getChallenge(userEmail) {
    const response = await fetchWrapper({
      method: "POST",
      url: "login/public-key/challenge",
      body: { email: userEmail },
    });

    return response;
  }

  async authenticateUserWith(challengeResponse) {
    const options = {
      // mediation: "conditional",
      publicKey: {
        allowCredentials: challengeResponse.allowedCredentials.map((cred) => ({
          id: base64url.decode(cred),
          type: "public-key",
        })),
        challenge: base64url.decode(challengeResponse.challenge),
      },
      signal: abortController.signal,
    };

    try {
      return await navigator.credentials?.get(options);
    } catch (error) {
      console.error(error);
    }
  }

  abortPendingLogin() {
    abortController.abort("login aborted");
  }

  buildLoginOptionsWith(userCredentials) {
    const body = {
      id: userCredentials.id,
      response: {
        clientDataJSON: base64url.encode(
          userCredentials.response.clientDataJSON
        ),
        authenticatorData: base64url.encode(
          userCredentials.response.authenticatorData
        ),
        signature: base64url.encode(userCredentials.response.signature),
        userHandle: userCredentials.response.userHandle
          ? base64url.encode(userCredentials.response.userHandle)
          : null,
      },
    };

    if (userCredentials.authenticatorAttachment) {
      body.authenticatorAttachment = userCredentials.authenticatorAttachment;
    }

    return body;
  }

  async loginWithLegacyCredential(userCredentials) {
    return fetchWrapper({
      method: "POST",
      url: "login/public-key",
      body: this.buildLoginOptionsWith(userCredentials),
    });
  }
  redirect(loginResponse, loginSuccess) {
    if (loginResponse.success) {
      loginSuccess();
    }
  }
}
