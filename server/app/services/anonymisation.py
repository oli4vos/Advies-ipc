import re
import unicodedata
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
# "J. Jansen", "J.P. de Vries", "Chr. Bakker".
_INITIALS = r"(?:[A-ZÀ-ÖØ-Ý][a-z]{0,2}\.[\s-]?){0,5}"
_FULL_NAME = rf"{_NAME}(?:\s+{_INITIALS}{_PARTICLES}{_NAME}){{0,3}}"
_WORD = r"[A-Za-zÀ-ÖØ-öø-ÿ'’-]+"
# Words that end a name typed without capitals.
_AFTER_NAME = (
    r"(?:en|ik|maar|die|dat|ben|werk|woon|heb|is|was|ook|bij|sinds|volgens|werkt|woont|heeft|belt)\b"
)
# Between the digits of a phone number: "(020) 123-45.67" and look-alike dashes.
_PHONE_GAP = r"[ \t\u00a0\u202f./()\u2010-\u2015-]"

# "bsn-nummer is: 123 456 782": what may stand between a label and its number.
_LABEL_END = r"(?:[\s-]?(?:nummer|nr\b\.?))?(?:\s+(?:is|was|luidt))?\s*[:=(]?\s*"
# IBAN of any country. In the spaced form every group after the bank code holds
# a digit, so ordinary words after the number are not swallowed.
_IBAN_GROUP = r"\s?(?=[A-Z]*\d)[A-Z0-9]{4}"


def _passes_eleven_test(value: str) -> bool:
    """Dutch check digit rule for a BSN; most other 9-digit numbers fail it."""

    digits = [int(char) for char in value if char.isdigit()]
    weights = (9, 8, 7, 6, 5, 4, 3, 2, -1)
    return any(digits) and sum(w * d for w, d in zip(weights, digits, strict=True)) % 11 == 0


PATTERNS: tuple[tuple[str, re.Pattern[str], str], ...] = (
    (
        "EMAIL",
        # Bounded, so a long text without an address stays fast.
        re.compile(r"[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,255}\.[A-Z]{2,}\b", re.IGNORECASE),
        "[E-MAIL]",
    ),
    (
        "IBAN",
        re.compile(
            r"\b[A-Z]{2}\d{2}(?:[A-Z0-9]{11,30}|\s?[A-Z0-9]{4}"
            rf"(?:(?:{_IBAN_GROUP}){{2,6}}(?:\s?\d[A-Z0-9]{{0,2}})?|{_IBAN_GROUP}\s?\d{{3}}))(?!\w)",
            re.IGNORECASE,
        ),
        "[IBAN VERWIJDERD]",
    ),
    (
        "PHONE",
        # "+31 (0)6 12345678", "(020) 1234567", "06.12.34.56.78"; not a date and time.
        re.compile(
            r"(?<!\w)(?<!\d[-./])(?!0\d[-./]\d{1,2}[-./](?:19|20)\d\d\b)(?:\((?=\+?\d{2,4}\)))?"
            rf"(?:(?:\+\s?|00)31{_PHONE_GAP}{{0,2}}(?:\(?0\)?)?|0)(?:{_PHONE_GAP}{{0,2}}\d){{8,9}}(?!\w)"
        ),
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
        re.compile(
            rf"(?i)(?P<prefix>\b(?:bsn|burger[\s-]?service|sofi){_LABEL_END})"
            r"(?P<value>\d(?:[\s.-]?\d){7,8})(?!\d)"
        ),
        "[BSN VERWIJDERD]",
    ),
    (
        # Without a label: only the usual spellings and only when the check
        # digit is right (group ``checked``). "123.456.782" and "... euro" are amounts.
        "BSN",
        re.compile(
            r"(?i)(?<![\w.,€-])(?<!€\s)(?P<checked>\d{9}|\d{3}\s\d{3}\s\d{3}|\d{4}[.\s]\d{2}[.\s]\d{3})"
            r"(?![\w-]|[.,]\d|\s*(?:€|euro?\b))"
        ),
        "[BSN VERWIJDERD]",
    ),
    (
        "KVK",
        re.compile(rf"(?i)(?P<prefix>\bkvk{_LABEL_END})(?P<value>\d(?:[\s.-]?\d){{7}})(?!\w)"),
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
        # Introductions with only the first name in capitals: "ik heet Jan de vries".
        "PERSON",
        re.compile(
            r"(?P<prefix>(?i:\b(?:mijn naam is|ik heet|(?:naam|contactpersoon)\s*[:=])\s*))"
            rf"(?P<value>{_NAME}\s+{_PARTICLES}(?!(?:{_AFTER_NAME}|(?:de|den|der|het|van|von|te|ten|ter)\b))"
            r"[a-zà-öø-ÿ][a-zà-öø-ÿ'’-]+)"
        ),
        "[PERSOON]",
    ),
    (
        # Titles and explicit introductions may be followed by "van", "de", ...
        "PERSON",
        re.compile(
            r"(?P<prefix>(?i:\b(?:mijn naam is|ik heet|de heer|meneer|mevrouw|dhr\.?|mevr\.?|mw\.?|"
            r"(?:naam|contactpersoon)\s*[:=])\s*))"
            rf"(?P<value>(?:{_INITIALS}|[A-ZÀ-ÖØ-Ý]{{1,3}}\s){_PARTICLES}{_FULL_NAME})"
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
            rf"(?P<value>{_INITIALS}{_FULL_NAME})"
        ),
        "[PERSOON]",
    ),
    (
        # Introductions typed without capitals: "ik heet jan de vries en ...".
        "PERSON",
        re.compile(
            r"(?i)(?P<prefix>\b(?:(?:mijn naam is|ik heet)\s+|(?:naam|contactpersoon)\s*[:=]\s*))"
            r"(?P<value>(?!(?:niet|geen|nog|onbekend)\b)(?:[a-z]\.\s?){0,4}"
            rf"{_WORD}(?:\s+(?!{_AFTER_NAME}){_WORD}){{0,3}})"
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


# Invisible characters outside the categories Cc and Cf: blank letters that
# Unicode counts as letters, the grapheme joiner and variation selectors.
_INVISIBLE = frozenset("\u034f\u115f\u1160\u2800\u3164\uffa0") | {chr(code) for code in range(0xFE00, 0xFE10)}
MIN_READABLE = 2  # letters or digits; punctuation alone is not a text


def visible_text(text: str) -> str:
    """Drop control and invisible characters, keep line breaks and tabs.

    Pasted text can hold them inside a number or address, where a reader does
    not see them and a pattern would miss the match.
    """

    return "".join(
        char
        for char in text
        if char in "\n\t" or (unicodedata.category(char) not in {"Cc", "Cf"} and char not in _INVISIBLE)
    )


def is_readable(text: str) -> bool:
    return sum(char.isalnum() for char in visible_text(text)) >= MIN_READABLE


def anonymise(text: str) -> AnonymisationResult:
    anonymized = visible_text(text)
    counts: dict[str, int] = {}

    for entity_type, pattern, replacement in PATTERNS:

        def replace(match: re.Match[str]) -> str:
            found = match.groupdict()
            if "checked" in found and not _passes_eleven_test(match.group()):
                return match.group()
            counts[entity_type] = counts.get(entity_type, 0) + 1
            return f"{found.get('prefix') or ''}{replacement}"

        anonymized = pattern.sub(replace, anonymized)

    return AnonymisationResult(text=anonymized, entity_counts=counts)
