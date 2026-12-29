#!/usr/bin/env node
/**
 * Runs the shared anonymisation cases against the browser fallback, so the
 * public demo and the Python backend recognise the same personal data.
 */
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const { outputText } = ts.transpileModule(read("../app/lib/anonymisation.ts"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { anonymiseText, findSensitiveData } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);
const cases = JSON.parse(read("../../server/tests/data/anonymisation_cases.json"));

const errors = [];
for (const text of cases.unchanged) {
  if (anonymiseText(text) !== text || findSensitiveData(text).length > 0) {
    errors.push(`ten onrechte herkend: "${text}" -> "${anonymiseText(text)}"`);
  }
}
for (const { text, gone, kept } of cases.redacted) {
  const result = anonymiseText(text);
  if (gone.some((value) => result.includes(value)) || !result.includes(kept) || findSensitiveData(text).length === 0) {
    errors.push(`niet goed geanonimiseerd: "${text}" -> "${result}"`);
  }
  if (findSensitiveData(result).length > 0) errors.push(`geanonimiseerde tekst wordt opnieuw herkend: "${result}"`);
}
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`anonimisering: ${cases.unchanged.length + cases.redacted.length} gedeelde zinnen in orde`);
