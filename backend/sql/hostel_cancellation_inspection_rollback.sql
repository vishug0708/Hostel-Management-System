-- ============================================================================
-- Hostel Management System — Rector Inspection Checklist Cleanup ROLLBACK
-- Rollback for: `hostel_cancellation_inspection_migration.sql`
-- Target: Aiven MySQL 8.x (`defaultdb`, ANSI_QUOTES-compatible, idempotent)
--
-- Restores legacy 7-item checklist, damage charge columns, and separate key
-- submission columns, and restores historical values from
-- `hostel_cancellation_inspections_backup` when available.
--
-- IMPORTANT: Review and run manually ONLY if reverting the migration.
-- ============================================================================

USE defaultdb;

DROP PROCEDURE IF EXISTS sp_hc_add_col_if_missing;
DROP PROCEDURE IF EXISTS sp_hc_drop_col_if_exists;

-- ============================================================================
-- STEP 1: Restore removed columns if missing
-- ============================================================================
SET @sql_rb_room_insp = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `room_inspected` TINYINT(1) NOT NULL DEFAULT 0 AFTER `rector_id`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'room_inspected'
);
PREPARE stmt FROM @sql_rb_room_insp;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_belongings = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `belongings_removed` TINYINT(1) NOT NULL DEFAULT 0 AFTER `hostel_property_inspected`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'belongings_removed'
);
PREPARE stmt FROM @sql_rb_belongings;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_room_cond = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `room_condition_verified` TINYINT(1) NOT NULL DEFAULT 0 AFTER `belongings_removed`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'room_condition_verified'
);
PREPARE stmt FROM @sql_rb_room_cond;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_dmg_details = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `damage_details` TEXT NULL AFTER `inspection_remarks`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'damage_details'
);
PREPARE stmt FROM @sql_rb_dmg_details;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_dmg_charges = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `recommended_damage_charges` DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER `damage_details`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'recommended_damage_charges'
);
PREPARE stmt FROM @sql_rb_dmg_charges;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_actual_at = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `actual_inspection_at` DATETIME NULL DEFAULT NULL AFTER `recommended_damage_charges`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'actual_inspection_at'
);
PREPARE stmt FROM @sql_rb_actual_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_key_ret = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `key_returned` TINYINT(1) NULL DEFAULT NULL AFTER `actual_inspection_at`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'key_returned'
);
PREPARE stmt FROM @sql_rb_key_ret;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_key_sub_at = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `key_submission_at` DATETIME NULL DEFAULT NULL AFTER `key_returned`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'key_submission_at'
);
PREPARE stmt FROM @sql_rb_key_sub_at;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_key_rem = (
    SELECT IF(
        COUNT(*) = 0,
        'ALTER TABLE `hostel_cancellation_inspections` ADD COLUMN `key_remarks` TEXT NULL AFTER `key_submission_at`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'key_remarks'
);
PREPARE stmt FROM @sql_rb_key_rem;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- STEP 2: Restore values from `room_key_submitted` and backup table if present
-- ============================================================================
SET @sql_rb_from_new = (
    SELECT IF(
        EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_inspections'
              AND COLUMN_NAME = 'room_key_submitted'
        ),
        'UPDATE `hostel_cancellation_inspections` SET `key_returned` = CASE WHEN `room_key_submitted` = 1 THEN 1 ELSE 0 END, `key_submission_at` = CASE WHEN `room_key_submitted` = 1 THEN COALESCE(`key_submission_at`, `inspection_completed_at`, `updated_at`) ELSE NULL END, `actual_inspection_at` = COALESCE(`actual_inspection_at`, `inspection_completed_at`, `updated_at`), `room_inspected` = CASE WHEN `inspection_status` = ''Completed'' OR `inspection_completed_at` IS NOT NULL THEN 1 ELSE `room_inspected` END, `belongings_removed` = CASE WHEN `inspection_status` = ''Completed'' OR `inspection_completed_at` IS NOT NULL THEN 1 ELSE `belongings_removed` END, `room_condition_verified` = CASE WHEN `inspection_status` = ''Completed'' OR `inspection_completed_at` IS NOT NULL THEN 1 ELSE `room_condition_verified` END',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_rb_from_new;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_from_backup = (
    SELECT IF(
        EXISTS (
            SELECT 1
            FROM INFORMATION_SCHEMA.TABLES
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = 'hostel_cancellation_inspections_backup'
        ),
        'UPDATE `hostel_cancellation_inspections` insp INNER JOIN `hostel_cancellation_inspections_backup` bak ON bak.id = insp.id SET insp.room_inspected = bak.room_inspected, insp.belongings_removed = bak.belongings_removed, insp.room_condition_verified = bak.room_condition_verified, insp.damage_details = bak.damage_details, insp.recommended_damage_charges = bak.recommended_damage_charges, insp.actual_inspection_at = bak.actual_inspection_at, insp.key_returned = bak.key_returned, insp.key_submission_at = bak.key_submission_at, insp.key_remarks = bak.key_remarks, insp.inspection_remarks = bak.inspection_remarks',
        'SELECT 1'
    )
);
PREPARE stmt FROM @sql_rb_from_backup;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- STEP 3: Drop newly added columns (`room_key_submitted`, `inspection_status`)
-- ============================================================================
SET @sql_rb_drop_key = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `room_key_submitted`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'room_key_submitted'
);
PREPARE stmt FROM @sql_rb_drop_key;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_rb_drop_status = (
    SELECT IF(
        COUNT(*) > 0,
        'ALTER TABLE `hostel_cancellation_inspections` DROP COLUMN `inspection_status`',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'hostel_cancellation_inspections'
      AND COLUMN_NAME = 'inspection_status'
);
PREPARE stmt FROM @sql_rb_drop_status;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- ============================================================================
-- STEP 4: Re-sync request flags against restored 7-item layout
-- ============================================================================
UPDATE hostel_cancellation_requests req
INNER JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
SET req.room_inspection_status = CASE
        WHEN insp.room_inspected = 1
         AND insp.bed_mattress_inspected = 1
         AND insp.furniture_inspected = 1
         AND insp.electrical_inspected = 1
         AND insp.hostel_property_inspected = 1
         AND insp.belongings_removed = 1
         AND insp.room_condition_verified = 1
        THEN 'Completed'
        ELSE 'Pending'
    END,
    req.key_submission_status = CASE
        WHEN insp.key_returned = 1 THEN 'Submitted'
        WHEN insp.key_returned = 0 THEN 'Not Returned'
        ELSE 'Pending'
    END;
