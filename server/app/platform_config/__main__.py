"""Validate the configuration and list open placeholders.

Usage (from ``server/``)::

    python -m app.platform_config            # active brand
    python -m app.platform_config --all      # every brand
"""

import sys

from .loader import ConfigError, active_brand, get_registry, rollout_placeholders


def main(argv: list[str]) -> int:
    try:
        registry = get_registry()
        brands = list(registry.brands.values()) if "--all" in argv else [active_brand()]
    except ConfigError as exc:
        print(f"FOUT: {exc}")
        return 1
    except ValueError as exc:  # pydantic.ValidationError
        print(f"FOUT in configuratie:\n{exc}")
        return 1
    print(f"Configuratie geldig: {len(registry.brands)} merken, {len(registry.domains)} domeinpakketten ({registry.root})")
    for brand in brands:
        domain = registry.domain(brand.primary_domain)
        report = rollout_placeholders(registry, brand)
        total = sum(len(items) for items in report.values())
        print(f"\nMerk '{brand.id}' ({brand.status}) -> domein '{domain.id}' v{domain.version} ({domain.status}): {total} open placeholders")
        for file_name, items in report.items():
            for path, text in items:
                print(f"  {file_name}  {path}: {text}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
