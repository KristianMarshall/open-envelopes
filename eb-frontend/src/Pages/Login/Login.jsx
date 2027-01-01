// The sign-in screen, as a modal: MainLayout opens it for any 401 (closing
// revalidates the page the user was on), and the /login route shows it alone
// (signing in goes to the Dashboard). While no account exists it shows the
// first account's registration instead (PasskeySetup), or restoring a backup
// (RestoreOnSetup). In the tab that just restored a backup it first asks
// whether to sign in as before or make a new passkey (AfterRestore). After the
// last person deleted the budget it says so (BudgetDeleted) until the server
// has a new setup code.
import { useCallback, useEffect, useState } from "react";
import { Avatar, Box, Button, Modal, Stack, Typography } from "@mui/material";
import { LockOutlined } from "@mui/icons-material";
import { useLocation, useNavigate, useRevalidator } from "react-router";
import { fetchWrapper } from "../../utils/api";
import { forgetRestoreCode, restoredPeople } from "../../Backups/restoreCode";
import { STORE_APP_BUDGETS, STORE_APP_SET_UP, STORE_APP_SIGN_IN, inStoreApp } from "../../utils/storeApp";
import { isUnreachable } from "../../utils/unreachable";
import ServerUnreachable from "../../Components/ServerUnreachable/ServerUnreachable";
import SignInScreen from "./SignInScreen";
import PasskeySetup from "./PasskeySetup";
import RestoreOnSetup from "./RestoreOnSetup";
import AfterRestore from "./AfterRestore";
import BudgetDeleted from "./BudgetDeleted";
import { createPasskey } from "./passkeyCeremonies";
import { rememberSignInName } from "./lastSignInName";
import { setupCodeFromHash } from "./setupCodeLink";

const style = {
  position: "absolute",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  width: "min(28rem, calc(100% - 32px))",
  maxHeight: "calc(100% - 32px)",
  overflowY: "auto",
  bgcolor: "background.paper",
  borderRadius: 4,
  boxShadow: 24,
  p: { xs: 3, sm: 4 },
};

// In the store app, where passkeys don't work: the app opens the browser
function InStoreApp({ firstAccount }) {
  return (
    <Stack sx={{ alignItems: "center", gap: 2, textAlign: "center" }}>
      <Avatar sx={{ m: 1, bgcolor: "primary.main" }}>
        <LockOutlined />
      </Avatar>
      <Typography component="h1" variant="h5">
        {firstAccount ? "Set up Open Envelopes" : "Sign in to Open Envelopes"}
      </Typography>
      {firstAccount && (
        <Typography>
          Nobody has an account here yet. Make the first one in your browser, then come back and sign in.
        </Typography>
      )}
      {firstAccount && (
        <Button variant="contained" size="large" href={STORE_APP_SET_UP}>
          Set up in your browser
        </Button>
      )}
      <Button variant={firstAccount ? "text" : "contained"} size="large" href={STORE_APP_SIGN_IN}>
        Sign in with your browser
      </Button>
      <Button href={STORE_APP_BUDGETS}>Switch budget</Button>
    </Stack>
  );
}

export default function Login({ open = true, setOpen }) {
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  // "unknown" while asking, "open" while no account exists, "deleted"
  // after the last person deleted the budget, "unreachable"
  // when the server can't be reached, else "closed" (also when asking fails
  // otherwise). Asked each time the screen opens (MainLayout keeps it
  // mounted, and the answer changes once the first account exists) and on
  // the "Can't reach the server" screen's retries (`asked`).
  const [registration, setRegistration] = useState("unknown");
  const [asked, setAsked] = useState(0);
  // Whether registering needs the setup code (SETUP_CODE on the server)
  const [needsCode, setNeedsCode] = useState(false);
  // The setup code from the link setup prints (#setup=...), read once
  const location = useLocation();
  const [linkCode] = useState(() => setupCodeFromHash(location.hash));
  // A fresh install can restore a backup instead of creating an account
  const [restoring, setRestoring] = useState(false);
  // The household this tab just restored, or null; and whether they chose to
  // sign in with the passkey they have
  const [restored, setRestored] = useState(null);
  const [hasPasskey, setHasPasskey] = useState(false);

  // Takes the code out of the address bar (and so out of a bookmark)
  useEffect(() => {
    if (linkCode) navigate({ pathname: location.pathname, search: location.search }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only once, when the page opened from the link
  }, [linkCode]);

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    Promise.all([fetchWrapper({ url: "register/open" }), restoredPeople()])
      .then(([answer, people]) => {
        if (ignore) return;
        setRestored(people);
        setNeedsCode(answer.needsCode === true);
        setRegistration(answer.deleted ? "deleted" : answer.open ? "open" : "closed");
      })
      .catch((error) => !ignore && setRegistration(isUnreachable(error) ? "unreachable" : "closed"));
    return () => {
      ignore = true;
    };
  }, [open, asked]);

  // The dialog (MainLayout) closes and reloads the page's data; the /login
  // page has no dialog to close, so it goes to the Dashboard
  const loginSuccess = useCallback(async () => {
    forgetRestoreCode();
    if (!setOpen) return navigate("/");
    revalidator.revalidate();
    setOpen(false);
  }, [setOpen, revalidator, navigate]);

  const registerFirstAccount = async (email, setupCode) => {
    const answer = await createPasskey("register/passkey", { email, setupCode });
    rememberSignInName(answer.userEmail);
    await loginSuccess();
  };

  return (
    <Modal slotProps={{ backdrop: { sx: { backdropFilter: "blur(4px)" } } }} open={open}>
      <Box sx={style}>
        {registration === "unreachable" ? (
          <ServerUnreachable onRetry={() => setAsked((count) => count + 1)} />
        ) : registration === "deleted" ? (
          <>
            <BudgetDeleted />
            {inStoreApp() && (
              <Button sx={{ mt: 1 }} href={STORE_APP_BUDGETS}>
                Switch budget
              </Button>
            )}
          </>
        ) : inStoreApp() ? (
          <InStoreApp firstAccount={registration === "open"} />
        ) : registration === "open" && restoring ? (
          <RestoreOnSetup askCode={needsCode} initialCode={linkCode} onBack={() => setRestoring(false)} />
        ) : registration === "open" ? (
          <>
            <PasskeySetup
              title="Set up Open Envelopes"
              intro="Nobody has an account yet. The first account starts the budget; you can invite the rest of your household later from Settings > Users and passkeys."
              askCode={needsCode}
              initialCode={linkCode}
              askName
              lastStep="Your budget opens with a short checklist to get you started."
              onCreate={registerFirstAccount}
            />
            <Button fullWidth sx={{ mt: 1 }} onClick={() => setRestoring(true)}>
              Restore a backup instead
            </Button>
          </>
        ) : restored && !hasPasskey ? (
          <AfterRestore people={restored} onSignIn={() => setHasPasskey(true)} />
        ) : (
          <Stack sx={{ alignItems: "center", gap: 2 }}>
            <SignInScreen
              heading={
                <>
                  <Avatar sx={{ m: 1, bgcolor: "primary.main" }}>
                    <LockOutlined />
                  </Avatar>
                  <Typography component="h1" variant="h5">
                    Sign in to Open Envelopes
                  </Typography>
                </>
              }
              ready={registration === "closed"}
              onSignedIn={loginSuccess}
            />
            {restored && <Button onClick={() => setHasPasskey(false)}>I&apos;m at a new address</Button>}
          </Stack>
        )}
      </Box>
    </Modal>
  );
}
