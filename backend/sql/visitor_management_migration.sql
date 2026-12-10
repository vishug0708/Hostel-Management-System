-- ============================================================================
-- Hostel Management System — Parent / Visitor Management Module
-- Safe, additive, idempotent SQL migration for Aiven MySQL (defaultdb).
--
-- IMPORTANT:
--   Review and run manually against `defaultdb` in MySQL Workbench / Aiven Console.
--   Do NOT drop or modify existing application tables.
-- ============================================================================

USE defaultdb;

-- 1. Visitor Requests (Parent / Visitor request header per student application)
CREATE TABLE IF NOT EXISTS visitor_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    request_code VARCHAR(25) NOT NULL UNIQUE,
    student_id INT NOT NULL,
    hostel_name VARCHAR(150) NOT NULL,
    room_no VARCHAR(30) NULL DEFAULT NULL,
    block VARCHAR(20) NULL DEFAULT NULL,
    total_visitors TINYINT UNSIGNED NOT NULL,
    visit_date DATE NOT NULL,
    scheduled_entry_time TIME NOT NULL,
    scheduled_exit_time TIME NOT NULL,
    purpose VARCHAR(300) NOT NULL,
    rector_status ENUM('Pending', 'Approved', 'Rejected') NOT NULL DEFAULT 'Pending',
    visit_status ENUM(
        'Awaiting Approval',
        'Awaiting Entry',
        'Partially Entered',
        'In Progress',
        'Partially Completed',
        'Overdue',
        'Completed',
        'Expired',
        'Rejected'
    ) NOT NULL DEFAULT 'Awaiting Approval',
    approved_by_rector_id INT NULL DEFAULT NULL,
    approved_at DATETIME NULL DEFAULT NULL,
    rejected_by_rector_id INT NULL DEFAULT NULL,
    rejected_at DATETIME NULL DEFAULT NULL,
    rejection_reason VARCHAR(500) NULL DEFAULT NULL,
    qr_valid_until DATETIME NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_visitor_requests_student
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
    CONSTRAINT fk_visitor_requests_approved_rector
        FOREIGN KEY (approved_by_rector_id) REFERENCES rectors(id) ON DELETE SET NULL,
    CONSTRAINT fk_visitor_requests_rejected_rector
        FOREIGN KEY (rejected_by_rector_id) REFERENCES rectors(id) ON DELETE SET NULL,

    INDEX idx_vr_student_status (student_id, visit_status),
    INDEX idx_vr_hostel_rector (hostel_name, rector_status, visit_date),
    INDEX idx_vr_visit_date (visit_date, visit_status),
    INDEX idx_vr_created_at (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- 2. Visitor Members (1 or 2 individual visitors per request with individual QR pass & entry/exit state)
CREATE TABLE IF NOT EXISTS visitor_members (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    visitor_request_id BIGINT NOT NULL,
    visitor_number TINYINT UNSIGNED NOT NULL,
    pass_code VARCHAR(35) NULL UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    relationship VARCHAR(80) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    email VARCHAR(160) NOT NULL,
    photo_mime VARCHAR(50) NULL DEFAULT NULL,
    photo_size INT UNSIGNED NULL DEFAULT NULL,
    photo_sha256 CHAR(64) NULL DEFAULT NULL,
    photo_storage VARCHAR(30) NOT NULL DEFAULT 'database',
    photo_external_url VARCHAR(500) NULL DEFAULT NULL,
    qr_token_hash CHAR(64) NULL UNIQUE,
    qr_token_encrypted VARCHAR(255) NULL DEFAULT NULL,
    visit_status ENUM(
        'Pending Approval',
        'Awaiting Entry',
        'Inside Hostel',
        'Overdue',
        'Exited',
        'Late Exit',
        'Expired',
        'Rejected'
    ) NOT NULL DEFAULT 'Pending Approval',
    actual_entry_time DATETIME NULL DEFAULT NULL,
    entry_verified_by INT NULL DEFAULT NULL,
    actual_exit_time DATETIME NULL DEFAULT NULL,
    exit_verified_by INT NULL DEFAULT NULL,
    late_exit_minutes INT NULL DEFAULT NULL,
    email_status ENUM('Not Required', 'Pending', 'Sent', 'Failed') NOT NULL DEFAULT 'Not Required',
    email_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
    email_sent_at DATETIME NULL DEFAULT NULL,
    email_error VARCHAR(500) NULL DEFAULT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_visitor_members_request
        FOREIGN KEY (visitor_request_id) REFERENCES visitor_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_visitor_members_entry_security
        FOREIGN KEY (entry_verified_by) REFERENCES security(id) ON DELETE SET NULL,
    CONSTRAINT fk_visitor_members_exit_security
        FOREIGN KEY (exit_verified_by) REFERENCES security(id) ON DELETE SET NULL,

    UNIQUE KEY uq_vr_member_num (visitor_request_id, visitor_number),
    INDEX idx_vm_request (visitor_request_id),
    INDEX idx_vm_status (visit_status),
    INDEX idx_vm_entry_exit (actual_entry_time, actual_exit_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- 3. Persistent Visitor Member Photos (Isolated binary storage so listing queries avoid BLOB scans)
CREATE TABLE IF NOT EXISTS visitor_member_photos (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    visitor_member_id BIGINT NOT NULL UNIQUE,
    mime_type VARCHAR(50) NOT NULL,
    file_size INT UNSIGNED NOT NULL,
    sha256_hash CHAR(64) NOT NULL,
    image_data MEDIUMBLOB NOT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_vmp_member
        FOREIGN KEY (visitor_member_id) REFERENCES visitor_members(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- 4. Visitor Security Scan Audit Logs
CREATE TABLE IF NOT EXISTS visitor_scan_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    visitor_request_id BIGINT NULL DEFAULT NULL,
    visitor_member_id BIGINT NULL DEFAULT NULL,
    pass_code VARCHAR(35) NULL DEFAULT NULL,
    security_id INT NULL DEFAULT NULL,
    scan_action ENUM('VERIFY', 'ENTRY', 'EXIT', 'DENIED', 'INVALID') NOT NULL,
    verification_status VARCHAR(60) NOT NULL,
    is_late_exit TINYINT(1) NOT NULL DEFAULT 0,
    late_exit_minutes INT NULL DEFAULT NULL,
    ip_address VARCHAR(64) NULL DEFAULT NULL,
    remarks VARCHAR(255) NULL DEFAULT NULL,
    scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_vsl_request
        FOREIGN KEY (visitor_request_id) REFERENCES visitor_requests(id) ON DELETE CASCADE,
    CONSTRAINT fk_vsl_member
        FOREIGN KEY (visitor_member_id) REFERENCES visitor_members(id) ON DELETE CASCADE,
    CONSTRAINT fk_vsl_security
        FOREIGN KEY (security_id) REFERENCES security(id) ON DELETE SET NULL,

    INDEX idx_vsl_request (visitor_request_id),
    INDEX idx_vsl_member (visitor_member_id),
    INDEX idx_vsl_security (security_id),
    INDEX idx_vsl_scanned_at (scanned_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;


-- Verification checks after applying migration:
-- SHOW TABLES LIKE 'visitor_%';
-- SHOW COLUMNS FROM visitor_requests;
-- SHOW COLUMNS FROM visitor_members;
-- SHOW COLUMNS FROM visitor_member_photos;
-- SHOW COLUMNS FROM visitor_scan_logs;
