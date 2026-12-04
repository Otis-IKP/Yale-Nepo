import fs from "node:fs";
import { closeDb, embeddedDbOwner, getDb } from "@/server/db/client";
import { importSummerExperiences, peerListRows } from "@/server/experiences/summer";
import { main } from "./_run";

// pnpm import:summer <peer-list.csv> --year 2025
// The file is the Yale career office's summer peer list saved as CSV. It holds names and
// emails, so it is gitignored: keep it out of the repository.
main(async () => {
  const file = process.argv.slice(2).find((a) => !a.startsWith("--"));
  const yearArg = process.argv.indexOf("--year");
  const year = Number(yearArg > 0 ? process.argv[yearArg + 1] : NaN);
  if (!file || !Number.isInteger(year)) throw new Error("Usage: pnpm import:summer <peer-list.csv> --year 2025");
  if (embeddedDbOwner()) throw new Error("Stop `pnpm dev` first: the embedded database can only be open in one process.");
  const stats = await importSummerExperiences(getDb(), peerListRows(fs.readFileSync(file, "utf8")), year);
  console.log(JSON.stringify(stats));
  await closeDb();
});
