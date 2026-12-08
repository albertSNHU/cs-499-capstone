/** Define the recommendations GraphQL operations and their selected response fields. */

import { gql } from "graphql-request";

/** Define the find plant query and its response selection for the typed request helpers. */
export const FIND_PLANT_QUERY = gql`
  query FindPlant($sunlight: String!, $soil: String!, $growingZone: Int!) {
    plantRecommendation(
      sunlight: $sunlight
      soil: $soil
      growingZone: $growingZone
    ) {
      status
      recommendation {
        plant {
          id
          name
        }
        score
        trialCount
        fullMatches
        differentSoilMatches
        differentSunlightMatches
      }
    }
  }
`;
