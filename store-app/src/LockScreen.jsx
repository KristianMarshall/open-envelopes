// The app lock: covers the app until the phone's fingerprint, face or screen
// lock says it's the owner. It keeps the budget off the screen; the sign-in
// itself is the site's.
import { useCallback, useEffect } from "react";
import { BackHandler, StyleSheet, Text, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { Button, centred, colours } from "./ui";

/** Whether this phone has a screen lock at all */
export const phoneHasLock = async () =>
  (await LocalAuthentication.getEnrolledLevelAsync()) !== LocalAuthentication.SecurityLevel.NONE;

/** Asks the phone to check the person; true when it is satisfied */
export const confirmOwner = async (promptMessage) =>
  (await LocalAuthentication.authenticateAsync({ promptMessage })).success;

export default function LockScreen({ onUnlock }) {
  const unlock = useCallback(async () => {
    // Taking the phone's own lock off needs its PIN, so nobody is let in here
    // who couldn't have unlocked it, and nobody is locked out
    if (!(await phoneHasLock()) || (await confirmOwner("Unlock Open Envelopes"))) onUnlock();
  }, [onUnlock]);

  useEffect(() => {
    unlock();
  }, [unlock]);

  // Back leaves the app instead of moving the budget underneath
  useEffect(() => {
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      BackHandler.exitApp();
      return true;
    });
    return () => listener.remove();
  }, []);

  return (
    <View style={styles.cover} accessibilityViewIsModal>
      <View style={centred.screen}>
        <Text style={centred.title}>Open Envelopes is locked</Text>
        <Button title="Unlock" onPress={unlock} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colours.background },
});
