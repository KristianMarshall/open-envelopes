// What the app remembers on the phone: the budgets' addresses, the one open
// last, and whether the app lock is on. The budgets' data stays on their
// servers, and the sign-in is a cookie in the web view.
import * as SecureStore from "expo-secure-store";

export const readBudgets = () => JSON.parse(SecureStore.getItem("budgets") ?? "[]");
export const saveBudgets = (addresses) => SecureStore.setItem("budgets", JSON.stringify(addresses));

export const readOpenBudget = () => SecureStore.getItem("openBudget") || null;
export const saveOpenBudget = (address) => SecureStore.setItem("openBudget", address ?? "");

export const readLockOn = () => SecureStore.getItem("lockOn") === "yes";
export const saveLockOn = (on) => SecureStore.setItem("lockOn", on ? "yes" : "no");
