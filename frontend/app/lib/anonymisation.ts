export type SensitiveFinding = {
  label: string;
  value: string;
  index: number;
};

type AnonymisationPattern = {
  label: string;
  pattern: RegExp;
  replacement: string;
};

// Keep this fallback aligned with server/app/services/anonymisation.py; both
// run server/tests/data/anonymisation_cases.json. The public Pages demo cannot
// call FastAPI, but it must still fail closed for the same common identifiers.

/** Case-insensitive source for a prefix, so the name itself can require a capital. */
const anyCase = (source: string) =>
  source.replace(/\\.|[a-z]/g, (part) => (part.length > 1 ? part : `[${part}${part.toUpperCase()}]`));

// "2019 in dienst" and "1500 km" are not postcodes; "1234 AB" and "1234ab" are.
const notPostcode = "aan|af|al|de|en|er|ga|ik|in|is|ja|je|kg|km|me|na|nu|of|om|op|te|tm|we|ze|zo";
const particles = "(?:(?:de|den|der|het|van|von|te|ten|ter)\\s+){0,2}";
const name = "[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ'’-]+";
const fullName = `${name}(?:\\s+${particles}${name}){0,3}`;
const word = "[A-Za-zÀ-ÖØ-öø-ÿ'’-]+";

const anonymisationPatterns: AnonymisationPattern[] = [
  {
    label: "E-mailadres",
    pattern: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,
    replacement: "[E-MAIL]",
  },
  {
    label: "IBAN",
    pattern: /\bNL\d{2}(?:\s?[A-Z]{4})(?:\s?\d{4}){2}\s?\d{2}\b/gi,
    replacement: "[IBAN VERWIJDERD]",
  },
  {
    label: "Telefoonnummer",
    pattern: /(?<!\w)(?:\+31|0031|0)[ -]?(?:\d[ -]?){8,9}(?!\w)/g,
    replacement: "[TELEFOONNUMMER]",
  },
  {
    label: "Postcode",
    pattern: new RegExp(
      `\\b(?!20[0-3]\\d\\s?WW\\b)\\d{4}(?:[A-Za-z]{2}|\\s(?!(?:${notPostcode})\\b)[A-Za-z]{2})\\b`,
      "g",
    ),
    replacement: "[POSTCODE]",
  },
  {
    label: "BSN",
    pattern: /\bBSN\s*[:=]?\s*\d{8,9}\b/gi,
    replacement: "BSN [BSN VERWIJDERD]",
  },
  {
    label: "KvK-nummer",
    pattern: /\bKVK\s*[:=]?\s*\d{8}\b/gi,
    replacement: "KvK [KVK VERWIJDERD]",
  },
  {
    label: "Adres",
    pattern:
      /\b[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ'’-]+(?:straat|laan|weg|plein|gracht|kade|singel)\s+\d{1,5}[a-zA-Z]?\b/g,
    replacement: "[ADRES]",
  },
  {
    // Titles and explicit introductions may be followed by "van", "de", ...
    label: "Naam",
    pattern: new RegExp(
      `(\\b(?:${anyCase("mijn naam is|ik heet|de heer|meneer|mevrouw|dhr\\.?|mevr\\.?|(?:naam|contactpersoon)\\s*[:=]")})\\s*)${particles}${fullName}`,
      "g",
    ),
    replacement: "$1[PERSOON]",
  },
  {
    // A role is only followed by a name when that word has a capital:
    // "mijn werknemer is ziek" must stay readable.
    label: "Naam",
    pattern: new RegExp(
      `(\\b(?:${anyCase("medewerker|medewerkster|werknemer|werkneemster|collega|leidinggevende|contactpersoon")})(?:${anyCase(" genaamd")})?\\s+)${fullName}`,
      "g",
    ),
    replacement: "$1[PERSOON]",
  },
  {
    // Introductions typed without capitals: "ik heet jan de vries en ...".
    label: "Naam",
    pattern: new RegExp(
      `(\\b(?:(?:mijn naam is|ik heet)\\s+|(?:naam|contactpersoon)\\s*[:=]\\s*))(?!(?:niet|geen|nog|onbekend)\\b)${word}(?:\\s+(?!(?:en|ik|maar|die|dat|ben|werk|woon|heb)\\b)${word}){0,3}`,
      "gi",
    ),
    replacement: "$1[PERSOON]",
  },
  {
    label: "Bedrijfsnaam",
    pattern:
      /(\b(?:bedrijfsnaam|werkgever)\s*[:=]\s*|(?:mijn )?bedrijfsnaam\s+is\s+|(?:mijn )?bedrijf\s+heet\s+)(?!\[[^\]]+\])[^\n,.;]{2,100}/gi,
    replacement: "$1[BEDRIJF]",
  },
];

export function anonymiseText(text: string): string {
  return anonymisationPatterns.reduce(
    (value, { pattern, replacement }) => value.replace(pattern, replacement),
    text,
  );
}

export function findSensitiveData(text: string): SensitiveFinding[] {
  return anonymisationPatterns
    .flatMap(({ label, pattern }) =>
      Array.from(text.matchAll(new RegExp(pattern.source, pattern.flags))).map(
        (match) => ({
          label,
          value: match[0],
          index: match.index || 0,
        }),
      ),
    )
    .sort((a, b) => a.index - b.index);
}
