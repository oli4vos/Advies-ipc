export type SensitiveFinding = {
  label: string;
  value: string;
  index: number;
};

type AnonymisationPattern = {
  label: string;
  /** Text in the first group, such as "bsn: ", stays in front of the replacement. */
  pattern: RegExp;
  replacement: string;
  /** Extra check on a match; without it every match counts. */
  valid?: (value: string) => boolean;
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
// "J. Jansen", "J.P. de Vries", "Chr. Bakker".
const initials = "(?:[A-ZÀ-ÖØ-Ý][a-z]{0,2}\\.[\\s-]?){0,5}";
const fullName = `${name}(?:\\s+${initials}${particles}${name}){0,3}`;
const word = "[A-Za-zÀ-ÖØ-öø-ÿ'’-]+";
// Words that end a name typed without capitals.
const afterName = "(?:en|ik|maar|die|dat|ben|werk|woon|heb|is|was|ook|bij|sinds|volgens|werkt|woont|heeft|belt)\\b";
// Between the digits of a phone number: "(020) 123-45.67" and look-alike dashes.
const phoneGap = "[ \\t\\u00a0\\u202f./()\\u2010-\\u2015-]";

// "bsn-nummer is: 123 456 782": what may stand between a label and its number.
const labelEnd = "(?:[\\s-]?(?:nummer|nr\\b\\.?))?(?:\\s+(?:is|was|luidt))?\\s*[:=(]?\\s*";
// IBAN of any country. In the spaced form every group after the bank code holds
// a digit, so ordinary words after the number are not swallowed.
const ibanGroup = "\\s?(?=[A-Z]*\\d)[A-Z0-9]{4}";

/** Dutch check digit rule for a BSN; most other 9-digit numbers fail it. */
function passesElevenTest(value: string): boolean {
  const digits = Array.from(value.replace(/\D/g, ""), Number);
  const weights = [9, 8, 7, 6, 5, 4, 3, 2, -1];
  return digits.some(Boolean) && digits.reduce((sum, digit, index) => sum + digit * weights[index], 0) % 11 === 0;
}

const anonymisationPatterns: AnonymisationPattern[] = [
  {
    label: "E-mailadres",
    // Bounded, so a long text without an address stays fast.
    pattern: /[A-Z0-9._%+-]{1,64}@[A-Z0-9.-]{1,255}\.[A-Z]{2,}\b/gi,
    replacement: "[E-MAIL]",
  },
  {
    label: "IBAN",
    pattern: new RegExp(
      `\\b[A-Z]{2}\\d{2}(?:[A-Z0-9]{11,30}|\\s?[A-Z0-9]{4}(?:(?:${ibanGroup}){2,6}(?:\\s?\\d[A-Z0-9]{0,2})?|${ibanGroup}\\s?\\d{3}))(?!\\w)`,
      "gi",
    ),
    replacement: "[IBAN VERWIJDERD]",
  },
  {
    label: "Telefoonnummer",
    // "+31 (0)6 12345678", "(020) 1234567", "06.12.34.56.78"; not a date and time.
    pattern: new RegExp(
      `(?<!\\w)(?<!\\d[-./])(?!0\\d[-./]\\d{1,2}[-./](?:19|20)\\d\\d\\b)(?:\\((?=\\+?\\d{2,4}\\)))?(?:(?:\\+\\s?|00)31${phoneGap}{0,2}(?:\\(?0\\)?)?|0)(?:${phoneGap}{0,2}\\d){8,9}(?!\\w)`,
      "g",
    ),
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
    pattern: new RegExp(
      `(\\b(?:bsn|burger[\\s-]?service|sofi)${labelEnd})\\d(?:[\\s.-]?\\d){7,8}(?!\\d)`,
      "gi",
    ),
    replacement: "[BSN VERWIJDERD]",
  },
  {
    // Without a label: only the usual spellings and only when the check digit
    // is right. "123.456.782" and "... euro" are amounts.
    label: "BSN",
    pattern:
      /(?<![\w.,€-])(?<!€\s)(?:\d{9}|\d{3}\s\d{3}\s\d{3}|\d{4}[.\s]\d{2}[.\s]\d{3})(?![\w-]|[.,]\d|\s*(?:€|euro?\b))/gi,
    replacement: "[BSN VERWIJDERD]",
    valid: passesElevenTest,
  },
  {
    label: "KvK-nummer",
    pattern: new RegExp(`(\\bkvk${labelEnd})\\d(?:[\\s.-]?\\d){7}(?!\\w)`, "gi"),
    replacement: "[KVK VERWIJDERD]",
  },
  {
    label: "Adres",
    pattern:
      /\b[A-ZÀ-ÖØ-Ý][a-zà-öø-ÿ'’-]+(?:straat|laan|weg|plein|gracht|kade|singel)\s+\d{1,5}[a-zA-Z]?\b/g,
    replacement: "[ADRES]",
  },
  {
    // Introductions with only the first name in capitals: "ik heet Jan de vries".
    label: "Naam",
    pattern: new RegExp(
      `(\\b(?:${anyCase("mijn naam is|ik heet|(?:naam|contactpersoon)\\s*[:=]")})\\s*)${name}\\s+${particles}(?!(?:${afterName}|(?:de|den|der|het|van|von|te|ten|ter)\\b))[a-zà-öø-ÿ][a-zà-öø-ÿ'’-]+`,
      "g",
    ),
    replacement: "[PERSOON]",
  },
  {
    // Titles and explicit introductions may be followed by "van", "de", ...
    label: "Naam",
    pattern: new RegExp(
      `(\\b(?:${anyCase("mijn naam is|ik heet|de heer|meneer|mevrouw|dhr\\.?|mevr\\.?|mw\\.?|(?:naam|contactpersoon)\\s*[:=]")})\\s*)(?:${initials}|[A-ZÀ-ÖØ-Ý]{1,3}\\s)${particles}${fullName}`,
      "g",
    ),
    replacement: "[PERSOON]",
  },
  {
    // A role is only followed by a name when that word has a capital:
    // "mijn werknemer is ziek" must stay readable.
    label: "Naam",
    pattern: new RegExp(
      `(\\b(?:${anyCase("medewerker|medewerkster|werknemer|werkneemster|collega|leidinggevende|contactpersoon")})(?:${anyCase(" genaamd")})?\\s+)${initials}${fullName}`,
      "g",
    ),
    replacement: "[PERSOON]",
  },
  {
    // Introductions typed without capitals: "ik heet jan de vries en ...".
    label: "Naam",
    pattern: new RegExp(
      `(\\b(?:(?:mijn naam is|ik heet)\\s+|(?:naam|contactpersoon)\\s*[:=]\\s*))(?!(?:niet|geen|nog|onbekend)\\b)(?:[a-z]\\.\\s?){0,4}${word}(?:\\s+(?!${afterName})${word}){0,3}`,
      "gi",
    ),
    replacement: "[PERSOON]",
  },
  {
    label: "Bedrijfsnaam",
    pattern:
      /(\b(?:bedrijfsnaam|werkgever)\s*[:=]\s*|(?:mijn )?bedrijfsnaam\s+is\s+|(?:mijn )?bedrijf\s+heet\s+)(?!\[[^\]]+\])[^\n,.;]{2,100}/gi,
    replacement: "[BEDRIJF]",
  },
];

/**
 * Drops control and invisible characters, keeps line breaks and tabs. Pasted
 * text can hold them inside a number or address, where a reader does not see them.
 */
export function visibleText(text: string): string {
  return text.replace(/(?![\n\t])[\p{Cc}\p{Cf}\u034f\u115f\u1160\u2800\u3164\uffa0\ufe00-\ufe0f]/gu, "");
}

/** At least two letters or digits; punctuation alone is not a text. */
export function isReadable(text: string): boolean {
  return (visibleText(text).match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 2;
}

export function anonymiseText(text: string): string {
  return anonymisationPatterns.reduce(
    (value, { pattern, replacement, valid }) =>
      // Without a group the second argument is the position, not a text.
      value.replace(pattern, (match: string, prefix: unknown) =>
        valid && !valid(match) ? match : `${typeof prefix === "string" ? prefix : ""}${replacement}`,
      ),
    visibleText(text),
  );
}

/** Positions refer to `visibleText(text)`. */
export function findSensitiveData(text: string): SensitiveFinding[] {
  const visible = visibleText(text);
  return anonymisationPatterns
    .flatMap(({ label, pattern, valid }) =>
      Array.from(visible.matchAll(pattern))
        .filter(([value]) => !valid || valid(value))
        .map((match) => ({ label, value: match[0], index: match.index || 0 })),
    )
    .sort((a, b) => a.index - b.index);
}

/** Kinds of recognisable data in one or more texts, without duplicates. */
export function sensitiveKinds(texts: string[]): string[] {
  return [...new Set(texts.flatMap(findSensitiveData).map(({ label }) => label))];
}
