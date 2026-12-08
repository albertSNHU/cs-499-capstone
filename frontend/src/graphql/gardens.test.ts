import { saveGarden } from "./gardens";
import { createGraphqlClient } from "./client";

jest.mock("./client", () => ({ createGraphqlClient: jest.fn() }));

test("only persisted IDs are updates; temporary IDs are correlation only", async () => {
  const placements = [
    { id: "existing", plant: { id: "1", name: "Basil" }, x: 0, y: 0 },
    {
      id: "temporary",
      isNew: true,
      plant: { id: "1", name: "Basil" },
      x: 1,
      y: 0,
    },
  ];
  const request = jest
    .fn()
    .mockResolvedValue({
      saveGarden: { placements: [{ id: "persistent", clientId: "temporary" }] },
    });
  jest
    .mocked(createGraphqlClient)
    .mockReturnValue({ request } as unknown as ReturnType<
      typeof createGraphqlClient
    >);
  const result = await saveGarden({
    name: "Garden",
    widthCells: 2,
    heightCells: 2,
    placements,
  });
  expect(request.mock.calls[0][1].input.placements).toEqual([
    { id: "existing", clientId: "existing", plantId: "1", x: 0, y: 0 },
    { id: null, clientId: "temporary", plantId: "1", x: 1, y: 0 },
  ]);
  expect(result.placements[0].id).toBe("persistent");
});
