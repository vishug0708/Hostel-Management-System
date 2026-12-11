-- ============================================================================
-- Hostel Management System — Inspection Checklist Migration ROLLBACK
-- Rollback script for: hostel_cancellation_inspection_migration.sql
-- Restores 7-item inspection with separate key submission and damage fields
--
-- IMPORTANT:
--   Run ONLY if migration needs to be reverted.
--   Review and run manually against `defaultdb` in MySQL Workbench / Aiven Console.
-- ============================================================================

USE defaultdb;

-- ============================================================================
-- Helper procedures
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
-- ROLLBACK STEP 1: Restore removed columns to hostel_cancellation_inspections
-- ============================================================================

-- Restore the 3 removed checklist items (default to 1 for already-completed inspections)
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'room_inspected',
    'TINYINT(1) NOT NULL DEFAULT 1'
);
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'belongings_removed',
    'TINYINT(1) NOT NULL DEFAULT 1'
);
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'room_condition_verified',
    'TINYINT(1) NOT NULL DEFAULT 1'
);

-- Restore damage charge fields
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'recommended_damage_charges',
    'DECIMAL(10, 2) NOT NULL DEFAULT 0.00'
);
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'damage_details',
    'TEXT NULL'
);

-- Restore separate key submission fields
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'key_returned',
    'TINYINT(1) NULL DEFAULT NULL'
);
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'key_submission_at',
    'DATETIME NULL DEFAULT NULL'
);
CALL sp_hc_add_col_if_missing(
    'hostel_cancellation_inspections',
    'key_remarks',
    'TEXT NULL'
);

-- ============================================================================
-- ROLLBACK STEP 2: Migrate data back from room_key_submitted to key_returned
-- ============================================================================
-- For records with room_key_submitted = 1, set key_returned = 1
UPDATE hostel_cancellation_inspections
SET key_returned = 1,
    key_submission_at = inspection_completed_at
WHERE room_key_submitted = 1;

-- For records with room_key_submitted = 0, set key_returned = 0
UPDATE hostel_cancellation_inspections
SET key_returned = 0,
    key_submission_at = NULL
WHERE room_key_submitted = 0;

-- ============================================================================
-- ROLLBACK STEP 3: Remove the new room_key_submitted column
-- ============================================================================
CALL sp_hc_drop_col_if_exists('hostel_cancellation_inspections', 'room_key_submitted');

-- ============================================================================
-- ROLLBACK STEP 4: Update room_inspection_status based on original 7 items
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
END
WHERE req.final_cancellation_status = 'In Progress';

-- ============================================================================
-- ROLLBACK STEP 5: Update key_submission_status based on restored key_returned
-- ============================================================================
UPDATE hostel_cancellation_requests req
INNER JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
SET req.key_submission_status = CASE
    WHEN insp.key_returned = 1 THEN 'Submitted'
    WHEN insp.key_returned = 0 THEN 'Not Returned'
    ELSE 'Pending'
END
WHERE req.final_cancellation_status = 'In Progress';

-- ============================================================================
-- Clean up helper procedures
-- ============================================================================
DROP PROCEDURE IF EXISTS sp_hc_add_col_if_missing;
DROP PROCEDURE IF EXISTS sp_hc_drop_col_if_exists;

-- ============================================================================
-- VERIFICATION QUERIES (run after rollback to verify)
-- ============================================================================
-- Check all columns restored in inspections table
-- SELECT COLUMN_NAME, COLUMN_TYPE, IS_NULLABLE, COLUMN_DEFAULT
-- FROM INFORMATION_SCHEMA.COLUMNS
-- WHERE TABLE_SCHEMA = DATABASE()
--   AND TABLE_NAME = 'hostel_cancellation_inspections'
-- ORDER BY ORDINAL_POSITION;

-- Check rolled-back data integrity
-- SELECT
--     req.cancellation_code,
--     req.room_inspection_status,
--     req.key_submission_status,
--     insp.room_inspected,
--     insp.bed_mattress_inspected,
--     insp.furniture_inspected,
--     insp.electrical_inspected,
--     insp.hostel_property_inspected,
--     insp.belongings_removed,
--     insp.room_condition_verified,
--     insp.key_returned,
--     insp.key_submission_at,
--     insp.key_remarks,
--     insp.recommended_damage_charges,
--     insp.damage_details,
--     insp.inspection_remarks,
--     insp.actual_inspection_at,
--     insp.inspection_completed_at
-- FROM hostel_cancellation_requests req
-- LEFT JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = req.id
-- WHERE req.final_cancellation_status = 'In Progress';