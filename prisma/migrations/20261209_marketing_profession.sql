-- Marketing Officer: a staff profession that opens the Marketing tools and
-- the AN Group books, and nothing clinical or financial beyond those.
-- Additive and idempotent: safe to run more than once; changes no existing rows.
ALTER TYPE profession ADD VALUE IF NOT EXISTS 'MARKETING';
