import base64url from "./base64url";
import { fetchWrapper } from "../../utils/api";

let abortController;

export default class Login {
  static pendingLogin = false;

  async init(event, loginSuccess) {
    if (Login.pendingLogin) return;
    Login.pendingLogin = true;
    abortController = new AbortController();
    try {
      // 1. Check that conditional mediation is supported
      await this.checkConditionalMediationSupport();
      // 2. Get challenge from server (Relying Party)
      const challenge = await this.getChallenge(event.target[0].value);
      // 3. Use existing public key credential to authenticate user
      const credentials = await this.authenticateUserWith(challenge);
      if (!credentials) return;
      // 4. Use public key credential to login user
      const loginResponse = await this.loginWith(credentials);
      // 5. Redirect to user's dashboard
      this.redirect(loginResponse, loginSuccess);
    } finally {
      Login.pendingLogin = false;
    }
  }
  async checkConditionalMediationSupport() {
    const isCMA =
      await window?.PublicKeyCredential?.isConditionalMediationAvailable();
    if (!isCMA) return;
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

  async loginWith(userCredentials) {
    const options = this.buildLoginOptionsWith(userCredentials);

    const response = await fetchWrapper({
      method: "POST",
      url: "login/public-key",
      body: options,
    });

    return response;
  }
  redirect(loginResponse, loginSuccess) {
    if (loginResponse.success) {
      loginSuccess();
    }
  }
}
