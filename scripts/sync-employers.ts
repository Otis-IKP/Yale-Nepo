import { main, runTask } from "./_run";

// Rebuilds companies and internship links from the stored summer work. `pnpm import:summer` already does this.
main(() => runTask("sync-employers"));
