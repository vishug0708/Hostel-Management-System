-- Safe, idempotent migration for Salary Management receipts and notifications
-- Preserves all existing salary, staff, rector, and notification records.

ALTER TABLE salary
    ADD COLUMN IF NOT EXISTS receipt_number VARCHAR(64) NULL AFTER transaction_reference,
    ADD COLUMN IF NOT EXISTS paid_at DATETIME NULL AFTER payment_date;

ALTER TABLE salary
    MODIFY COLUMN payment_method VARCHAR(50) NULL;

-- Ensure unique receipt numbers and transaction references (NULLs remain allowed for pending rows)
CREATE UNIQUE INDEX IF NOT EXISTS unique_salary_receipt_number ON salary (receipt_number);
CREATE UNIQUE INDEX IF NOT EXISTS unique_salary_tx_ref ON salary (transaction_reference);

-- Extend salary_notifications to support admin monthly notifications, links, and deduplication
ALTER TABLE salary_notifications
    MODIFY COLUMN person_type ENUM('staff', 'rector', 'admin') NOT NULL,
    MODIFY COLUMN notification_type ENUM('due', 'paid', 'monthly_generated') NOT NULL,
    ADD COLUMN IF NOT EXISTS link VARCHAR(255) NULL AFTER message,
    ADD COLUMN IF NOT EXISTS period_key VARCHAR(20) NULL AFTER link;

ALTER TABLE salary_notifications
    MODIFY COLUMN salary_id INT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS unique_salary_notif_period
    ON salary_notifications (person_type, notification_type, period_key);
