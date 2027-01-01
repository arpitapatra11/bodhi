def test_chat_answers_in_the_chosen_language(client_with_fake):
    client = client_with_fake([{"text": "Ionic equilibrium is..."}])
    body = {"session_id": "s", "question": "explain ionic equilibrium", "language": "en"}
    assert client.post("/api/chat", json=body).json() == {"text": "Ionic equilibrium is..."}
    assert client.post("/api/chat", json={**body, "question": "  "}).status_code == 422
    assert client.post("/api/chat", json={**body, "history": ["x" * 2001]}).status_code == 422
