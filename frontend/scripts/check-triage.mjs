#!/usr/bin/env node
/**
 * Runs the shared triage sentences against the static demo, so the demo and the
 * Python backend send the same question the same way.
 */
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const { outputText } = ts.transpileModule(read("../app/lib/triage.ts"), {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
});
const { routeFor } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

const errors = [];
let count = 0;
for (const [domain, routes] of Object.entries(JSON.parse(read("../../server/tests/data/triage_cases.json")))) {
  const { triage } = JSON.parse(read(`../../config/domains/${domain}.json`));
  for (const [route, cases] of Object.entries(routes)) {
    for (const item of cases) {
      const { text, question } = typeof item === "string" ? { text: item, question: "" } : item;
      const outcome = routeFor(triage, text, question);
      count += 1;
      const complete = Boolean(outcome.referral) === (route === "OUT_OF_SCOPE") && Boolean(outcome.selfHelp) === (route === "FREE");
      if (outcome.route !== route || !complete) errors.push(`${domain}: "${text} ${question}" -> ${outcome.route}, verwacht ${route}`);
    }
  }
}
if (errors.length > 0) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`triage: ${count} gedeelde zinnen in orde`);
