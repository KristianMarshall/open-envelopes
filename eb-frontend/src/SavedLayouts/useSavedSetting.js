// `useState` for a chart's switch that remembers the choice on this device.
//
//   const [stacked, setStacked] = useSavedSetting("netWorthChart", "stacked", true);
//
// A shared link wins (`urlValue`, undefined when the URL doesn't say), then
// the saved choice, then the default. A `name` that changes while mounted
// (the legend's differs by screen width) is a choice of its own.
import { useState } from "react";
import { readSaved, writeSaved } from "./storage";

function savedValue(viewId, name, defaultValue) {
  const saved = readSaved(viewId)?.[name];
  return typeof saved === typeof defaultValue ? saved : defaultValue;
}

export default function useSavedSetting(viewId, name, defaultValue, urlValue) {
  const [values, setValues] = useState(() => ({
    [name]: urlValue ?? savedValue(viewId, name, defaultValue),
  }));

  let value = values[name];
  if (value === undefined) {
    value = savedValue(viewId, name, defaultValue);
    setValues({ ...values, [name]: value });
  }

  const setValue = (next) => {
    setValues((current) => ({ ...current, [name]: next }));
    writeSaved(viewId, { ...readSaved(viewId), [name]: next });
  };

  return [value, setValue];
}
