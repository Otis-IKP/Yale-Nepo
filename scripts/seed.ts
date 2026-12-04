import { main, runTask } from "./_run";

// `pnpm db:seed` loads the clubs and the demo people; `--clubs` loads only the clubs
// (scripts/data/clubs.json); `--world` builds the public demo's made-up student body on top of that
// (`--world --purge` removes it again); `--purge` alone removes every demo row.
const has = (flag: string) => process.argv.includes(flag);
const task = has("--world")
  ? has("--purge")
    ? "seed-world-purge"
    : "seed-world"
  : has("--purge")
    ? "seed-purge"
    : has("--clubs")
      ? "seed-clubs"
      : "seed";
main(() => runTask(task));
