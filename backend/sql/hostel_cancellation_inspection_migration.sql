-- ============================================================================
-- Hostel Management System — Inspection Checklist Migration (7 items → 5 items)
-- Safe, non-destructive migration for Aiven MySQL (defaultdb).
--
-- This migration:
--   1. Adds new column `room_key_submitted` to hostel_cancellation_inspections
--   2. Migrates existing `key_returned` data into `room_key_submitted`
--   3. Removes obsolete columns:
--        - room_inspected, belongings_removed, room_condition_verified
--        - recommended_damage_charges, damage_details
--        - key_returned, key_submission_at, key_remarks
--   4. Updates key_submission_status in hostel_cancellation_requests based on new column
--
-- IMPORTANT:
--   Review and run manually against `defaultdb` in MySQL Workbench / Aiven Console.
--   Do NOT run automatically. Backup database before running.
-- ============================================================================

USE defaultdb;

-- ============================================================================
-- Helper procedures for safe schema changes
-- ============================================================================
DROP PROCEDURE IF EXISTS sp_hc_add_col_if_missing;
DROP PROCEDURE IF EXISTS sp_hc_drop_col_if_exists;

DELIMITER $$
CREATE PROCEDURE sp_hc_add_col_if_missing(
    IN p_table VARCHAR(64),
    IN p_column VARCHAR(64),
    IN p_definition TEXT
)
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = p_table
          AND COLUMN_NAME = p_column
    ) THEN
        SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD COLUMN `', p_column, '` ', p_definition);
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$

CREATE PROCEDURE sp_hc_drop_col_if_exists(
    IN p_table VARCHAR(64),
    IN p_column VARCHAR(64)
)
BEGIN
    IF EXISTS (
        SELECT 1
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = p_table
          AND COLUMN_NAME = p_column
    ) THEN
        SET @ddl = CONCAT('ALTER TABLE `', p_table, '` DROP COLUMN `', p_column, '`');
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$
DELIMITER ;

-- ============================================================================
-- STEP 1: Add new room_key_submitted column (nullable initially for migration)
-- ============================================================================
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'room_key_submitted',
    'TINYINT(1) NULL DEFAULT 0'
);

-- ============================================================================
-- STEP 2: Migrate existing data from key_returned to room_key_submitted
-- ============================================================================
-- For records that have key_returned = 1, set room_key_submitted = 1
UPDATE hostel_cancellation_inspections
SET room_key_submitted = 1
WHERE key_returned = 1;

-- For records that have key_returned = 0, set room_key_submitted = 0
UPDATE hostel_cancellation_inspections
SET room_key_submitted = 0
WHERE key_returned = 0;

-- For records with NULL key_returned, check key_submission_status in requests
UPDATE hostel_cancellation_inspections insp
INNER JOIN hostel_cancellation_requests req ON req.id = insp.cancellation_id
SET insp.room_key_submitted = 1
WHERE insp.key_returned IS NULL
  AND req.key_submission_status = 'Submitted';

UPDATE hostel_cancellation_inspections insp
INNER JOIN hostel_cancellation_requests req ON req.id = insp.cancellation_id
SET insp.room_key_submitted = 0
WHERE insp.key_returned IS NULL
  AND req.key_submission_status IN ('Pending', 'Not Returned');

-- ============================================================================
-- STEP 3: Make room_key_submitted NOT NULL with default 0
-- ============================================================================
ALTER TABLE `hostel_cancellation_inspections`
MODIFY COLUMN `room_key_submitted` TINYINT(1) NOT NULL DEFAULT 0;

-- ============================================================================
-- STEP 4: Update key_submission_status in requests based on new column
-- ============================================================================
UPDATE hostel_cancellation_requests req
INNER JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
SET req.key_submission_status = CASE
    WHEN insp.room_key_submitted = 1 THEN 'Submitted'
    ELSE 'Pending'
END
WHERE req.final_cancellation_status = 'In Progress';

-- ============================================================================
-- STEP 5: Update room_inspection_status in requests based on 5-item completion
-- ============================================================================
UPDATE hostel_cancellation_requests req
INNER JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
SET req.room_inspection_status = CASE
    WHEN insp.electrical_inspected = 1
         AND insp.bed_mattress_inspected = 1
         AND insp.hostel_property_inspected = 1
         AND insp.furniture_inspected = 1
         AND insp.room_key_submitted = 1
    THEN 'Completed'
    ELSE 'Pending'
END
WHERE req.final_cancellation_status = 'In Progress';

-- ============================================================================
-- STEP 6: Remove obsolete columns from hostel_cancellation_inspections
-- ============================================================================
-- Remove the 3 removed checklist items
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'room_inspected');
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'belongings_removed');
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'room_condition_verified');

-- Remove damage charge fields
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'recommended_damage_charges');
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'damage_details');

-- Remove separate key submission fields
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'key_returned');
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'key_submission_at');
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'key_remarks');

-- ============================================================================
-- STEP 7: Clean up helper procedures
-- ============================================================================
DROP PROCEDURE IF EXISTS sp_hc_add_col_if_missing;
DROP PROCEDURE IF EXISTS sp_hc_drop_col_if_exists;

-- ============================================================================
-- VERIFICATION QUERIES (run after migration to verify)
-- ============================================================================
-- Check remaining columns in inspections table
-- SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
-- FROM INFORMATION_SCHEMA.COLUMNS
-- WHERE TABLE_SCHEMA = DATABASE()
--   AND TABLE_NAME = 'hostel_cancellation_inspections'
-- ORDER BY ORDINAL_POSITION;

-- Check migrated data integrity
-- SELECT
--     req.cancellation_code,
--     req.room_inspection_status,
--     req.key_submission_status,
--     insp.electrical_inspected,
--     insp.bed_mattress_inspected,
--     insp.hostel_property_inspected,
--     insp.furniture_inspected,
--     insp.room_key_submitted,
--     insp.inspection_remarks,
--     insp.actual_inspection_at,
--     insp.inspection_completed_at
-- FROM hostel_cancellation_requests req
-- LEFT JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
-- WHERE req.final_cancellation_status = 'In Progress';