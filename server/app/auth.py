"""Identity boundary for the local demo and a standards-based OIDC provider.

The demo identities are explicit and remain unavailable in staging/production.
Production accepts only a verified JWT from the configured OIDC provider. The
rest of the application receives the same small ``Actor`` abstraction in both
cases, which keeps the domain services independent of the identity vendor.
"""

from dataclasses import dataclass
from functools import lru_cache
from typing import Annotated

import jwt
from fastapi import Depends, Header, HTTPException, status
from jwt import PyJWKClient
from sqlalchemy import Select, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import models
from .config import KNOWN_ROLES, get_settings
from .db import get_session
from .platform_config import active_demo


@dataclass(frozen=True)
class Actor:
    user: models.User

    @property
    def role(self) -> str:
        return self.user.role


DEMO_EXPERT_TOKEN = "demo-advisor"

DEMO_IDENTITIES = {
    "demo-customer": ("klantdemo@example.test", "CUSTOMER", "Klantdemo"),
    "demo-customer-2": ("klantdemo2@example.test", "CUSTOMER", "Klantdemo 2"),
    # Shown under the fictional name in the active domain's demo pack.
    DEMO_EXPERT_TOKEN: ("adviseurdemo@example.test", "ADVISOR", "Specialistdemo"),
    "demo-advisor-2": ("adviseurdemo2@example.test", "ADVISOR", "Specialistdemo 2"),
    "demo-admin": ("beheerdersdemo@example.test", "ADMIN", "Beheerdersdemo"),
}


def require_mfa_assurance(role: str, claims: dict, required_roles: set[str]) -> None:
    """Reject privileged OIDC sessions that have not completed MFA."""

    if role in required_roles and claims.get("aal") != "aal2":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Voor deze platformrol is een bevestigde MFA-sessie vereist.",
        )


def _add_user(session: Session, user: models.User, lookup: Select) -> models.User | None:
    """Store a new user; when a parallel first request won, return that one."""

    session.add(user)
    try:
        session.commit()
    except IntegrityError:
        session.rollback()
        return session.scalar(lookup)
    return user


def ensure_demo_actor(session: Session, token: str) -> Actor:
    """Find or create a demo identity; callers check ``is_demo_env`` first."""

    email, role, display_name = DEMO_IDENTITIES[token]
    if token == DEMO_EXPERT_TOKEN:
        display_name = active_demo().expert.name
    lookup = select(models.User).where(models.User.email == email)
    user = session.scalar(lookup)
    if user is None:
        user = _add_user(
            session,
            models.User(email=email, role=role, display_name=display_name, is_demo=True),
            lookup,
        )
    elif user.is_demo and user.display_name != display_name:
        # A local database may have been created under another brand. Commit:
        # a GET request would otherwise lose the new name.
        user.display_name = display_name
        session.commit()
    return Actor(user=user)


def _may_link_by_email(user: models.User, claims: dict) -> bool:
    return claims.get("email_verified") is True and not user.is_demo and user.auth_provider_id is None


@lru_cache(maxsize=4)
def _jwks_client(url: str) -> PyJWKClient:
    return PyJWKClient(url)


def _oidc_actor(session: Session, token: str) -> Actor:
    settings = get_settings()
    if settings.auth_mode.lower() != "oidc" or not all(
        (settings.auth_jwks_url, settings.auth_issuer, settings.auth_audience)
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Productie-authenticatie is niet volledig geconfigureerd.",
        )

    try:
        signing_key = _jwks_client(settings.auth_jwks_url).get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            signing_key,
            algorithms=["RS256", "ES256"],
            audience=settings.auth_audience,
            issuer=settings.auth_issuer,
            options={"require": ["exp", "sub"]},
        )
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Ongeldige of verlopen aanmelding.",
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except Exception as exc:
        # Do not expose provider/network details. An unavailable identity provider
        # is an operational outage, not an invalid customer token.
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="De authenticatieservice is tijdelijk niet beschikbaar.",
        ) from exc

    subject = str(claims["sub"])
    app_metadata = claims.get("app_metadata")
    # Roles must come from an identity-provider-managed claim, never from a
    # user-editable profile claim. Providers should map their trusted role
    # claim into app_metadata.role or this namespaced claim.
    role = None
    if isinstance(app_metadata, dict):
        role = app_metadata.get("role")
    role = role or claims.get("https://fiscale-lijn.nl/role")
    if role not in KNOWN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Je account heeft nog geen toegestane platformrol.",
        )
    require_mfa_assurance(role, claims, settings.mfa_required_role_set)

    email = str(claims.get("email") or f"{subject}@auth.invalid")
    display_name = str(claims.get("name") or claims.get("preferred_username") or email)
    lookup = select(models.User).where(models.User.auth_provider_id == subject)
    user = session.scalar(lookup)
    if user is None:
        user = session.scalar(select(models.User).where(models.User.email == email))
        if user is not None and user.auth_provider_id != subject and not _may_link_by_email(user, claims):
            # Linking an existing account by e-mail is only safe when the
            # identity provider has verified that address, and never for a
            # demo identity whose address is publicly known.
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Accountkoppeling is ongeldig.")
    if user is not None and user.auth_provider_id not in {None, subject}:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Accountkoppeling is ongeldig.")

    changed = False
    if user is None:
        user = _add_user(
            session,
            models.User(
                email=email,
                auth_provider_id=subject,
                role=role,
                display_name=display_name,
                is_demo=False,
            ),
            lookup,
        )
        if user is None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Accountkoppeling is ongeldig.")
    else:
        if user.auth_provider_id != subject:
            user.auth_provider_id = subject
            changed = True
        if user.role != role:
            user.role = role
            changed = True
        if user.display_name != display_name:
            user.display_name = display_name
            changed = True
    if changed:
        session.commit()
        session.refresh(user)
    return Actor(user=user)


def get_current_actor(
    authorization: Annotated[str | None, Header()] = None,
    session: Session = Depends(get_session),
) -> Actor:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Demo-aanmelding ontbreekt.",
            headers={"WWW-Authenticate": "Bearer"},
    )
    token = authorization.removeprefix("Bearer ").strip()
    if get_settings().is_demo_env:
        if token not in DEMO_IDENTITIES:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Ongeldige demo-aanmelding.")
        return ensure_demo_actor(session, token)
    return _oidc_actor(session, token)


def require_role(actor: Actor, *roles: str) -> None:
    if actor.role not in roles:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Niet bevoegd voor deze actie.")


def require_case_customer(actor: Actor, case: models.Case) -> None:
    require_role(actor, "CUSTOMER")
    if actor.user.id != case.customer_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Deze casus is niet van jou.")


def require_selected_expert(session: Session, actor: Actor, case: models.Case) -> models.ExpertClaim:
    require_role(actor, "ADVISOR")
    claim = session.scalar(
        select(models.ExpertClaim).where(
            models.ExpertClaim.case_id == case.id,
            models.ExpertClaim.expert_id == actor.user.id,
            models.ExpertClaim.status == "SELECTED",
        )
    )
    if claim is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Je bent niet de gekozen adviseur.")
    return claim
