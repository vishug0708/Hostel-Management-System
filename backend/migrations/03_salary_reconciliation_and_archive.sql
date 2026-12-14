-- Safe, idempotent migration for archiving unresolved orphaned salary records
-- Preserves all paid salary records, receipts, and payment history.

ALTER TABLE salary
    ADD COLUMN IF NOT EXISTS is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER remarks,
    ADD COLUMN IF NOT EXISTS archived_at DATETIME NULL AFTER is_archived,
    ADD COLUMN IF NOT EXISTS archive_reason VARCHAR(255) NULL AFTER archived_at;

CREATE INDEX IF NOT EXISTS idx_salary_archived ON salary (is_archived);

-- Archive unresolved pending salary rows that have no matching employee in staff or rectors
UPDATE salary s
LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
SET
    s.is_archived = 1,
    s.archived_at = COALESCE(s.archived_at, NOW()),
    s.archive_reason = COALESCE(s.archive_reason, 'Unresolved orphaned employee reference')
WHERE COALESCE(s.is_archived, 0) = 0
  AND s.payment_status = 'pending'
  AND ((s.person_type = 'staff' AND st.id IS NULL) OR (s.person_type = 'rector' AND r.id IS NULL));
