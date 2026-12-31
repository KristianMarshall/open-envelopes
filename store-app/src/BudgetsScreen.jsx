// The first screen, and "Switch budget": the budgets on this phone, adding
// one by its address, removing one, the demo for whoever has none yet, and the
// app lock.
import { useEffect, useState } from "react";
import { Alert, BackHandler, Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { DEMO_ADDRESS, budgetOrigin, shownAddress } from "./address";
import { budgetAt } from "./server";
import { Button, colours } from "./ui";

const PROBLEMS = {
  none: "No budget answers at that address. Check the spelling, that this phone is online and that the server is running.",
  old: "That budget's server is too old for this app. Update it to version 2.40.4 or later, then try again.",
};

function AddBudget({ onAdd }) {
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState(null);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    const address = budgetOrigin(typed);
    if (!address) return setProblem("Enter the address you open your budget at. It has to use https.");
    setProblem(null);
    setBusy(true);
    const found = await budgetAt(address);
    setBusy(false);
    if (found === "ok") onAdd(address);
    else setProblem(PROBLEMS[found]);
  };

  return (
    <View style={styles.group}>
      <Text style={styles.heading}>Add a budget</Text>
      <TextInput
        style={styles.input}
        value={typed}
        onChangeText={setTyped}
        onSubmitEditing={add}
        accessibilityLabel="Your budget's address"
        placeholder="budget.example.com"
        placeholderTextColor="#8792a0"
        autoCapitalize="none"
        autoCorrect={false}
        inputMode="url"
      />
      {problem && (
        <Text style={styles.problem} accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      <Button title="Open" onPress={add} busy={busy} />
    </View>
  );
}

export default function BudgetsScreen({ budgets, onOpen, onRemove, onBack, lockOn, onLockChange }) {
  // Android's back returns to the budget that was open, if there is one
  useEffect(() => {
    if (!onBack) return;
    const listener = BackHandler.addEventListener("hardwareBackPress", () => {
      onBack();
      return true;
    });
    return () => listener.remove();
  }, [onBack]);

  const askToRemove = (address) =>
    Alert.alert(
      `Remove ${shownAddress(address)}?`,
      "It only leaves this list. The budget itself isn't touched, and you can add it again. To sign out as well, log out in the budget first.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Remove", style: "destructive", onPress: () => onRemove(address) },
      ],
    );

  return (
    <ScrollView contentContainerStyle={styles.screen} keyboardShouldPersistTaps="handled">
      <View style={styles.top}>
        <Image source={require("../assets/logo.png")} style={styles.logo} accessible={false} />
        <Text style={styles.title}>Open Envelopes</Text>
      </View>

      {budgets.length > 0 && (
        <View style={styles.group}>
          <Text style={styles.heading}>Your budgets</Text>
          {budgets.map((address) => (
            <View key={address} style={styles.row}>
              <Pressable
                style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
                onPress={() => onOpen(address)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${shownAddress(address)}`}
              >
                <Text style={styles.address}>{shownAddress(address)}</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
                onPress={() => askToRemove(address)}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${shownAddress(address)}`}
              >
                <Text style={styles.removeText}>Remove</Text>
              </Pressable>
            </View>
          ))}
        </View>
      )}

      <AddBudget onAdd={onOpen} />

      <View style={styles.group}>
        <Text style={styles.heading}>Just looking?</Text>
        <Text style={styles.small}>
          Try a made-up household's budget. There's nothing to sign in to, and nothing you change is saved.
        </Text>
        <Button title="Open the demo" onPress={() => onOpen(DEMO_ADDRESS)} quiet />
      </View>

      {budgets.length > 0 && (
        <View style={[styles.row, styles.lock]}>
          <View style={styles.lockText}>
            <Text style={styles.address}>App lock</Text>
            <Text style={styles.small}>
              Asks for your fingerprint, face or screen lock when you open the app, and after a minute away.
            </Text>
          </View>
          <Switch
            value={lockOn}
            onValueChange={onLockChange}
            accessibilityLabel="App lock"
            trackColor={{ false: colours.line, true: "#2f8f5b" }}
            thumbColor={lockOn ? colours.green : "#d5dbe3"}
          />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, justifyContent: "center", gap: 32, padding: 24, width: "100%", maxWidth: 520, alignSelf: "center" },
  top: { alignItems: "center", gap: 12 },
  logo: { width: 96, height: 96, resizeMode: "contain" },
  title: { color: colours.text, fontSize: 26, fontWeight: "600" },
  group: { gap: 12 },
  heading: { color: colours.quiet, fontSize: 15, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: colours.raised, borderRadius: 14 },
  rowMain: { flex: 1, minHeight: 56, justifyContent: "center", paddingLeft: 16, paddingVertical: 12 },
  address: { color: colours.text, fontSize: 17 },
  remove: { minHeight: 56, justifyContent: "center", paddingHorizontal: 16 },
  removeText: { color: colours.quiet, fontSize: 15 },
  pressed: { opacity: 0.6 },
  input: {
    color: colours.text,
    fontSize: 17,
    minHeight: 54,
    borderWidth: 1,
    borderColor: colours.line,
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  problem: { color: colours.problem, fontSize: 15, lineHeight: 21 },
  lock: { padding: 16, gap: 16 },
  lockText: { flex: 1, gap: 4 },
  small: { color: colours.quiet, fontSize: 14, lineHeight: 20 },
});
