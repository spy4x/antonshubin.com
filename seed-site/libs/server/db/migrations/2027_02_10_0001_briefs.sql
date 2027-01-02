-- Project briefs from the public website (docs/architecture.md, "Project briefs").
--
-- `briefs` holds what a visitor wrote, from the moment the website answers that it arrived until
-- the mail server accepts the mail to the owner; the worker then deletes the row. `attempts` counts
-- the failed sends, which set how long the next one waits.
CREATE TABLE briefs (
    id UUID PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    description TEXT NOT NULL,
    service_slug TEXT,
    service_title TEXT,
    source TEXT,
    attempts INT4 NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT briefs_attempts_check CHECK (attempts >= 0),
    CONSTRAINT briefs_service_check CHECK ((service_slug IS NULL) = (service_title IS NULL))
);

-- One row per brief taken in, holding nothing the visitor wrote: `fingerprint` is a SHA-256 of the
-- form's submission id with the brief, so a retry of the same draft makes no second brief.
-- `mailed_at` counts the mails against the hourly and daily limit. `brief_id` names a row of
-- `briefs` that is deleted once mailed, so it references nothing. The nightly cleanup removes rows
-- two days old.
CREATE TABLE brief_receipts (
    fingerprint TEXT PRIMARY KEY,
    brief_id UUID NOT NULL UNIQUE,
    received_at TIMESTAMPTZ(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
    mailed_at TIMESTAMPTZ(3),
    CONSTRAINT brief_receipts_fingerprint_check CHECK (fingerprint ~ '^[0-9a-f]{64}$')
);

CREATE INDEX idx_brief_receipts_mailed ON brief_receipts (mailed_at DESC)
    WHERE mailed_at IS NOT NULL;
