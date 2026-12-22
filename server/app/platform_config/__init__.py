"""Central brand and domain configuration (the "rode loper")."""

from .loader import (
    ConfigError,
    Registry,
    active_brand,
    active_domain,
    find_placeholders,
    get_domain,
    get_registry,
    load_registry,
    rollout_placeholders,
    validate_rollout,
)
from .models import BrandConfig, DomainPack, PlatformConfig, Topic

__all__ = [
    "BrandConfig",
    "ConfigError",
    "DomainPack",
    "PlatformConfig",
    "Registry",
    "Topic",
    "active_brand",
    "active_domain",
    "find_placeholders",
    "get_domain",
    "get_registry",
    "load_registry",
    "rollout_placeholders",
    "validate_rollout",
]
