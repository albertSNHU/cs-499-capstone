/** Define the journal events GraphQL operations and their selected response fields. */

import { gql } from "graphql-request";

/** Share the selected journal event fields across reads and writes. */
export const JOURNAL_EVENT_FIELDS = gql`
  fragment JournalEventFields on JournalEventType {
    id
    eventType
    eventDate
    note
    photos {
      id
      originalFilename
      contentType
      fileSize
      width
      height
      position
      thumbnailUrl
      fullSizeUrl
      createdAt
      updatedAt
    }
    createdAt
    updatedAt
  }
`;

/** Define the journal events query and its response selection for the typed request helpers. */
export const JOURNAL_EVENTS_QUERY = gql`
  ${JOURNAL_EVENT_FIELDS}
  query JournalEvents($growingTrialId: ID!, $limit: Int!, $after: String) {
    journalEvents(
      growingTrialId: $growingTrialId
      limit: $limit
      after: $after
    ) {
      items {
        ...JournalEventFields
      }
      hasNextPage
      endCursor
    }
  }
`;

/** Define the create journal event mutation and its response selection for the typed request helpers. */
export const CREATE_JOURNAL_EVENT_MUTATION = gql`
  ${JOURNAL_EVENT_FIELDS}
  mutation CreateJournalEvent(
    $growingTrialId: ID!
    $eventType: JournalEventEventType!
    $eventDate: Date!
    $note: String!
    $timeZone: String!
  ) {
    createJournalEvent(
      growingTrialId: $growingTrialId
      eventType: $eventType
      eventDate: $eventDate
      note: $note
      timeZone: $timeZone
    ) {
      ...JournalEventFields
    }
  }
`;

/** Define the update journal event mutation and its response selection for the typed request helpers. */
export const UPDATE_JOURNAL_EVENT_MUTATION = gql`
  ${JOURNAL_EVENT_FIELDS}
  mutation UpdateJournalEvent(
    $id: ID!
    $eventType: JournalEventEventType!
    $eventDate: Date!
    $note: String!
    $timeZone: String!
  ) {
    updateJournalEvent(
      id: $id
      eventType: $eventType
      eventDate: $eventDate
      note: $note
      timeZone: $timeZone
    ) {
      ...JournalEventFields
    }
  }
`;

/** Define the delete journal event mutation and its response selection for the typed request helpers. */
export const DELETE_JOURNAL_EVENT_MUTATION = gql`
  mutation DeleteJournalEvent($id: ID!) {
    deleteJournalEvent(id: $id)
  }
`;

/** Define the delete journal photo mutation and its response selection for the typed request helpers. */
export const DELETE_JOURNAL_PHOTO_MUTATION = gql`
  mutation DeleteJournalPhoto($id: ID!) {
    deleteJournalPhoto(id: $id)
  }
`;
