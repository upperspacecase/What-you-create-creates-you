# Reading Database

A searchable database of everything you've ever read. Pulls from Readwise Reader, stores in SQLite with full-text search, serves a minimal search UI.

## Setup

```bash
pip install -r requirements.txt
export READWISE_TOKEN=your_token_here  # get it at https://readwise.io/access_token
```

## Usage

```bash
# Pull all your articles into the database
python sync.py

# Search them
python serve.py
# Open http://localhost:8888
```

Run `sync.py` again anytime to pull new articles. It does incremental updates.

## What it does

- **sync.py** — Fetches every document from Readwise Reader (articles, PDFs, emails, tweets, videos, etc.) and stores them in a local SQLite database with FTS5 full-text search indexing.
- **serve.py** — Serves a web UI on port 8888. One search bar. Instant results. Filter by category.
- **index.html** — The UI. Dark mode. No dependencies. No build step.

## Search

The search is powered by SQLite FTS5. It searches across titles, authors, URLs, site names, summaries, full content, notes, and tags. Prefix matching is supported — typing "mach" will match "machine learning".
