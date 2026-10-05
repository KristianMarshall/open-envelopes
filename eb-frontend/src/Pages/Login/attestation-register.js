import { fetchWrapper } from "../../utils/api";
import { startRegistration } from "@simplewebauthn/browser";

export default class Register {
  async init(event, loginSuccess) {
    const options = await this.getOptions(event);
    const credential = await startRegistration({ optionsJSON: options });
    const loginResponse = await this.registerWith(credential);
    this.redirect(loginResponse, loginSuccess);
  }

  async getOptions(event) {
    const response = await fetchWrapper({
      method: "POST",
      url: "register/passkey/options",
      body: { email: event?.target[0]?.value },
    });

    return response;
  }

  async registerWith(credential) {
    return fetchWrapper({
      method: "POST",
      url: "register/passkey/verify",
      body: credential,
    });
  }

  redirect(loginResponse, loginSuccess) {
    if (loginResponse.success && loginSuccess) {
      loginSuccess();
    }
  }
}
