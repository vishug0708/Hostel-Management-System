-- ============================================================================
-- Hostel Management System — Students Performance Indexes (Optional / Idempotent)
-- Target: Aiven MySQL 8.x (defaultdb, ANSI_QUOTES-compatible)
--
-- Adds non-destructive indexes on `students(email)` and `students(status, admission_status)`
-- to speed up duplicate-email checks and active-student filtering as the table scales.
-- ============================================================================

USE defaultdb;

SET @sql_idx_email = (
    SELECT IF(
        COUNT(*) = 0,
        'CREATE INDEX idx_students_email ON `students` (`email`)',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'students'
      AND INDEX_NAME = 'idx_students_email'
);
PREPARE stmt FROM @sql_idx_email;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @sql_idx_status = (
    SELECT IF(
        COUNT(*) = 0,
        'CREATE INDEX idx_students_status_adm ON `students` (`status`, `admission_status`)',
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.STATISTICS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'students'
      AND INDEX_NAME = 'idx_students_status_adm'
);
PREPARE stmt FROM @sql_idx_status;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
