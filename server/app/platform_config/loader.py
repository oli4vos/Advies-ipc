"""Load, validate and select the central configuration.

``/config`` is the single source of truth for brands and domain packs. The
backend reads it here; the frontend reads the same files through its build
step (``frontend/scripts/build-site-config.mjs``). Business rules that use the
configuration (triage, pricing, fees) run only in Python.
"""

import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from ..config import get_settings
from .models import BrandConfig, DomainPack, PlatformConfig


class ConfigError(RuntimeError):
    """Raised when the central configuration is missing or inconsistent."""


@dataclass(frozen=True)
class Registry:
    root: Path
    platform: PlatformConfig
    brands: dict[str, BrandConfig]
    domains: dict[str, DomainPack]

    def brand(self, brand_id: str) -> BrandConfig:
        try:
            return self.brands[brand_id]
        except KeyError as exc:
            raise ConfigError(f"Onbekend merk '{brand_id}' in {self.root / 'brands'}") from exc

    def domain(self, domain_id: str) -> DomainPack:
        try:
            return self.domains[domain_id]
        except KeyError as exc:
            raise ConfigError(f"Onbekend domeinpakket '{domain_id}' in {self.root / 'domains'}") from exc


def _read(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise ConfigError(f"Configuratiebestand ontbreekt: {path}") from exc
    except json.JSONDecodeError as exc:
        raise ConfigError(f"Ongeldige JSON in {path}: {exc}") from exc


def load_registry(root: Path) -> Registry:
    platform = PlatformConfig.model_validate(_read(root / "platform.json"))
    domains = {}
    for path in sorted((root / "domains").glob("*.json")):
        pack = DomainPack.model_validate(_read(path))
        if pack.id != path.stem:
            raise ConfigError(f"{path.name}: id '{pack.id}' moet gelijk zijn aan de bestandsnaam")
        domains[pack.id] = pack
    brands = {}
    for path in sorted((root / "brands").glob("*.json")):
        brand = BrandConfig.model_validate(_read(path))
        if brand.id != path.stem:
            raise ConfigError(f"{path.name}: id '{brand.id}' moet gelijk zijn aan de bestandsnaam")
        if brand.primary_domain not in brand.domains:
            raise ConfigError(f"{path.name}: primaryDomain moet in domains staan")
        missing = [domain_id for domain_id in brand.domains if domain_id not in domains]
        if missing:
            raise ConfigError(f"{path.name}: onbekende domeinpakketten {missing}")
        brands[brand.id] = brand
    registry = Registry(root=root, platform=platform, brands=brands, domains=domains)
    registry.brand(platform.default_brand)
    return registry


@lru_cache(maxsize=4)
def _cached_registry(root: str) -> Registry:
    return load_registry(Path(root))


def get_registry() -> Registry:
    return _cached_registry(get_settings().config_dir)


def active_brand() -> BrandConfig:
    registry = get_registry()
    return registry.brand(get_settings().brand or registry.platform.default_brand)


def active_domain() -> DomainPack:
    return get_registry().domain(active_brand().primary_domain)


@dataclass(frozen=True)
class Rollout:
    brand: BrandConfig
    domain: DomainPack


def validate_rollout(*, production_like: bool) -> Rollout:
    """Validate the whole configuration at startup and fail closed.

    Staging/production may only serve an ACTIVE brand with an ACTIVE primary
    domain pack. Demo environments may run PARKED packs for development.
    """

    brand = active_brand()
    domain = get_registry().domain(brand.primary_domain)
    for kind, item in (("merk", brand), ("domeinpakket", domain)):
        if item.status == "TEMPLATE":
            raise ConfigError(f"Het {kind} '{item.id}' is een sjabloon en kan niet worden gestart")
        if production_like and item.status != "ACTIVE":
            raise ConfigError(
                f"Het {kind} '{item.id}' heeft status {item.status}; staging/productie vereist ACTIVE"
            )
    if production_like:
        # ``_todo`` notes are reminders; a "TODO:" value would be shown to
        # customers, so it blocks a staging/production start.
        open_values = [
            f"{file_name} {path}"
            for file_name, items in rollout_placeholders(get_registry(), brand).items()
            for path, _ in items
            if not path.endswith("_todo")
        ]
        if open_values:
            raise ConfigError(
                "Staging/productie start niet met open placeholders: " + ", ".join(open_values[:10])
                + (f" (+{len(open_values) - 10} meer)" if len(open_values) > 10 else "")
            )
    return Rollout(brand=brand, domain=domain)


def get_domain(domain_id: str) -> DomainPack:
    return get_registry().domain(domain_id)


def find_placeholders(value: Any, prefix: str = "TODO:", path: str = "") -> list[tuple[str, str]]:
    """Return ``(json_path, text)`` for every unfinished value."""

    found: list[tuple[str, str]] = []
    if isinstance(value, dict):
        for key, item in value.items():
            child = f"{path}.{key}" if path else key
            if key == "_todo":
                found.append((child, str(item)))
            else:
                found.extend(find_placeholders(item, prefix, child))
    elif isinstance(value, list):
        for index, item in enumerate(value):
            found.extend(find_placeholders(item, prefix, f"{path}[{index}]"))
    elif isinstance(value, str) and value.startswith(prefix):
        found.append((path, value))
    return found


def rollout_placeholders(registry: Registry, brand: BrandConfig) -> dict[str, list[tuple[str, str]]]:
    """Placeholders per file for one brand and its domain packs."""

    prefix = registry.platform.placeholder_prefix
    report = {
        f"brands/{brand.id}.json": find_placeholders(_read(registry.root / "brands" / f"{brand.id}.json"), prefix)
    }
    for domain_id in brand.domains:
        report[f"domains/{domain_id}.json"] = find_placeholders(
            _read(registry.root / "domains" / f"{domain_id}.json"), prefix
        )
    return report
