// Open Envelopes for phones: a list of budgets, and each household's own site
// in a web view (plan: docs/plans/app-stores.md; guide: docs/code/store-app.md).
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, AppState, KeyboardAvoidingView, StyleSheet, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import BudgetScreen from "./BudgetScreen";
import BudgetsScreen from "./BudgetsScreen";
import { DEMO_ADDRESS } from "./address";
import LockScreen, { confirmOwner, phoneHasLock } from "./LockScreen";
import { readBudgets, readLockOn, readOpenBudget, saveBudgets, saveLockOn, saveOpenBudget } from "./storage";
import { colours } from "./ui";

// Shorter trips out of the app (the sign-in, a file picker) don't lock it
const LOCK_AFTER_MS = 60_000;

/** `[locked, unlock]`: locked at the start, and after LOCK_AFTER_MS away */
function useAppLock(lockOn) {
  const [locked, setLocked] = useState(lockOn);
  const leftAt = useRef(null);

  useEffect(() => {
    if (!lockOn) return;
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "background") leftAt.current = Date.now();
      if (state !== "active" || leftAt.current === null) return;
      if (Date.now() - leftAt.current > LOCK_AFTER_MS) setLocked(true);
      leftAt.current = null;
    });
    return () => listener.remove();
  }, [lockOn]);

  return [locked, useCallback(() => setLocked(false), [])];
}

export default function App() {
  const [budgets, setBudgets] = useState(readBudgets);
  const [openBudget, setOpenBudget] = useState(readOpenBudget);
  // The list is showing over the budget that was open ("Switch budget")
  const [switching, setSwitching] = useState(false);
  const [lockOn, setLockOn] = useState(readLockOn);
  const [locked, unlock] = useAppLock(lockOn);

  const changeOpenBudget = (address) => {
    saveOpenBudget(address);
    setOpenBudget(address);
  };

  const open = (address) => {
    // The demo has its own button in the list
    if (address !== DEMO_ADDRESS && !budgets.includes(address)) {
      const added = [...budgets, address];
      saveBudgets(added);
      setBudgets(added);
    }
    changeOpenBudget(address);
    setSwitching(false);
  };

  const remove = (address) => {
    const left = budgets.filter((budget) => budget !== address);
    saveBudgets(left);
    setBudgets(left);
    if (address === openBudget) changeOpenBudget(null);
  };

  const changeLock = async (on) => {
    if (on && !(await phoneHasLock())) {
      Alert.alert("Set a screen lock first", "The app lock uses this phone's own fingerprint, face or PIN.");
      return;
    }
    if (!(await confirmOwner(on ? "Turn on the app lock" : "Turn off the app lock"))) return;
    saveLockOn(on);
    setLockOn(on);
  };

  const showList = useCallback(() => setSwitching(true), []);
  const backToBudget = useCallback(() => setSwitching(false), []);

  return (
    <SafeAreaProvider>
      <KeyboardAvoidingView style={styles.app} behavior="padding">
        <View style={styles.app} importantForAccessibility={locked ? "no-hide-descendants" : "auto"}>
          {openBudget && !switching ? (
            <BudgetScreen key={openBudget} address={openBudget} onSwitch={showList} />
          ) : (
            <SafeAreaView style={styles.app}>
              <StatusBar style="light" />
              <BudgetsScreen
                budgets={budgets}
                onOpen={open}
                onRemove={remove}
                onBack={openBudget ? backToBudget : null}
                lockOn={lockOn}
                onLockChange={changeLock}
              />
            </SafeAreaView>
          )}
        </View>
        {locked && <LockScreen onUnlock={unlock} />}
      </KeyboardAvoidingView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({ app: { flex: 1, backgroundColor: colours.background } });
