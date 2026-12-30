"""Validate the configuration, list open placeholders, or roll out a new brand.

Usage (from ``server/``)::

    python -m app.platform_config            # active brand
    python -m app.platform_config --all      # every brand
    python -m app.platform_config new --domain huurrecht --brand huurhulp \
        [--domain-name "Huurrecht"] [--prefix HR]
"""

import argparse
import sys
from pathlib import Path

from ..config import get_settings
from .loader import ConfigError, active_brand, get_registry, is_demo_file, rollout_placeholders
from .scaffold import next_steps, scaffold


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="python -m app.platform_config")
    parser.add_argument("--all", action="store_true", help="toon alle merken in plaats van het actieve merk")
    commands = parser.add_subparsers(dest="command")
    new = commands.add_parser("new", help="nieuw merk, en zo nodig een nieuw domein, uit de sjablonen")
    new.add_argument("--domain", required=True, help="id van het domein; bestaat het al, dan komt alleen het merk erbij")
    new.add_argument("--brand", required=True, help="id van het nieuwe merk")
    new.add_argument("--domain-name", help="naam van een nieuw domein (standaard afgeleid van de id)")
    new.add_argument("--prefix", help="afkorting voor vraagcodes van een nieuw domein, bijvoorbeeld HR")
    return parser


def _report(show_all: bool) -> None:
    registry = get_registry()
    brands = list(registry.brands.values()) if show_all else [active_brand()]
    print(f"Configuratie geldig: {len(registry.brands)} merken, {len(registry.domains)} domeinpakketten ({registry.root})")
    for brand in brands:
        domain = registry.domain(brand.primary_domain)
        report = rollout_placeholders(registry, brand)
        total = sum(len(items) for items in report.values())
        print(f"\nMerk '{brand.id}' ({brand.status}) -> domein '{domain.id}' v{domain.version} ({domain.status}): {total} open placeholders")
        for file_name, items in report.items():
            note = " (demo, blokkeert livegang niet)" if is_demo_file(file_name) else ""
            for path, text in items:
                print(f"  {file_name}{note}  {path}: {text}")


def _new(args: argparse.Namespace) -> None:
    result = scaffold(
        Path(get_settings().config_dir),
        domain_id=args.domain,
        brand_id=args.brand,
        domain_name=args.domain_name,
        prefix=args.prefix,
    )
    if result.domain_created:
        print(f"Domein '{result.domain_id}' ({result.case_prefix}) en merk '{result.brand_id}' aangemaakt, status PARKED:")
    else:
        print(f"Merk '{result.brand_id}' aangemaakt op het bestaande domein '{result.domain_id}', status PARKED:")
        if args.domain_name or args.prefix:
            print("  Let op: --domain-name en --prefix zijn genegeerd, het domein bestaat al.")
    for path in result.files:
        print(f"  {path}")
    print(f"\n{next_steps(result)}")


def main(argv: list[str]) -> int:
    args = _parser().parse_args(argv)
    try:
        if args.command == "new":
            _new(args)
        else:
            _report(args.all)
    except ConfigError as exc:
        print(f"FOUT: {exc}")
        return 1
    except ValueError as exc:  # pydantic.ValidationError
        print(f"FOUT in configuratie:\n{exc}")
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
