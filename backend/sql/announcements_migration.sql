-- ============================================================================
-- Hostel Management System — Complete Announcement Module Migration (MySQL 8.4)
-- Non-destructive, additive migration for defaultdb (utf8mb4_general_ci)
-- Preserves existing announcements & announcement_reads tables and columns.
-- Execute manually against target database after review/approval.
-- ============================================================================

DELIMITER $$

DROP PROCEDURE IF EXISTS sp_migrate_announcements_module$$

CREATE PROCEDURE sp_migrate_announcements_module()
BEGIN
    -- Ensure existing legacy message & attachment columns allow new normalized columns smoothly
    ALTER TABLE announcements
        MODIFY COLUMN message TEXT NULL,
        MODIFY COLUMN announcement_date DATE NOT NULL;

    -- Add announcement_code
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'announcement_code'
    ) THEN
        ALTER TABLE announcements ADD COLUMN announcement_code VARCHAR(32) NULL AFTER id;
    END IF;

    -- Add description
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'description'
    ) THEN
        ALTER TABLE announcements ADD COLUMN description LONGTEXT NULL AFTER title;
    END IF;

    -- Add category
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'category'
    ) THEN
        ALTER TABLE announcements
            ADD COLUMN category ENUM(
                'General',
                'Fees',
                'Maintenance',
                'Hostel Rules',
                'Events',
                'Emergency',
                'Mess',
                'Hostel Updates',
                'Holidays'
            ) NOT NULL DEFAULT 'General' AFTER description;
    END IF;

    -- Add priority
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'priority'
    ) THEN
        ALTER TABLE announcements
            ADD COLUMN priority ENUM('Normal', 'Important', 'Urgent') NOT NULL DEFAULT 'Normal' AFTER category;
    END IF;

    -- Add audience_type
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'audience_type'
    ) THEN
        ALTER TABLE announcements
            ADD COLUMN audience_type ENUM(
                'Everyone',
                'All Students',
                'All Rectors',
                'All Staff',
                'Specific Hostel',
                'Specific Block',
                'Specific Room',
                'Specific Students'
            ) NOT NULL DEFAULT 'Everyone' AFTER priority;
    END IF;

    -- Add status
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'status'
    ) THEN
        ALTER TABLE announcements
            ADD COLUMN status ENUM('Draft', 'Scheduled', 'Published', 'Expired', 'Archived') NOT NULL DEFAULT 'Draft' AFTER audience_type;
    END IF;

    -- Add created_by
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'created_by'
    ) THEN
        ALTER TABLE announcements ADD COLUMN created_by INT NULL AFTER status;
    END IF;

    -- Add publish_at
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'publish_at'
    ) THEN
        ALTER TABLE announcements ADD COLUMN publish_at DATETIME NULL AFTER created_by;
    END IF;

    -- Add published_at
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'published_at'
    ) THEN
        ALTER TABLE announcements ADD COLUMN published_at DATETIME NULL AFTER publish_at;
    END IF;

    -- Add expires_at
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'expires_at'
    ) THEN
        ALTER TABLE announcements ADD COLUMN expires_at DATETIME NULL AFTER published_at;
    END IF;

    -- Add send_email
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'send_email'
    ) THEN
        ALTER TABLE announcements ADD COLUMN send_email TINYINT(1) NOT NULL DEFAULT 0 AFTER expires_at;
    END IF;

    -- Add scheduler_claim_token
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'scheduler_claim_token'
    ) THEN
        ALTER TABLE announcements ADD COLUMN scheduler_claim_token VARCHAR(64) NULL AFTER send_email;
    END IF;

    -- Add created_at, updated_at, deleted_at
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'created_at'
    ) THEN
        ALTER TABLE announcements ADD COLUMN created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP AFTER scheduler_claim_token;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'updated_at'
    ) THEN
        ALTER TABLE announcements ADD COLUMN updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND COLUMN_NAME = 'deleted_at'
    ) THEN
        ALTER TABLE announcements ADD COLUMN deleted_at DATETIME NULL AFTER updated_at;
    END IF;

    -- Backfill any pre-existing legacy rows safely before adding unique constraint
    UPDATE announcements
    SET
        announcement_code = COALESCE(announcement_code, CONCAT('ANN-', LPAD(id, 3, '0'))),
        description = COALESCE(description, message),
        status = IF(status = 'Draft' AND announcement_date IS NOT NULL AND created_by IS NULL AND announcement_code IS NULL, 'Published', status),
        published_at = COALESCE(published_at, IF(announcement_date IS NOT NULL, CONCAT(announcement_date, ' 00:00:00'), NULL))
    WHERE announcement_code IS NULL OR description IS NULL;

    -- Add unique key on announcement_code
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'uniq_announcements_code'
    ) THEN
        ALTER TABLE announcements ADD UNIQUE KEY uniq_announcements_code (announcement_code);
    END IF;

    -- Add indexes for announcements
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_status_pub'
    ) THEN
        ALTER TABLE announcements ADD INDEX idx_announcements_status_pub (status, publish_at);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_status_exp'
    ) THEN
        ALTER TABLE announcements ADD INDEX idx_announcements_status_exp (status, expires_at);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_deleted'
    ) THEN
        ALTER TABLE announcements ADD INDEX idx_announcements_deleted (deleted_at);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND INDEX_NAME = 'idx_announcements_category'
    ) THEN
        ALTER TABLE announcements ADD INDEX idx_announcements_category (category);
    END IF;

    -- Add FK created_by -> admins(id)
    IF NOT EXISTS (
        SELECT 1 FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'announcements' AND CONSTRAINT_NAME = 'fk_announcements_created_by'
    ) THEN
        ALTER TABLE announcements
            ADD CONSTRAINT fk_announcements_created_by
            FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL;
    END IF;
END$$

DELIMITER ;

CALL sp_migrate_announcements_module();
DROP PROCEDURE IF EXISTS sp_migrate_announcements_module;

-- ============================================================================
-- Concurrency-safe Sequence Table for Persistent Announcement Codes (ANN-001...)
-- ============================================================================
CREATE TABLE IF NOT EXISTS announcement_sequences (
    seq_key VARCHAR(32) NOT NULL,
    last_number INT UNSIGNED NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (seq_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO announcement_sequences (seq_key, last_number)
SELECT 'ANNOUNCEMENT_CODE', COALESCE(MAX(id), 0)
FROM announcements
ON DUPLICATE KEY UPDATE
    last_number = GREATEST(last_number, VALUES(last_number));

-- ============================================================================
-- Normalized Announcement Targets Table
-- ============================================================================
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

-- ============================================================================
-- Announcement Attachments Table
-- ============================================================================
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

-- ============================================================================
-- Announcement Recipients Table (Visibility, Read Tracking & Email Status)
-- ============================================================================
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

-- ============================================================================
-- Announcement Email Jobs Table (Retries, Backoff & Idempotency)
-- ============================================================================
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
