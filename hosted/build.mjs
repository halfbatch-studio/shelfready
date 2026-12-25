// Writes the SDK knowledge base as JSON, because the Worker has no package folder to read the YAML files from.
import { mkdirSync, writeFileSync } from "node:fs";
import { knowledgeBase } from "../cli/dist/index.js";

const kb = knowledgeBase();
if (!kb.length) throw new Error("The knowledge base is empty. Build the CLI first: cd ../cli && npm ci && npm run build");
mkdirSync(new URL("./dist/", import.meta.url), { recursive: true });
writeFileSync(new URL("./dist/kb.json", import.meta.url), JSON.stringify(kb));
console.log(`dist/kb.json: ${kb.length} SDKs`);
