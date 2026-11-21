// What the sign-in screen and the passkey dialogs say when a passkey request
// fails. null means say nothing: a newer request replaced this one.
export function passkeyErrorText(error) {
  switch (error?.name) {
    case "AbortError":
      return null;
    case "NotAllowedError":
      return "The passkey request was cancelled or timed out. Try again.";
    case "NotSupportedError":
      return "This browser can't offer your passkeys by itself. Enter your email or username and press Continue.";
    case "InvalidStateError":
      return "This device already has a passkey for this account.";
    default:
      return error?.message || "Something went wrong. Try again.";
  }
}
