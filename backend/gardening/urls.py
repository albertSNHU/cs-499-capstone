"""
URL configuration for gardening project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.0/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""

from django.contrib import admin
from django.urls import path
from django.views.decorators.cache import never_cache
from strawberry.django.views import GraphQLView

from apps.journal.views import upload_journal_photo, deliver_journal_photo
from apps.accounts.views import current_session, account_action

from .schema import schema

# Django middleware checks CSRF on unsafe requests, including GraphQL writes,
# photo uploads, and account actions. Private responses must not enter a shared cache.
urlpatterns = [
    path('admin/', admin.site.urls),
    path('graphql/', never_cache(GraphQLView.as_view(schema=schema))),
    path('api/session/', current_session),
    path('api/accounts/<str:action>/', account_action),
    path('api/photos/<int:photo_id>/<str:variant>/', deliver_journal_photo),
    path(
        'api/journal-events/<int:event_id>/photos/',
        upload_journal_photo,
        name='upload-journal-photo',
    ),
]

# No direct MEDIA_URL route: stored files, including old orphaned uploads,
# are accessible only through the owned-photo delivery endpoint.
