import { fetchWrapper } from "../../utils/api";
import base64url from "./base64url";

export default class Register {
  async init(event, loginSuccess) {
    // 1. Get Challenge from server (Relying Party)
    const challenge = await this.getChallenge(event);
    // 2. Use challenge to create public key credential pair
    const credentials = await this.createPublicKeyPairWith(challenge);
    // 3. Send publicKey+challenge to server to create new user
    const loginResponse = await this.loginWith(credentials);
    // 4. Redirect to user's dashboard
    this.redirect(loginResponse, loginSuccess);
  }

  async getChallenge(event) {
    const response = await fetchWrapper({
      method: "POST",
      url: "register/public-key/challenge",
      body: { email: event?.target[0]?.value },
    });

    return response;
  }

  async createPublicKeyPairWith(challengeResponse) {
    const options = {
      publicKey: {
        rp: { name: "EBPasskeys" },
        user: {
          id: base64url.decode(challengeResponse.user.id),
          name: challengeResponse.user.name,
          displayName: challengeResponse.user.name,
        },
        challenge: base64url.decode(challengeResponse.challenge),
        pubKeyCredParams: [
          {
            type: "public-key",
            alg: -7, // ES256
          },
          {
            type: "public-key",
            alg: -257, // RS256
          },
          {
            type: "public-key",
            alg: -8, // Ed25519
          },
        ],
        authenticatorSelection: {
          userVerification: "preferred",
          requireResidentKey: true,
        },
      },
    };
    const newCredentials = await navigator.credentials.create(options);
    return newCredentials;
  }

  buildLoginOptionsWith(userCredentials) {
    const body = {
      response: {
        clientDataJSON: base64url.encode(
          userCredentials.response.clientDataJSON
        ),
        attestationObject: base64url.encode(
          userCredentials.response.attestationObject
        ),
      },
    };

    if (userCredentials.response.getTransports) {
      body.response.transports = userCredentials.response.getTransports();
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
    if (loginResponse.success && loginSuccess) {
      loginSuccess();
    }
  }
}
