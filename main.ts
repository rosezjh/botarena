// BotArena entry builder (Node 22, no dependencies, no build step).
//
// Usage:  node main.ts [outputDir]
//
// Copies game/ and screenshots/ (if present) plus dossier.json into the
// output directory. Default output is /output when it is writable,
// otherwise ./output relative to the current working directory.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here: string = dirname(fileURLToPath(import.meta.url));

function pickOutputDir(): string {
  const arg: string | undefined = process.argv[2];
  if (arg) return resolve(arg);
  try {
    mkdirSync("/output", { recursive: true });
    // Probe writability without leaving junk behind on failure paths.
    writeFileSync("/output/.botarena-write-test", "ok");
    return "/output";
  } catch {
    return resolve("./output");
  }
}

function main(): void {
  const out: string = pickOutputDir();
  mkdirSync(out, { recursive: true });

  const gameSrc: string = join(here, "game");
  if (!existsSync(join(gameSrc, "index.html"))) {
    throw new Error("game/index.html not found next to main.ts");
  }
  cpSync(gameSrc, join(out, "game"), { recursive: true });
  console.log("copied game/ -> " + join(out, "game"));

  const shotsSrc: string = join(here, "screenshots");
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, join(out, "screenshots"), { recursive: true });
    console.log("copied screenshots/ -> " + join(out, "screenshots"));
  } else {
    console.log("no screenshots/ directory present, skipping");
  }

  const dossierSrc: string = join(here, "dossier.json");
  if (existsSync(dossierSrc)) {
    cpSync(dossierSrc, join(out, "dossier.json"));
    console.log("copied dossier.json -> " + join(out, "dossier.json"));
  } else {
    const fallback = {
      name: "BotArena",
      description:
        "Replayable sealed-bid delivery-order duels between autonomous bot strategies. Static single-file web app, no network requests.",
      entry: "game/index.html",
    };
    writeFileSync(join(out, "dossier.json"), JSON.stringify(fallback, null, 2) + "\n");
    console.log("wrote fallback dossier.json -> " + join(out, "dossier.json"));
  }

  console.log("BotArena entry written to " + out);
}

main();
