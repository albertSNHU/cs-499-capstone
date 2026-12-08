from django.apps import AppConfig


class JournalConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.journal'

    # Connect the handlers that clean up photo files when journal entries are deleted.
    def ready(self):
        from apps.journal import signals  # noqa: F401
