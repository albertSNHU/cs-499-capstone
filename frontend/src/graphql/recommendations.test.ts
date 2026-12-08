import { ClientError } from "graphql-request";
import { GraphQLError } from "graphql";
import { createGraphqlClient } from "./client";
import { findPlant } from "./recommendations";

jest.mock("./client", () => ({ createGraphqlClient: jest.fn() }));
const request = jest.fn();
const conditions = { sunlight: "full_sun", soil: "loamy", growingZone: 7 };

beforeEach(() => {
  jest.resetAllMocks();
  jest
    .mocked(createGraphqlClient)
    .mockReturnValue({ request } as unknown as ReturnType<
      typeof createGraphqlClient
    >);
});

/** Build a structured GraphQL failure for recommendation error-handling tests. */
const serverError = (message: string, code: string) =>
  new ClientError(
    {
      status: 200,
      headers: new Headers(),
      body: "",
      errors: [new GraphQLError(message, { extensions: { code } })],
    },
    { query: "query Test { health }" },
  );

// Users receive useful validation feedback, never private transport or unexpected server details.
it.each([
  [
    "validation",
    serverError("Select valid conditions.", "INVALID_CONDITIONS"),
    "Select valid conditions.",
  ],
  [
    "transport",
    new Error("private transport details"),
    "Check your connection and try again.",
  ],
  [
    "unexpected server",
    serverError("private server details", "INTERNAL_SERVER_ERROR"),
    "Check your connection and try again.",
  ],
])("handles %s failures safely", async (_, error, message) => {
  request.mockRejectedValue(error);
  await expect(findPlant(conditions)).rejects.toThrow(message);
});
