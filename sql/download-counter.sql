-- Run once in the production D1 database. Safe to run again: existing totals are never overwritten.
CREATE TABLE IF NOT EXISTS website_download_counts (
  edition TEXT PRIMARY KEY CHECK (edition IN ('phone','tv')),
  historical_github INTEGER NOT NULL DEFAULT 0 CHECK (historical_github >= 0),
  website_starts INTEGER NOT NULL DEFAULT 0 CHECK (website_starts >= 0)
);
-- Preserve the last displayed verified GitHub snapshot, not a website-only historical count.
INSERT OR IGNORE INTO website_download_counts (edition,historical_github,website_starts)
VALUES ('phone',32,0),('tv',0,0);
