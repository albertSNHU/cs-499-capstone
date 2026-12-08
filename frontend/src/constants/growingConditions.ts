/** Keep growing-condition choices and rating labels consistent across browser forms. */

export const sunlightChoices = [
  { value: "full_sun", label: "Full sun" },
  { value: "partial_sun_shade", label: "Partial sun/shade" },
  { value: "shade", label: "Shade" },
];

/** Keep browser soil values aligned with backend stored choices. */
export const soilChoices = [
  { value: "sandy", label: "Sandy" },
  { value: "silty", label: "Silty" },
  { value: "clay", label: "Clay" },
  { value: "loamy", label: "Loamy" },
  { value: "potting_mix", label: "Potting mix" },
];

/** Offer integer growing zones from 1 through 13 as selector strings. */
export const zoneChoices = Array.from({ length: 13 }, (_, index) => ({
  value: String(index + 1),
  label: String(index + 1),
}));

/** Map ratings from 1 through 5 to their ordered outcome labels. */
export const ratingChoices = [
  "Failed",
  "Struggled",
  "Did okay",
  "Did well",
  "Did very well",
].map((label, index) => ({
  value: String(index + 1),
  label: `${index + 1} - ${label}`,
}));

/** Carry optional sunlight, soil, and numeric zone values shared by trial forms and recommendations. */
export type GrowingConditions = {
  sunlight: string | null;
  soil: string | null;
  growingZone: number | null;
};

/** Represent unset optional growing conditions with explicit null values. */
export const emptyConditions: GrowingConditions = {
  sunlight: null,
  soil: null,
  growingZone: null,
};
