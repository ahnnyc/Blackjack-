CREATE TABLE IF NOT EXISTS signups (
  email TEXT PRIMARY KEY,     -- lower case, so an address is kept once
  at INTEGER NOT NULL,        -- when they signed up
  test INTEGER NOT NULL       -- 1 when it came from a preview, not the real game
);
