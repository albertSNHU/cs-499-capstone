"""Existing behavior tests use an explicit account and authenticated client."""
import pytest


# Speed up isolated account tests without changing production password hashing.
@pytest.fixture(autouse=True)
def fast_test_passwords(settings):

    # Only isolated tests use the fast hasher; production keeps Django defaults.
    settings.PASSWORD_HASHERS = ['django.contrib.auth.hashers.MD5PasswordHasher']


# Create the explicit account used by existing gardening behavior tests.
@pytest.fixture
def actor(db, django_user_model):
    return django_user_model.objects.create_user(username='test-gardener', password='Test-garden-password-728!')


# Sign the standard Django test client into the test account.
@pytest.fixture
def client(client, actor):
    client.force_login(actor)
    return client


# Provide direct schema tests with a request carrying the authenticated actor.
@pytest.fixture
def graphql_context(actor):
    from django.test import RequestFactory
    request = RequestFactory().post('/graphql/')
    request.user = actor
    return {'request': request}
