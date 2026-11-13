import { useMemo } from "react";

/**
 * The selected option of an Autocomplete, as an object that stays the same
 * until its ID or name changes. Autocomplete replaces whatever is typed in
 * its field with the selected name whenever `value` is a different object,
 * and the loader's options are new objects after every refresh (a save's, an
 * undo's, another session's change), which wiped a name being typed.
 */
export default function useStableOption(option, idField, nameField) {
  const id = option?.[idField];
  const name = option?.[nameField];
  return useMemo(
    () => (id == null ? null : { [idField]: id, [nameField]: name }),
    [id, name, idField, nameField],
  );
}
