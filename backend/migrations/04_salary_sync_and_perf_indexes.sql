-- Safe performance index & unpaid zero-salary synchronization migration
CREATE INDEX IF NOT EXISTS idx_salary_period_status
    ON salary (is_archived, salary_year, salary_month, payment_status);

-- Sync any current-month unpaid zero-salary records whose employee already has a positive configured salary
UPDATE salary s
INNER JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
SET s.monthly_salary = st.salary
WHERE COALESCE(s.is_archived, 0) = 0
  AND s.payment_status = 'pending'
  AND COALESCE(s.razorpay_status, '') <> 'processing'
  AND COALESCE(s.monthly_salary, 0) = 0
  AND COALESCE(st.salary, 0) > 0;

UPDATE salary s
INNER JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
SET s.monthly_salary = r.salary
WHERE COALESCE(s.is_archived, 0) = 0
  AND s.payment_status = 'pending'
  AND COALESCE(s.razorpay_status, '') <> 'processing'
  AND COALESCE(s.monthly_salary, 0) = 0
  AND COALESCE(r.salary, 0) > 0;
