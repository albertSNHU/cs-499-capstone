/** Load and replace the signed-in account's garden through the GraphQL transport. */

import { createGraphqlClient } from "./client";
import { ClientError } from "graphql-request";
import type { GardenDraft } from "@/app/garden-designer/garden";

/** Keep garden read and save responses aligned, including response-only correlation for newly saved placements. */
const fields = `id name widthCells heightCells placements { id clientId plant { id name } x y }`;

// Loads only the signed-in account's garden through the same-origin proxy.
export async function loadGarden(): Promise<GardenDraft | null> {
  const data = await createGraphqlClient().request<{
    garden: GardenDraft | null;
  }>(`query Garden { garden { ${fields} } }`);
  return data.garden;
}

/** Send a complete garden layout and return the saved IDs, converting transport failures into retryable messages. */
export async function saveGarden(draft: GardenDraft): Promise<GardenDraft> {
  try {
    const data = await createGraphqlClient().request<{
      saveGarden: GardenDraft;
    }>(
      `mutation SaveGarden($input: GardenInput!) { saveGarden(input: $input) { ${fields} } }`,
      {
        input: {
          name: draft.name,
          widthCells: draft.widthCells,
          heightCells: draft.heightCells,

          // Temporary IDs correlate the response only. Sending no persistent ID
          // asks the server to create a row rather than accept a browser-chosen ID.
          placements: draft.placements.map(({ id, isNew, plant, x, y }) => ({
            id: isNew ? null : id,
            clientId: id,
            plantId: plant.id,
            x,
            y,
          })),
        },
      },
    );
    return data.saveGarden;
  } catch (cause) {
    throw new Error(
      cause instanceof ClientError
        ? (cause.response.errors?.[0]?.message ??
            "Save failed. Your draft is preserved; try Save again.")
        : "Save failed. Your draft is preserved; try Save again.",
    );
  }
}
