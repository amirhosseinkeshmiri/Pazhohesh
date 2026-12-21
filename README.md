# Applied Research Support

A Persian RTL application for collecting researcher proposals and company research needs, with a protected administration area and Excel exports.

## Production setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env` and configure:

   - `DATABASE_URL`: PostgreSQL connection string
   - `ADMIN_USERNAME`: administrator username
   - `ADMIN_PASSWORD`: strong administrator password
   - `ADMIN_SESSION_SECRET`: cryptographically random value of at least 32 characters

3. For a fresh database, create the PostgreSQL database, review `database/migrations/001_initial_schema.sql`, and execute that SQL manually using your chosen database administration method. Database migrations are always manual and must be applied in numeric order.

4. Configure `DATABASE_URL`, then generate the Prisma client:

   ```bash
   npx prisma generate
   ```

   Do not use automatic Prisma migration, reset, or schema-push commands. SQL migrations are stored in `database/migrations/` and must be reviewed and executed manually by the database administrator.

5. Build and start the application:

   ```bash
   npm run build
   npm start
   ```

6. Ensure PostgreSQL is reachable and mount the applicant storage described below before starting the server.

## Upload storage

Admin attachment links use `/api/admin/attachments/{kind}/{id}` with the existing admin session.
The server reads the stored key by submission ID. The three kinds are `researcher`, `company`, and
`company-form`. Values like `/uploads/researchers/<uuid>.pdf` in PostgreSQL and Excel are storage
keys, not public URLs. No database migration or record rewrite is needed for this change.

Before deploying the new build:

1. Mount a persistent, private directory outside any web root. Set `APPLICANT_UPLOAD_DIR` to its
   absolute path in the service configuration, or mount it at `.private-uploads/` under the Node
   process working directory (the default). Use a real directory or volume mount, without symbolic
   links. Give the service account read, write and directory traversal access. Use the same storage
   on every instance and include it in backups. New uploads use a UUID and a private adjacent
   `.name` file to retain the original download name. Keep both together.
2. Preserve the old `public/uploads/` mount at the same location relative to the Node working
   directory. Read-only access is sufficient. The server checks private storage first, then the
   old location. Both trees use `researchers/`, `companies/attachments/` and
   `companies/completed-forms/`. Historical UUID filenames remain usable even when the original
   names were never saved. Restore missing files from backups if necessary.
3. Block direct access to `/uploads/` at any CDN or web server serving static assets, purge previously
   cached uploads, and forward `/api/admin/attachments/` with cookies over HTTPS to Next.js without
   caching. The Next.js proxy denies direct upload URLs for traffic reaching the application.
   For Nginx, a dedicated location in the relevant server block can deny legacy static access:

   ```nginx
   location ^~ /uploads/ { return 404; }
   ```

4. Build and restart the Node service. Verify a new upload through its admin detail page and
   check an existing record. Keep uploads on persistent storage across release replacements.

For read-only checks, run the following as the service user from the application working
directory with the service environment. These commands do not print file contents or credentials.

```sh
pwd
root="${APPLICANT_UPLOAD_DIR:-$PWD/.private-uploads}"
for dir in "$root" "$PWD/public/uploads"; do
  ls -ld -- "$dir"
  findmnt -T "$dir"
  test -r "$dir" && test -x "$dir" && echo "Readable and traversable"
done
test -w "$root" && echo "Private directory writable"
```

To check one historical record, substitute its trusted relative key below, removing the leading
`/uploads/`. Do not paste untrusted text into the shell.

```sh
key='researchers/REPLACE-WITH-STORED-UUID.pdf'
stat -- "$root/$key" "$PWD/public/uploads/$key"
```

Only one of these paths needs to exist. A missing volume, wrong working directory or unreadable
parent directory can also prevent access.

Uploads may reach 50 MB. If Nginx or another reverse proxy is used, configure its maximum request body size to allow at least 50 MB plus multipart overhead.

## Deployment checklist

- Use a Node.js version compatible with Next.js 16 and the project dependencies.
- Provide a reachable PostgreSQL database.
- Configure `DATABASE_URL`, `ADMIN_USERNAME`, and a strong `ADMIN_PASSWORD`.
- Set `ADMIN_SESSION_SECRET` to a random value of at least 32 characters.
- Enable HTTPS so production session cookies are transmitted securely.
- Provide persistent private storage and preserve read access to any legacy uploads.
- Generate the Prisma client.
- Review and manually apply any SQL migrations in `database/migrations/`.
- Complete a successful production build.
- Configure the reverse proxy request-size limit for 50 MB uploads plus multipart overhead.
