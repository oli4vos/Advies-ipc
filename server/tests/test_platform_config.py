"""The "rode loper": one configuration switch changes the whole rule set.

These tests load every file in ``/config`` and prove that brand and domain
pack, not code, decide topics, prices, routes, codes and fee rules.
"""

import json
from pathlib import Path

import pytest

from app import models
from app.config import Settings, get_settings
from app.platform_config import (
    ConfigError,
    DomainPack,
    active_brand,
    active_demo,
    find_placeholders,
    get_registry,
    load_registry,
    loader,
    validate_rollout,
)
from app.services.analysis import analyse, evaluate_information_need

ADMIN_HEADERS = {"Authorization": "Bearer demo-admin"}
CONFIG_ROOT = Path(get_settings().config_dir)


@pytest.fixture()
def use_brand(monkeypatch):
    """Switch the active brand the same way FISCALE_BRAND does."""

    def switch(brand_id: str) -> None:
        settings = Settings(brand=brand_id)
        monkeypatch.setattr(loader, "get_settings", lambda: settings)

    return switch


def _analyse(domain_id: str, text: str, category: str = "unknown"):
    return analyse(
        domain=get_registry().domain(domain_id),
        anonymized_text=text,
        supplied_title="",
        supplied_question="",
        supplied_category=category,
        urgency="Normaal",
    )


def test_every_config_file_is_valid_and_consistent() -> None:
    registry = load_registry(CONFIG_ROOT)

    assert registry.platform.default_brand in registry.brands
    assert {"arbeidsrecht", "fiscaal"} <= set(registry.domains)
    for brand in registry.brands.values():
        assert brand.primary_domain in registry.domains
    for domain in registry.domains.values():
        topic_ids = [topic.id for topic in domain.topics]
        assert len(topic_ids) == len(set(topic_ids)), f"{domain.id}: dubbele onderwerpen"
        assert "unknown" not in topic_ids, "'unknown' is gereserveerd voor 'Ik weet het niet'"
        assert set(domain.pricing.bands) == {"LOW", "MEDIUM", "HIGH"}
        assert domain.demo.example_topic in topic_ids
        audience_ids = {audience.id for audience in domain.audiences}
        for topic in domain.topics:
            assert set(topic.audiences) <= audience_ids, f"{domain.id}/{topic.id}: onbekende doelgroep"
            extra = {field.id for field in domain.answer_template.extra_fields}
            assert set(topic.extra_answer_fields) <= extra, f"{domain.id}/{topic.id}: onbekend antwoordveld"


def test_answer_contract_keeps_the_seven_core_sections() -> None:
    ids = [section.id for section in get_registry().platform.answer_contract]
    assert ids[:7] == [
        "short_answer", "impact", "action_now", "deadline", "uncertainties", "sources", "more_help"
    ]


def test_templates_are_valid_shapes_but_never_startable(tmp_path, monkeypatch) -> None:
    for kind in ("domains", "brands", "demo"):
        (tmp_path / kind).mkdir()
    (tmp_path / "platform.json").write_text((CONFIG_ROOT / "platform.json").read_text())
    domain = json.loads((CONFIG_ROOT / "templates" / "domain.json").read_text())
    brand = json.loads((CONFIG_ROOT / "templates" / "brand.json").read_text())
    (tmp_path / "domains" / f"{domain['id']}.json").write_text(json.dumps(domain))
    (tmp_path / "brands" / f"{brand['id']}.json").write_text(json.dumps(brand))
    demo = json.loads((CONFIG_ROOT / "templates" / "demo.json").read_text())
    (tmp_path / "demo" / f"{demo['id']}.json").write_text(json.dumps(demo))
    platform = json.loads((tmp_path / "platform.json").read_text())
    platform["defaultBrand"] = brand["id"]
    (tmp_path / "platform.json").write_text(json.dumps(platform))

    registry = load_registry(tmp_path)  # the template validates against the contract
    assert registry.brand(brand["id"]).status == "TEMPLATE"
    assert registry.demo(domain["id"]).cases
    assert find_placeholders(domain), "het sjabloon hoort zichtbare placeholders te hebben"
    settings = Settings(config_dir=str(tmp_path))
    monkeypatch.setattr(loader, "get_settings", lambda: settings)
    for production_like in (False, True):
        with pytest.raises(ConfigError, match="sjabloon"):
            validate_rollout(production_like=production_like)


@pytest.mark.parametrize(
    ("change", "message"),
    [
        ({"id": "ander-merk"}, "bestandsnaam"),
        ({"domains": ["arbeidsrecht", "huurrecht"]}, r"onbekende domeinpakketten \['huurrecht'\]"),
        ({"primaryDomain": "fiscaal"}, "primaryDomain moet in domains staan"),
    ],
)
def test_brand_with_a_broken_link_is_refused(config_copy, change: dict, message: str) -> None:
    _edit(config_copy / "brands" / "arbeidsrecht.json", lambda brand: brand.update(change))
    with pytest.raises(ConfigError, match=message):
        load_registry(config_copy)


def test_misnamed_domain_fails_loudly(tmp_path) -> None:
    for kind in ("domains", "brands", "demo"):
        (tmp_path / kind).mkdir()
    (tmp_path / "platform.json").write_text((CONFIG_ROOT / "platform.json").read_text())
    (tmp_path / "domains" / "andere-naam.json").write_text((CONFIG_ROOT / "domains" / "arbeidsrecht.json").read_text())
    with pytest.raises(ConfigError, match="bestandsnaam"):
        load_registry(tmp_path)


def test_default_rollout_is_employment_law() -> None:
    assert active_brand().id == "arbeidsrecht"
    rollout = validate_rollout(production_like=False)
    assert rollout.domain.id == "arbeidsrecht"
    assert rollout.domain.status == "ACTIVE"


def test_production_refuses_parked_packs_and_open_placeholders(use_brand) -> None:
    use_brand("fiscale-lijn")
    with pytest.raises(ConfigError, match="ACTIVE"):
        validate_rollout(production_like=True)
    use_brand("arbeidsrecht")
    with pytest.raises(ConfigError, match="placeholders"):
        validate_rollout(production_like=True)


def test_topic_is_chosen_by_id_label_or_keywords() -> None:
    assert _analyse("arbeidsrecht", "Ik heb een vraag over mijn werk.", "vso").topic_id == "vso"
    assert _analyse("arbeidsrecht", "Ik heb een vraag over mijn werk.", "Ontslag").topic_id == "ontslag"
    found = _analyse("arbeidsrecht", "Mijn werkgever gaf mij een vaststellingsovereenkomst.", "Weet ik niet")
    assert found.topic_id == "vso"
    assert found.category == "Vaststellingsovereenkomst"
    assert found.source_title.startswith("Burgerlijk Wetboek")
    nothing = _analyse("arbeidsrecht", "Ik heb een algemene vraag die nergens over gaat.")
    assert nothing.topic_id == "unknown"
    assert nothing.category == "Arbeidsrecht"


def test_required_facts_come_from_the_topic() -> None:
    result = _analyse("arbeidsrecht", "Ik heb een vaststellingsovereenkomst gekregen.", "vso")
    assert "Welke vergoeding wordt aangeboden?" in result.missing_information
    complete = _analyse(
        "arbeidsrecht",
        "Ik heb op 1 december een vaststellingsovereenkomst ontvangen met einddatum per 1 maart. "
        "De vergoeding is € 8.000 en ik ben sinds 2019 in dienst.",
        "vso",
    )
    assert "Welke vergoeding wordt aangeboden?" not in complete.missing_information


def test_routes_free_expert_and_out_of_scope() -> None:
    free = _analyse("arbeidsrecht", "Wat is het minimumloon voor iemand van 21?")
    assert free.route == "FREE"
    assert free.self_help and free.self_help["url"].startswith("https://")
    referred = _analyse("arbeidsrecht", "Ik heb een dagvaarding ontvangen van mijn oude werkgever over ontslag.")
    assert referred.route == "OUT_OF_SCOPE"
    assert referred.referral
    expert = _analyse("arbeidsrecht", "Mijn werkgever biedt een vaststellingsovereenkomst aan.", "vso")
    assert expert.route == "EXPERT"


def test_prices_and_codes_follow_the_pack() -> None:
    employment = _analyse("arbeidsrecht", "Korte vraag over mijn vaststellingsovereenkomst.", "vso")
    tax = _analyse("fiscaal", "Korte vraag over btw op mijn factuur.", "btw")
    registry = get_registry()
    assert employment.fee_cents == registry.domain("arbeidsrecht").pricing.bands["LOW"].fee_cents
    assert tax.fee_cents == registry.domain("fiscaal").pricing.bands["LOW"].fee_cents
    assert employment.fee_cents != tax.fee_cents
    urgent = _analyse("arbeidsrecht", "De bedenktermijn van mijn vaststellingsovereenkomst loopt.", "vso")
    assert urgent.deadline_label == registry.domain("arbeidsrecht").deadlines.urgent_label


def test_information_need_terms_and_fee_cap_follow_the_pack() -> None:
    domain = get_registry().domain("arbeidsrecht")
    required, _, fee, _ = evaluate_information_need(
        domain=domain, question="Kunt u de overeenkomst aanleveren?", estimated_extra_minutes=300
    )
    assert required and fee == domain.pricing.information_fee.max_cents
    not_required, *_ = evaluate_information_need(
        domain=domain, question="Hoe gaat het verder?", estimated_extra_minutes=15
    )
    assert not not_required


def test_case_records_brand_pack_version_and_route(client) -> None:
    response = client.post(
        "/api/v1/cases",
        json={
            "description": "Mijn werkgever heeft mij een vaststellingsovereenkomst gegeven. Wat moet ik doen?",
            "category": "vso",
            "audience": "werknemer",
            "intake_answers": {"legal_insurance": "no", "has_document": "yes"},
        },
    )
    assert response.status_code == 201, response.text
    case = response.json()
    assert case["public_code"].startswith("AR-")
    assert case["brand_id"] == "arbeidsrecht"
    assert case["domain_pack_id"] == "arbeidsrecht"
    assert case["domain_pack_version"] == get_registry().domain("arbeidsrecht").version
    assert case["topic_id"] == "vso"
    assert case["route"] == "EXPERT"
    assert case["client_type"] == "Werknemer"


def test_intake_answers_are_validated_against_the_pack(client) -> None:
    base = {"description": "Mijn werkgever heeft mij een vaststellingsovereenkomst gegeven.", "category": "vso"}
    unknown = client.post("/api/v1/cases", json={**base, "intake_answers": {"bsn": "123"}})
    assert unknown.status_code == 422
    invalid = client.post("/api/v1/cases", json={**base, "intake_answers": {"legal_insurance": "misschien"}})
    assert invalid.status_code == 422


def test_out_of_scope_case_is_referred_and_cannot_be_published(client) -> None:
    created = client.post(
        "/api/v1/cases",
        json={"description": "Ik heb een dagvaarding gekregen voor een kort geding over mijn ontslag."},
    )
    assert created.status_code == 201, created.text
    case = created.json()
    assert case["route"] == "OUT_OF_SCOPE"
    assert case["status"] == "REFERRED"
    assert case["referral"]
    published = client.post(f"/api/v1/admin/cases/{case['id']}/publish", headers=ADMIN_HEADERS)
    assert published.status_code == 409


def test_switching_brand_switches_the_whole_rule_set(client, use_brand) -> None:
    payload = {"description": "Ik heb een vraag over de btw op een factuur aan een klant in Duitsland.", "category": "btw"}
    use_brand("fiscale-lijn")
    tax = client.post("/api/v1/cases", json=payload).json()
    assert tax["public_code"].startswith("FIS-")
    assert tax["brand_id"] == "fiscale-lijn"
    assert tax["domain_pack_id"] == "fiscaal"
    assert tax["category"] == "Btw en facturen"

    use_brand("arbeidsrecht")
    employment = client.post("/api/v1/cases", json=payload).json()
    assert employment["public_code"].startswith("AR-")
    assert employment["topic_id"] == "unknown"
    assert employment["offered_fee_cents"] != tax["offered_fee_cents"]


def test_platform_endpoint_reports_the_active_rollout(client, use_brand) -> None:
    response = client.get("/api/v1/platform")
    assert response.status_code == 200
    assert response.json()["brand_id"] == "arbeidsrecht"
    use_brand("fiscale-lijn")
    assert client.get("/api/v1/platform").json()["domain_pack_id"] == "fiscaal"


def test_demo_example_answers_are_valid_intake_answers() -> None:
    for domain in get_registry().domains.values():
        questions = {question.id: question for question in domain.intake_questions}
        for key, value in domain.demo.example_answers.items():
            assert key in questions, f"{domain.id}: voorbeeldantwoord voor onbekende vraag {key}"
            options = questions[key].options
            if options:
                assert value in {option.value for option in options}, f"{domain.id}: {key}={value}"
        assert len(domain.demo.example_situation) >= 20


# --- demo layer and cross-file rules ---------------------------------------------


def _edit(path: Path, change) -> None:
    value = json.loads(path.read_text(encoding="utf-8"))
    change(value)
    path.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")


def _delivered(demo: dict) -> dict:
    return next(case for case in demo["cases"] if case["status"] == "DELIVERED")


def test_every_domain_has_demo_content_that_matches_its_pack() -> None:
    registry = load_registry(CONFIG_ROOT)
    assert set(registry.demos) == set(registry.domains)
    prefixes = [domain.case_prefix for domain in registry.domains.values()]
    assert len(prefixes) == len(set(prefixes))


def test_demo_expert_name_follows_the_active_domain(client, config_copy, monkeypatch) -> None:
    advisor = {"Authorization": "Bearer demo-advisor"}
    names = {"arbeidsrecht": "Fictief Persoon A", "fiscaal": "Fictief Persoon B"}
    for domain_id, name in names.items():
        path = config_copy / "demo" / f"{domain_id}.json"
        demo = json.loads(path.read_text(encoding="utf-8"))
        demo["expert"]["name"] = name
        path.write_text(json.dumps(demo), encoding="utf-8")

    created = client.post(
        "/api/v1/cases", json={"description": "Mijn werkgever gaf mij een vaststellingsovereenkomst."}
    ).json()
    case_url = f"/api/v1/cases/{created['id']}"
    client.post(f"{case_url}/confirm-structure", json={"anonymisation_confirmed": True})
    client.post(f"/api/v1/admin/cases/{created['id']}/publish", headers=ADMIN_HEADERS)
    assert client.post(f"{case_url}/claims", json={}, headers=advisor).status_code == 201

    # Same database, other brand: the name follows the switch, also for the
    # customer who already has a claim of this specialist.
    for brand_id, name in (("arbeidsrecht", names["arbeidsrecht"]), ("fiscale-lijn", names["fiscaal"])):
        settings = Settings(config_dir=str(config_copy), brand=brand_id)
        monkeypatch.setattr(loader, "get_settings", lambda settings=settings: settings)
        assert client.get("/api/v1/advisors", headers=advisor).json()[0]["display_name"] == name
        assert client.get(case_url).json()["claims"][0]["expert_name"] == name


def test_demo_content_is_refused_outside_demo_environments(monkeypatch) -> None:
    monkeypatch.setattr(loader, "get_settings", lambda: Settings(app_env="production"))
    with pytest.raises(ConfigError, match="Demo-inhoud"):
        active_demo()


def test_domain_without_demo_file_is_refused(config_copy) -> None:
    (config_copy / "demo" / "fiscaal.json").unlink()
    with pytest.raises(ConfigError, match="zonder demo-inhoud.*fiscaal"):
        load_registry(config_copy)


def test_demo_file_without_domain_is_refused(config_copy) -> None:
    source = config_copy / "demo" / "fiscaal.json"
    (config_copy / "demo" / "spook.json").write_text(source.read_text().replace('"id": "fiscaal"', '"id": "spook"'))
    with pytest.raises(ConfigError, match="geen domeinpakket 'spook'"):
        load_registry(config_copy)


DEMO_BREAKAGES = {
    "id wijkt af": (lambda demo: demo.update(id="iets-anders"), "bestandsnaam"),
    "onbekend onderwerp": (lambda demo: demo["cases"][0].update(topic="huur"), "onbekend onderwerp 'huur'"),
    "onbekende vraag": (lambda demo: demo["cases"][0]["answers"].update(bsn="1"), "onbekende intakevraag 'bsn'"),
    "onbekende optie": (
        lambda demo: demo["cases"][0]["answers"].update(legal_insurance="misschien"), "ongeldig antwoord 'misschien'"
    ),
    "ongeldige ja/nee": (lambda demo: demo["cases"][0]["answers"].update(has_document="ja"), "ongeldig antwoord 'ja'"),
    "ongeldige datum": (
        lambda demo: demo["cases"][0]["answers"].update(deadline_date="1 maart"), "ongeldig antwoord '1 maart'"
    ),
    "onbekende doelgroep": (
        lambda demo: demo["cases"][0]["answers"].update(audience="huurder"), "ongeldig antwoord 'huurder'"
    ),
    "dubbele code": (lambda demo: demo["cases"][1].update(code=demo["cases"][0]["code"]), "dubbele codes"),
    "verkeerde afkorting": (lambda demo: demo["cases"][0].update(code="FIS-1042"), "casePrefix 'AR-'"),
    "geleverd zonder antwoord": (lambda demo: _delivered(demo).pop("answerSections"), "vereist answerSections"),
    "kernonderdeel ontbreekt": (
        lambda demo: _delivered(demo)["answerSections"].pop("deadline"), r"ontbreken \['deadline'\]"
    ),
    "extra onderdeel ontbreekt": (
        lambda demo: _delivered(demo)["answerSections"].pop("ww_risk"), r"ontbreken \['ww_risk'\]"
    ),
    "leeg onderdeel": (
        lambda demo: _delivered(demo)["answerSections"].update(sources="  "), r"ontbreken \['sources'\]"
    ),
    "onbekend onderdeel": (
        lambda demo: _delivered(demo)["answerSections"].update(bonus="x"), r"onbekende antwoordonderdelen \['bonus'\]"
    ),
    "voorbeeld mist kern": (
        lambda demo: demo["examples"]["reviewSections"].pop("impact"), r"reviewSections.*\['impact'\]"
    ),
    "voorbeeld met onbekend onderdeel": (
        lambda demo: demo["examples"]["reviewSections"].update(bonus="x"), r"reviewSections.*\['bonus'\]"
    ),
}


@pytest.mark.parametrize("case", DEMO_BREAKAGES, ids=str)
def test_inconsistent_demo_content_is_refused(config_copy, case: str) -> None:
    change, message = DEMO_BREAKAGES[case]
    _edit(config_copy / "demo" / "arbeidsrecht.json", change)
    with pytest.raises(ConfigError, match=message):
        load_registry(config_copy)


DOMAIN_BREAKAGES = {
    "gereserveerd onderwerp": (lambda pack: pack["topics"][1].update(id="unknown"), "gereserveerd"),
    "onbekend antwoordveld": (
        lambda pack: pack["topics"][1].update(extraAnswerFields=["bonus"]), r"extraAnswerFields \['bonus'\]"
    ),
    "antwoordveld botst met kern": (
        lambda pack: pack["answerTemplate"]["extraFields"][0].update(id="deadline"), "dubbele antwoordonderdelen"
    ),
    "gedeelde afkorting": (lambda pack: pack.update(casePrefix="FIS"), "casePrefix 'FIS' is al in gebruik"),
    "prijsband ontbreekt": (lambda pack: pack["pricing"]["bands"].pop("HIGH"), r"prijsbanden ontbreken \['HIGH'\]"),
    "doelgroepoptie buiten audiences": (
        lambda pack: pack["intakeQuestions"][0]["options"].append({"value": "zzper", "label": "Zzp'er"}), r"\['zzper'\]"
    ),
    "doelgroepvraag is geen keuze": (
        lambda pack: pack["intakeQuestions"][0].update(type="text"), "moet type choice hebben"
    ),
    "dubbele intakevraag": (
        lambda pack: pack["intakeQuestions"].append(pack["intakeQuestions"][1]), "dubbele intakevragen"
    ),
    "keuze zonder opties": (lambda pack: pack["intakeQuestions"][3].update(options=[]), "geen opties"),
    "dubbele optie": (
        lambda pack: pack["intakeQuestions"][3]["options"].append({"value": "yes", "label": "Jazeker"}), "dubbele opties"
    ),
    "voorbeeldonderwerp bestaat niet": (lambda pack: pack["demo"].update(exampleTopic="huur"), "exampleTopic 'huur'"),
}


@pytest.mark.parametrize("case", DOMAIN_BREAKAGES, ids=str)
def test_inconsistent_domain_pack_is_refused(config_copy, case: str) -> None:
    change, message = DOMAIN_BREAKAGES[case]
    # The shared prefix must be found whichever of the two files loads first.
    _edit(config_copy / "domains" / "arbeidsrecht.json", change)
    if case == "gedeelde afkorting":
        _edit(
            config_copy / "demo" / "arbeidsrecht.json",
            lambda demo: [item.update(code=item["code"].replace("AR-", "FIS-")) for item in demo["cases"]],
        )
    with pytest.raises(ConfigError, match=message):
        load_registry(config_copy)


COLUMN_LIMITS = {
    "naam": (lambda pack: pack.update(name="n" * 81), "name"),
    "versie": (lambda pack: pack.update(version="1" * 17), "version"),
    "onderwerp": (lambda pack: pack["topics"][0].update(label="n" * 81), "label"),
    "doelgroep": (lambda pack: pack["audiences"][0].update(label="n" * 81), "label"),
    "termijn": (lambda pack: pack["deadlines"].update(urgentLabel="n" * 81), "urgentLabel"),
    "doorverwijzing": (lambda pack: pack["triage"]["outOfScope"][0].update(referral="n" * 501), "referral"),
    "reden": (lambda pack: pack["triage"]["outOfScope"][0].update(reason="n" * 231), "reason"),
    "bron": (lambda pack: pack["topics"][0]["source"].update(title="n" * 301), "title"),
    "leeg trefwoord": (lambda pack: pack["topics"][0]["keywords"].append(" "), "keywords"),
    "leeg tweede trefwoord": (
        lambda pack: pack["triage"]["outOfScope"][0].update(alsoKeywords=[""]), "alsoKeywords"
    ),
}


@pytest.mark.parametrize("case", COLUMN_LIMITS, ids=str)
def test_texts_that_do_not_fit_the_database_are_refused(config_copy, case: str) -> None:
    change, field = COLUMN_LIMITS[case]
    _edit(config_copy / "domains" / "arbeidsrecht.json", change)
    with pytest.raises(ValueError, match=field):
        load_registry(config_copy)


def test_longest_allowed_texts_fit_the_status_history_and_source() -> None:
    history = models.CaseStatusHistory.__table__.c.reason.type.length
    prefix = "Vraag valt buiten de afgebakende beoordeling en is doorverwezen: "
    assert len(prefix) + 230 <= history
    source = _analyse("arbeidsrecht", "Een vraag zonder onderwerp.").source_version
    version = get_registry().domain("arbeidsrecht").version
    assert len(source) - len(version) + 16 <= models.Source.__table__.c.version_or_date.type.length


# --- readable colours ------------------------------------------------------------------


@pytest.mark.parametrize(("name", "color"), [("muted", "#6d7771"), ("ink", "#8a8f98")])
def test_text_colour_without_enough_contrast_is_refused(config_copy, name: str, color: str) -> None:
    _edit(
        config_copy / "brands" / "fiscale-lijn.json",
        lambda brand: brand["theme"]["colors"].update({name: color}),
    )
    with pytest.raises(ConfigError, match=f"kleur {name} .*4.5:1"):
        load_registry(config_copy)


def test_contrast_follows_wcag_and_colours_must_be_hex(config_copy) -> None:
    assert loader.contrast("#000000", "#ffffff") == pytest.approx(21)
    assert loader.contrast("#777777", "#ffffff") == pytest.approx(4.48, abs=0.01)
    _edit(config_copy / "brands" / "fiscale-lijn.json", lambda brand: brand["theme"]["colors"].update(ink="black"))
    with pytest.raises(ValueError, match="ink"):
        load_registry(config_copy)


# --- routes with a second keyword list ----------------------------------------------------


def _with_rules(**rules):
    """The employment pack with only the given triage rules."""

    pack = json.loads((CONFIG_ROOT / "domains" / "arbeidsrecht.json").read_text(encoding="utf-8"))
    pack["triage"].update({"outOfScope": [], "freeRoute": []} | rules)
    return DomainPack.model_validate(pack)


def test_also_keywords_require_a_match_in_both_lists() -> None:
    referral = {"id": "a", "keywords": ["appel", "peer"], "alsoKeywords": ["rood"], "reason": "r", "referral": "x"}
    free = {"id": "b", "keywords": ["appel"], "reason": "r", "selfHelp": {"label": "l", "url": "https://u"}}
    domain = _with_rules(outOfScope=[referral], freeRoute=[free])

    def route(text: str) -> str:
        return analyse(
            domain=domain, anonymized_text=text, supplied_title="", supplied_question="",
            supplied_category="unknown", urgency="Normaal",
        ).route

    assert route("Een peer op tafel.") == "EXPERT"
    assert route("Iets is rood.") == "EXPERT"
    assert route("Een PEER is Rood.") == "OUT_OF_SCOPE"
    # Both rules match: out of scope wins.
    assert route("Een appel op tafel.") == "FREE"
    assert route("Een rode appel is rood.") == "OUT_OF_SCOPE"

    free["alsoKeywords"] = ["groen"]
    domain = _with_rules(freeRoute=[free])
    assert route("Een appel op tafel.") == "EXPERT"
    assert route("Een appel is groen.") == "FREE"

    free["exceptKeywords"] = ["zuur"]
    domain = _with_rules(freeRoute=[free])
    assert route("Een appel is groen.") == "FREE"
    assert route("Een groene appel is ZUUR.") == "EXPERT"


# The demo runs the same file: frontend/scripts/check-triage.mjs.
TRIAGE_CASES = [
    (domain_id, route, case if isinstance(case, dict) else {"text": case, "question": ""})
    for domain_id, routes in json.loads(
        (Path(__file__).parent / "data" / "triage_cases.json").read_text(encoding="utf-8")
    ).items()
    for route, cases in routes.items()
    for case in cases
]


@pytest.mark.parametrize(("domain_id", "route", "case"), TRIAGE_CASES, ids=lambda value: str(value)[:60])
def test_shared_sentences_get_the_right_route(domain_id: str, route: str, case: dict) -> None:
    result = analyse(
        domain=get_registry().domain(domain_id), anonymized_text=case["text"], supplied_title="",
        supplied_question=case["question"], supplied_category="unknown", urgency="Normaal",
    )
    assert result.route == route
    assert bool(result.referral) == (route == "OUT_OF_SCOPE")
    assert bool(result.self_help) == (route == "FREE")


def test_unknown_topic_gets_a_neutral_reason() -> None:
    """The pack's demo explanation belongs to its example topic only."""

    for domain in get_registry().domains.values():
        result = _analyse(domain.id, "Iemand doet moeilijk over mijn rooster en ik weet niet wat ik moet.")
        assert result.topic_id == "unknown"
        assert result.route_reason == (
            f"Een {domain.vocabulary.expert} moet de feiten en termijnen controleren."
        )


def _strip_todo_values(value):
    if isinstance(value, dict):
        return {key: item if key in {"_todo", "placeholderPrefix"} else _strip_todo_values(item) for key, item in value.items()}
    if isinstance(value, list):
        return [_strip_todo_values(item) for item in value]
    return value.replace("TODO: ", "") if isinstance(value, str) else value


@pytest.fixture()
def finished_config(config_copy, monkeypatch) -> Path:
    """The live brand with every "TODO:" value filled in."""

    for name in ("platform.json", "brands/arbeidsrecht.json", "domains/arbeidsrecht.json", "demo/arbeidsrecht.json"):
        path = config_copy / name
        path.write_text(json.dumps(_strip_todo_values(json.loads(path.read_text()))))
    settings = Settings(brand="arbeidsrecht", config_dir=str(config_copy))
    monkeypatch.setattr(loader, "get_settings", lambda: settings)
    return config_copy


def test_demo_placeholders_are_reported_but_do_not_block_production(finished_config) -> None:
    _edit(finished_config / "demo" / "arbeidsrecht.json", lambda demo: demo["expert"].update(name="TODO: naam"))

    assert validate_rollout(production_like=True).brand.id == "arbeidsrecht"
    report = loader.rollout_placeholders(get_registry(), active_brand())
    assert ("expert.name", "TODO: naam") in report["demo/arbeidsrecht.json"]


@pytest.mark.parametrize(
    ("file_name", "change"),
    [
        ("platform.json", lambda value: value.update(policyWarning="TODO: tekst")),
        ("brands/arbeidsrecht.json", lambda value: value.update(tagline="TODO: tekst")),
        ("domains/arbeidsrecht.json", lambda value: value["deadlines"].update(defaultLabel="TODO: tekst")),
    ],
)
def test_customer_facing_placeholders_block_production(finished_config, file_name: str, change) -> None:
    _edit(finished_config / file_name, change)
    with pytest.raises(ConfigError, match=file_name):
        validate_rollout(production_like=True)
