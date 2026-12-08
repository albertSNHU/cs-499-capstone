# Verify the GraphQL health query returns an ok response.
def test_healthy_query(client):
    response = client.post(
        '/graphql/',
        data={'query': '{ health }'},
        content_type='application/json',
    )

    assert response.status_code == 200
    assert response.json()['data']['health'] == 'ok'
