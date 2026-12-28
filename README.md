# LinkSpace AI

**Your Digital World, Intelligently Organized.**

LinkSpace AI is a bookmark organizer that helps you save websites, fetch their details, and organize them into categories, nested folders, and tags. AI suggestions are always shown for review before they change your library.

## What works today

- Save, edit, delete, favorite, search, filter, and sort bookmarks
- Nested folders with drag-and-drop
- Keyword search, plus AI search when a Gemini key is configured
- Local organization fallback when Gemini is missing or fails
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

The first launch creates a local starter library in `.data/`. That folder is gitignored.

## Gemini API key

AI categorization, summaries, semantic search, and folder scans use Gemini on the **server**. The key is never sent to the browser.

1. Copy `.env.example` to `.env`
2. Set `GEMINI_API_KEY` to your own key
3. Restart `npm run dev`

If the key is missing, you can still save bookmarks. LinkSpace will suggest categories, tags, folders, and summaries with local rules, and you can edit everything before saving.

Do not put API keys in frontend code, screenshots, or Git commits.

## Useful commands

```bash
npm run lint    # Typecheck
npm test        # Unit tests
npm run build   # Production frontend build
npm start       # Serve the production build
```

## DeepSpace notes

This repository currently runs as a TypeScript + React + Express app. DeepSpace is the intended hosting platform, but the DeepSpace skill is not installed here and the Express server does not use DeepSpace auth or storage yet.

If you use the DeepSpace CLI, it writes a local `.dev.vars` file. That file can contain app tokens. Keep it private:

- `.dev.vars` is gitignored
- `.dev.vars.example` contains placeholder names only
- Never commit real `APP_OWNER_JWT` or `APP_IDENTITY_TOKEN` values

If those tokens were ever committed, rotate them with the DeepSpace owner account. Removing the file from the latest commit does not erase older Git history.

## Project layout

- `src/` — React interface
- `server.ts` — Express API and Vite middleware
- `src/server/ai.ts` — Gemini calls and fallbacks
- `src/server/organize.ts` — categorization, tagging, and folder matching
- `src/server/ssrf.ts` — URL safety checks
- `src/server/store.ts` — local JSON library storage
- `COPILOT_INSTRUCTIONS.md` — product spec

## Still planned

- User accounts and per-user libraries
- DeepSpace database, auth, and deployment
- Embeddings-based semantic search
- Automated browser tests and production QA
