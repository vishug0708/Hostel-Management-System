-- ============================================================================
-- Hostel Management System — Complete Hostel Cancellation Module
-- Safe, non-destructive, idempotent SQL migration for Aiven MySQL (defaultdb).
--
-- IMPORTANT:
--   Review and run manually against `defaultdb` in MySQL Workbench / Aiven Console.
--   Do NOT drop existing tables or delete existing application records.
-- ============================================================================

USE defaultdb;

DROP PROCEDURE IF EXISTS sp_hc_add_col_if_missing;
DROP PROCEDURE IF EXISTS sp_hc_add_idx_if_missing;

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

CREATE PROCEDURE sp_hc_add_idx_if_missing(
    IN p_table VARCHAR(64),
    IN p_index VARCHAR(64),
    IN p_definition TEXT
)
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = p_table
          AND INDEX_NAME = p_index
    ) THEN
        SET @ddl = CONCAT('ALTER TABLE `', p_table, '` ADD ', p_definition);
        PREPARE stmt FROM @ddl;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;
    END IF;
END$$
DELIMITER ;

-- 1. Safely extend existing `students` table without removing or renaming existing columns
CALL sp_hc_add_col_if_missing(
    'students',
    'status',
    "ENUM('Active', 'Cancelled', 'Inactive') NOT NULL DEFAULT 'Active'"
);
CALL sp_hc_add_col_if_missing(
    'students',
    'admission_status',
    "ENUM('Active', 'Pending Cancellation', 'Cancelled') NOT NULL DEFAULT 'Active'"
);
CALL sp_hc_add_col_if_missing(
    'students',
    'permanent_address',
    'VARCHAR(500) NULL DEFAULT NULL'
);
CALL sp_hc_add_col_if_missing(
    'students',
    'portal_restricted',
    'TINYINT(1) NOT NULL DEFAULT 0'
);
CALL sp_hc_add_col_if_missing(
    'students',
    'session_version',
    'INT NOT NULL DEFAULT 1'
);
CALL sp_hc_add_col_if_missing(
    'students',
    'cancelled_at',
    'DATETIME NULL DEFAULT NULL'
);

-- Extend `notifications.type` enum cleanly if `Cancellation` value is absent
SET @notif_type_sql = (
    SELECT IF(
        LOCATE('Cancellation', COALESCE(COLUMN_TYPE, '')) = 0,
        "ALTER TABLE `notifications` MODIFY COLUMN `type` ENUM('Fee','Complaint','Room','Payment','Bus','General','Cancellation') COLLATE utf8mb4_general_ci DEFAULT 'General'",
        'SELECT 1'
    )
    FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'notifications'
      AND COLUMN_NAME = 'type'
    LIMIT 1
);
PREPARE stmt_notif FROM @notif_type_sql;
EXECUTE stmt_notif;
DEALLOCATE PREPARE stmt_notif;

-- 2. Atomic sequence table for collision-free cancellation codes (HC-00001, HC-00002, ...)
CREATE TABLE IF NOT EXISTS hostel_cancellation_sequences (
    seq_key VARCHAR(40) NOT NULL PRIMARY KEY,
    last_number BIGINT UNSIGNED NOT NULL DEFAULT 0,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT IGNORE INTO hostel_cancellation_sequences (seq_key, last_number)
VALUES ('HC', 0);

-- 3. Primary Cancellation Requests Table
CREATE TABLE IF NOT EXISTS hostel_cancellation_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cancellation_code VARCHAR(30) NOT NULL UNIQUE,
    student_id INT NOT NULL,
    hostel_name VARCHAR(150) NOT NULL,
    room_id INT NULL DEFAULT NULL,
    room_no VARCHAR(30) NULL DEFAULT NULL,
    block VARCHAR(20) NULL DEFAULT NULL,
    bed_no INT NULL DEFAULT NULL,
    permanent_address VARCHAR(500) NOT NULL,
    expected_leaving_date DATE NOT NULL,
    cancellation_reason TEXT NOT NULL,
    student_confirmed TINYINT(1) NOT NULL DEFAULT 1,
    refund_method VARCHAR(120) NOT NULL DEFAULT 'Razorpay - Original Payment Method (Test Mode)',
    parent_email VARCHAR(150) NOT NULL,
    parent_verified TINYINT(1) NOT NULL DEFAULT 0,
    parent_verified_at DATETIME NULL DEFAULT NULL,

    overall_status ENUM(
        'Pending Rector Approval',
        'Rector Rejected',
        'Pending Admin Approval',
        'Admin Rejected',
        'Approved for Final Checkout',
        'Awaiting Final Checkout',
        'Checkout Completed',
        'Refund Pending',
        'Refund Processing',
        'Refund Failed',
        'Completed'
    ) NOT NULL DEFAULT 'Pending Rector Approval',

    parent_verification_status ENUM('Pending', 'Verified') NOT NULL DEFAULT 'Verified',
    rector_approval_status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    room_inspection_status ENUM('Pending', 'Completed') NOT NULL DEFAULT 'Pending',
    key_submission_status ENUM('Pending', 'Submitted', 'Not Returned') NOT NULL DEFAULT 'Pending',
    admin_approval_status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    financial_clearance_status ENUM('Pending', 'Verified', 'Pending Dues') NOT NULL DEFAULT 'Pending',
    security_checkout_status ENUM('Not Ready', 'Awaiting Checkout', 'Completed') NOT NULL DEFAULT 'Not Ready',
    refund_status ENUM('Not Initiated', 'Pending', 'Processing', 'Successful', 'Failed', 'Not Required') NOT NULL DEFAULT 'Not Initiated',
    final_cancellation_status ENUM('In Progress', 'Rejected', 'Completed') NOT NULL DEFAULT 'In Progress',

    rector_id INT NULL DEFAULT NULL,
    rector_action_at DATETIME NULL DEFAULT NULL,
    rector_remarks TEXT NULL,
    rejection_reason VARCHAR(500) NULL DEFAULT NULL,
    rejected_by_role ENUM('rector', 'admin') NULL DEFAULT NULL,
    rejected_by_id INT NULL DEFAULT NULL,
    rejected_at DATETIME NULL DEFAULT NULL,

    admin_id INT NULL DEFAULT NULL,
    admin_approved_at DATETIME NULL DEFAULT NULL,
    admin_remarks TEXT NULL,
    approved_refund_amount DECIMAL(10, 2) NULL DEFAULT NULL,

    portal_restricted_at DATETIME NULL DEFAULT NULL,
    finalized_at DATETIME NULL DEFAULT NULL,
    room_deallocated TINYINT(1) NOT NULL DEFAULT 0,
    room_deallocated_at DATETIME NULL DEFAULT NULL,
    account_deactivated TINYINT(1) NOT NULL DEFAULT 0,
    account_deactivated_at DATETIME NULL DEFAULT NULL,

    completion_email_status ENUM('Pending', 'Sent', 'Failed') NOT NULL DEFAULT 'Pending',
    completion_email_attempts INT NOT NULL DEFAULT 0,
    completion_email_sent_at DATETIME NULL DEFAULT NULL,
    completion_email_error TEXT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_hc_req_student
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_hc_req_room
        FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE SET NULL,
    CONSTRAINT fk_hc_req_rector
        FOREIGN KEY (rector_id) REFERENCES rectors(id) ON DELETE SET NULL,
    CONSTRAINT fk_hc_req_admin
        FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL,

    INDEX idx_hc_req_student_final (student_id, final_cancellation_status),
    INDEX idx_hc_req_hostel_status (hostel_name, overall_status),
    INDEX idx_hc_req_overall_status (overall_status, created_at),
    INDEX idx_hc_req_rector_status (rector_approval_status, admin_approval_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 4. Parent Email OTP Verification Table
CREATE TABLE IF NOT EXISTS hostel_cancellation_otps (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    student_id INT NOT NULL,
    context_hash CHAR(64) NOT NULL,
    parent_email VARCHAR(150) NOT NULL,
    otp_hash CHAR(64) NOT NULL,
    expires_at DATETIME NOT NULL,
    attempts INT NOT NULL DEFAULT 0,
    max_attempts INT NOT NULL DEFAULT 5,
    resend_count INT NOT NULL DEFAULT 1,
    last_sent_at DATETIME NOT NULL,
    is_verified TINYINT(1) NOT NULL DEFAULT 0,
    verified_at DATETIME NULL DEFAULT NULL,
    verification_token_hash CHAR(64) NULL DEFAULT NULL,
    is_used TINYINT(1) NOT NULL DEFAULT 0,
    used_for_request_id BIGINT NULL DEFAULT NULL,
    invalidated_at DATETIME NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_hc_otp_student
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_hc_otp_request
        FOREIGN KEY (used_for_request_id) REFERENCES hostel_cancellation_requests(id) ON DELETE SET NULL,

    INDEX idx_hc_otp_student_active (student_id, invalidated_at, is_used, expires_at),
    INDEX idx_hc_otp_context (student_id, context_hash, is_verified, is_used)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 5. Rector Room Inspection & Room Key Submission Table
CREATE TABLE IF NOT EXISTS hostel_cancellation_inspections (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cancellation_id BIGINT NOT NULL UNIQUE,
    rector_id INT NULL DEFAULT NULL,

    room_inspected TINYINT(1) NOT NULL DEFAULT 0,
    bed_mattress_inspected TINYINT(1) NOT NULL DEFAULT 0,
    furniture_inspected TINYINT(1) NOT NULL DEFAULT 0,
    electrical_inspected TINYINT(1) NOT NULL DEFAULT 0,
    hostel_property_inspected TINYINT(1) NOT NULL DEFAULT 0,
    belongings_removed TINYINT(1) NOT NULL DEFAULT 0,
    room_condition_verified TINYINT(1) NOT NULL DEFAULT 0,

    inspection_remarks TEXT NULL,
    damage_details TEXT NULL,
    recommended_damage_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    actual_inspection_at DATETIME NULL DEFAULT NULL,

    key_returned TINYINT(1) NULL DEFAULT NULL,
    key_submission_at DATETIME NULL DEFAULT NULL,
    key_remarks TEXT NULL,
    inspection_completed_at DATETIME NULL DEFAULT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_hc_insp_req
        FOREIGN KEY (cancellation_id) REFERENCES hostel_cancellation_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_hc_insp_rector
        FOREIGN KEY (rector_id) REFERENCES rectors(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 6. Admin Financial Verification & Settlement Table
CREATE TABLE IF NOT EXISTS hostel_cancellation_financials (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cancellation_id BIGINT NOT NULL UNIQUE,
    verified_by_admin_id INT NULL DEFAULT NULL,

    total_hostel_fees DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_fees_paid DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    refund_eligible_payments DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    security_deposit DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    pending_hostel_fees DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    pending_electricity_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    damage_charges DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    other_deductions DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_deductions DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    max_razorpay_refundable DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    calculated_refundable_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    final_refundable_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,

    dues_waived TINYINT(1) NOT NULL DEFAULT 0,
    waiver_remarks TEXT NULL,
    adjustment_remarks TEXT NULL,
    clearance_status ENUM('Pending', 'Verified', 'Pending Dues') NOT NULL DEFAULT 'Pending',
    verified_at DATETIME NULL DEFAULT NULL,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_hc_fin_req
        FOREIGN KEY (cancellation_id) REFERENCES hostel_cancellation_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_hc_fin_admin
        FOREIGN KEY (verified_by_admin_id) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 7. Security Final Checkout Pass & Verification Table
CREATE TABLE IF NOT EXISTS hostel_cancellation_checkout (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cancellation_id BIGINT NOT NULL UNIQUE,
    pass_code VARCHAR(40) NOT NULL UNIQUE,
    qr_token_hash CHAR(64) NOT NULL UNIQUE,
    qr_token_encrypted TEXT NOT NULL,
    qr_status ENUM('Active', 'Used', 'Revoked') NOT NULL DEFAULT 'Active',
    generated_at DATETIME NOT NULL,
    actual_checkout_at DATETIME NULL DEFAULT NULL,
    verified_by_security_id INT NULL DEFAULT NULL,
    verified_by_security_name VARCHAR(120) NULL DEFAULT NULL,
    identity_verified TINYINT(1) NOT NULL DEFAULT 0,
    security_remarks VARCHAR(500) NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_hc_chk_req
        FOREIGN KEY (cancellation_id) REFERENCES hostel_cancellation_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_hc_chk_security
        FOREIGN KEY (verified_by_security_id) REFERENCES security(id) ON DELETE SET NULL,

    INDEX idx_hc_chk_status (qr_status, actual_checkout_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 8. Razorpay Test Mode Refunds Allocation & Transaction Log
CREATE TABLE IF NOT EXISTS hostel_cancellation_refunds (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cancellation_id BIGINT NOT NULL,
    original_payment_id INT NULL DEFAULT NULL,
    razorpay_payment_id VARCHAR(100) NOT NULL,
    razorpay_refund_id VARCHAR(100) NULL UNIQUE,
    refund_amount_paise INT NOT NULL,
    refund_amount DECIMAL(10, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    is_test_mode TINYINT(1) NOT NULL DEFAULT 1,
    refund_status ENUM('Pending', 'Processing', 'Successful', 'Failed') NOT NULL DEFAULT 'Pending',
    initiated_by_admin_id INT NULL DEFAULT NULL,
    initiated_at DATETIME NOT NULL,
    completed_at DATETIME NULL DEFAULT NULL,
    failure_reason TEXT NULL,
    raw_response JSON NULL,
    attempt_number INT NOT NULL DEFAULT 1,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_hc_ref_req
        FOREIGN KEY (cancellation_id) REFERENCES hostel_cancellation_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_hc_ref_payment
        FOREIGN KEY (original_payment_id) REFERENCES fee_payments(id) ON DELETE SET NULL,
    CONSTRAINT fk_hc_ref_admin
        FOREIGN KEY (initiated_by_admin_id) REFERENCES admins(id) ON DELETE SET NULL,

    INDEX idx_hc_ref_req (cancellation_id, refund_status),
    INDEX idx_hc_ref_rzp_pay (razorpay_payment_id, refund_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 9. Immutable Cancellation Audit & Recent Activity Logs
CREATE TABLE IF NOT EXISTS hostel_cancellation_activity_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    cancellation_id BIGINT NOT NULL,
    actor_role ENUM('student', 'parent', 'rector', 'admin', 'security', 'system') NOT NULL,
    actor_id INT NULL DEFAULT NULL,
    actor_name VARCHAR(120) NULL DEFAULT NULL,
    event_key VARCHAR(80) NOT NULL,
    title VARCHAR(180) NOT NULL,
    description VARCHAR(500) NOT NULL,
    status_badge VARCHAR(60) NULL DEFAULT NULL,
    metadata JSON NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_hc_log_req
        FOREIGN KEY (cancellation_id) REFERENCES hostel_cancellation_requests(id) ON DELETE CASCADE,

    INDEX idx_hc_log_req_created (cancellation_id, created_at),
    INDEX idx_hc_log_event (event_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- 10. Idempotent Webhook Events Log for Cancellation Refunds
CREATE TABLE IF NOT EXISTS hostel_cancellation_webhook_events (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    gateway_event_id VARCHAR(150) NOT NULL UNIQUE,
    event_type VARCHAR(100) NOT NULL,
    razorpay_refund_id VARCHAR(100) NULL DEFAULT NULL,
    payload JSON NULL,
    processing_status ENUM('received', 'processed', 'failed') NOT NULL DEFAULT 'received',
    processed_at DATETIME NULL DEFAULT NULL,
    last_error TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    INDEX idx_hc_wh_refund (razorpay_refund_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

DROP PROCEDURE IF EXISTS sp_hc_add_col_if_missing;
DROP PROCEDURE IF EXISTS sp_hc_add_idx_if_missing;
