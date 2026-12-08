# Define the weekly task values exchanged between scheduling services and their callers.

from dataclasses import dataclass
from datetime import date


# Pair a stable task key with the gardener-facing care prompt.
@dataclass(frozen=True)
class WeeklyTask:
    key: str
    text: str


# Group care prompts under one browser-local calendar date.
@dataclass(frozen=True)
class WeeklyTaskDay:
    date: date
    tasks: tuple[WeeklyTask, ...]


# Carry Monday/Sunday week boundaries and the days that contain care tasks.
@dataclass(frozen=True)
class WeeklyTaskWeek:
    start_date: date
    end_date: date
    days: tuple[WeeklyTaskDay, ...]
