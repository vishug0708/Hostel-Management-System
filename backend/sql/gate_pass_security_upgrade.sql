-- ============================================================================
-- Hostel Management System — Gate Pass Security Tracking & Late Return Upgrade
-- Safe, additive, idempotent SQL migration for Aiven MySQL 8.4 (defaultdb).
-- Preserves all existing gate_pass records and normalizes legacy IST exit time.
-- Run manually in MySQL Workbench / Aiven Console if persistent late-return
-- columns and security scan audit logs are desired.
-- ============================================================================

USE defaultdb;

-- 1. Add late return and verifier tracking columns to `gate_pass` if missing
SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gate_pass' AND COLUMN_NAME = 'is_late_return');
SET @sql := IF(@has_col = 0, 'ALTER TABLE gate_pass ADD COLUMN is_late_return TINYINT(1) NOT NULL DEFAULT 0 AFTER security_entry_time', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gate_pass' AND COLUMN_NAME = 'late_duration_minutes');
SET @sql := IF(@has_col = 0, 'ALTER TABLE gate_pass ADD COLUMN late_duration_minutes INT NULL DEFAULT NULL AFTER is_late_return', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gate_pass' AND COLUMN_NAME = 'late_duration_text');
SET @sql := IF(@has_col = 0, 'ALTER TABLE gate_pass ADD COLUMN late_duration_text VARCHAR(100) NULL DEFAULT NULL AFTER late_duration_minutes', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gate_pass' AND COLUMN_NAME = 'exit_verified_by');
SET @sql := IF(@has_col = 0, 'ALTER TABLE gate_pass ADD COLUMN exit_verified_by INT NULL DEFAULT NULL AFTER late_duration_text', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'gate_pass' AND COLUMN_NAME = 'entry_verified_by');
SET @sql := IF(@has_col = 0, 'ALTER TABLE gate_pass ADD COLUMN entry_verified_by INT NULL DEFAULT NULL AFTER exit_verified_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Safely normalize legacy rows where old `recordExit` stored IST in `security_exit_time` while `exit_datetime` stayed NULL
UPDATE gate_pass
SET
    exit_datetime = CONVERT_TZ(security_exit_time, '+05:30', '+00:00'),
    security_exit_time = CONVERT_TZ(security_exit_time, '+05:30', '+00:00')
WHERE security_exit = 'Yes'
  AND exit_datetime IS NULL
  AND security_exit_time IS NOT NULL;

-- 3. Safely normalize any legacy rows where old `recordEntry` stored IST in `entry_datetime` while `security_entry_time` stayed NULL
UPDATE gate_pass
SET
    entry_datetime = CONVERT_TZ(entry_datetime, '+05:30', '+00:00'),
    security_entry_time = CONVERT_TZ(entry_datetime, '+05:30', '+00:00')
WHERE security_entry = 'Yes'
  AND security_entry_time IS NULL
  AND entry_datetime IS NOT NULL;

-- 4. Create security scan audit logs table if missing
CREATE TABLE IF NOT EXISTS gate_pass_security_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    gate_pass_id INT NOT NULL,
    student_id INT NOT NULL,
    security_id INT NULL,
    scan_action ENUM('SCAN', 'EXIT', 'ENTRY', 'DENIED') NOT NULL,
    verification_status VARCHAR(60) NOT NULL,
    is_late_return TINYINT(1) NOT NULL DEFAULT 0,
    late_duration_minutes INT NULL DEFAULT NULL,
    remarks VARCHAR(255) NULL DEFAULT NULL,
    scanned_at DATETIME NOT NULL,
    INDEX idx_gp_sec_logs_pass (gate_pass_id),
    INDEX idx_gp_sec_logs_student (student_id),
    INDEX idx_gp_sec_logs_scanned (scanned_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
