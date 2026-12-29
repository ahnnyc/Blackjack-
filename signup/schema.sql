CREATE TABLE IF NOT EXISTS signups (
  email TEXT PRIMARY KEY,     -- lower case, so an address is kept once
  at INTEGER NOT NULL,        -- when they signed up
  test INTEGER NOT NULL       -- 1 when it came from a preview, not the real game
);
CREATE TABLE IF NOT EXISTS reached (
  id TEXT PRIMARY KEY,        -- a random number from the phone or browser, so each counts once; not tied to any email
  at INTEGER NOT NULL,        -- when it first got to Swordfish
  test INTEGER NOT NULL       -- 1 when it came from a preview, not the real game
);
