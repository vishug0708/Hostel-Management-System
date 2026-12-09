-- ============================================================================
-- Hostel Management System — Complete Announcement Module Migration (MySQL 8.4)
-- Non-destructive, additive, idempotent migration for Aiven MySQL (defaultdb).
-- Preserves existing `announcements` and `announcement_reads` tables & data.
-- Compatible with mysql CLI, MySQL Workbench, DBeaver, and Aiven SQL console
-- (uses standard PREPARE/EXECUTE without DELIMITER $$).
-- ============================================================================

USE defaultdb;

-- 1. Relax legacy NOT NULL on `message` so new `description` / legacy `message` both work
ALTER TABLE announcements
    MODIFY COLUMN message TEXT NULL;

-- 2. Add new normalized columns to `announcements` if missing
SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'announcement_code');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN announcement_code VARCHAR(32) NULL AFTER id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'description');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN description LONGTEXT NULL AFTER title', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'category');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN category ENUM(''General'',''Fees'',''Maintenance'',''Hostel Rules'',''Events'',''Emergency'',''Mess'',''Hostel Updates'',''Holidays'') NOT NULL DEFAULT ''General'' AFTER description', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'priority');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN priority ENUM(''Normal'',''Important'',''Urgent'') NOT NULL DEFAULT ''Normal'' AFTER category', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'audience_type');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN audience_type ENUM(''Everyone'',''All Students'',''All Rectors'',''All Staff'',''Specific Hostel'',''Specific Block'',''Specific Room'',''Specific Students'') NOT NULL DEFAULT ''Everyone'' AFTER priority', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'status');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN status ENUM(''Draft'',''Scheduled'',''Published'',''Expired'',''Archived'') NOT NULL DEFAULT ''Draft'' AFTER audience_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'created_by');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN created_by INT NULL AFTER status', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'publish_at');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN publish_at DATETIME NULL AFTER created_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'published_at');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN published_at DATETIME NULL AFTER publish_at', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'expires_at');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN expires_at DATETIME NULL AFTER published_at', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'send_email');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN send_email TINYINT(1) NOT NULL DEFAULT 0 AFTER expires_at', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'scheduler_claim_token');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN scheduler_claim_token VARCHAR(64) NULL AFTER send_email', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'created_at');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER scheduler_claim_token', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'updated_at');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'deleted_at');
SET @sql := IF(@has_col = 0, 'ALTER TABLE announcements ADD COLUMN deleted_at DATETIME NULL AFTER updated_at', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Safely backfill any pre-existing legacy rows (status evaluated before announcement_code assignment)
UPDATE announcements
SET
    status = IF(status = 'Draft' AND announcement_date IS NOT NULL AND created_by IS NULL AND announcement_code IS NULL, 'Published', status),
    published_at = COALESCE(published_at, IF(announcement_date IS NOT NULL, CAST(CONCAT(announcement_date, ' 00:00:00') AS DATETIME), NULL)),
    description = COALESCE(description, message),
    announcement_code = COALESCE(announcement_code, CONCAT('ANN-', LPAD(id, 3, '0')))
WHERE id > 0 AND (announcement_code IS NULL OR description IS NULL)
LIMIT 1000000;

-- 4. Indexes & foreign key on `announcements`
SET @has_idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'uniq_announcements_code');
SET @sql := IF(@has_idx = 0, 'ALTER TABLE announcements ADD UNIQUE KEY uniq_announcements_code (announcement_code)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_status_pub');
SET @sql := IF(@has_idx = 0, 'ALTER TABLE announcements ADD INDEX idx_announcements_status_pub (status, publish_at)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_status_exp');
SET @sql := IF(@has_idx = 0, 'ALTER TABLE announcements ADD INDEX idx_announcements_status_exp (status, expires_at)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_deleted');
SET @sql := IF(@has_idx = 0, 'ALTER TABLE announcements ADD INDEX idx_announcements_deleted (deleted_at)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_idx := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_category');
SET @sql := IF(@has_idx = 0, 'ALTER TABLE announcements ADD INDEX idx_announcements_category (category)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_fk := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND CONSTRAINT_NAME = 'fk_announcements_created_by');
SET @sql := IF(@has_fk = 0, 'ALTER TABLE announcements ADD CONSTRAINT fk_announcements_created_by FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Concurrency-safe Sequence Table for Persistent Announcement Codes (ANN-001...)
CREATE TABLE IF NOT EXISTS announcement_sequences (
    seq_key VARCHAR(32) NOT NULL,
    last_number INT UNSIGNED NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (seq_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

SET @max_ann_id := (SELECT COALESCE(MAX(id), 0) FROM announcements);
INSERT INTO announcement_sequences (seq_key, last_number)
VALUES ('ANNOUNCEMENT_CODE', @max_ann_id) AS new_seq
ON DUPLICATE KEY UPDATE
    last_number = GREATEST(announcement_sequences.last_number, new_seq.last_number);

-- 6. Normalized Announcement Targets Table
CREATE TABLE IF NOT EXISTS announcement_targets (
    id INT NOT NULL AUTO_INCREMENT,
    announcement_id INT NOT NULL,
    target_type ENUM('hostel', 'block', 'room', 'student') NOT NULL,
    hostel_name VARCHAR(150) NULL,
    block_name VARCHAR(50) NULL,
    room_id INT NULL,
    student_id INT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_ann_targets_ann_type (announcement_id, target_type),
    INDEX idx_ann_targets_room (room_id),
    INDEX idx_ann_targets_student (student_id),
    CONSTRAINT fk_ann_targets_announcement
        FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
    CONSTRAINT fk_ann_targets_room
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE,
    CONSTRAINT fk_ann_targets_student
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 7. Announcement Attachments Table
CREATE TABLE IF NOT EXISTS announcement_attachments (
    id INT NOT NULL AUTO_INCREMENT,
    announcement_id INT NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    stored_name VARCHAR(255) NOT NULL,
    storage_path VARCHAR(500) NOT NULL,
    storage_provider VARCHAR(50) NOT NULL DEFAULT 'local',
    mime_type VARCHAR(100) NOT NULL,
    file_size BIGINT UNSIGNED NOT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    INDEX idx_ann_attachments_ann (announcement_id),
    CONSTRAINT fk_ann_attachments_announcement
        FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 8. Announcement Recipients Table (Visibility, Read Tracking & Email Status)
CREATE TABLE IF NOT EXISTS announcement_recipients (
    id INT NOT NULL AUTO_INCREMENT,
    announcement_id INT NOT NULL,
    recipient_role ENUM('student', 'rector', 'staff') NOT NULL,
    recipient_id INT NOT NULL,
    recipient_name VARCHAR(150) NULL,
    recipient_email VARCHAR(150) NULL,
    hostel_room_label VARCHAR(150) NULL,
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    read_at DATETIME NULL,
    email_status ENUM('not_requested', 'pending', 'sent', 'failed', 'skipped') NOT NULL DEFAULT 'not_requested',
    email_sent_at DATETIME NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_announcement_recipient (announcement_id, recipient_role, recipient_id),
    INDEX idx_ann_recipients_lookup (recipient_role, recipient_id, is_read),
    INDEX idx_ann_recipients_ann_read (announcement_id, is_read),
    INDEX idx_ann_recipients_ann_email (announcement_id, email_status),
    CONSTRAINT fk_ann_recipients_announcement
        FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 9. Announcement Email Jobs Table (Retries, Backoff & Idempotency)
CREATE TABLE IF NOT EXISTS announcement_email_jobs (
    id INT NOT NULL AUTO_INCREMENT,
    announcement_id INT NOT NULL,
    announcement_recipient_id INT NOT NULL,
    recipient_role ENUM('student', 'rector', 'staff') NOT NULL,
    recipient_user_id INT NOT NULL,
    recipient_email VARCHAR(150) NULL,
    idempotency_key VARCHAR(120) NOT NULL,
    delivery_status ENUM('pending', 'processing', 'sent', 'failed', 'skipped') NOT NULL DEFAULT 'pending',
    attempt_count INT UNSIGNED NOT NULL DEFAULT 0,
    max_attempts INT UNSIGNED NOT NULL DEFAULT 3,
    next_retry_at DATETIME NULL,
    sent_at DATETIME NULL,
    provider_message_id VARCHAR(255) NULL,
    last_error TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uniq_ann_email_job_key (idempotency_key),
    UNIQUE KEY uniq_ann_email_job_recipient (announcement_id, recipient_role, recipient_user_id),
    INDEX idx_ann_email_jobs_due (delivery_status, next_retry_at),
    INDEX idx_ann_email_jobs_ann (announcement_id, delivery_status),
    CONSTRAINT fk_ann_email_jobs_announcement
        FOREIGN KEY (announcement_id) REFERENCES announcements(id) ON DELETE CASCADE,
    CONSTRAINT fk_ann_email_jobs_recipient
        FOREIGN KEY (announcement_recipient_id) REFERENCES announcement_recipients(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
