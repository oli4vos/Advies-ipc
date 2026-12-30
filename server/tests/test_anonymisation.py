import json
import time
from pathlib import Path

import pytest

from app.services.anonymisation import anonymise


def test_anonymises_supported_personal_identifiers() -> None:
    result = anonymise(
        "Mijn naam is Jan de Vries. Mail jan@example.nl of bel 06-12345678. "
        "Ik woon aan Kerkstraat 12, 1234 AB. BSN: 123456789, KvK: 12345678 "
        "en IBAN NL91 ABNA 0417 1643 00. Werkgever: Voorbeeldbedrijf BV."
    )

    assert "jan@example.nl" not in result.text
    assert "06-12345678" not in result.text
    assert "1234 AB" not in result.text
    assert "123456789" not in result.text
    assert "NL91 ABNA" not in result.text
    assert "Voorbeeldbedrijf" not in result.text
    assert "[PERSOON]" in result.text
    assert "[E-MAIL]" in result.text
    assert result.entity_counts["EMAIL"] == 1
    assert result.entity_counts["BSN"] == 1


def test_anonymises_a_named_employee_without_consuming_the_sentence() -> None:
    result = anonymise(
        "Mijn fictieve medewerker Jan Test werkt bij bedrijfsnaam: Voorbeeld BV."
    )

    assert "Jan Test" not in result.text
    assert "werkt bij" in result.text
    assert result.text.startswith("Mijn fictieve medewerker [PERSOON] werkt bij")
    assert result.entity_counts["PERSON"] == 1


def test_anonymises_free_form_name_and_company_markers() -> None:
    result = anonymise(
        "Ik heet Sophie Jansen. Mijn bedrijfsnaam is Noordster Advies BV. "
        "De contactpersoon: Peter de Wit belt later terug."
    )

    assert "Sophie Jansen" not in result.text
    assert "Noordster Advies BV" not in result.text
    assert "Peter de Wit" not in result.text
    assert "[PERSOON]" in result.text
    assert "[BEDRIJF]" in result.text
    assert result.entity_counts["PERSON"] == 2
    assert result.entity_counts["COMPANY"] == 1


def test_long_texts_without_personal_data_stay_fast() -> None:
    """The e-mail pattern once took 13 seconds for 60 kB and blocked the whole API."""

    started = time.perf_counter()
    for unit in ("a.", "a@", "0 ", "J. ", "mijn naam is a"):
        anonymise((unit * 60_000)[:60_000])
    assert time.perf_counter() - started < 5


# The browser fallback runs the same file: frontend/scripts/check-anonymisation.mjs.
SHARED_CASES = json.loads(
    (Path(__file__).parent / "data" / "anonymisation_cases.json").read_text(encoding="utf-8")
)


@pytest.mark.parametrize("text", SHARED_CASES["unchanged"])
def test_ordinary_sentences_are_not_mistaken_for_personal_data(text: str) -> None:
    assert anonymise(text).text == text


@pytest.mark.parametrize("case", SHARED_CASES["redacted"], ids=lambda case: case["text"])
def test_shared_identifiers_are_removed_and_the_sentence_stays(case: dict) -> None:
    result = anonymise(case["text"]).text
    assert not [value for value in case["gone"] if value in result], result
    assert case["kept"] in result
