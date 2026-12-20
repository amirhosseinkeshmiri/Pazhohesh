<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Database workflow

- Implement application changes locally. Never connect to the deployed database, change credentials or environment configuration, or apply database changes automatically.
- Only when a schema change is required, add the next numbered PostgreSQL script under `database/migrations/` following `NNN_description.sql`. Preserve existing data and earlier migrations. Keep Prisma in sync and regenerate the client locally without connecting to the database when its schema changes.
- The project owner reviews and executes SQL manually in numeric order through the pgAdmin Query Tool. Report the exact paths and execution order. If live verification is needed, supply separate read-only SQL for the owner.
- Never run Prisma migrate, db push, db pull, or database resets. Mock writes do not verify the live schema.
