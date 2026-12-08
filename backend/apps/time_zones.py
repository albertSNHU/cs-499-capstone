# Validate browser time-zone identifiers shared by trial dates, journal entries, and weekly tasks.

from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

# Reject longer browser zone identifiers before consulting the zone database.
MAX_TIME_ZONE_LENGTH = 255


# Signal that a supplied browser zone cannot be safely resolved.
class InvalidBrowserTimeZone(Exception):
    pass


# Trim and resolve a nonempty IANA zone key of at most 255 characters, raising
# InvalidBrowserTimeZone on invalid input.
def parse_browser_time_zone(value: object) -> ZoneInfo:
    if not isinstance(value, str):
        raise InvalidBrowserTimeZone

    key = value.strip()
    if not key or len(key) > MAX_TIME_ZONE_LENGTH:
        raise InvalidBrowserTimeZone

    try:
        return ZoneInfo(key)
    except (OSError, TypeError, ValueError, ZoneInfoNotFoundError) as exc:
        raise InvalidBrowserTimeZone from exc
