-- Integrated Employee Leave, Attendance & Salary Management Migration
-- Safe, idempotent, preserves all existing records.

CREATE TABLE IF NOT EXISTS employee_leave_policies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    casual_days_per_year DECIMAL(5,2) NOT NULL DEFAULT 12.00,
    sick_days_per_year DECIMAL(5,2) NOT NULL DEFAULT 12.00,
    emergency_policy ENUM('admin_decision','paid','unpaid') NOT NULL DEFAULT 'admin_decision',
    personal_policy ENUM('unpaid','paid','admin_decision') NOT NULL DEFAULT 'unpaid',
    allow_half_day TINYINT(1) NOT NULL DEFAULT 1,
    allow_negative_balance TINYINT(1) NOT NULL DEFAULT 0,
    excess_paid_becomes_unpaid TINYINT(1) NOT NULL DEFAULT 1,
    exclude_weekly_offs_and_holidays TINYINT(1) NOT NULL DEFAULT 1,
    deduct_unauthorized_absence TINYINT(1) NOT NULL DEFAULT 1,
    deduct_late_arrival TINYINT(1) NOT NULL DEFAULT 0,
    default_weekly_off TINYINT NOT NULL DEFAULT 0 COMMENT '0=Sunday..6=Saturday',
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT IGNORE INTO employee_leave_policies (id) VALUES (1);

CREATE TABLE IF NOT EXISTS employee_schedules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    person_type ENUM('staff','rector') NOT NULL,
    person_id INT NOT NULL,
    shift_name VARCHAR(64) NOT NULL DEFAULT 'General Shift',
    shift_start TIME NOT NULL DEFAULT '09:00:00',
    shift_end TIME NOT NULL DEFAULT '18:00:00',
    is_overnight TINYINT(1) NOT NULL DEFAULT 0,
    weekly_off_day TINYINT NOT NULL DEFAULT 0 COMMENT '0=Sunday..6=Saturday',
    grace_minutes INT NOT NULL DEFAULT 15,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_employee_schedule (person_type, person_id)
);

CREATE TABLE IF NOT EXISTS employee_holidays (
    id INT AUTO_INCREMENT PRIMARY KEY,
    holiday_date DATE NOT NULL,
    title VARCHAR(150) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_holiday_date (holiday_date)
);

CREATE TABLE IF NOT EXISTS employee_leave_balances (
    id INT AUTO_INCREMENT PRIMARY KEY,
    person_type ENUM('staff','rector') NOT NULL,
    person_id INT NOT NULL,
    leave_year INT NOT NULL,
    casual_allocated DECIMAL(5,2) NOT NULL DEFAULT 12.00,
    casual_used DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    sick_allocated DECIMAL(5,2) NOT NULL DEFAULT 12.00,
    sick_used DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_employee_leave_balance (person_type, person_id, leave_year)
);

CREATE TABLE IF NOT EXISTS employee_leave_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    person_type ENUM('staff','rector') NOT NULL,
    person_id INT NOT NULL,
    leave_type ENUM('Casual','Sick','Emergency','Personal') NOT NULL,
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    day_mode ENUM('Full Day','Half Day') NOT NULL DEFAULT 'Full Day',
    half_day_portion ENUM('First Half','Second Half') NULL,
    total_days DECIMAL(5,2) NOT NULL,
    paid_days DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    unpaid_days DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    is_paid TINYINT(1) NOT NULL DEFAULT 0,
    reason TEXT NOT NULL,
    document_path VARCHAR(255) NULL,
    status ENUM('Pending','Approved','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
    admin_decision_reason VARCHAR(500) NULL,
    policy_override_reason VARCHAR(500) NULL,
    reviewed_by INT NULL,
    reviewed_at DATETIME NULL,
    cancelled_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_emp_leave_person (person_type, person_id, status),
    INDEX idx_emp_leave_dates (from_date, to_date)
);

CREATE TABLE IF NOT EXISTS employee_attendance_audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    attendance_id BIGINT NULL,
    person_type ENUM('staff','rector') NOT NULL,
    person_id INT NOT NULL,
    attendance_date DATE NOT NULL,
    action_type VARCHAR(50) NOT NULL,
    old_status VARCHAR(50) NULL,
    new_status VARCHAR(50) NULL,
    reason VARCHAR(500) NULL,
    acted_by_role VARCHAR(32) NOT NULL,
    acted_by_id INT NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_att_audit_person_date (person_type, person_id, attendance_date)
);
