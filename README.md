# LinkSpace AI

**Your Digital World, Intelligently Organized.**

LinkSpace AI is a bookmark organizer that helps you save websites, fetch their details, and organize them into categories, nested folders, and tags. AI suggestions are always shown for review before they change your library.

## What works today

- Sign up, sign in, and sign out
- A private bookmark library for each signed-in account
- Save, edit, delete, favorite, search, filter, and sort bookmarks
- Nested folders with drag-and-drop
- AI organization that files bookmarks into category and subcategory folders
- Keyword search, plus meaning-based search with Gemini embeddings when a key is configured
- Local meaning-based search and organization fallbacks when Gemini is missing or fails
- Review-before-apply organization suggestions for saved bookmarks
- Browser HTML import with preview
- HTML, CSV, and JSON export, plus JSON backup restore
- Broken-link checks with SSRF protection
- Dark and light themes

## Requirements

- Node.js 22 or newer
- npm

## Install and run

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Create an account on the sign-in screen. Each account gets its own library. The first account also receives any bookmarks that were already saved in the old shared library file, so that earlier data is not lost.

Local account data, libraries, and session files live in `.data/`. That folder is gitignored.

## Accounts and privacy

LinkSpace currently uses its own email-and-password accounts:

- Passwords are stored as scrypt hashes, never as plain text
- Sign-in uses an HTTP-only session cookie
- The server loads only the signed-in user's library
- One account cannot read or change another account's bookmarks or folders

This is a practical step that can later move to DeepSpace auth and storage. DeepSpace is still the intended platform, but this app is not running on DeepSpace yet.

## Gemini API key

AI categorization, summaries, embedding search, and folder scans use Gemini on the **server**. The key is never sent to the browser.

1. Copy `.env.example` to `.env`
2. Set `GEMINI_API_KEY` to your own key
3. Restart `npm run dev`

If the key is missing, you can still save bookmarks. LinkSpace will suggest categories, tags, nested folders, and summaries with local rules, and you can edit everything before saving. Meaning-based search also keeps working with a local fallback.

Do not put API keys in frontend code, screenshots, or Git commits.

## Session secret

For local development you can leave `SESSION_SECRET` blank. LinkSpace will create a private secret in `.data/`.

If you later run this on a shared or production server, set `SESSION_SECRET` to a long random value in the server environment. Do not commit that value.

## Useful commands

```bash
npm run lint    # Typecheck
npm test        # Unit and API tests
npm run build   # Production frontend build
npm start       # Serve the production build
```

## DeepSpace notes

This repository currently runs as a TypeScript + React + Express app. DeepSpace is the intended hosting platform, but the DeepSpace skill is not installed here and the Express server does not use DeepSpace auth or storage yet.

DeepSpace authentication depends on the DeepSpace app scaffold, platform auth worker, and keys such as `AUTH_JWT_PUBLIC_KEY`. Those pieces are not part of the current Express app. Moving to DeepSpace later should keep the same idea used here: every bookmark and folder belongs to one signed-in user, and the server enforces that rule.

If you use the DeepSpace CLI, it writes a local `.dev.vars` file. That file can contain app tokens. Keep it private:

- `.dev.vars` is gitignored
- `.dev.vars.example` contains placeholder names only
- Never commit real `APP_OWNER_JWT` or `APP_IDENTITY_TOKEN` values

If those tokens were ever committed, rotate them with the DeepSpace owner account. Removing the file from the latest commit does not erase older Git history.

## Project layout

- `src/` — React interface
- `src/components/AuthScreen.tsx` — sign-in and sign-up screen
- `server.ts` — Express API and Vite middleware
- `src/server/auth.ts` — accounts, password hashing, and sessions
- `src/server/ai.ts` — Gemini calls, embeddings, and fallbacks
- `src/server/organize.ts` — categorization, tagging, and folder matching
- `src/server/folders.ts` — nested category and subcategory folders
- `src/server/search.ts` — local meaning-based search and query filters
- `src/server/ssrf.ts` — URL safety checks
- `src/server/store.ts` — per-user JSON library storage
- `COPILOT_INSTRUCTIONS.md` — product spec

## Still planned

- DeepSpace database, auth, and deployment
- Password reset and social sign-in
- Import preview with AI category mapping
- Automated browser tests and production QA
