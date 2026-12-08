/** Define the weekly tasks GraphQL operations and their selected response fields. */

import { gql } from "graphql-request";

/** Define the weekly tasks query and its response selection for the typed request helpers. */
export const WEEKLY_TASKS_QUERY = gql`
  query WeeklyTasks($timeZone: String!) {
    weeklyTasks(timeZone: $timeZone) {
      startDate
      endDate
      days {
        date
        tasks {
          key
          text
        }
      }
    }
  }
`;
