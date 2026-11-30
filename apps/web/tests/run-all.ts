// Lance tous les tests unitaires du dossier tests/ (fichiers *.test.ts), un par un.
// Les specs Playwright (*.spec.ts) ne sont pas inclus : elles passent par `npm run test:e2e`.
// Usage : npm run test:all
import { readdirSync } from "fs";
import path from "path";
import { spawnSync } from "child_process";

const testsDir = __dirname;
const compilerOptions = JSON.stringify({ module: "CommonJS", moduleResolution: "node" });

const files = readdirSync(testsDir)
  .filter((name) => name.endsWith(".test.ts"))
  .sort();

const appRoot = path.resolve(testsDir, "..");
// Appel direct de Node (pas de shell) : évite que le JSON des options soit déformé sous Windows.
const tsNodeBin = require.resolve("ts-node/dist/bin.js", { paths: [appRoot] });

const failures: string[] = [];

for (const file of files) {
  const result = spawnSync(
    process.execPath,
    [tsNodeBin, "--transpile-only", "--compiler-options", compilerOptions, path.join(testsDir, file)],
    { stdio: "inherit", cwd: appRoot },
  );
  if (result.status !== 0) {
    failures.push(file);
  }
}

console.log(`\n${files.length - failures.length}/${files.length} fichiers de test réussis.`);
if (failures.length > 0) {
  console.error(`Échecs : ${failures.join(", ")}`);
  process.exit(1);
}
