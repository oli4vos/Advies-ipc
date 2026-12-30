"""One command rolls out a new brand; every test works on a copy of /config."""

import json
from pathlib import Path

import pytest

from app.config import Settings
from app.platform_config import ConfigError, find_placeholders, load_registry, loader
from app.platform_config import __main__ as cli
from app.platform_config import scaffold as scaffold_module
from app.platform_config.scaffold import scaffold


def _snapshot(root: Path) -> dict[str, str]:
    return {str(path.relative_to(root)): path.read_text() for path in root.rglob("*") if path.is_file()}


@pytest.fixture()
def run_cli(config_copy, monkeypatch):
    """Run the command the way FISCALE_CONFIG_DIR would point it at the copy."""

    settings = Settings(config_dir=str(config_copy))
    monkeypatch.setattr(cli, "get_settings", lambda: settings)
    monkeypatch.setattr(loader, "get_settings", lambda: settings)
    return lambda *argv: cli.main(list(argv))


def test_new_domain_and_brand_load_without_manual_work(config_copy) -> None:
    before = _snapshot(config_copy)

    result = scaffold(config_copy, domain_id="huurrecht", brand_id="huurhulp", prefix="hr")

    assert result.domain_created
    assert {str(path.relative_to(config_copy)) for path in result.files} == {
        "domains/huurrecht.json", "demo/huurrecht.json", "brands/huurhulp.json"
    }
    registry = load_registry(config_copy)
    domain, brand, demo = registry.domain("huurrecht"), registry.brand("huurhulp"), registry.demo("huurrecht")
    assert (domain.name, domain.case_prefix, domain.status) == ("Huurrecht", "HR", "PARKED")
    assert (brand.name, brand.logo_mark, brand.status) == ("Huurhulp", "H", "PARKED")
    assert (brand.primary_domain, brand.domains) == ("huurrecht", ["huurrecht"])
    assert [case.code for case in demo.cases] == ["HR-1001"]
    after = _snapshot(config_copy)
    assert {name: after[name] for name in before} == before


def test_existing_domain_only_gets_a_new_brand(config_copy) -> None:
    result = scaffold(config_copy, domain_id="arbeidsrecht", brand_id="ontslag-hulp")

    assert not result.domain_created
    assert [path.name for path in result.files] == ["ontslag-hulp.json"]
    registry = load_registry(config_copy)
    assert registry.brand("ontslag-hulp").primary_domain == "arbeidsrecht"
    assert registry.brand("ontslag-hulp").name == "Ontslag hulp"


def test_prefix_is_derived_and_avoids_existing_ones(config_copy) -> None:
    assert scaffold(config_copy, domain_id="huurrecht", brand_id="huurhulp").case_prefix == "HU"
    assert scaffold(config_copy, domain_id="huurprijs", brand_id="huurprijs").case_prefix == "HUU"


@pytest.mark.parametrize(
    ("arguments", "message"),
    [
        ({"domain_id": "Huurrecht"}, "--domain"),
        ({"domain_id": "../huurrecht"}, "--domain"),
        ({"domain_id": "huurrecht\n"}, "--domain"),
        ({"brand_id": "1huur"}, "--brand"),
        ({"brand_id": "h" * 65}, "--brand"),
        ({"brand_id": "arbeidsrecht"}, "Bestaat al"),
        ({"prefix": "AR"}, "al in gebruik"),
        ({"prefix": "fis"}, "al in gebruik"),
        ({"prefix": "TELANG1"}, "--prefix"),
        ({"prefix": "H-R"}, "--prefix"),
        ({"domain_name": " "}, "--domain-name"),
        ({"domain_name": "n" * 81}, "maximaal 80 tekens"),
    ],
)
def test_invalid_input_writes_nothing(config_copy, arguments: dict, message: str) -> None:
    before = _snapshot(config_copy)
    with pytest.raises(ConfigError, match=message):
        scaffold(config_copy, **{"domain_id": "huurrecht", "brand_id": "huurhulp", **arguments})
    assert _snapshot(config_copy) == before


def test_broken_template_is_caught_before_anything_is_written(config_copy) -> None:
    path = config_copy / "templates" / "demo.json"
    demo = json.loads(path.read_text())
    del demo["examples"]["reviewSections"]["sources"]
    path.write_text(json.dumps(demo))
    before = _snapshot(config_copy)

    with pytest.raises(ConfigError, match="sources"):
        scaffold(config_copy, domain_id="huurrecht", brand_id="huurhulp")

    assert _snapshot(config_copy) == before


def test_failed_write_is_rolled_back(config_copy, monkeypatch) -> None:
    before = _snapshot(config_copy)
    original = scaffold_module._write_new

    def failing(path: Path, value: dict, created: list[Path] | None = None) -> None:
        original(path, value, created)
        if path == config_copy / "brands" / "huurhulp.json":
            raise OSError("schijf vol")

    monkeypatch.setattr(scaffold_module, "_write_new", failing)
    with pytest.raises(ConfigError, match="niets aangemaakt"):
        scaffold(config_copy, domain_id="huurrecht", brand_id="huurhulp")
    assert _snapshot(config_copy) == before


def test_command_prints_dutch_next_steps(run_cli, config_copy, capsys) -> None:
    arguments = ("new", "--domain", "huurrecht", "--brand", "huurhulp", "--domain-name", "Huur en wonen", "--prefix", "HR")
    assert run_cli(*arguments) == 0
    output = capsys.readouterr().out
    assert "Volgende stappen" in output
    assert "LOPER_BRAND=huurhulp" in output and "FISCALE_BRAND=huurhulp" in output
    assert load_registry(config_copy).domain("huurrecht").name == "Huur en wonen"

    assert run_cli("--all") == 0
    assert "Merk 'huurhulp' (PARKED)" in capsys.readouterr().out

    assert run_cli(*arguments) == 1
    assert "niet overschreven" in capsys.readouterr().out


def _open_values(value, path: str = "") -> set[str]:
    """Paths of every value that mentions TODO, however it is written."""

    if isinstance(value, dict):
        return set().union(*(_open_values(v, f"{path}.{k}" if path else k) for k, v in value.items() if k != "_todo"))
    if isinstance(value, list):
        return set().union(*(_open_values(v, f"{path}[{i}]") for i, v in enumerate(value)))
    return {path} if isinstance(value, str) and "todo" in value.lower() else set()


def test_every_unfinished_value_of_a_new_rollout_is_reported(config_copy) -> None:
    for path in scaffold(config_copy, domain_id="huurrecht", brand_id="huurhulp").files:
        value = json.loads(path.read_text())
        reported = {found for found, _ in find_placeholders(value) if not found.endswith("_todo")}
        assert _open_values(value) == reported, path.name
        if path.parent.name == "domains":
            assert "topics[0].keywords[0]" in reported


def test_templates_name_no_existing_domain(config_copy) -> None:
    """A new rollout may not start with the wording of another domain."""

    registry = load_registry(config_copy)
    for path in (config_copy / "templates").glob("*.json"):
        text = path.read_text().lower()
        for domain in registry.domains.values():
            for word in (domain.name.lower(), domain.vocabulary.question, domain.vocabulary.expert):
                assert word not in text, f"{path.name}: '{word}' hoort bij {domain.id}"
