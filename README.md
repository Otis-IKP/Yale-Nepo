# Yale NEPO

NEPO helps a Yale student get into a club through people they already know. The student picks a club,
NEPO finds the friend best placed to introduce them and drafts the ask, and the student sends it
themselves.

Everything about what this repository does, how it works and how to run it is in
**[PROJECT.md](PROJECT.md)**. That file is the source of truth; start there.

```bash
pnpm install
cp .env.example .env.local
pnpm db:migrate && pnpm db:seed
pnpm dev            # http://localhost:3000, sign in as demo_maya
```
