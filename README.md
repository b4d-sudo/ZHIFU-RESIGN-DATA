# ZHIFU-DATABASE

React web application for tracking employee absence and resignation records.

Employee records are stored in a shared Neon PostgreSQL database and protected by a shared staff password. On first sign-in, each browser's previous local-storage records are imported into Neon.

## Configure Neon and staff access

Set these environment variables in the Vercel project settings for Production and Preview:

- `DATABASE_URL`: the Neon connection string
- `STAFF_PASSWORD`: a strong shared staff password (at least 16 characters)
- `SESSION_SECRET`: a random secret with at least 32 characters

Generate a session secret with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. Set the variables in Vercel project settings and, for local development, in `.env.local`. Do not commit or share the values. The API creates the required PostgreSQL tables and indexes on first use.

## Run locally

```sh
npm install
npm run dev
```

The development command runs the Vite app and API routes together. Create a production build with `npm run build`.

Deploy the project to Vercel after setting the environment variables. Staff must use the deployed Vercel URL and sign in with the shared password; `localhost` is only available on the computer running it.
