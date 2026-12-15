-- Safe, idempotent migration for salary cycle reminder & overdue notification types
ALTER TABLE salary_notifications
    MODIFY COLUMN notification_type ENUM('due', 'paid', 'monthly_generated', 'payment_reminder', 'overdue_alert') NOT NULL;
