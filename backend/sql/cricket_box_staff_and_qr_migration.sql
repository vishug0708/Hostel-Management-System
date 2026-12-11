-- ============================================================================
-- Hostel Management System — Cricket Box Redesign & Staff Portal Migration
-- Safe, additive, idempotent SQL migration for Aiven MySQL (defaultdb).
--
-- IMPORTANT:
--   Review and execute manually against `defaultdb` in MySQL Workbench / CLI.
--   Do NOT drop or truncate existing tables or existing booking/payment records.
-- ============================================================================

USE defaultdb;

-- 1. Staff <-> Cricket Ground Assignment Mapping (Supports multi-ground assignment)
CREATE TABLE IF NOT EXISTS cricket_staff_grounds (
    id INT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    ground_id INT NOT NULL,
    assigned_by INT NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_csg_staff
        FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE,
    CONSTRAINT fk_csg_ground
        FOREIGN KEY (ground_id) REFERENCES cricket_grounds(id) ON DELETE CASCADE,

    UNIQUE KEY uq_cricket_staff_ground (staff_id, ground_id),
    INDEX idx_csg_ground (ground_id),
    INDEX idx_csg_staff (staff_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- 2. Dedicated Staff Attendance Table (preserves student `attendance` table untouched)
CREATE TABLE IF NOT EXISTS staff_attendance (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    staff_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    status ENUM('Present', 'Absent', 'Leave', 'Late', 'Half Day') NOT NULL DEFAULT 'Present',
    check_in_time TIME NULL DEFAULT NULL,
    check_out_time TIME NULL DEFAULT NULL,
    remarks VARCHAR(255) NULL DEFAULT NULL,
    marked_by INT NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_staff_attendance_staff
        FOREIGN KEY (staff_id) REFERENCES staff(id) ON DELETE CASCADE,

    UNIQUE KEY uq_staff_attendance_day (staff_id, attendance_date),
    INDEX idx_sa_staff_date (staff_id, attendance_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- 3. Additive Verification Telemetry on `cricket_bookings`
--    Tracks staff QR verification explicitly without overwriting payment_status
--    or falsely marking unused/expired bookings as Completed.
SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_bookings'
      AND COLUMN_NAME = 'qr_verified_at'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_bookings ADD COLUMN qr_verified_at DATETIME NULL DEFAULT NULL AFTER rejected_at',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_bookings'
      AND COLUMN_NAME = 'qr_verified_by'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_bookings ADD COLUMN qr_verified_by INT NULL DEFAULT NULL AFTER qr_verified_at',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_bookings'
      AND COLUMN_NAME = 'verified_ground_id'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_bookings ADD COLUMN verified_ground_id INT NULL DEFAULT NULL AFTER qr_verified_by',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_idx := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_bookings'
      AND INDEX_NAME = 'idx_cb_qr_verified_at'
);
SET @sql := IF(
    @has_idx = 0,
    'CREATE INDEX idx_cb_qr_verified_at ON cricket_bookings (qr_verified_at)',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;


-- 4. Additive Lifecycle & Hashing Columns on `cricket_booking_qr`
SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_booking_qr'
      AND COLUMN_NAME = 'activates_at'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_booking_qr ADD COLUMN activates_at DATETIME NULL DEFAULT NULL AFTER generated_at',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_booking_qr'
      AND COLUMN_NAME = 'qr_token_hash'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_booking_qr ADD COLUMN qr_token_hash CHAR(64) NULL DEFAULT NULL AFTER qr_token',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_booking_qr'
      AND COLUMN_NAME = 'verified_ground_id'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_booking_qr ADD COLUMN verified_ground_id INT NULL DEFAULT NULL AFTER scanned_by',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_idx := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_booking_qr'
      AND INDEX_NAME = 'idx_cbqr_token_hash'
);
SET @sql := IF(
    @has_idx = 0,
    'CREATE INDEX idx_cbqr_token_hash ON cricket_booking_qr (qr_token_hash)',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;


-- 5. Safe Audit Logging Upgrade on `cricket_booking_qr_logs`
--    Allows recording invalid/unknown token scan attempts cleanly with NULL booking_id/qr_id.
ALTER TABLE cricket_booking_qr_logs
    MODIFY COLUMN booking_id INT NULL,
    MODIFY COLUMN qr_id INT NULL;

SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_booking_qr_logs'
      AND COLUMN_NAME = 'ground_id'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_booking_qr_logs ADD COLUMN ground_id INT NULL DEFAULT NULL AFTER scanned_by',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_booking_qr_logs'
      AND COLUMN_NAME = 'attempted_action'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_booking_qr_logs ADD COLUMN attempted_action VARCHAR(30) NULL DEFAULT NULL AFTER scan_status',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_col := (
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'cricket_booking_qr_logs'
      AND COLUMN_NAME = 'ip_address'
);
SET @sql := IF(
    @has_col = 0,
    'ALTER TABLE cricket_booking_qr_logs ADD COLUMN ip_address VARCHAR(64) NULL DEFAULT NULL AFTER attempted_action',
    'SELECT 1'
);
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;


-- 6. Idempotent Backfill for Existing Records
--    Compute SHA-256 hash on existing tokens & copy verification telemetry where QR is Used.
UPDATE cricket_booking_qr
SET qr_token_hash = SHA2(qr_token, 256)
WHERE qr_token_hash IS NULL
  AND qr_token IS NOT NULL;

UPDATE cricket_bookings cb
INNER JOIN cricket_booking_qr q ON q.booking_id = cb.id
SET
    cb.qr_verified_at = COALESCE(cb.qr_verified_at, q.used_at),
    cb.qr_verified_by = COALESCE(cb.qr_verified_by, q.scanned_by)
WHERE q.qr_status = 'Used'
  AND q.used_at IS NOT NULL
  AND cb.qr_verified_at IS NULL;
