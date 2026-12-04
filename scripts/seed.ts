import { main, runTask } from "./_run";

// `pnpm db:seed` loads the clubs and the demo people; `--clubs` loads only the clubs
// (scripts/data/clubs.json); `--purge` removes every demo row.
const task = process.argv.includes("--purge") ? "seed-purge" : process.argv.includes("--clubs") ? "seed-clubs" : "seed";
main(() => runTask(task));
