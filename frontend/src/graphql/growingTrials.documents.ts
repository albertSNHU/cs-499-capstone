/** Define the growing trials GraphQL operations and their selected response fields. */

import { gql } from "graphql-request";

/** Share the selected growing trial fields across reads and writes. */
export const GROWING_TRIAL_FIELDS = gql`
  fragment GrowingTrialFields on GrowingTrialType {
    id
    plant {
      id
      name
    }
    container {
      id
      name
    }
    status
    startDate
    startMethod
    endDate
    resultSummary
    sunlight
    soil
    growingZone
    outcomeRating
    createdAt
    updatedAt
  }
`;

/** Define the growing trials query and its response selection for the typed request helpers. */
export const GROWING_TRIALS_QUERY = gql`
  ${GROWING_TRIAL_FIELDS}
  query GrowingTrials(
    $limit: Int!
    $after: String
    $status: GrowingTrialStatusType
  ) {
    growingTrials(limit: $limit, after: $after, status: $status) {
      items {
        ...GrowingTrialFields
      }
      hasNextPage
      hasPreviousPage
      endCursor
    }
  }
`;

/** Define the growing trial setup context query and its response selection for the typed request helpers. */
export const GROWING_TRIAL_SETUP_CONTEXT_QUERY = gql`
  query GrowingTrialSetupContext {
    plants: growingTrialPlantOptions(limit: 1) {
      id
    }
    containers: growingTrialContainerOptions(limit: 1) {
      id
    }
    trials: growingTrials(limit: 1) {
      items {
        id
      }
    }
  }
`;

/** Define the growing trial plant options query and its response selection for the typed request helpers. */
export const GROWING_TRIAL_PLANT_OPTIONS_QUERY = gql`
  query GrowingTrialPlantOptions($search: String, $limit: Int!) {
    growingTrialPlantOptions(search: $search, limit: $limit) {
      id
      name
    }
  }
`;

/** Define the growing trial container options query and its response selection for the typed request helpers. */
export const GROWING_TRIAL_CONTAINER_OPTIONS_QUERY = gql`
  query GrowingTrialContainerOptions($search: String, $limit: Int!) {
    growingTrialContainerOptions(search: $search, limit: $limit) {
      id
      name
    }
  }
`;

/** Define the create growing trial mutation and its response selection for the typed request helpers. */
export const CREATE_GROWING_TRIAL_MUTATION = gql`
  ${GROWING_TRIAL_FIELDS}
  mutation CreateGrowingTrial(
    $plantId: ID!
    $containerId: ID!
    $sunlight: String
    $soil: String
    $growingZone: Int
  ) {
    createGrowingTrial(
      plantId: $plantId
      containerId: $containerId
      sunlight: $sunlight
      soil: $soil
      growingZone: $growingZone
    ) {
      ...GrowingTrialFields
    }
  }
`;

/** Define the start growing trial mutation and its response selection for the typed request helpers. */
export const START_GROWING_TRIAL_MUTATION = gql`
  ${GROWING_TRIAL_FIELDS}
  mutation StartGrowingTrial(
    $id: ID!
    $startDate: Date!
    $startMethod: GrowingTrialStartMethod!
    $timeZone: String!
  ) {
    startGrowingTrial(
      id: $id
      startDate: $startDate
      startMethod: $startMethod
      timeZone: $timeZone
    ) {
      ...GrowingTrialFields
    }
  }
`;

/** Define the complete growing trial mutation and its response selection for the typed request helpers. */
export const COMPLETE_GROWING_TRIAL_MUTATION = gql`
  ${GROWING_TRIAL_FIELDS}
  mutation CompleteGrowingTrial(
    $id: ID!
    $endDate: Date!
    $resultSummary: String
    $timeZone: String!
    $outcomeRating: Int
  ) {
    completeGrowingTrial(
      id: $id
      endDate: $endDate
      resultSummary: $resultSummary
      timeZone: $timeZone
      outcomeRating: $outcomeRating
    ) {
      ...GrowingTrialFields
    }
  }
`;

/** Define the abandon growing trial mutation and its response selection for the typed request helpers. */
export const ABANDON_GROWING_TRIAL_MUTATION = gql`
  ${GROWING_TRIAL_FIELDS}
  mutation AbandonGrowingTrial(
    $id: ID!
    $endDate: Date!
    $resultSummary: String
    $timeZone: String!
  ) {
    abandonGrowingTrial(
      id: $id
      endDate: $endDate
      resultSummary: $resultSummary
      timeZone: $timeZone
    ) {
      ...GrowingTrialFields
    }
  }
`;

/** Define the update growing trial result mutation and its response selection for the typed request helpers. */
export const UPDATE_GROWING_TRIAL_RESULT_MUTATION = gql`
  ${GROWING_TRIAL_FIELDS}
  mutation UpdateGrowingTrialResult(
    $id: ID!
    $endDate: Date!
    $resultSummary: String
    $timeZone: String!
    $outcomeRating: Int
  ) {
    updateGrowingTrialResult(
      id: $id
      endDate: $endDate
      resultSummary: $resultSummary
      timeZone: $timeZone
      outcomeRating: $outcomeRating
    ) {
      ...GrowingTrialFields
    }
  }
`;

/** Define the update growing trial conditions mutation and its response selection for the typed request helpers. */
export const UPDATE_GROWING_TRIAL_CONDITIONS_MUTATION = gql`
  ${GROWING_TRIAL_FIELDS}
  mutation UpdateGrowingTrialConditions(
    $id: ID!
    $sunlight: String
    $soil: String
    $growingZone: Int
  ) {
    updateGrowingTrialConditions(
      id: $id
      sunlight: $sunlight
      soil: $soil
      growingZone: $growingZone
    ) {
      ...GrowingTrialFields
    }
  }
`;
