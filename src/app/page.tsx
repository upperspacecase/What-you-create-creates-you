"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface SearchResult {
  id: string;
  title: string | null;
  author: string | null;
  source_url: string | null;
  site_name: string | null;
  category: string | null;
  summary: string | null;
  tags: string | null;
  word_count: number | null;
  reading_progress: number | null;
  saved_at: string | null;
  published_date: string | null;
  image_url: string | null;
  location: string | null;
}

interface Stats {
  total: number;
  categories: Record<string, number>;
  locations: Record<string, number>;
}

export default function Home() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    fetch("/api/stats")
      .then((r) => r.json())
      .then(setStats)
      .catch(() => {});
  }, []);

  const doSearch = useCallback(
    (q: string, cat: string, off: number, append: boolean) => {
      const params = new URLSearchParams({
        q,
        category: cat,
        limit: "50",
        offset: String(off),
      });
      fetch(`/api/search?${params}`)
        .then((r) => r.json())
        .then((items: SearchResult[]) => {
          if (append) {
            setResults((prev) => [...prev, ...items]);
          } else {
            setResults(items);
          }
          setHasMore(items.length >= 50);
          setOffset(off + items.length);
        })
        .catch(() => {});
    },
    [],
  );

  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      doSearch(query, category, 0, false);
    }, 150);
    return () => clearTimeout(debounceRef.current);
  }, [query, category, doSearch]);

  function loadMore() {
    doSearch(query, category, offset, true);
  }

  async function handleSync() {
    setSyncing(true);
    try {
      const resp = await fetch("/api/sync", { method: "POST" });
      const data = await resp.json();
      if (data.error) {
        alert(data.error);
      } else {
        const statsResp = await fetch("/api/stats");
        setStats(await statsResp.json());
        doSearch(query, category, 0, false);
      }
    } catch (err) {
      alert(String(err));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="max-w-[900px] mx-auto px-5 pt-15 pb-10">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-xl font-semibold tracking-tight">
          Reading Database
        </h1>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="text-xs px-3 py-1.5 rounded-lg bg-[#151515] border border-[#252525] text-[#888] hover:border-[#444] hover:text-[#ccc] transition-colors disabled:opacity-50"
        >
          {syncing ? "Syncing..." : "Sync"}
        </button>
      </div>

      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search everything..."
        autoFocus
        className="w-full px-5 py-4 text-lg bg-[#151515] border border-[#252525] rounded-xl text-[#e0e0e0] outline-none focus:border-[#444] transition-colors placeholder:text-[#555]"
      />

      {stats && (
        <div className="flex gap-2 mt-3 mb-6 flex-wrap">
          <FilterButton
            active={category === ""}
            onClick={() => setCategory("")}
          >
            all ({stats.total})
          </FilterButton>
          {Object.entries(stats.categories).map(([cat, count]) => (
            <FilterButton
              key={cat}
              active={category === cat}
              onClick={() => setCategory(cat)}
            >
              {cat} ({count})
            </FilterButton>
          ))}
        </div>
      )}

      <div className="flex flex-col">
        {results.length === 0 && (
          <div className="text-center py-16 text-[#444]">
            {stats?.total === 0
              ? 'No documents yet. Click "Sync" to pull from Readwise Reader.'
              : "No results found"}
          </div>
        )}

        {results.map((item) => (
          <a
            key={item.id}
            href={item.source_url || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className="block py-4 border-b border-[#181818] hover:bg-[#111] hover:-mx-3 hover:px-3 hover:rounded-lg transition-all"
          >
            <div className="text-base font-medium text-[#e0e0e0] leading-snug mb-1">
              {item.title || "Untitled"}
            </div>
            <div className="flex gap-3 items-center flex-wrap text-xs">
              {item.author && (
                <span className="text-[#888]">{item.author}</span>
              )}
              {item.site_name && (
                <span className="text-[#666]">{item.site_name}</span>
              )}
              {item.category && (
                <span className="bg-[#1a2e1a] text-[#78b878] px-2 py-0.5 rounded-full text-[0.7rem]">
                  {item.category}
                </span>
              )}
              {item.tags &&
                item.tags
                  .split(", ")
                  .filter(Boolean)
                  .slice(0, 3)
                  .map((tag) => (
                    <span
                      key={tag}
                      className="bg-[#1a1a2e] text-[#7878b8] px-2 py-0.5 rounded-full text-[0.7rem]"
                    >
                      {tag}
                    </span>
                  ))}
              {item.reading_progress != null && item.reading_progress > 0 && (
                <div className="w-10 h-[3px] bg-[#252525] rounded-sm overflow-hidden">
                  <div
                    className="h-full bg-[#4a9] rounded-sm"
                    style={{
                      width: `${Math.round(item.reading_progress * 100)}%`,
                    }}
                  />
                </div>
              )}
              {item.saved_at && (
                <span className="text-[#555]">
                  {new Date(item.saved_at).toLocaleDateString()}
                </span>
              )}
            </div>
            {item.summary && (
              <div className="text-sm text-[#666] mt-1.5 line-clamp-2 leading-relaxed">
                {item.summary}
              </div>
            )}
          </a>
        ))}
      </div>

      {hasMore && (
        <button
          onClick={loadMore}
          className="block mx-auto mt-8 px-8 py-2.5 bg-[#151515] border border-[#252525] rounded-lg text-[#888] hover:border-[#444] hover:text-[#ccc] transition-colors text-sm"
        >
          Load more
        </button>
      )}
    </div>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      className={`px-3.5 py-1.5 text-xs rounded-full border transition-colors ${
        active
          ? "bg-[#222] border-[#555] text-[#e0e0e0]"
          : "bg-[#151515] border-[#252525] text-[#888] hover:border-[#444] hover:text-[#ccc]"
      }`}
    >
      {children}
    </button>
  );
}
