import { Button, Group, NumberInput, Stack, TextInput } from "@mantine/core";
import type { SettingsValues } from "./useGardenSettings";

/** Collect a garden name and dimensions in cells for local draft configuration. */
export function GardenSettings({
  mode,
  disabled,
  onApply,
  values,
  onChange,
  onCancel,
}: {
  mode: "create" | "edit";
  disabled: boolean;
  onApply: (name: string, width: number, height: number) => void;
  values: SettingsValues;
  onChange: (values: SettingsValues) => void;
  onCancel: () => void;
}) {
  const { name, width, height } = values;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onApply(name, Number(width), Number(height));
      }}
    >
      <Stack gap="sm">
        <TextInput
          label="Garden name"
          required
          maxLength={255}
          value={name}
          disabled={disabled}
          onChange={(event) =>
            onChange({ ...values, name: event.currentTarget.value })
          }
        />
        <Group grow align="flex-start">
          <NumberInput
            label="Width (cells)"
            clampBehavior="none"
            required
            min={1}
            max={20}
            step={1}
            value={width}
            disabled={disabled}
            onChange={(value) => {
              onChange({ ...values, width: value });
            }}
          />
          <NumberInput
            label="Height (cells)"
            clampBehavior="none"
            required
            min={1}
            max={20}
            step={1}
            value={height}
            disabled={disabled}
            onChange={(value) => {
              onChange({ ...values, height: value });
            }}
          />
        </Group>
        <Group justify="flex-end">
          <Button variant="default" onClick={onCancel} disabled={disabled}>
            Cancel
          </Button>
          <Button type="submit" disabled={disabled} variant="light">
            {mode === "edit" ? "Apply name and dimensions" : "Create draft"}
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
