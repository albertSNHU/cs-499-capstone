/** Keep unapplied name and dimension edits separate from the garden draft. */

import { useState } from "react";
import type { GardenMetadata } from "./garden";

/** Keep editable name and dimension inputs, including temporarily blank numeric controls. */
export type SettingsValues = {
  name: string;
  width: string | number;
  height: string | number;
};

// Tracks current and starting values so restored settings count as unchanged.
export function useGardenSettings() {
  const [form, setForm] = useState<{
    values: SettingsValues;
    starting: SettingsValues;
  } | null>(null);
  return {
    values: form?.values,
    pending:
      !!form &&
      (form.values.name !== form.starting.name ||
        String(form.values.width) !== String(form.starting.width) ||
        String(form.values.height) !== String(form.starting.height)),

    /** Initialize current and baseline settings from the garden or empty creation fields. */
    open(draft: GardenMetadata | null) {
      const values = {
        name: draft?.name ?? "",
        width: draft?.widthCells ?? "",
        height: draft?.heightCells ?? "",
      };
      setForm({ values, starting: values });
    },

    /** Drop the pending settings form and its dirty-state baseline. */
    close() {
      setForm(null);
    },

    /** Replace the settings form values only while the form is open. */
    change(values: SettingsValues) {
      setForm((current) => (current ? { ...current, values } : null));
    },
  };
}
