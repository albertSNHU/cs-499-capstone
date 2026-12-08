import { Select, Stack, Text } from "@mantine/core";
import {
  GrowingConditions,
  sunlightChoices,
  soilChoices,
  zoneChoices,
} from "@/constants/growingConditions";

type Props = {
  value: GrowingConditions;
  onChange: (value: GrowingConditions) => void;
  disabled?: boolean;
  required?: boolean;
};

/** Share sunlight, soil, and zone selectors with optional required-field labels. */
export function GrowingConditionsInputs({
  value,
  onChange,
  disabled,
  required = false,
}: Props) {
  return (
    <Stack gap="sm">
      <Select
        label="Sunlight"
        clearButtonProps={{
          "aria-hidden": false,
          tabIndex: 0,
          "aria-label": "Clear sunlight",
        }}
        data={sunlightChoices}
        value={value.sunlight}
        required={required}
        clearable={!required}
        disabled={disabled}
        placeholder="Select sunlight"
        onChange={(sunlight) => onChange({ ...value, sunlight })}
      />
      <Select
        label="Soil"
        clearButtonProps={{
          "aria-hidden": false,
          tabIndex: 0,
          "aria-label": "Clear soil",
        }}
        data={soilChoices}
        value={value.soil}
        required={required}
        clearable={!required}
        disabled={disabled}
        placeholder="Select soil"
        onChange={(soil) => onChange({ ...value, soil })}
      />
      <Select
        label="USDA growing zone"
        clearButtonProps={{
          "aria-hidden": false,
          tabIndex: 0,
          "aria-label": "Clear growing zone",
        }}
        data={zoneChoices}
        value={value.growingZone?.toString() ?? null}
        required={required}
        clearable={!required}
        disabled={disabled}
        placeholder="Select zone"
        onChange={(zone) =>
          onChange({ ...value, growingZone: zone ? Number(zone) : null })
        }
      />
      {!required && (
        <Text size="sm" c="dimmed">
          Optional. Only completed trials with all conditions and a rating
          contribute to recommendations.
        </Text>
      )}
    </Stack>
  );
}
