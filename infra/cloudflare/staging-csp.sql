CREATE TABLE IF NOT EXISTS csp_observations (
  day TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('html', 'report', 'probe')),
  detail TEXT NOT NULL,
  PRIMARY KEY (day, kind, detail)
) WITHOUT ROWID;
