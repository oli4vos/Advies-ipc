"""Central brand and domain configuration (the "rode loper")."""

from .loader import (
    ConfigError,
    Registry,
    active_brand,
    active_demo,
    active_domain,
    find_placeholders,
    get_domain,
    get_registry,
    load_registry,
    rollout_placeholders,
    validate_rollout,
)
from .models import BrandConfig, DemoPack, DomainPack, PlatformConfig, Topic

__all__ = [
    "BrandConfig",
    "ConfigError",
    "DemoPack",
    "DomainPack",
    "PlatformConfig",
    "Registry",
    "Topic",
    "active_brand",
    "active_demo",
    "active_domain",
    "find_placeholders",
    "get_domain",
    "get_registry",
    "load_registry",
    "rollout_placeholders",
    "validate_rollout",
]
