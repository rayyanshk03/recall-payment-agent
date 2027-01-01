"""Checks that one shop can never reach another's memory. Run: python test_accounts.py"""
import time
import uuid
from types import SimpleNamespace as NS

import jwt
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi.testclient import TestClient

from accounts import Accounts
from app import app
from memory import Memory

URL = "https://project.supabase.co"
ours, theirs = ec.generate_private_key(ec.SECP256R1()), ec.generate_private_key(ec.SECP256R1())
asha, bilal = str(uuid.uuid4()), str(uuid.uuid4())


def token(user, key=ours, alg="ES256", **changes):
    claims = {"sub": user, "aud": "authenticated", "iss": f"{URL}/auth/v1", "exp": time.time() + 600, **changes}
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, key, algorithm=alg, headers={"kid": "1"})


class Banks:
    """Hindsight with separate banks."""
    def __init__(self):
        self.banks = {}

    async def aretain(self, bank_id, content, document_id, tags, **_):
        self.banks.setdefault(bank_id, {})[document_id] = (content, tags)

    async def alist_documents(self, bank_id, tags, limit, **_):
        return NS(items=[{"id": i} for i, (_, t) in self.banks.get(bank_id, {}).items() if set(t) & set(tags)][:limit])

    @property
    def documents(self):
        return self

    async def delete_document(self, bank_id, document_id):
        del self.banks[bank_id][document_id]

    def found(self, bank_id, tags):
        return [c for c, t in self.banks.get(bank_id, {}).values() if set(t) & set(tags)]

    async def areflect(self, bank_id, query, tags, **_):
        return NS(text=" ".join(self.found(bank_id, tags)) or "nothing", structured_output=None, based_on=None)


def customer(text):
    event = {"date": "2026-12-05", "type": "reply", "invoice_id": "INV-1", "text": text}
    return {"id": "same-id", "name": "Meena", "business": "Shop", "invoices": [], "events": [event]}


with TestClient(app) as api:
    hindsight = Banks()
    app.state.memory, app.state.advisor = Memory(hindsight, "bank"), None
    app.state.accounts = Accounts(URL)
    app.state.accounts.keys = NS(get_signing_key_from_jwt=lambda _: NS(key=ours.public_key()))
    as_ = lambda t: {"Authorization": f"Bearer {t}"}
    ask = lambda headers: api.post("/api/ask", json={"customer": customer("x"), "question": "What?"}, headers=headers)

    # The same customer id in two shops and the demo: each sees only its own.
    for who, text in ((as_(token(asha)), "asha secret"), (as_(token(bilal)), "bilal secret"), ({}, "demo note")):
        assert api.post("/api/sync", json={"customers": [customer(text)]}, headers=who).json() == {"saved": 1}
    for who, text in ((as_(token(asha)), "asha secret"), (as_(token(bilal)), "bilal secret"), ({}, "demo note")):
        answer = ask(who).json()["answer"]
        assert text in answer and answer.count("Note:") == 1, answer
    assert set(hindsight.banks) == {"bank", f"bank-{asha}", f"bank-{bilal}"}

    # Naming another shop in the request changes nothing.
    edit = {"writer": "own-shop", "date": "2026-12-16", "draft": "a", "sent": "asha style"}
    assert api.post("/api/style", json=edit, headers=as_(token(asha))).status_code == 200
    learn = lambda who: api.post("/api/learned", json={"id": "own-shop", "topic": "style"}, headers=who).json()["answer"]
    assert "asha style" in learn(as_(token(asha))) and learn(as_(token(bilal))) == "nothing" and learn({}) == "nothing"

    # Deleting a customer erases it from that shop only, and nobody can erase the shared demo.
    forget = lambda who: api.post("/api/forget", json={"id": "same-id"}, headers=who)
    assert forget({}).status_code == 403
    assert forget(as_(token(bilal))).json() == {"forgotten": 1} and forget(as_(token(bilal))).json() == {"forgotten": 0}
    assert ask(as_(token(bilal))).json()["answer"] == "nothing"
    assert "asha secret" in ask(as_(token(asha))).json()["answer"] and "demo note" in ask({}).json()["answer"]
    assert "asha style" in learn(as_(token(asha))), "what the shop learned stays"

    # Anything wrong with a token is refused. It never falls back to the demo.
    bad = {
        "another key": token(asha, key=theirs),
        "expired": token(asha, exp=time.time() - 60),
        "no expiry": token(asha, exp=None),
        "another project": token(asha, iss="https://other.supabase.co/auth/v1"),
        "another audience": token(asha, aud="anon"),
        "anonymous": token(asha, is_anonymous=True),
        "not a user id": token("../bank"),
        "shared secret": token(asha, key="s" * 32, alg="HS256"),
        "unsigned": jwt.encode({"sub": asha}, None, algorithm="none"),
        "nonsense": "nonsense",
    }
    for why, value in bad.items():
        assert ask(as_(value)).status_code == 401, why
    assert ask({"Authorization": token(asha)}).status_code == 401, "no Bearer"

    # A server without sign-in set up must not file a private shop under the demo.
    app.state.accounts = None
    assert ask(as_(token(asha))).status_code == 503 and ask({}).status_code == 200

print("Shops cannot reach each other.")
