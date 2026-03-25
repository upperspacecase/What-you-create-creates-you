# Reading Database

A searchable database of everything you've ever read. Pulls from Readwise Reader into SQLite with full-text search, served as a Next.js app.

## Setup

```bash
npm install
cp .env.example .env.local
# Edit .env.local and add your Readwise token (https://readwise.io/access_token)
```

## Usage

```bash
# Pull all your articles into the database
npm run sync

# Start the app
npm run dev
# Open http://localhost:3000
```

Run `npm run sync` again anytime to pull new articles. It does incremental updates. You can also hit the "Sync" button in the UI.

## How it works

- **SQLite + FTS5** — All documents stored locally with full-text search indexing
- **Readwise Reader API v3** — Fetches articles, PDFs, emails, tweets, videos, podcasts
- **Search** — Searches across titles, authors, URLs, summaries, content, notes, and tags. Prefix matching supported.
- **Filters** — Filter by category (article, pdf, email, tweet, etc.)
