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
from .models import (
    AUDIENCE_QUESTION_ID,
    PRICE_BANDS,
    UNKNOWN_ANSWER,
    AnswerSection,
    BrandConfig,
    DemoPack,
    DomainPack,
    PlatformConfig,
)

# Placeholders in these files never reach a customer: demo content is only
# shown in the public demo, so it is reported but does not block production.
DEMO_DIR = "demo"

MIN_TEXT_CONTRAST = 4.5  # WCAG AA for small text


class ConfigError(RuntimeError):
    """Raised when the central configuration is missing or inconsistent."""


@dataclass(frozen=True)
class Registry:
    root: Path
    platform: PlatformConfig
    brands: dict[str, BrandConfig]
    domains: dict[str, DomainPack]
    demos: dict[str, DemoPack]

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

    def demo(self, domain_id: str) -> DemoPack:
        try:
            return self.demos[domain_id]
        except KeyError as exc:
            raise ConfigError(f"Geen demo-inhoud voor '{domain_id}' in {self.root / DEMO_DIR}") from exc


def _read(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError as exc:
        raise ConfigError(f"Configuratiebestand ontbreekt: {path}") from exc
    except json.JSONDecodeError as exc:
        raise ConfigError(f"Ongeldige JSON in {path}: {exc}") from exc


def _duplicates(values: list[str]) -> list[str]:
    return sorted({value for value in values if values.count(value) > 1})


def _check_domain(platform: PlatformConfig, pack: DomainPack) -> None:
    where = f"domains/{pack.id}.json"
    topic_ids = [topic.id for topic in pack.topics]
    if platform.unknown_topic.id in topic_ids:
        raise ConfigError(
            f"{where}: onderwerp-id '{platform.unknown_topic.id}' is gereserveerd voor "
            f"'{platform.unknown_topic.label}'"
        )
    if duplicates := _duplicates(topic_ids):
        raise ConfigError(f"{where}: dubbele onderwerpen {duplicates}")
    extra_ids = [field.id for field in pack.answer_template.extra_fields]
    if duplicates := _duplicates([section.id for section in platform.answer_contract] + extra_ids):
        raise ConfigError(f"{where}: dubbele antwoordonderdelen {duplicates}")
    for topic in pack.topics:
        if unknown := sorted(set(topic.extra_answer_fields) - set(extra_ids)):
            raise ConfigError(
                f"{where}: onderwerp '{topic.id}' noemt extraAnswerFields {unknown} "
                "die niet in answerTemplate.extraFields staan"
            )
        if duplicates := _duplicates(topic.extra_answer_fields):
            raise ConfigError(f"{where}: onderwerp '{topic.id}' noemt {duplicates} dubbel")
    if missing := [band for band in PRICE_BANDS if band not in pack.pricing.bands]:
        raise ConfigError(f"{where}: prijsbanden ontbreken {missing}")
    _check_intake(where, pack)
    if pack.demo.example_topic not in topic_ids:
        raise ConfigError(f"{where}: demo.exampleTopic '{pack.demo.example_topic}' bestaat niet")


def _check_intake(where: str, pack: DomainPack) -> None:
    if duplicates := _duplicates([question.id for question in pack.intake_questions]):
        raise ConfigError(f"{where}: dubbele intakevragen {duplicates}")
    audiences = {audience.id for audience in pack.audiences} | {UNKNOWN_ANSWER}
    for question in pack.intake_questions:
        values = [option.value for option in question.options or []]
        if question.type == "choice" and not values:
            raise ConfigError(f"{where}: intakevraag '{question.id}' heeft type choice maar geen opties")
        if duplicates := _duplicates(values):
            raise ConfigError(f"{where}: intakevraag '{question.id}' heeft dubbele opties {duplicates}")
        if question.id == AUDIENCE_QUESTION_ID:
            if question.type != "choice":
                raise ConfigError(f"{where}: intakevraag '{question.id}' moet type choice hebben")
            if unknown := sorted(set(values) - audiences):
                raise ConfigError(f"{where}: opties {unknown} van '{question.id}' staan niet in audiences")


def _luminance(color: str) -> float:
    channels = [int(color[index : index + 2], 16) / 255 for index in (1, 3, 5)]
    red, green, blue = (
        value / 12.92 if value <= 0.04045 else ((value + 0.055) / 1.055) ** 2.4 for value in channels
    )
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue


def contrast(first: str, second: str) -> float:
    """WCAG contrast ratio between two ``#rrggbb`` colours."""

    light, dark = sorted((_luminance(first), _luminance(second)), reverse=True)
    return (light + 0.05) / (dark + 0.05)


def _check_contrast(brand: BrandConfig) -> None:
    """The text colours must be readable on the page background.

    The accent colour is not checked: the frontend build derives a darker
    variant of it for small text.
    """

    colors = brand.theme.colors
    for name, color in (("ink", colors.ink), ("muted", colors.muted)):
        if (ratio := contrast(color, colors.paper)) < MIN_TEXT_CONTRAST:
            raise ConfigError(
                f"brands/{brand.id}.json: kleur {name} ({color}) heeft contrast {ratio:.2f}:1 op de "
                f"achtergrond paper ({colors.paper}); minimaal {MIN_TEXT_CONTRAST}:1 is nodig"
            )


def _check_sections(
    where: str, texts: dict[str, str], *, required: list[AnswerSection], allowed: list[AnswerSection]
) -> None:
    missing = [section.id for section in required if not texts.get(section.id, "").strip()]
    if missing:
        raise ConfigError(f"{where}: verplichte antwoordonderdelen ontbreken {missing}")
    if unknown := sorted(set(texts) - {section.id for section in allowed}):
        raise ConfigError(f"{where}: onbekende antwoordonderdelen {unknown}")


def _check_demo(platform: PlatformConfig, pack: DomainPack, demo: DemoPack) -> None:
    where = f"{DEMO_DIR}/{demo.id}.json"
    if duplicates := _duplicates([case.code for case in demo.cases]):
        raise ConfigError(f"{where}: dubbele codes {duplicates}")
    questions = {question.id: question for question in pack.intake_questions}
    audiences = {audience.id for audience in pack.audiences} | {UNKNOWN_ANSWER}
    for case in demo.cases:
        at = f"{where} ({case.code})"
        if not case.code.startswith(f"{pack.case_prefix}-"):
            raise ConfigError(f"{at}: code moet beginnen met casePrefix '{pack.case_prefix}-'")
        if pack.topic(case.topic) is None:
            raise ConfigError(f"{at}: onbekend onderwerp '{case.topic}'")
        for key, value in case.answers.items():
            if key not in questions:
                raise ConfigError(f"{at}: onbekende intakevraag '{key}'")
            if not questions[key].accepts(value) or (
                key == AUDIENCE_QUESTION_ID and value not in audiences
            ):
                raise ConfigError(f"{at}: ongeldig antwoord '{value}' op intakevraag '{key}'")
        if case.answer_sections is not None:
            template = platform.answer_template(pack, case.topic)
            _check_sections(at, case.answer_sections, required=template, allowed=template)
        elif case.status == "DELIVERED":
            raise ConfigError(f"{at}: status DELIVERED vereist answerSections")
    _check_sections(
        f"{where} examples.reviewSections",
        demo.examples.review_sections,
        required=platform.answer_contract,
        allowed=platform.answer_template(pack, pack.demo.example_topic),
    )


def load_registry(root: Path) -> Registry:
    platform = PlatformConfig.model_validate(_read(root / "platform.json"))
    domains = {}
    for path in sorted((root / "domains").glob("*.json")):
        pack = DomainPack.model_validate(_read(path))
        if pack.id != path.stem:
            raise ConfigError(f"{path.name}: id '{pack.id}' moet gelijk zijn aan de bestandsnaam")
        _check_domain(platform, pack)
        for other in domains.values():
            if other.case_prefix.upper() == pack.case_prefix.upper():
                raise ConfigError(
                    f"{path.name}: casePrefix '{pack.case_prefix}' is al in gebruik bij '{other.id}'"
                )
        domains[pack.id] = pack
    demos = {}
    for path in sorted((root / DEMO_DIR).glob("*.json")):
        demo = DemoPack.model_validate(_read(path))
        if demo.id != path.stem:
            raise ConfigError(f"{DEMO_DIR}/{path.name}: id '{demo.id}' moet gelijk zijn aan de bestandsnaam")
        if demo.id not in domains:
            raise ConfigError(f"{DEMO_DIR}/{path.name}: er is geen domeinpakket '{demo.id}'")
        _check_demo(platform, domains[demo.id], demo)
        demos[demo.id] = demo
    if without_demo := sorted(set(domains) - set(demos)):
        raise ConfigError(f"Domeinpakketten zonder demo-inhoud in {DEMO_DIR}/: {without_demo}")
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
        _check_contrast(brand)
        brands[brand.id] = brand
    registry = Registry(root=root, platform=platform, brands=brands, domains=domains, demos=demos)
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


def active_demo() -> DemoPack:
    """Fictional content of the active domain; refused outside demo environments."""

    if not get_settings().is_demo_env:
        raise ConfigError("Demo-inhoud is alleen beschikbaar in een lokale, test- of demo-omgeving")
    return get_registry().demo(active_brand().primary_domain)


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
        # customers, so it blocks a staging/production start. Demo content is
        # never served there, so its placeholders are only reported.
        open_values = [
            f"{file_name} {path}"
            for file_name, items in rollout_placeholders(get_registry(), brand).items()
            if not is_demo_file(file_name)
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


def is_demo_file(file_name: str) -> bool:
    return file_name.startswith(f"{DEMO_DIR}/")


def rollout_placeholders(registry: Registry, brand: BrandConfig) -> dict[str, list[tuple[str, str]]]:
    """Placeholders per file for one brand: platform, brand, domains and demo content."""

    file_names = ["platform.json", f"brands/{brand.id}.json"]
    for domain_id in brand.domains:
        file_names += [f"domains/{domain_id}.json", f"{DEMO_DIR}/{domain_id}.json"]
    report = {
        file_name: find_placeholders(_read(registry.root / file_name), registry.platform.placeholder_prefix)
        for file_name in file_names
    }
    # The setting that defines the prefix is not itself unfinished work.
    report["platform.json"] = [item for item in report["platform.json"] if item[0] != "placeholderPrefix"]
    return report
