-- ============================================================================
-- Hostel Management System — Rector Inspection Checklist Cleanup Migration
-- Target: Aiven MySQL 8.x (`defaultdb`, ANSI_QUOTES-compatible, idempotent)
--
-- Transforms `hostel_cancellation_inspections` from the 7-item + separate key
-- submission + damage recommendation layout into the unified 5-item layout:
--   id, cancellation_id, rector_id,
--   electrical_inspected, bed_mattress_inspected, hostel_property_inspected,
--   furniture_inspected, room_key_submitted,
--   inspection_remarks, inspection_status, inspection_completed_at,
--   created_at, updated_at
--
-- Safety guarantees:
--   1. Zero double-quoted string literals (100% ANSI_QUOTES compatible).
--   2. Zero stored procedures or DELIMITER blocks.
--   3. Creates non-destructive backup table `hostel_cancellation_inspections_backup`
--      and copies legacy inspection rows before dropping obsolete columns.
--   4. Migrates `key_returned` -> `room_key_submitted`, preserves `key_remarks`
--      into `inspection_remarks`, preserves completion timestamp, and sets
--      `inspection_status` ('Pending' / 'Completed').
--   5. Safe to rerun multiple times without unknown-column errors.
--   6. Never deletes students, applications, financials, refunds, logs, or rooms.
--
-- IMPORTANT: Review and execute manually against `defaultdb`.
-- ============================================================================

USE defaultdb;

-- Clean up any leftover helper procedures from earlier drafts
DROP PROCEDURE IF EXISTS sp_hc_add_col_if_missing;
DROP PROCEDURE IF EXISTS sp_hc_drop_col_if_exists;

-- ============================================================================
-- STEP 1: Back up existing `hostel_cancellation_inspections` structure & data
-- ============================================================================
CREATE TABLE IF NOT EXISTS hostel_cancellation_inspections_backup
LIKE hostel_cancellation_inspections;

SET @sql_backup_copy = (
    SELECT IF(
        (SELECT COUNT(*) FROM hostel_cancellation_inspections_backup) = 0
        AND (SELECT COUNT(*) FROM hostel_cancellation_inspections) > 0
        AND EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_inspections'
              AND COLUMN_NAME = 'key_returned'
        ),
        'INSERT INTO `hostel_cancellation_inspections_backup` SELECT * FROM `hostel_cancellation_inspections`',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_backup_copy;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- STEP 2: Add `room_key_submitted` and `inspection_status` if missing
-- ============================================================================
SET @sql_add_key_col = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `room_key_submitted` TINYINT(1) NOT NULL DEFAULT 0 AFTER `furniture_inspected`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'room_key_submitted'
);
PREPARE stmt FROM @sql_add_key_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_add_status_col = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `inspection_status` ENUM(''Pending'', ''Completed'') NOT NULL DEFAULT ''Pending'' AFTER `inspection_remarks`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'inspection_status'
);
PREPARE stmt FROM @sql_add_status_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- STEP 3: Migrate historical data (only while legacy columns still exist)
-- ============================================================================
-- 3a. Migrate key_returned -> room_key_submitted (fallback to request.key_submission_status if NULL)
SET @sql_migrate_key = (
    SELECT IF(
        EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_inspections'
              AND COLUMN_NAME = 'key_returned'
        ),
        'UPDATE `hostel_cancellation_inspections` insp INNER JOIN `hostel_cancellation_requests` req ON req.id = insp.cancellation_id SET insp.room_key_submitted = CASE WHEN insp.key_returned = 1 THEN 1 WHEN insp.key_returned = 0 THEN 0 WHEN req.key_submission_status = ''Submitted'' THEN 1 ELSE 0 END',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_migrate_key;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3b. Preserve any legacy key_remarks into inspection_remarks without duplicating
SET @sql_migrate_key_remarks = (
    SELECT IF(
        EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_inspections'
              AND COLUMN_NAME = 'key_remarks'
        ),
        'UPDATE `hostel_cancellation_inspections` SET `inspection_remarks` = CASE WHEN COALESCE(TRIM(`key_remarks`), '''') = '''' THEN `inspection_remarks` WHEN COALESCE(TRIM(`inspection_remarks`), '''') = '''' THEN TRIM(`key_remarks`) WHEN LOCATE(TRIM(`key_remarks`), `inspection_remarks`) = 0 THEN CONCAT(TRIM(`inspection_remarks`), '' | Key note: '', TRIM(`key_remarks`)) ELSE `inspection_remarks` END',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_migrate_key_remarks;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3c. Compute inspection_status from the 5 required items
UPDATE hostel_cancellation_inspections
SET inspection_status = CASE
    WHEN electrical_inspected = 1
     AND bed_mattress_inspected = 1
     AND hostel_property_inspected = 1
     AND furniture_inspected = 1
     AND room_key_submitted = 1
    THEN 'Completed'
    ELSE 'Pending'
END;

-- 3d. Backfill inspection_completed_at from legacy timestamps when all 5 items are completed
SET @sql_backfill_completed_at = (
    SELECT IF(
        EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_inspections'
              AND COLUMN_NAME = 'actual_inspection_at'
        ),
        'UPDATE `hostel_cancellation_inspections` SET `inspection_completed_at` = COALESCE(`inspection_completed_at`, `actual_inspection_at`, `updated_at`) WHERE `inspection_status` = ''Completed'' AND `inspection_completed_at` IS NULL',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_backfill_completed_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3e. Sync hostel_cancellation_requests status flags with the unified 5-item source of truth
UPDATE hostel_cancellation_requests req
INNER JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
SET req.room_inspection_status = CASE
        WHEN insp.inspection_status = 'Completed' THEN 'Completed'
        ELSE 'Pending'
    END,
    req.key_submission_status = CASE
        WHEN insp.room_key_submitted = 1 THEN 'Submitted'
        ELSE 'Pending'
    END;

-- ============================================================================
-- STEP 4: Drop obsolete inspection and separate key submission columns
-- ============================================================================
SET @sql_drop_room_insp = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `room_inspected`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'room_inspected'
);
PREPARE stmt FROM @sql_drop_room_insp;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_belongings = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `belongings_removed`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'belongings_removed'
);
PREPARE stmt FROM @sql_drop_belongings;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_room_cond = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `room_condition_verified`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'room_condition_verified'
);
PREPARE stmt FROM @sql_drop_room_cond;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_dmg_charges = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `recommended_damage_charges`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'recommended_damage_charges'
);
PREPARE stmt FROM @sql_drop_dmg_charges;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_dmg_details = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `damage_details`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'damage_details'
);
PREPARE stmt FROM @sql_drop_dmg_details;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_actual_at = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `actual_inspection_at`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'actual_inspection_at'
);
PREPARE stmt FROM @sql_drop_actual_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_key_ret = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `key_returned`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'key_returned'
);
PREPARE stmt FROM @sql_drop_key_ret;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_key_sub_at = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `key_submission_at`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'key_submission_at'
);
PREPARE stmt FROM @sql_drop_key_sub_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_drop_key_rem = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `key_remarks`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'key_remarks'
);
PREPARE stmt FROM @sql_drop_key_rem;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- VERIFICATION QUERIES (run manually after executing migration)
-- ============================================================================
-- SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
-- FROM INFORMATION_SCHEMA.COLUMNS
-- WHERE TABLE_SCHEMA = DATABASE()
--   AND TABLE_NAME = 'hostel_cancellation_inspections'
-- ORDER BY ORDINAL_POSITION;
--
-- SELECT req.id, req.cancellation_code, req.room_inspection_status, req.key_submission_status,
--        insp.electrical_inspected, insp.bed_mattress_inspected,
--        insp.hostel_property_inspected, insp.furniture_inspected,
--        insp.room_key_submitted, insp.inspection_status,
--        insp.inspection_remarks, insp.inspection_completed_at
-- FROM hostel_cancellation_requests req
-- LEFT JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
-- ORDER BY req.id ASC;
