-- ============================================================================
-- Hostel Management System — Financial Settlement & Cleanup Migration
-- Target: Aiven MySQL 8.x (defaultdb, ANSI_QUOTES-compatible, idempotent)
--
-- Purpose:
--   1. Back up `hostel_cancellation_financials` before dropping obsolete
--      adjustment/waiver columns (`dues_waived`, `waiver_remarks`, `adjustment_remarks`).
--   2. Drop `dues_waived`, `waiver_remarks`, and `adjustment_remarks` from
--      `hostel_cancellation_financials`.
--   3. Normalize `hostel_cancellation_requests.refund_method` to 'Razorpay'.
--
-- Safety guarantees:
--   - Zero double-quoted string literals (100% ANSI_QUOTES compatible).
--   - Zero stored procedures or custom block markers.
--   - Non-destructive backup table `hostel_cancellation_financials_backup`.
--   - Safe to rerun multiple times.
--   - Never deletes students, applications, payments, refunds, or logs.
--
-- IMPORTANT: Review and execute manually against `defaultdb`.
-- ============================================================================

USE defaultdb;

-- ============================================================================
-- STEP 1: Back up `hostel_cancellation_financials` before column cleanup
-- ============================================================================
CREATE TABLE IF NOT EXISTS hostel_cancellation_financials_backup
LIKE hostel_cancellation_financials;

SET @sql_fin_backup = (
    SELECT IF(
        (SELECT COUNT(*) FROM hostel_cancellation_financials_backup) = 0
        AND (SELECT COUNT(*) FROM hostel_cancellation_financials) > 0
        AND EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_financials'
              AND COLUMN_NAME = 'adjustment_remarks'
        ),
        'INSERT INTO `hostel_cancellation_financials_backup` SELECT * FROM `hostel_cancellation_financials`',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_fin_backup;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- STEP 2: Drop obsolete `dues_waived`, `waiver_remarks`, `adjustment_remarks`
-- ============================================================================
SET @sql_drop_dues_waived = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_financials` DROP COLUMN `dues_waived`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_financials'
      AND COLUMN_NAME = 'dues_waived'
);
PREPARE stmt FROM @sql_drop_dues_waived;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_waiver_remarks = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_financials` DROP COLUMN `waiver_remarks`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_financials'
      AND COLUMN_NAME = 'waiver_remarks'
);
PREPARE stmt FROM @sql_drop_waiver_remarks;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_adj_remarks = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_financials` DROP COLUMN `adjustment_remarks`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_financials'
      AND COLUMN_NAME = 'adjustment_remarks'
);
PREPARE stmt FROM @sql_drop_adj_remarks;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- STEP 3: Normalize user-facing `refund_method` label to 'Razorpay'
-- ============================================================================
ALTER TABLE hostel_cancellation_requests
MODIFY COLUMN refund_method VARCHAR(120) NOT NULL DEFAULT 'Razorpay';

UPDATE hostel_cancellation_requests
SET refund_method = 'Razorpay'
WHERE refund_method LIKE '%Test Mode%';

-- ============================================================================
-- VERIFICATION QUERIES (run manually after executing migration)
-- ============================================================================
-- SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
-- FROM INFORMATION_SCHEMA.COLUMNS
-- WHERE TABLE_SCHEMA = DATABASE()
--   AND TABLE_NAME = 'hostel_cancellation_financials'
-- ORDER BY ORDINAL_POSITION;
--
-- SELECT id, cancellation_code, overall_status, refund_status,
--        approved_refund_amount, final_cancellation_status, refund_method
-- FROM hostel_cancellation_requests
-- ORDER BY id ASC;
