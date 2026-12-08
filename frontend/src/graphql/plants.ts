/** Define plant response shapes and paginated catalog read/write requests. */

import { createGraphqlClient } from "./client";
import {
  CREATE_PLANT_MUTATION,
  EDIT_PLANT_MUTATION,
  PLANTS_QUERY,
} from "./plants.documents";

/** Represent a saved catalog plant with care notes and audit timestamps. */
export type Plant = {
  id: string;
  name: string;
  careNotes: string;
  createdAt: string;
  updatedAt: string;
};

/** Carry an offset page of plants and forward/backward navigation flags. */
export type PlantPage = {
  items: Plant[];
  hasNextPage: boolean;
  hasPreviousPage: boolean;
};

type PlantsResponse = {
  plants: PlantPage;
};

type CreatePlantResponse = {
  createPlant: Plant;
};

type EditPlantResponse = {
  editPlant: Plant;
};

/** Return the requested offset page of plants with navigation metadata. */
export async function listPlants(limit: number, offset: number) {
  const client = createGraphqlClient();
  const data = await client.request<PlantsResponse>(PLANTS_QUERY, {
    limit,
    offset,
  });

  return data.plants;
}

/** Create a plant with its care notes and return the saved record. */
export async function createPlant(name: string, careNotes: string) {
  const client = createGraphqlClient();
  const data = await client.request<CreatePlantResponse>(
    CREATE_PLANT_MUTATION,
    { name, careNotes },
  );

  return data.createPlant;
}

/** Update a plant name and care notes and return the saved record. */
export async function editPlant(id: string, name: string, careNotes: string) {
  const client = createGraphqlClient();
  const data = await client.request<EditPlantResponse>(EDIT_PLANT_MUTATION, {
    id,
    name,
    careNotes,
  });

  return data.editPlant;
}
