# Define the weekly task values exchanged through GraphQL.

from datetime import date

import strawberry

from apps.tasks.types import WeeklyTaskDay as WeeklyTaskDayValue
from apps.tasks.types import WeeklyTaskWeek as WeeklyTaskWeekValue


# Pair a stable task key with the gardener-facing care prompt.
@strawberry.type
class WeeklyTask:
    key: str
    text: str


# Group care prompts under one browser-local calendar date.
@strawberry.type
class WeeklyTaskDay:
    date: date
    tasks: list[WeeklyTask]


# Carry Monday/Sunday week boundaries and the days that contain care tasks.
@strawberry.type
class WeeklyTaskWeek:
    start_date: date
    end_date: date
    days: list[WeeklyTaskDay]

    # Convert immutable weekly task values into the GraphQL response objects.
    @classmethod
    def from_value(cls, week: WeeklyTaskWeekValue):
        return cls(
            start_date=week.start_date,
            end_date=week.end_date,
            days=[_day_from_value(day) for day in week.days],
        )


# Convert one calendar day and its task values into the GraphQL representation.
def _day_from_value(day: WeeklyTaskDayValue) -> WeeklyTaskDay:
    return WeeklyTaskDay(
        date=day.date,
        tasks=[WeeklyTask(key=task.key, text=task.text) for task in day.tasks],
    )
