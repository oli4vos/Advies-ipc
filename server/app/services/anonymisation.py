import re
from dataclasses import dataclass


@dataclass(frozen=True)
class AnonymisationResult:
    text: str
    entity_counts: dict[str, int]


# Keep the word lists and patterns aligned with frontend/app/lib/anonymisation.ts;
# tests/data/anonymisation_cases.json is run against both implementations.
#
# "2019 in dienst" and "1500 km" look like a postcode when case is ignored, so
# common lower-case words after a space do not count. Upper case and glued
# letters ("1234 AB", "1234ab") always do, except the WW benefit after a year.
_NOT_POSTCODE = (
    "aan|af|al|de|en|er|ga|ik|in|is|ja|je|kg|km|me|na|nu|of|om|op|te|tm|we|ze|zo"
)
_PARTICLES = r"(?:(?:de|den|der|het|van|von|te|ten|ter)\s+){0,2}"
_NAME = r"[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ'’-]+"
_FULL_NAME = rf"{_NAME}(?:\s+{_PARTICLES}{_NAME}){{0,3}}"
_WORD = r"[A-Za-zÀ-ÖØ-öø-ÿ'’-]+"

PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    (
        "EMAIL",
        re.compile(r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE),
        "[E-MAIL]",
    ),
    (
        "IBAN",
        re.compile(r"\bNL\d{2}(?:\s?[A-Z]{4})(?:\s?\d{4}){2}\s?\d{2}\b", re.IGNORECASE),
        "[IBAN VERWIJDERD]",
    ),
    (
        "PHONE",
        re.compile(r"(?<!\w)(?:\+31|0031|0)[ -]?(?:\d[ -]?){8,9}(?!\w)"),
        "[TELEFOONNUMMER]",
    ),
    (
        "POSTCODE",
        re.compile(
            rf"\b(?!20[0-3]\d\s?WW\b)\d{{4}}(?:[A-Za-z]{{2}}|\s(?!(?:{_NOT_POSTCODE})\b)[A-Za-z]{{2}})\b"
        ),
        "[POSTCODE]",
    ),
    (
        "BSN",
        re.compile(r"(?i)(?P<prefix>\bbsn\s*[:=]?\s*)(?P<value>\d{8,9})\b"),
        "[BSN VERWIJDERD]",
    ),
    (
        "KVK",
        re.compile(r"(?i)(?P<prefix>\bkvk\s*[:=]?\s*)(?P<value>\d{8})\b"),
        "[KVK VERWIJDERD]",
    ),
    (
        "ADDRESS",
        re.compile(
            r"\b[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ'’-]+(?:straat|laan|weg|plein|gracht|kade|singel)\s+\d{1,5}[a-zA-Z]?\b"
        ),
        "[ADRES]",
    ),
    (
        # Titles and explicit introductions may be followed by "van", "de", ...
        "PERSON",
        re.compile(
            r"(?P<prefix>(?i:\b(?:mijn naam is|ik heet|de heer|meneer|mevrouw|dhr\.?|mevr\.?|"
            r"(?:naam|contactpersoon)\s*[:=])\s*))"
            rf"(?P<value>{_PARTICLES}{_FULL_NAME})"
        ),
        "[PERSOON]",
    ),
    (
        # A role is only followed by a name when that word has a capital:
        # "mijn werknemer is ziek" must stay readable.
        "PERSON",
        re.compile(
            r"(?P<prefix>(?i:\b(?:medewerker|medewerkster|werknemer|werkneemster|collega|"
            r"leidinggevende|contactpersoon)(?: genaamd)?\s+))"
            rf"(?P<value>{_FULL_NAME})"
        ),
        "[PERSOON]",
    ),
    (
        # Introductions typed without capitals: "ik heet jan de vries en ...".
        "PERSON",
        re.compile(
            r"(?i)(?P<prefix>\b(?:(?:mijn naam is|ik heet)\s+|(?:naam|contactpersoon)\s*[:=]\s*))"
            r"(?P<value>(?!(?:niet|geen|nog|onbekend)\b)"
            rf"{_WORD}(?:\s+(?!(?:en|ik|maar|die|dat|ben|werk|woon|heb)\b){_WORD}){{0,3}})"
        ),
        "[PERSOON]",
    ),
    (
        "COMPANY",
        re.compile(
            r"(?i)(?P<prefix>\b(?:bedrijfsnaam|werkgever)\s*[:=]|"
            r"(?:mijn )?bedrijfsnaam\s+is\s+|(?:mijn )?bedrijf\s+heet\s+)"
            r"(?P<value>(?!\s*\[[^\]]+\])\s*[^\n,.;]{2,100})"
        ),
        "[BEDRIJF]",
    ),
)


def anonymise(text: str) -> AnonymisationResult:
    anonymized = text
    counts: dict[str, int] = {}

    for entity_type, pattern, replacement in PATTERNS:
        if "prefix" in pattern.groupindex:
            def replace_marked(match: re.Match[str]) -> str:
                return f"{match.group('prefix')}{replacement}"

            anonymized, count = pattern.subn(replace_marked, anonymized)
        else:
            anonymized, count = pattern.subn(replacement, anonymized)

        if count:
            counts[entity_type] = counts.get(entity_type, 0) + count

    return AnonymisationResult(text=anonymized, entity_counts=counts)
