"""Who is asking. Supabase signs people in; this checks the token it gave them."""
import asyncio
import uuid

import jwt
from fastapi import HTTPException, Request


class Accounts:
    def __init__(self, url):
        self.issuer = f"{url.rstrip('/')}/auth/v1"
        # Supabase publishes the public half of its signing key here. The library keeps a copy.
        self.keys = jwt.PyJWKClient(f"{self.issuer}/.well-known/jwks.json", cache_keys=True, timeout=8)

    def check(self, token):
        """The user's id, or an error. Only asymmetric keys: a shared secret is never accepted."""
        key = self.keys.get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            issuer=self.issuer,
            options={"require": ["exp", "sub", "aud", "iss"]},
            leeway=10,
        )
        if claims.get("is_anonymous"):
            raise jwt.InvalidTokenError("an account is needed")
        return str(uuid.UUID(claims["sub"]))


async def signed_in(request: Request):
    """The signed-in user's id, or None for the open demo. A bad token is refused, never treated as the demo."""
    header = request.headers.get("authorization")
    if not header:
        return None
    accounts = request.app.state.accounts
    if accounts is None:
        raise HTTPException(503, "Sign-in is not configured on this server.")
    scheme, _, token = header.partition(" ")
    if scheme.lower() != "bearer" or not token:
        raise HTTPException(401, "Sign in again.")
    try:
        return await asyncio.to_thread(accounts.check, token)
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(503, "Sign-in could not be checked. Try again.")
    except (jwt.PyJWTError, ValueError):
        raise HTTPException(401, "Sign in again.")
