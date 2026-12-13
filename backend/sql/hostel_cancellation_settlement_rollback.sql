-- ============================================================================
-- Hostel Management System — Financial Settlement Migration Rollback
-- Target: Aiven MySQL 8.x (defaultdb, ANSI_QUOTES-compatible, idempotent)
-- ============================================================================

USE defaultdb;

SET @sql_add_dues_waived = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_financials` ADD COLUMN `dues_waived` TINYINT(1) NOT NULL DEFAULT 0 AFTER `final_refundable_amount`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_financials'
      AND COLUMN_NAME = 'dues_waived'
);
PREPARE stmt FROM @sql_add_dues_waived;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_add_waiver_remarks = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_financials` ADD COLUMN `waiver_remarks` TEXT NULL AFTER `dues_waived`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_financials'
      AND COLUMN_NAME = 'waiver_remarks'
);
PREPARE stmt FROM @sql_add_waiver_remarks;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_add_adj_remarks = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_financials` ADD COLUMN `adjustment_remarks` TEXT NULL AFTER `waiver_remarks`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_financials'
      AND COLUMN_NAME = 'adjustment_remarks'
);
PREPARE stmt FROM @sql_add_adj_remarks;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_restore_fin = (
    SELECT IF(
        EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_financials_backup'
        ),
        'UPDATE `hostel_cancellation_financials` f INNER JOIN `hostel_cancellation_financials_backup` b ON b.id = f.id SET f.dues_waived = b.dues_waived, f.waiver_remarks = b.waiver_remarks, f.adjustment_remarks = b.adjustment_remarks',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_restore_fin;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
