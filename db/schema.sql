CREATE TABLE IF NOT EXISTS chess_profiles (
  id text PRIMARY KEY,
  name text NOT NULL,
  rating integer NOT NULL DEFAULT 500
);

CREATE TABLE IF NOT EXISTS chess_rooms (
  code text PRIMARY KEY,
  white text NOT NULL REFERENCES chess_profiles(id),
  black text REFERENCES chess_profiles(id),
  moves jsonb NOT NULL DEFAULT '[]'::jsonb,
  revision integer NOT NULL DEFAULT 0,
  result text CHECK (result IN ('w', 'b', 'draw')),
  reason text,
  CHECK (white <> black)
);
