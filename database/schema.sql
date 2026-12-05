-- =================================================================================
-- TAR UMT Enhanced Campus System - Complete Database Schema (DDL)
-- Target Database: MySQL 8.0+ / MariaDB 10.4+
-- Entity-Specific Primary Keys & Explicit Foreign Key Relationships
-- Based on the Updated Unified ERD Diagram
-- =================================================================================

CREATE DATABASE IF NOT EXISTS `tarumt_db` 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE `tarumt_db`;

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS `student_attendance_records`;
DROP TABLE IF EXISTS `attendance_sessions`;
DROP TABLE IF EXISTS `student_timetable_enrolments`;
DROP TABLE IF EXISTS `replacement_class_requests`;
DROP TABLE IF EXISTS `timetable_slots`;
DROP TABLE IF EXISTS `admin_activity_logs`;
DROP TABLE IF EXISTS `item_match_results`;
DROP TABLE IF EXISTS `lost_found_images`;
DROP TABLE IF EXISTS `lost_found_items`;
DROP TABLE IF EXISTS `forum_comments`;
DROP TABLE IF EXISTS `forum_posts`;
DROP TABLE IF EXISTS `users`;
SET FOREIGN_KEY_CHECKS = 1;

-- =================================================================================
-- Table 1: users
-- Core user profiles, administrative roles, and system permission metadata.
-- Primary Key: user_id (Formatted Role ID, e.g. A0001, S0001, 2509821)
-- =================================================================================
CREATE TABLE `users` (
    `user_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted User ID (e.g. A0001, S0001, 2509821)',
    `firebase_uid` VARCHAR(128) UNIQUE NULL COMMENT 'Firebase Authentication Cloud UID',
    `name` VARCHAR(100) NOT NULL,
    `email` VARCHAR(120) NOT NULL UNIQUE,
    `role` VARCHAR(50) NOT NULL DEFAULT 'Student' COMMENT 'Super Admin, Admin, Staff, Student',
    `status` VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT 'active, deactivated',
    `department` VARCHAR(100) NOT NULL,
    `permissions` TEXT NULL COMMENT 'Comma-separated permissions or capabilities',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_users_email` (`email`),
    INDEX `idx_users_role` (`role`),
    INDEX `idx_users_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 2: timetable_slots
-- Stores academic course timetable slots and classroom allocations.
-- Primary Key: slot_id (e.g. SLOT001)
-- Foreign Key: staff_user_id -> users(user_id)
-- =================================================================================
CREATE TABLE `timetable_slots` (
    `slot_id` VARCHAR(50) PRIMARY KEY COMMENT 'Timetable Slot ID (e.g. SLOT001)',
    `staff_user_id` VARCHAR(50) NULL COMMENT 'Assigned Lecturer User ID reference',
    `day_of_week` VARCHAR(20) NOT NULL COMMENT 'e.g. Monday, Tuesday, Wednesday',
    `time_slot` VARCHAR(50) NOT NULL COMMENT 'e.g. 09:00 - 11:00',
    `course_code` VARCHAR(30) NOT NULL COMMENT 'e.g. BACS3013',
    `subject` VARCHAR(150) NOT NULL COMMENT 'e.g. Advanced Software Engineering',
    `class_group` VARCHAR(50) NOT NULL COMMENT 'e.g. RSW2G1',
    `room` VARCHAR(50) NOT NULL COMMENT 'e.g. DK4, Lab H102',
    `type` VARCHAR(50) NOT NULL DEFAULT 'Lecture' COMMENT 'Lecture, Tutorial, Practical',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_slots_staff` (`staff_user_id`),
    INDEX `idx_slots_course` (`course_code`),
    INDEX `idx_slots_day` (`day_of_week`),
    CONSTRAINT `fk_slots_staff` FOREIGN KEY (`staff_user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 3: student_timetable_enrolments
-- Maps enrolled students to course timetable slots.
-- Primary Key: enrolment_id (e.g. ENR00001)
-- Foreign Key 1: student_user_id -> users(user_id)
-- Foreign Key 2: slot_id -> timetable_slots(slot_id)
-- =================================================================================
CREATE TABLE `student_timetable_enrolments` (
    `enrolment_id` VARCHAR(50) PRIMARY KEY COMMENT 'Enrolment ID (e.g. ENR00001)',
    `student_user_id` VARCHAR(50) NOT NULL COMMENT 'Student User ID reference',
    `slot_id` VARCHAR(50) NOT NULL COMMENT 'Timetable Slot reference',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_enrol_student` (`student_user_id`),
    INDEX `idx_enrol_slot` (`slot_id`),
    CONSTRAINT `fk_enrol_student` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_enrol_slot` FOREIGN KEY (`slot_id`) REFERENCES `timetable_slots` (`slot_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 4: attendance_sessions
-- Stores active and historical attendance sessions generated by staff for a slot.
-- Primary Key: session_id (e.g. SESS00001)
-- Foreign Key 1: slot_id -> timetable_slots(slot_id)
-- Foreign Key 2: staff_user_id -> users(user_id)
-- =================================================================================
CREATE TABLE `attendance_sessions` (
    `session_id` VARCHAR(50) PRIMARY KEY COMMENT 'Attendance Session ID (e.g. SESS00001)',
    `slot_id` VARCHAR(50) NOT NULL COMMENT 'Timetable Slot reference',
    `staff_user_id` VARCHAR(50) NULL COMMENT 'Staff User ID who opened session',
    `session_date` DATE NOT NULL COMMENT 'Date of the class session',
    `attendance_code` VARCHAR(6) NOT NULL COMMENT '6-digit attendance check-in code',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `expires_at` DATETIME NULL COMMENT 'Session expiry timestamp',
    `status` ENUM('Active', 'Expired', 'Closed') NOT NULL DEFAULT 'Active',
    INDEX `idx_att_sess_slot` (`slot_id`),
    INDEX `idx_att_sess_staff` (`staff_user_id`),
    INDEX `idx_att_sess_date` (`session_date`),
    CONSTRAINT `fk_att_sess_slot` FOREIGN KEY (`slot_id`) REFERENCES `timetable_slots` (`slot_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_att_sess_staff` FOREIGN KEY (`staff_user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 5: student_attendance_records
-- Records student check-ins and attendance statuses for timetable slots.
-- Primary Key: record_id (e.g. ATT00001)
-- Foreign Key 1: slot_id -> timetable_slots(slot_id)
-- Foreign Key 2: student_user_id -> users(user_id)
-- =================================================================================
CREATE TABLE `student_attendance_records` (
    `record_id` VARCHAR(50) PRIMARY KEY COMMENT 'Attendance Record ID (e.g. ATT00001)',
    `slot_id` VARCHAR(50) NOT NULL COMMENT 'Timetable Slot reference',
    `session_date` DATE NOT NULL COMMENT 'Date of the class session',
    `student_user_id` VARCHAR(50) NOT NULL COMMENT 'Student User ID reference',
    `code_used` VARCHAR(6) NULL COMMENT 'Attendance code entered by student',
    `status` VARCHAR(20) NOT NULL DEFAULT 'Present' COMMENT 'Present, Late, Absent',
    `marked_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `remark` VARCHAR(255) NULL,
    INDEX `idx_att_rec_slot` (`slot_id`),
    INDEX `idx_att_rec_student` (`student_user_id`),
    INDEX `idx_att_rec_date` (`session_date`),
    CONSTRAINT `fk_att_rec_slot` FOREIGN KEY (`slot_id`) REFERENCES `timetable_slots` (`slot_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_att_rec_student` FOREIGN KEY (`student_user_id`) REFERENCES `users` (`user_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 6: replacement_class_requests
-- Stores staff replacement class applications linked to slots.
-- Primary Key: request_id (Formatted ID: REQ0000001)
-- Foreign Key 1: user_id -> users(user_id)
-- Foreign Key 2: slot_id -> timetable_slots(slot_id)
-- =================================================================================
CREATE TABLE `replacement_class_requests` (
    `request_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Request ID (e.g. REQ0000001)',
    `user_id` VARCHAR(50) NULL COMMENT 'Applying Lecturer User ID reference',
    `slot_id` VARCHAR(50) NULL COMMENT 'Original Timetable Slot reference',
    `week_number` INT NULL DEFAULT 1 COMMENT 'Academic week number',
    `staff_name` VARCHAR(100) NOT NULL,
    `course_code` VARCHAR(30) NOT NULL,
    `course_name` VARCHAR(150) NOT NULL,
    `original_date` VARCHAR(20) NOT NULL,
    `original_time` VARCHAR(30) NOT NULL,
    `replacement_date` VARCHAR(20) NOT NULL,
    `replacement_time` VARCHAR(30) NOT NULL,
    `venue` VARCHAR(100) NOT NULL,
    `reason` TEXT NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'Pending' COMMENT 'Pending, Approved, Rejected',
    `reviewed_by` VARCHAR(100) NULL,
    `remarks` TEXT NULL,
    `supporting_document` VARCHAR(255) NULL,
    `pdf_document` VARCHAR(255) NULL,
    `document_url` VARCHAR(255) NULL,
    `document_data` LONGTEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_rc_user` (`user_id`),
    INDEX `idx_rc_slot` (`slot_id`),
    INDEX `idx_rc_status` (`status`),
    INDEX `idx_rc_course` (`course_code`),
    CONSTRAINT `fk_rc_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_rc_slot` FOREIGN KEY (`slot_id`) REFERENCES `timetable_slots` (`slot_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 7: forum_posts
-- Stores campus forum posts and announcements.
-- Primary Key: post_id (Formatted ID: F000000001)
-- Foreign Key: user_id -> users(user_id)
-- =================================================================================
CREATE TABLE `forum_posts` (
    `post_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Forum Post ID (e.g. F000000001)',
    `title` VARCHAR(200) NOT NULL,
    `content` TEXT NOT NULL,
    `user_id` VARCHAR(50) NULL COMMENT 'Author User ID reference',
    `author_name` VARCHAR(100) NOT NULL,
    `category` VARCHAR(50) NOT NULL DEFAULT 'Announcement' COMMENT 'e.g. Announcement, Academic, General',
    `status` VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT 'active, hidden',
    `comments_count` INT NOT NULL DEFAULT 0,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_posts_user` (`user_id`),
    INDEX `idx_posts_category` (`category`),
    INDEX `idx_posts_status` (`status`),
    CONSTRAINT `fk_posts_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 8: forum_comments
-- Stores comments on forum posts.
-- Primary Key: comment_id (Formatted ID: C000000001)
-- Foreign Key 1: post_id -> forum_posts(post_id) ON DELETE CASCADE
-- Foreign Key 2: user_id -> users(user_id) ON DELETE SET NULL
-- =================================================================================
CREATE TABLE `forum_comments` (
    `comment_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Comment ID (e.g. C000000001)',
    `post_id` VARCHAR(50) NOT NULL COMMENT 'Target post reference',
    `content` TEXT NOT NULL,
    `user_id` VARCHAR(50) NULL COMMENT 'Commenter user reference',
    `author_name` VARCHAR(100) NOT NULL,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active' COMMENT 'active, hidden',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_comments_post` (`post_id`),
    INDEX `idx_comments_user` (`user_id`),
    INDEX `idx_comments_status` (`status`),
    CONSTRAINT `fk_comments_post` FOREIGN KEY (`post_id`) REFERENCES `forum_posts` (`post_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_comments_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 8.5: leave_applications
-- Stores student leave applications and supporting medical certificates.
-- Primary Key: application_id (e.g. LEAVE_2409002_20261118_044330_00001)
-- =================================================================================
CREATE TABLE IF NOT EXISTS `leave_applications` (
    `application_id` VARCHAR(100) PRIMARY KEY,
    `student_id` VARCHAR(50) NOT NULL,
    `student_name` VARCHAR(150) NOT NULL,
    `start_date` DATE NOT NULL,
    `end_date` DATE NOT NULL,
    `reason_category` VARCHAR(50) NOT NULL DEFAULT 'Medical',
    `reason` TEXT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Pending',
    `supporting_document` VARCHAR(255) NULL,
    `document_data` LONGTEXT NULL,
    `admin_remarks` TEXT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_leave_student` (`student_id`),
    INDEX `idx_leave_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 9: forum_images
-- Stores images attached to forum posts or forum comments (one-to-many).
-- Primary Key: image_id (Formatted ID: IMG000000001)
-- Foreign Key 1: post_id -> forum_posts(post_id) ON DELETE CASCADE
-- Foreign Key 2: comment_id -> forum_comments(comment_id) ON DELETE CASCADE
-- =================================================================================
CREATE TABLE `forum_images` (
    `image_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Forum Image ID (e.g. IMG000000001)',
    `post_id` VARCHAR(50) NULL COMMENT 'Associated forum post reference',
    `comment_id` VARCHAR(50) NULL COMMENT 'Associated forum comment reference',
    `image_url` LONGTEXT NOT NULL COMMENT 'Image URL or base64 data',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_forum_images_post` (`post_id`),
    INDEX `idx_forum_images_comment` (`comment_id`),
    CONSTRAINT `fk_forum_images_post` FOREIGN KEY (`post_id`) REFERENCES `forum_posts` (`post_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_forum_images_comment` FOREIGN KEY (`comment_id`) REFERENCES `forum_comments` (`comment_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 9: lost_found_items
-- Stores reported lost and found items.
-- Primary Key: item_id (Formatted ID: LF00000001)
-- Foreign Key 1: user_id -> users(user_id)
-- Foreign Key 2: matched_item_id -> lost_found_items(item_id)
-- =================================================================================
CREATE TABLE `lost_found_items` (
    `item_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Item ID (e.g. LF00000001)',
    `user_id` VARCHAR(50) NULL COMMENT 'Reporter User ID reference',
    `item_type` VARCHAR(20) NOT NULL DEFAULT 'Lost' COMMENT 'Lost, Found',
    `title` VARCHAR(150) NOT NULL,
    `category` VARCHAR(50) NOT NULL DEFAULT 'Electronics',
    `description` TEXT NOT NULL,
    `location` VARCHAR(150) NOT NULL,
    `date_reported` VARCHAR(30) NOT NULL,
    `status` VARCHAR(30) NOT NULL DEFAULT 'Pending' COMMENT 'Pending, Matched, Claimed',
    `matched_item_id` VARCHAR(50) NULL COMMENT 'Paired matched item reference',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `idx_lf_user` (`user_id`),
    INDEX `idx_lf_type` (`item_type`),
    INDEX `idx_lf_status` (`status`),
    INDEX `idx_lf_category` (`category`),
    CONSTRAINT `fk_lostfound_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT `fk_lostfound_matched` FOREIGN KEY (`matched_item_id`) REFERENCES `lost_found_items` (`item_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 10: lost_found_images
-- Stores images attached to lost/found items (one-to-many).
-- Primary Key: image_id (Formatted ID: LFIMG00000001)
-- Foreign Key: item_id -> lost_found_items(item_id) ON DELETE CASCADE
-- =================================================================================
CREATE TABLE `lost_found_images` (
    `image_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Lost & Found Image ID (e.g. LFIMG00000001)',
    `item_id` VARCHAR(50) NOT NULL COMMENT 'Associated lost/found item ID',
    `image_url` LONGTEXT NOT NULL COMMENT 'Image URL or base64 data',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_lf_images_item` (`item_id`),
    CONSTRAINT `fk_lf_images_item` FOREIGN KEY (`item_id`) REFERENCES `lost_found_items` (`item_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 10: item_match_results
-- Stores pre-calculated AI image & metadata similarity scores between Lost and Found items.
-- Primary Key: match_id (Formatted ID: M00000001)
-- Foreign Key 1: lost_item_id -> lost_found_items(item_id) ON DELETE CASCADE
-- Foreign Key 2: found_item_id -> lost_found_items(item_id) ON DELETE CASCADE
-- =================================================================================
CREATE TABLE `item_match_results` (
    `match_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Match ID (e.g. M00000001)',
    `lost_item_id` VARCHAR(50) NOT NULL,
    `found_item_id` VARCHAR(50) NOT NULL,
    `similarity_score` FLOAT NOT NULL,
    `match_status` VARCHAR(30) NOT NULL DEFAULT 'Potential' COMMENT 'Potential, Confirmed, Dismissed',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_match_lost` (`lost_item_id`),
    INDEX `idx_match_found` (`found_item_id`),
    CONSTRAINT `fk_match_lost` FOREIGN KEY (`lost_item_id`) REFERENCES `lost_found_items` (`item_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT `fk_match_found` FOREIGN KEY (`found_item_id`) REFERENCES `lost_found_items` (`item_id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- Table 11: admin_activity_logs
-- Stores system audit trails for administrative operations.
-- Primary Key: log_id (Formatted Log ID: L0000000001)
-- Foreign Key: user_id -> users(user_id)
-- =================================================================================
CREATE TABLE `admin_activity_logs` (
    `log_id` VARCHAR(50) PRIMARY KEY COMMENT 'Formatted Log ID (e.g. L0000000001)',
    `user_id` VARCHAR(50) NULL COMMENT 'Admin User ID reference',
    `admin_name` VARCHAR(100) NOT NULL,
    `admin_role` VARCHAR(50) NOT NULL DEFAULT 'Admin',
    `action_type` VARCHAR(50) NOT NULL,
    `description` TEXT NOT NULL,
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `idx_logs_user` (`user_id`),
    INDEX `idx_logs_action` (`action_type`),
    INDEX `idx_logs_date` (`created_at`),
    CONSTRAINT `fk_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =================================================================================
-- SEED DATA
-- =================================================================================
SET FOREIGN_KEY_CHECKS = 0;

-- 1. Users (1 Super Admin, 1 Admin, 2 Staff, 2 Students)
INSERT INTO `users` (`user_id`, `firebase_uid`, `name`, `email`, `role`, `status`, `department`, `permissions`, `created_at`, `updated_at`) VALUES
-- Super Admin (1)
('A0001', '1JiNc8rASZViXD24wvDcgZF1lVJ3', 'System Super Administrator', 'yyleong-wm23@student.tarc.edu.my', 'Super Admin', 'active', 'IT Services & Administration', 'ALL_PERMISSIONS,USER_MANAGEMENT,FORUM_MODERATION,REPLACEMENT_CLASS,LOST_FOUND_REVIEW', NOW(), NOW()),
-- Admin (1)
('A0002', NULL, 'Chan Wei Ling', 'chanwl@tarumt.edu.my', 'Admin', 'active', 'Faculty of Computing & IT', 'FORUM_MODERATION,REPLACEMENT_CLASS,LOST_FOUND_REVIEW', NOW(), NOW()),
-- Staff (2)
('S0001', NULL, 'Dr. Lim Boon Kheng', 'lim.boonkheng@tarumt.edu.my', 'Staff', 'active', 'Department of Computer Science', 'SUBMIT_REPLACEMENT_CLASS', NOW(), NOW()),
('S0002', NULL, 'Ms. Tan Shu Yin', 'tan.shuyin@tarumt.edu.my', 'Staff', 'active', 'Department of Information Technology', 'SUBMIT_REPLACEMENT_CLASS', NOW(), NOW()),
-- Students (2)
('2409001', NULL, 'Muhammad Hafiz bin Rashid', 'hafiz.rashid@student.tarumt.edu.my', 'Student', 'active', 'Faculty of Computing (Software Engineering)', 'STUDENT_ACCESS', NOW(), NOW()),
('2409002', NULL, 'Priya Nair', 'priya.nair@student.tarumt.edu.my', 'Student', 'active', 'Faculty of Computing (Information Technology)', 'STUDENT_ACCESS', NOW(), NOW());

-- 2. Timetable Slots (Full Weekly Schedule: Monday - Friday across Lecture Halls, Computer Labs & Tutorial Rooms)
INSERT INTO `timetable_slots` (`slot_id`, `staff_user_id`, `day_of_week`, `time_slot`, `course_code`, `subject`, `class_group`, `room`, `type`, `created_at`, `updated_at`) VALUES
('SLOT001', 'S0001', 'Monday', '09:00 - 11:00', 'BACS3013', 'Advanced Software Engineering', 'RSW2G1', 'DK4', 'Lecture', NOW(), NOW()),
('SLOT002', 'S0001', 'Monday', '11:00 - 13:00', 'BACS2043', 'Database Architecture & Big Data', 'RSD2G1', 'Lab H102', 'Practical', NOW(), NOW()),
('SLOT003', 'S0001', 'Monday', '14:00 - 16:00', 'BACS3183', 'Mobile Application Development', 'RSW2G2', 'DK1', 'Lecture', NOW(), NOW()),
('SLOT004', 'S0001', 'Tuesday', '09:00 - 11:00', 'BACS2063', 'Object-Oriented Programming', 'RSW1G1', 'DK2', 'Lecture', NOW(), NOW()),
('SLOT005', 'S0001', 'Tuesday', '11:00 - 13:00', 'BACS3074', 'Distributed Systems & Cloud Computing', 'RSW3G2', 'Lab H102', 'Practical', NOW(), NOW()),
('SLOT006', 'S0001', 'Tuesday', '14:00 - 16:00', 'BACS3013', 'Advanced Software Engineering', 'RSW2G1', 'Lab M201', 'Practical', NOW(), NOW()),
('SLOT007', 'S0001', 'Wednesday', '09:00 - 11:00', 'BACS3103', 'Cloud Computing Infrastructure', 'RSW3G1', 'DK3', 'Lecture', NOW(), NOW()),
('SLOT008', 'S0001', 'Wednesday', '11:00 - 13:00', 'BACS2044', 'Enterprise Systems Architecture', 'RSD2G2', 'R101', 'Tutorial', NOW(), NOW()),
('SLOT009', 'S0001', 'Wednesday', '14:00 - 16:00', 'BACS3074', 'Distributed Systems & Cloud Computing', 'RSW3G2', 'Lab M201', 'Practical', NOW(), NOW()),
('SLOT010', 'S0001', 'Thursday', '08:30 - 10:30', 'BACS1014', 'Problem Solving & Programming', 'RSW1G2', 'DK4', 'Lecture', NOW(), NOW()),
('SLOT011', 'S0001', 'Thursday', '10:30 - 12:30', 'BACS2043', 'Database Architecture & Big Data', 'RSD2G1', 'DK3', 'Lecture', NOW(), NOW()),
('SLOT012', 'S0001', 'Thursday', '14:00 - 16:00', 'BACS3183', 'Mobile Application Development', 'RSW2G2', 'Lab B301', 'Practical', NOW(), NOW()),
('SLOT013', 'S0001', 'Friday', '09:00 - 11:00', 'BACS3013', 'Advanced Software Engineering', 'RSW2G1', 'DK2', 'Tutorial', NOW(), NOW()),
('SLOT014', 'S0001', 'Friday', '11:00 - 13:00', 'BACS2063', 'Object-Oriented Programming', 'RSW1G1', 'R102', 'Tutorial', NOW(), NOW()),
('SLOT015', 'S0001', 'Friday', '14:00 - 16:00', 'BACS3103', 'Cloud Computing Infrastructure', 'RSW3G1', 'DK1', 'Lecture', NOW(), NOW());

-- 3. Student Timetable Enrolments
INSERT INTO `student_timetable_enrolments` (`enrolment_id`, `student_user_id`, `slot_id`, `created_at`) VALUES
('ENR00001', '2409001', 'SLOT001', NOW()),
('ENR00002', '2409001', 'SLOT002', NOW()),
('ENR00003', '2409001', 'SLOT006', NOW()),
('ENR00004', '2409001', 'SLOT007', NOW()),
('ENR00005', '2409001', 'SLOT010', NOW()),
('ENR00006', '2409001', 'SLOT013', NOW());

-- 4. Attendance Sessions
INSERT INTO `attendance_sessions` (`session_id`, `slot_id`, `staff_user_id`, `session_date`, `attendance_code`, `created_at`, `expires_at`, `status`) VALUES
('SESS00001', 'SLOT001', 'S0001', '2026-08-31', '491203', NOW(), DATE_ADD(NOW(), INTERVAL 30 MINUTE), 'Active'),
('SESS00002', 'SLOT002', 'S0001', '2026-08-26', '812349', DATE_SUB(NOW(), INTERVAL 5 DAY), DATE_SUB(NOW(), INTERVAL 5 DAY), 'Closed'),
('SESS00003', 'SLOT003', 'S0001', '2026-08-25', '192837', DATE_SUB(NOW(), INTERVAL 6 DAY), DATE_SUB(NOW(), INTERVAL 6 DAY), 'Closed');

-- 5. Student Attendance Records
INSERT INTO `student_attendance_records` (`record_id`, `slot_id`, `session_date`, `student_user_id`, `code_used`, `status`, `marked_at`, `remark`) VALUES
('ATT00001', 'SLOT001', '2026-08-31', '2509821', '491203', 'Present', NOW(), 'Checked in via mobile QR'),
('ATT00002', 'SLOT002', '2026-08-26', '2509821', '812349', 'Present', DATE_SUB(NOW(), INTERVAL 5 DAY), 'On-time'),
('ATT00003', 'SLOT003', '2026-08-25', '2509821', '192837', 'Present', DATE_SUB(NOW(), INTERVAL 6 DAY), 'On-time'),
('ATT00004', 'SLOT001', '2026-08-31', '2309822', NULL, 'Absent', NOW(), 'No check-in record');

-- 6. Replacement Class Requests (Includes baseline approved booking + 5 test scenarios for manual conflict validation)
INSERT INTO `replacement_class_requests` (`request_id`, `user_id`, `slot_id`, `week_number`, `staff_name`, `course_code`, `course_name`, `original_date`, `original_time`, `replacement_date`, `replacement_time`, `venue`, `reason`, `status`, `reviewed_by`, `remarks`, `created_at`, `updated_at`) VALUES
('REQ0000001', 'S0001', 'SLOT001', 5, 'Academic Staff', 'BACS3013', 'Advanced Software Engineering', '2026-11-04', '09:00 - 11:00', '2026-11-11', '10:00 - 12:00', 'DK4', 'Official faculty symposium attendance as keynote speaker.', 'Approved', 'Faculty Administrator', 'Approved. Venue DK4 confirmed for makeup lecture.', NOW(), NOW()),
('REQ0000002', 'S0001', 'SLOT001', 6, 'Academic Staff', 'BACS3013', 'Advanced Software Engineering', '2026-11-02', '09:00 - 11:00', '2026-11-09', '09:30 - 11:30', 'DK4', '[TEST 1 - Conflict with Regular Timetable] Requests DK4 on Monday 09:30-11:30. Clashes with regular Monday timetable class (SLOT001: 09:00-11:00, BACS3013 in DK4).', 'Pending', 'Unreviewed', '', NOW(), NOW()),
('REQ0000003', 'S0001', 'SLOT008', 6, 'Academic Staff', 'BACS2044', 'Enterprise Systems Architecture', '2026-11-04', '11:00 - 13:00', '2026-11-11', '11:00 - 13:00', 'DK4', '[TEST 2 - Conflict with Approved Replacement] Requests DK4 on Wednesday 11:00-13:00. Clashes with already Approved replacement class REQ0000001 (10:00-12:00 in DK4).', 'Pending', 'Unreviewed', '', NOW(), NOW()),
('REQ0000004', 'S0001', 'SLOT007', 6, 'Academic Staff', 'BACS3103', 'Cloud Computing Infrastructure', '2026-11-04', '09:00 - 11:00', '2026-11-11', '14:00 - 16:00', 'DK4', '[TEST 3 - Non-Overlapping Time] Requests same venue (DK4) on Wednesday, but at 14:00-16:00 (non-overlapping with REQ0000001 10:00-12:00).', 'Pending', 'Unreviewed', '', NOW(), NOW()),
('REQ0000005', 'S0001', 'SLOT005', 6, 'Academic Staff', 'BACS3074', 'Distributed Systems & Cloud Computing', '2026-11-03', '11:00 - 13:00', '2026-11-11', '10:00 - 12:00', 'Lab H102', '[TEST 4 - Different Classroom Concurrent] Requests concurrent time (10:00-12:00 on Wednesday), but in Lab H102 while REQ0000001 is in DK4.', 'Pending', 'Unreviewed', '', NOW(), NOW()),
('REQ0000006', 'S0001', 'SLOT011', 6, 'Academic Staff', 'BACS2043', 'Database Architecture & Big Data', '2026-11-05', '10:30 - 12:30', '2026-11-13', '10:00 - 12:00', 'DK4', '[TEST 5 - Different Date Same Room & Time] Requests same room (DK4) and same time (10:00-12:00), but on Friday 2026-11-13 instead of Wednesday 2026-11-11.', 'Pending', 'Unreviewed', '', NOW(), NOW());

-- 7. Forum Posts
INSERT INTO `forum_posts` (`post_id`, `title`, `content`, `user_id`, `author_name`, `category`, `status`, `comments_count`, `created_at`, `updated_at`) VALUES
('F000000001', 'Welcome to TAR UMT Campus Community Forum', 'This official forum allows students and academic staff to discuss campus events, academic updates, and general inquiries.', 'A0001', 'System Super Administrator', 'Announcement', 'active', 2, NOW(), NOW()),
('F000000002', 'FYP Presentation Schedule Guidelines - Semester 3', 'Please ensure all final year project report submissions adhere to the revised formatting rules posted on the faculty portal.', 'A0002', 'Faculty Administrator', 'Academic', 'active', 2, NOW(), NOW()),
('F000000003', 'Today''s Campus Operational Notice & Maintenance Update', 'Scheduled system maintenance completed today. All online student services are fully operational.', 'A0001', 'System Super Administrator', 'Announcement', 'active', 1, NOW(), NOW()),
('F000000004', 'Faculty AI & Data Science Workshop Registration', 'Registration is now open for the hands-on AI tools and Machine Learning workshop conducted in Lab H102.', 'A0002', 'Faculty Administrator', 'Academic', 'active', 0, NOW(), NOW()),
('F000000005', 'Library Extended Opening Hours Announcement', 'Main Library Level 1 & 2 will remain open 24/7 during the final examination revision weeks.', 'A0001', 'System Super Administrator', 'Announcement', 'active', 0, NOW(), NOW());

-- 8. Forum Images
-- IMG000000001: Attached to forum post F000000004 (Campus Event Notice)
-- IMG000000013: Attached to forum comment C000000005 (Student User on F000000004)
INSERT INTO `forum_images` (`image_id`, `post_id`, `comment_id`, `image_url`, `created_at`) VALUES
('IMG000000001', 'F000000004', NULL, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('IMG000000013', NULL, 'C000000005', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW());

-- 8. Forum Comments
INSERT INTO `forum_comments` (`comment_id`, `post_id`, `user_id`, `author_name`, `content`, `status`, `created_at`) VALUES
('C000000001', 'F000000001', '2509821', 'Alex Tan Wei Jie', 'Thank you for establishing this central communication platform!', 'active', NOW()),
('C000000002', 'F000000001', 'S0001', 'Dr. Robert Smith', 'Looking forward to engaging discussions with all students here.', 'active', NOW()),
('C000000003', 'F000000002', '2509821', 'Alex Tan Wei Jie', 'Noted on the FYP guidelines, thank you.', 'active', NOW()),
('C000000004', 'F000000002', 'S0001', 'Dr. Robert Smith', 'Supervisors will review drafts by next Monday.', 'active', NOW()),
('C000000005', 'F000000003', '2509821', 'Alex Tan Wei Jie', 'Appreciate the system uptime notice!', 'active', NOW());

-- 9. Lost & Found Items
INSERT INTO `lost_found_items` (`item_id`, `user_id`, `item_type`, `title`, `category`, `description`, `location`, `date_reported`, `matched_item_id`, `status`, `created_at`, `updated_at`) VALUES
('LF00000001', '2509821', 'Lost', 'Black Tommy Hilfiger Leather Wallet', 'Personal Belongings', 'Black leather bi-fold wallet containing student ID card 2509821 and driver license.', 'Library Level 2 Quiet Study Area', '2026-03-28', 'LF00000002', 'Matched', NOW(), NOW()),
('LF00000002', 'A0002', 'Found', 'Black Men\'s Leather Bifold Wallet', 'Personal Belongings', 'Black bi-fold wallet handed over to Security Office containing IC and student cards.', 'Library Level 2 Near Restrooms', '2026-03-28', 'LF00000001', 'Matched', NOW(), NOW()),
('LF00000003', '2509821', 'Lost', 'Apple MacBook Pro 14" Space Grey', 'Electronics', 'Lost space grey MacBook Pro with TAR UMT computing faculty sticker during revision hours.', 'Main Library Level 2 Study Zone', '2026-03-27', 'LF00000004', 'Claimed', NOW(), NOW()),
('LF00000004', 'A0002', 'Found', 'Space Grey MacBook Pro Laptop', 'Electronics', 'Found unattended laptop on study table in Canteen 2 near window, claimed by owner.', 'Canteen 2 Security Counter', '2026-03-27', 'LF00000003', 'Claimed', NOW(), NOW()),
('LF00000005', '2509821', 'Lost', 'Sony WH-1000XM5 Wireless Headphones', 'Electronics', 'Silver wireless noise cancelling headphones in black zip carry case.', 'Block SA Sport Complex Gym', '2026-03-26', 'LF00000006', 'Matched', NOW(), NOW()),
('LF00000006', 'S0001', 'Found', 'Sony Wireless Headphones in Black Case', 'Electronics', 'Found silver over-ear headphones in black protective pouch on gym bench.', 'Block SA Sport Complex Gym Counter', '2026-03-26', 'LF00000005', 'Matched', NOW(), NOW()),
('LF00000007', '2509821', 'Lost', 'Blue Hydro Flask 32oz Water Bottle', 'Personal Belongings', 'Dark blue 32oz insulated stainless steel water bottle with small scratch on bottom.', 'Sports Complex Badminton Court 3', '2026-03-25', NULL, 'Pending', NOW(), NOW()),
('LF00000008', 'A0002', 'Found', 'Calculus Textbook with Blue Cover', 'Books', 'Mathematics textbook found on desk in Lecture Hall 3.', 'Lecture Hall 3', '2026-03-25', NULL, 'Pending', NOW(), NOW());

-- 10. Lost & Found Images (one-to-many per item)
INSERT INTO `lost_found_images` (`image_id`, `item_id`, `image_url`, `created_at`) VALUES
('LFIMG00000001', 'LF00000001', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('LFIMG00000002', 'LF00000002', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('LFIMG00000003', 'LF00000003', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('LFIMG00000004', 'LF00000004', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('LFIMG00000005', 'LF00000005', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('LFIMG00000006', 'LF00000006', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('LFIMG00000007', 'LF00000007', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW()),
('LFIMG00000008', 'LF00000008', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', NOW());

-- 11. Item Match Results
INSERT INTO `item_match_results` (`match_id`, `lost_item_id`, `found_item_id`, `similarity_score`, `match_status`, `created_at`) VALUES
('M00000001', 'LF00000001', 'LF00000002', 0.968, 'Potential', NOW()),
('M00000002', 'LF00000003', 'LF00000004', 0.912, 'Potential', NOW()),
('M00000003', 'LF00000001', 'LF00000006', 0.215, 'Dismissed', NOW());

-- 11. Admin Activity Logs
INSERT INTO `admin_activity_logs` (`log_id`, `user_id`, `admin_name`, `admin_role`, `action_type`, `description`, `created_at`) VALUES
('L0000000001', 'A0001', 'System Super Administrator', 'Super Admin', 'USER_CREATE', 'System initial setup: Seeded base administrative and operational user profiles.', NOW()),
('L0000000002', 'A0002', 'Faculty Administrator', 'Admin', 'REPLACEMENT_REVIEW', 'Approved replacement class REQ0000001 for Dr. Robert Smith (BACS3013).', NOW()),
('L0000000003', 'A0002', 'Faculty Administrator', 'Admin', 'LOST_FOUND_REVIEW', 'Reviewed and verified match for lost item LF00000005.', NOW()),
('L0000000004', 'A0001', 'System Super Administrator', 'Super Admin', 'FORUM_MODERATION', 'Published official campus forum notice F000000001.', NOW()),
('L0000000005', 'A0002', 'Faculty Administrator', 'Admin', 'REPLACEMENT_REVIEW', 'Rejected replacement class request REQ0000005 due to exam clash.', NOW());

SET FOREIGN_KEY_CHECKS = 1;
