-- Safe, idempotent migration to correct December 14-15, 2026 paid salary records
-- so they belong to the November 2026 working period (salary_month = 11, salary_year = 2026),
-- while preserving payment_date, paid_at, monthly_salary, transaction_reference,
-- receipt_number, and employee mappings.

START TRANSACTION;

-- 1. Remove notifications pointing to synthetic unpaid November 2026 placeholder rows (id 555, 556)
DELETE FROM salary_notifications
WHERE salary_id IN (555, 556)
  AND EXISTS (
    SELECT 1 FROM salary s
    WHERE s.id = salary_notifications.salary_id
      AND s.payment_status = 'pending'
      AND s.transaction_reference IS NULL
  );

-- 2. Remove only the unreferenced synthetic pending November 2026 placeholder rows for Rector #1 and #2
--    so the paid December 14-15, 2026 rows (id 33, 34) can move to 11/2026 without violating unique_monthly_salary.
DELETE FROM salary
WHERE id IN (555, 556)
  AND person_type = 'rector'
  AND salary_month = 11
  AND salary_year = 2026
  AND payment_status = 'pending'
  AND transaction_reference IS NULL;

-- 3. Move the 16 paid December 14-15, 2026 salary records (14 staff + 2 rectors) to November 2026.
UPDATE salary
SET salary_month = 11,
    salary_year = 2026
WHERE id IN (19, 20, 21, 22, 33, 34, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94)
  AND payment_status = 'paid'
  AND salary_month = 12
  AND salary_year = 2026;

-- 4. Synchronize 'paid' salary_notifications messages for those 16 records.
UPDATE salary_notifications
SET message = REPLACE(message, 'December 2026', 'November 2026')
WHERE salary_id IN (19, 20, 21, 22, 33, 34, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94)
  AND notification_type = 'paid'
  AND message LIKE '%December 2026%';

-- 5. Clear stale overdue-2026-12 admin reminder if no unpaid 11/2026 salaries remain.
DELETE FROM salary_notifications
WHERE person_type = 'admin'
  AND notification_type = 'overdue-2026-12'
  AND NOT EXISTS (
    SELECT 1 FROM salary
    WHERE salary_month = 11
      AND salary_year = 2026
      AND is_archived = 0
      AND payment_status IN ('pending', 'overdue')
  );

COMMIT;
