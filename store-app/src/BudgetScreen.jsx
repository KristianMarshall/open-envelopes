// One budget: its own site in a web view that fills the screen, with a strip
// behind the phone's status bar in the colour of the site's top bar. The site
// asks for the app's help through links (siteLinks.js) and messages.
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, BackHandler, Linking, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import * as WebBrowser from "expo-web-browser";
import { DEMO_ADDRESS, isBudgetPage, shownAddress } from "./address";
import { PAGE_SCRIPT } from "./pageScript";
import { serverAnswers } from "./server";
import { shareFile } from "./shareFile";
import { signInThroughBrowser } from "./signIn";
import { BUDGETS_LINK, PASSKEYS_LINK, SET_UP_LINK, SIGN_IN_LINK, USER_AGENT } from "./siteLinks";
import { Button, centred, colours } from "./ui";

// How often the "can't reach" screen asks whether the server is back (ms)
const CHECK_EVERY = 10_000;

// Until the site says its colours (an older server never does)
const START_COLOURS = { topBar: colours.background, page: colours.background, lightText: true };

function CantReach({ address, onRetry, onSwitch }) {
  // The budget comes back by itself, as the site's own such screen does
  useEffect(() => {
    let current = true;
    const timer = setInterval(async () => {
      if ((await serverAnswers(address)) && current) onRetry();
    }, CHECK_EVERY);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [address, onRetry]);

  const isDemo = address === DEMO_ADDRESS;
  return (
    <View style={centred.screen}>
      <Text style={centred.title}>{isDemo ? "Can't reach the demo" : "Can't reach your budget"}</Text>
      <Text style={centred.text}>
        {isDemo
          ? "It isn't answering. Check that this phone is online."
          : `${shownAddress(address)} isn't answering. Check that this phone is online and that the server is running. If you use Tailscale, check that it's on.`}
      </Text>
      <Text style={centred.text}>This screen checks again every few seconds.</Text>
      <Button title="Try again" onPress={onRetry} />
      <Button title={isDemo ? "Your budgets" : "Switch budget"} onPress={onSwitch} quiet />
    </View>
  );
}

export default function BudgetScreen({ address, onSwitch }) {
  const insets = useSafeAreaInsets();
  const webView = useRef(null);
  const canGoBack = useRef(false);
  const [page, setPage] = useState(address);
  const [failed, setFailed] = useState(false);
  // Changing it makes a new web view, after the phone closed the old one's
  // page to free memory
  const [webViewKey, setWebViewKey] = useState(0);
  const [siteColours, setSiteColours] = useState(START_COLOURS);
  const shown = failed ? START_COLOURS : siteColours;

  // Android's back goes back in the budget before it leaves the app
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!canGoBack.current) return false;
      webView.current?.goBack();
      return true;
    });
    return () => listener.remove();
  }, []);

  const showFailed = () => {
    canGoBack.current = false;
    setFailed(true);
  };
  const retry = useCallback(() => {
    setPage(address);
    setFailed(false);
  }, [address]);

  const signIn = async () => {
    const signedInPage = await signInThroughBrowser(address);
    if (signedInPage) setPage(signedInPage);
  };

  const linkActions = {
    [SIGN_IN_LINK]: signIn,
    [BUDGETS_LINK]: onSwitch,
    // Passkeys are made in the browser too
    [PASSKEYS_LINK]: () => WebBrowser.openBrowserAsync(`${address}/settings/users`),
    [SET_UP_LINK]: () => WebBrowser.openBrowserAsync(address),
  };

  // The budget's own pages load here; other sites open in the browser
  const allow = ({ url, isTopFrame }) => {
    if (linkActions[url]) {
      linkActions[url]();
      return false;
    }
    if (isTopFrame === false || isBudgetPage(url, address)) return true;
    if (url.startsWith("https://")) Linking.openURL(url);
    return false;
  };

  const receive = async ({ nativeEvent }) => {
    if (!isBudgetPage(nativeEvent.url, address)) return;
    const message = JSON.parse(nativeEvent.data);
    if (message.type === "colours") setSiteColours(message);
    if (message.type === "file" || message.type === "fileFailed") {
      try {
        if (message.type === "fileFailed") throw new Error("The page couldn't read it.");
        await shareFile(message);
      } catch (error) {
        Alert.alert("The file wasn't saved", error.message);
      }
    }
  };

  return (
    <View style={[styles.fill, { backgroundColor: shown.page, paddingBottom: insets.bottom }]}>
      <StatusBar style={shown.lightText ? "light" : "dark"} />
      <View style={{ height: insets.top, backgroundColor: shown.topBar }} />
      {failed ? (
        <CantReach address={address} onRetry={retry} onSwitch={onSwitch} />
      ) : (
        <WebView
          key={webViewKey}
          ref={webView}
          style={{ flex: 1, backgroundColor: shown.page }}
          source={{ uri: page }}
          applicationNameForUserAgent={USER_AGENT}
          // Links outside this list never reach `allow`
          originWhitelist={["https://*", "openenvelopes://*"]}
          onShouldStartLoadWithRequest={allow}
          // Links that ask for a new window go through `allow` as well
          setSupportMultipleWindows={false}
          injectedJavaScript={PAGE_SCRIPT}
          onMessage={receive}
          onNavigationStateChange={(state) => {
            canGoBack.current = state.canGoBack;
          }}
          onError={showFailed}
          // A proxy's page while the server restarts
          onHttpError={({ nativeEvent }) => nativeEvent.statusCode >= 502 && showFailed()}
          onRenderProcessGone={() => setWebViewKey((key) => key + 1)}
          onContentProcessDidTerminate={() => webView.current?.reload()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
