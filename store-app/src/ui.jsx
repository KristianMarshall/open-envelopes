// The look shared by the app's own screens: always dark, with the logo's green.
import { ActivityIndicator, Pressable, StyleSheet, Text } from "react-native";

export const colours = {
  background: "#05080d",
  raised: "#151b24",
  line: "#3b4654",
  text: "#ffffff",
  quiet: "#b4bdc9",
  green: "#6fe9a1",
  onGreen: "#062110",
  problem: "#ff9e9e",
};

export function Button({ title, onPress, quiet = false, busy = false }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.button, quiet ? styles.quiet : styles.main, (pressed || busy) && styles.pressed]}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityState={{ busy }}
    >
      {busy ? (
        <ActivityIndicator color={colours.onGreen} />
      ) : (
        <Text style={[styles.buttonText, { color: quiet ? colours.green : colours.onGreen }]}>{title}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 52, borderRadius: 26, paddingHorizontal: 24, alignItems: "center", justifyContent: "center" },
  main: { backgroundColor: colours.green },
  quiet: { backgroundColor: "transparent" },
  pressed: { opacity: 0.7 },
  buttonText: { fontSize: 17, fontWeight: "600" },
});

/** For screens with a few lines and buttons in the middle */
export const centred = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: "center",
    gap: 16,
    padding: 24,
    width: "100%",
    maxWidth: 480,
    alignSelf: "center",
  },
  title: { color: colours.text, fontSize: 24, fontWeight: "600", textAlign: "center" },
  text: { color: colours.quiet, fontSize: 16, lineHeight: 23, textAlign: "center" },
});
