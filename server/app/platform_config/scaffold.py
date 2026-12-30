"""Roll out a new brand, and if needed a new domain, from the templates.

Everything is built and validated in a temporary copy of the configuration
first. Only a complete, valid result is written, and never over an existing
file.
"""

import json
import re
import shutil
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .loader import DEMO_DIR, ConfigError, Registry, _read, load_registry

ID_PATTERN = re.compile(r"[a-z][a-z0-9-]*")
PREFIX_PATTERN = re.compile(r"[A-Z][A-Z0-9]{0,5}")
MAX_ID_LENGTH = 64  # brand_id and domain_pack_id columns
MAX_NAME_LENGTH = 80  # category column; see ShortLabel in models.py


@dataclass(frozen=True)
class ScaffoldResult:
    brand_id: str
    domain_id: str
    domain_created: bool
    case_prefix: str
    files: list[Path]


def _check_id(option: str, value: str) -> None:
    if not ID_PATTERN.fullmatch(value) or len(value) > MAX_ID_LENGTH:
        raise ConfigError(
            f"{option} '{value}' is ongeldig: gebruik kleine letters, cijfers en streepjes, "
            f"begin met een letter en gebruik maximaal {MAX_ID_LENGTH} tekens"
        )


def _display_name(item_id: str) -> str:
    words = " ".join(part for part in item_id.split("-") if part)
    return words[:1].upper() + words[1:]


def _case_prefix(domain_id: str, requested: str | None, registry: Registry) -> str:
    in_use = {pack.case_prefix.upper(): pack.id for pack in registry.domains.values()}
    if requested is not None:
        prefix = requested.strip().upper()
        if not PREFIX_PATTERN.fullmatch(prefix):
            raise ConfigError(
                f"--prefix '{requested}' is ongeldig: gebruik 1 tot 6 letters of cijfers, begin met een letter"
            )
        if prefix in in_use:
            raise ConfigError(f"--prefix '{prefix}' is al in gebruik bij domein '{in_use[prefix]}'")
        return prefix
    letters = domain_id.replace("-", "").upper()
    for length in range(2, 7):
        if letters[:length] not in in_use:
            return letters[:length]
    raise ConfigError("Geen vrije code-afkorting gevonden; kies er zelf een met --prefix")


def _domain_files(
    root: Path, domain_id: str, name: str, prefix: str
) -> dict[str, dict[str, Any]]:
    domain = _read(root / "templates" / "domain.json")
    demo = _read(root / "templates" / "demo.json")
    template_prefix = domain["casePrefix"]
    domain.update(id=domain_id, name=name, casePrefix=prefix, status="PARKED")
    demo["id"] = domain_id
    for case in demo["cases"]:
        case["code"] = f"{prefix}-{case['code'].removeprefix(f'{template_prefix}-')}"
    return {f"domains/{domain_id}.json": domain, f"{DEMO_DIR}/{domain_id}.json": demo}


def _brand_file(root: Path, brand_id: str, domain_id: str) -> dict[str, dict[str, Any]]:
    brand = _read(root / "templates" / "brand.json")
    name = _display_name(brand_id)
    brand.update(
        id=brand_id,
        name=name,
        logoMark=name[0],
        status="PARKED",
        primaryDomain=domain_id,
        domains=[domain_id],
    )
    return {f"brands/{brand_id}.json": brand}


def _write_new(path: Path, value: dict[str, Any], created: list[Path] | None = None) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(value, indent=2, ensure_ascii=False) + "\n"
    with path.open("x", encoding="utf-8") as handle:  # "x": never overwrite
        if created is not None:  # register before writing, so a half file is cleaned up too
            created.append(path)
        handle.write(text)


def scaffold(
    root: Path,
    *,
    domain_id: str,
    brand_id: str,
    domain_name: str | None = None,
    prefix: str | None = None,
) -> ScaffoldResult:
    _check_id("--domain", domain_id)
    _check_id("--brand", brand_id)
    if domain_name is not None and not domain_name.strip():
        raise ConfigError("--domain-name mag niet leeg zijn")

    registry = load_registry(root)
    domain_created = domain_id not in registry.domains
    files: dict[str, dict[str, Any]] = {}
    if domain_created:
        case_prefix = _case_prefix(domain_id, prefix, registry)
        name = domain_name.strip() if domain_name else _display_name(domain_id)
        if len(name) > MAX_NAME_LENGTH:
            raise ConfigError(f"--domain-name mag maximaal {MAX_NAME_LENGTH} tekens hebben")
        files |= _domain_files(root, domain_id, name, case_prefix)
    else:
        case_prefix = registry.domain(domain_id).case_prefix
    files |= _brand_file(root, brand_id, domain_id)

    if existing := [name for name in files if (root / name).exists()]:
        raise ConfigError(f"Bestaat al en wordt niet overschreven: {', '.join(existing)}")

    with tempfile.TemporaryDirectory() as directory:
        trial = Path(directory) / "config"
        shutil.copytree(root, trial)
        for name, value in files.items():
            _write_new(trial / name, value)
        load_registry(trial)

    written: list[Path] = []
    try:
        for name, value in files.items():
            _write_new(root / name, value, created=written)
    except OSError as exc:
        for path in written:
            path.unlink(missing_ok=True)
        raise ConfigError(f"Schrijven mislukt, er is niets aangemaakt: {exc}") from exc
    return ScaffoldResult(
        brand_id=brand_id,
        domain_id=domain_id,
        domain_created=domain_created,
        case_prefix=case_prefix,
        files=written,
    )


def next_steps(result: ScaffoldResult) -> str:
    fill = " en ".join(
        f"config/{folder}/{item}.json"
        for folder, item in (
            *((("domains", result.domain_id), (DEMO_DIR, result.domain_id)) if result.domain_created else ()),
            ("brands", result.brand_id),
        )
    )
    steps = [
        f"Vul alle TODO's in: {fill}. Gebruik in de demo alleen fictieve gegevens.",
        "Bekijk wat nog open staat (vanuit server/): python -m app.platform_config --all",
        f"Bouw de site (vanuit frontend/): LOPER_BRAND={result.brand_id} npm run build",
        f"Start de API (vanuit server/): FISCALE_BRAND={result.brand_id} uvicorn app.main:app",
        "Laat inhoud, prijzen, toelating en regelgeving toetsen door specialisten uit het domein.",
        "Zet domein en merk pas daarna op ACTIVE en leg het besluit vast in docs/PRODUCT-STRATEGY.md.",
    ]
    return "Volgende stappen:\n" + "\n".join(f"  {number}. {step}" for number, step in enumerate(steps, 1))
