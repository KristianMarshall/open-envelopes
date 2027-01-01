// Signing in, as the sign-in dialog (Login.jsx) and the store app's page
// (AppSignIn.jsx) show it: the form, or "Sign in with another device" in its
// place.
import { useState } from "react";
import SignInForm from "./SignInForm";
import OtherDeviceSignIn from "./OtherDeviceSignIn";

/**
 * @param {Object} props
 * @param {React.ReactNode} props.heading - Above the form; the other way has its own
 * @param {boolean} props.ready - See SignInForm
 * @param {() => void} props.onSignedIn
 */
export default function SignInScreen({ heading, ready, onSignedIn }) {
  const [withOtherDevice, setWithOtherDevice] = useState(false);
  if (withOtherDevice)
    return <OtherDeviceSignIn onBack={() => setWithOtherDevice(false)} onSignedIn={onSignedIn} />;
  return (
    <>
      {heading}
      <SignInForm ready={ready} onSignedIn={onSignedIn} onOtherDevice={() => setWithOtherDevice(true)} />
    </>
  );
}
