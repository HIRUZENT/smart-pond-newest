-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 08, 2026 at 06:38 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.4.13

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `smart_pond_newest`
--

-- --------------------------------------------------------

--
-- Table structure for table `activity_attachments`
--

CREATE TABLE `activity_attachments` (
  `id` varchar(30) NOT NULL,
  `activityId` varchar(30) NOT NULL,
  `expenseId` varchar(30) DEFAULT NULL,
  `originalFileName` varchar(255) NOT NULL,
  `storageKey` varchar(500) NOT NULL,
  `mimeType` varchar(120) NOT NULL,
  `sizeBytes` bigint(20) NOT NULL,
  `storageProvider` enum('LOCAL','OBJECT_STORAGE','FIREBASE_STORAGE') NOT NULL DEFAULT 'LOCAL',
  `uploadedById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `inventoryMovementId` varchar(30) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `activity_attachments`
--

INSERT INTO `activity_attachments` (`id`, `activityId`, `expenseId`, `originalFileName`, `storageKey`, `mimeType`, `sizeBytes`, `storageProvider`, `uploadedById`, `createdAt`, `inventoryMovementId`) VALUES
('cmx7c64wh000yl0pi46zsda1f', 'cmx7c63zh000tl0pitoil4lzw', NULL, 'WhatsApp Image 2026-09-26 at 5.48.01 PM.jpeg', 'cmx7c63zh000tl0pitoil4lzw/5bbbff59-9301-43dd-84b9-99d38710425c.jpg', 'image/jpeg', 37350, 'LOCAL', 'cmwykikeg0000ngpi8mr9d7ga', '2026-12-03 09:12:12.113', 'cmx7c63zr000wl0piq8qimfts');

-- --------------------------------------------------------

--
-- Table structure for table `activity_expenses`
--

CREATE TABLE `activity_expenses` (
  `id` varchar(30) NOT NULL,
  `activityId` varchar(30) NOT NULL,
  `category` enum('FEED','MEDICINE','ELECTRICITY','MAINTENANCE','EQUIPMENT','TRANSPORT','OTHER') NOT NULL,
  `amount` decimal(14,2) NOT NULL,
  `spentAt` datetime(3) NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `activity_expenses`
--

INSERT INTO `activity_expenses` (`id`, `activityId`, `category`, `amount`, `spentAt`, `description`, `createdAt`, `updatedAt`) VALUES
('cmx7c63zm000vl0pid4auqe9x', 'cmx7c63zh000tl0pitoil4lzw', 'FEED', 50000.00, '2026-12-03 09:11:00.000', 'pake duit pengelola, nanti minta reimburese', '2026-12-03 09:12:10.930', '2026-12-03 09:12:10.930');

-- --------------------------------------------------------

--
-- Table structure for table `activity_status_histories`
--

CREATE TABLE `activity_status_histories` (
  `id` varchar(30) NOT NULL,
  `activityId` varchar(30) NOT NULL,
  `fromStatus` enum('TODO','IN_PROGRESS','COMPLETED') DEFAULT NULL,
  `toStatus` enum('TODO','IN_PROGRESS','COMPLETED') NOT NULL,
  `note` text DEFAULT NULL,
  `changedById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `activity_status_histories`
--

INSERT INTO `activity_status_histories` (`id`, `activityId`, `fromStatus`, `toStatus`, `note`, `changedById`, `createdAt`) VALUES
('cmx60scdh0008s0pi3awaiq4m', 'cmx60scde0007s0piqmq5qu5s', NULL, 'COMPLETED', 'Aktivitas dibuat', 'cmx5gzsch000urspi9kx232qr', '2026-12-02 11:05:46.661'),
('cmx7c63zk000ul0pik4ii5xpi', 'cmx7c63zh000tl0pitoil4lzw', NULL, 'COMPLETED', 'Aktivitas dibuat', 'cmwykikeg0000ngpi8mr9d7ga', '2026-12-03 09:12:10.928');

-- --------------------------------------------------------

--
-- Table structure for table `audit_logs`
--

CREATE TABLE `audit_logs` (
  `id` varchar(30) NOT NULL,
  `actorId` varchar(30) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `entityType` varchar(100) NOT NULL,
  `entityId` varchar(30) DEFAULT NULL,
  `beforeData` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`beforeData`)),
  `afterData` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`afterData`)),
  `ipAddress` varchar(45) DEFAULT NULL,
  `userAgent` text DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `audit_logs`
--

INSERT INTO `audit_logs` (`id`, `actorId`, `action`, `entityType`, `entityId`, `beforeData`, `afterData`, `ipAddress`, `userAgent`, `createdAt`) VALUES
('cmx5zf6dj0001j8pirldtfssg', 'cmx5gzsch000urspi9kx232qr', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-02 10:27:32.743'),
('cmx5zfjdr0004j8piygkpgcoi', 'cmx5gzsch000urspi9kx232qr', 'CREATE_POND', 'POND', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, '{\"name\":\"Kolam 1\",\"description\":\"Ikan Paus\",\"isActive\":true}', NULL, NULL, '2026-12-02 10:27:49.599'),
('cmx5zgxk00008j8piellmzz13', 'cmx5gzsch000urspi9kx232qr', 'CREATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx5zgxjt0005j8pi9nh74qbf', NULL, '{\"name\":\"Pausnya loncat\",\"triggerType\":\"DEVICE_METRIC\",\"actionMode\":\"MANUAL\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"hasClockCondition\":true}', NULL, NULL, '2026-12-02 10:28:54.624'),
('cmx5zhcy4000aj8pilq2dmmu1', 'cmx5gzsch000urspi9kx232qr', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-02 10:29:14.572'),
('cmx5zihoc000fj8pid6wtew9c', 'cmx5gzsch000urspi9kx232qr', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-02 10:30:07.356'),
('cmx5ziurr000jj8piudydhurt', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx5zgxjt0005j8pi9nh74qbf', '{\"name\":\"Pausnya loncat\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Pausnya loncat\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 10:30:24.327'),
('cmx5zjdk2000mj8piaynwb41q', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx5zgxjt0005j8pi9nh74qbf', '{\"name\":\"Pausnya loncat\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Pausnya loncat\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 10:30:48.674'),
('cmx60acib000qj8pidjq2uwxq', 'cmx5gzsch000urspi9kx232qr', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-02 10:51:47.027'),
('cmx60oi4s0003s0pixy618w43', 'cmx5gzsch000urspi9kx232qr', 'CREATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx60oi4i0000s0pijgk7fg6k', NULL, '{\"name\":\"Ikannya lahiran\",\"triggerType\":\"DEVICE_METRIC\",\"actionMode\":\"MANUAL\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"hasClockCondition\":true}', NULL, NULL, '2026-12-02 11:02:47.500'),
('cmx60qyhg0006s0pit6abk513', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx60oi4i0000s0pijgk7fg6k', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 11:04:42.004'),
('cmx60scdj0009s0pi5457k0w8', 'cmx5gzsch000urspi9kx232qr', 'CREATE_ACTIVITY', 'OPERATIONAL_ACTIVITY', 'cmx60scde0007s0piqmq5qu5s', NULL, NULL, NULL, NULL, '2026-12-02 11:05:46.663'),
('cmx60t8se0002fopi68k09mjm', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx60oi4i0000s0pijgk7fg6k', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 11:06:28.670'),
('cmx60vsqc0006fopioegc3uf6', 'cmx5gzsch000urspi9kx232qr', 'CREATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx60vsq30003fopi911n2vis', NULL, '{\"name\":\"Ikannya nikah\",\"triggerType\":\"DEVICE_METRIC\",\"actionMode\":\"MANUAL\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"hasClockCondition\":true}', NULL, NULL, '2026-12-02 11:08:27.828'),
('cmx610ah40002kspieb4zpn9r', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx60oi4i0000s0pijgk7fg6k', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 11:11:57.448'),
('cmx6218290003ospi89lcn7kn', 'cmx5gzsch000urspi9kx232qr', 'CREATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx62181x0000ospi4pnucmmc', NULL, '{\"name\":\"Ikannya nangis di prank\",\"triggerType\":\"DEVICE_METRIC\",\"actionMode\":\"MANUAL\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"hasClockCondition\":true}', NULL, NULL, '2026-12-02 11:40:40.593'),
('cmx62hgmy0006ospiesvwi56o', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_OWN_PROFILE', 'USER', 'cmx5gzsch000urspi9kx232qr', '{\"name\":\"Fadil Bismillah\",\"email\":\"fadil@gmail.com\",\"phone\":\"089606230316\"}', '{\"name\":\"Fadil bukan Ikan\",\"email\":\"fadil@gmail.com\",\"phone\":\"089606230316\"}', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36', '2026-12-02 11:53:18.202'),
('cmx62hu5e0009ospilsv8tz3z', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx60oi4i0000s0pijgk7fg6k', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 11:53:35.714'),
('cmx62lenl0002qkpiwu3ytf6y', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx62181x0000ospi4pnucmmc', '{\"name\":\"Ikannya nangis di prank\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Ikannya nangis di prank\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 11:56:22.257'),
('cmx62uyth0002xgpi7rz45dfq', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx62181x0000ospi4pnucmmc', '{\"name\":\"Ikannya nangis di prank\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Ikannya nangis di prank\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-02 12:03:48.293'),
('cmx63fgru0001hopi4px74cq8', 'cmx5gzsch000urspi9kx232qr', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-02 12:19:44.682'),
('cmx79d3uz0001l0pivgt7fpo6', 'cmx5gzsch000urspi9kx232qr', 'CREATE_POND', 'POND', 'cmx79d3ut0000l0pij8v5fc0c', NULL, '{\"name\":\"Kolam 2\",\"description\":\"Ikan Cupang\",\"isActive\":true}', NULL, NULL, '2026-12-03 07:53:38.507'),
('cmx79mca60003l0pin7jefyy6', 'cmx5gzsch000urspi9kx232qr', 'CREATE_POND', 'POND', 'cmx79mca30002l0pi6vtbsh10', NULL, '{\"name\":\"Kolam 2\",\"description\":\"Ikan duyung\",\"isActive\":true}', NULL, NULL, '2026-12-03 08:00:49.326'),
('cmx79ntx90005l0pirscflo28', 'cmx5gzsch000urspi9kx232qr', 'ASSIGN_DEVICE_TO_POND', 'DEVICE', 'cmx79mrfy0004l0piiq850wpm', NULL, '{\"pondId\":\"cmx79mca30002l0pi6vtbsh10\",\"deviceCode\":\"FEEDER-KOLAM-02\",\"type\":\"FEEDER\"}', NULL, NULL, '2026-12-03 08:01:58.845'),
('cmx79nylg0006l0pik49m5m22', 'cmx5gzsch000urspi9kx232qr', 'UPDATE_POND', 'POND', 'cmx79mca30002l0pi6vtbsh10', '{\"name\":\"Kolam 2\",\"description\":\"Ikan duyung\",\"isActive\":true}', '{\"name\":\"Kolam 2\",\"description\":\"Ikan duyung\",\"isActive\":true}', NULL, NULL, '2026-12-03 08:02:04.900'),
('cmx79u0dd0008l0pi1ag925lk', 'cmwykikeg0000ngpi8mr9d7ga', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-03 08:06:47.137'),
('cmx79w8cy000al0piqdx6s4z8', 'cmwykikeg0000ngpi8mr9d7ga', 'CREATE_USER', 'USER', 'cmx79w8cs0009l0piy7827f4z', NULL, '{\"name\":\"Ivan Saleh Guswanto\",\"email\":\"ivansalehguswanto@gmail.com\",\"role\":\"PENGELOLA\",\"isActive\":true}', NULL, NULL, '2026-12-03 08:08:30.802'),
('cmx79xfh6000cl0pibc6udvd8', 'cmx79w8cs0009l0piy7827f4z', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-03 08:09:26.682'),
('cmx79yczh000dl0pi1enk80v6', 'cmx79w8cs0009l0piy7827f4z', 'CHANGE_PASSWORD', 'USER', 'cmx79w8cs0009l0piy7827f4z', NULL, NULL, NULL, NULL, '2026-12-03 08:10:10.109'),
('cmx7bepdx000nl0pimo3tyftu', 'cmx5gzsch000urspi9kx232qr', 'CREATE_INVENTORY_ITEM', 'INVENTORY_ITEM', 'cmx7bepdf000il0pivx8nh530', NULL, '{\"name\":\"Pakan pelet a\",\"unit\":\"grams\",\"minimumStock\":1000,\"currentStock\":0}', NULL, NULL, '2026-12-03 08:50:52.293'),
('cmx7c031r000ol0pi6z25ql9i', 'cmwykikeg0000ngpi8mr9d7ga', 'ASSIGN_DEVICE_TO_POND', 'DEVICE', 'cmx62jvci000dospifdmc5lb8', NULL, '{\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"deviceCode\":\"FEEDER-KOLAM-01\",\"type\":\"FEEDER\"}', NULL, NULL, '2026-12-03 09:07:29.775'),
('cmx7c0t6f000pl0piien7e2vw', 'cmwykikeg0000ngpi8mr9d7ga', 'ASSIGN_DEVICE_TO_POND', 'DEVICE', 'cmx62juu8000cospibra0rouw', NULL, '{\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"deviceCode\":\"SENSOR-KOLAM-01\",\"type\":\"SENSOR\"}', NULL, NULL, '2026-12-03 09:08:03.639'),
('cmx7c169z000ql0pijyfb0pgv', 'cmwykikeg0000ngpi8mr9d7ga', 'UPDATE_POND', 'POND', 'cmx5zfjdn0003j8pi8t95fpj4', '{\"name\":\"Kolam 1\",\"description\":\"Ikan Paus\",\"isActive\":true}', '{\"name\":\"Kolam 1\",\"description\":\"Ikan Paus\",\"isActive\":true}', NULL, NULL, '2026-12-03 09:08:20.615'),
('cmx7c2h6v000sl0pi4mgo8ftw', 'cmwykikeg0000ngpi8mr9d7ga', 'LOGIN', 'USER_SESSION', NULL, NULL, NULL, NULL, NULL, '2026-12-03 09:09:21.415'),
('cmx7c63zu000xl0pio1wxaisi', 'cmwykikeg0000ngpi8mr9d7ga', 'CREATE_ACTIVITY', 'OPERATIONAL_ACTIVITY', 'cmx7c63zh000tl0pitoil4lzw', NULL, NULL, NULL, NULL, '2026-12-03 09:12:10.938'),
('cmx7delzz00037cpijgpbc9ok', 'cmwykikeg0000ngpi8mr9d7ga', 'UPDATE_REMINDER_RULE', 'REMINDER_RULE', 'cmx60oi4i0000s0pijgk7fg6k', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\"}', '{\"name\":\"Ikannya lahiran\",\"pondId\":\"cmx5zfjdn0003j8pi8t95fpj4\",\"assignedToId\":\"cmx5gzsch000urspi9kx232qr\",\"actionMode\":\"MANUAL\",\"conditionGroupCount\":1}', NULL, NULL, '2026-12-03 09:46:47.135');

-- --------------------------------------------------------

--
-- Table structure for table `devices`
--

CREATE TABLE `devices` (
  `id` varchar(30) NOT NULL,
  `pondId` varchar(30) DEFAULT NULL,
  `name` varchar(100) NOT NULL,
  `deviceCode` varchar(100) NOT NULL,
  `type` enum('SENSOR','FEEDER') NOT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `lastSeenAt` datetime(3) DEFAULT NULL,
  `feederDoseGramsPerThrow` decimal(12,3) DEFAULT NULL,
  `metadata` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`metadata`)),
  `createdById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL,
  `endpoint` varchar(500) DEFAULT NULL,
  `tokenId` varchar(191) DEFAULT NULL,
  `topic` varchar(191) DEFAULT NULL,
  `isOnline` tinyint(1) NOT NULL DEFAULT 0,
  `apiTokenHash` varchar(80) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `devices`
--

INSERT INTO `devices` (`id`, `pondId`, `name`, `deviceCode`, `type`, `isActive`, `lastSeenAt`, `feederDoseGramsPerThrow`, `metadata`, `createdById`, `createdAt`, `updatedAt`, `endpoint`, `tokenId`, `topic`, `isOnline`, `apiTokenHash`) VALUES
('cmx62juu8000cospibra0rouw', 'cmx5zfjdn0003j8pi8t95fpj4', 'Sensor Kolam 01', 'SENSOR-KOLAM-01', 'SENSOR', 1, NULL, NULL, '{\"firmware\":\"2.3.0\",\"board\":\"ESP32 DevKitC V4\"}', NULL, '2026-12-02 11:55:09.920', '2026-12-03 09:08:03.636', NULL, NULL, NULL, 0, 'sha256:1f54321b5a920b992c22b119ab3bae7f0da60b355336854216a3307ae8a6d78d'),
('cmx62jvci000dospifdmc5lb8', 'cmx5zfjdn0003j8pi8t95fpj4', 'Auto Feeder Kolam 01', 'FEEDER-KOLAM-01', 'FEEDER', 1, NULL, 25.000, '{\"firmware\":\"2.3.0\",\"board\":\"ESP32 DevKitC V4\"}', NULL, '2026-12-02 11:55:10.578', '2026-12-03 09:07:29.773', NULL, NULL, NULL, 0, 'sha256:120bfa8cd0a0f2a725c1eeb9975fd3d5a95bf1ef4fe05eb711fbc95f98ec10b5'),
('cmx79mrfy0004l0piiq850wpm', 'cmx79mca30002l0pi6vtbsh10', 'Auto Feeder Kolam 02', 'FEEDER-KOLAM-02', 'FEEDER', 1, '2026-12-03 08:01:37.800', 250.000, NULL, NULL, '2026-12-03 08:01:08.974', '2026-12-03 08:31:46.144', NULL, NULL, NULL, 0, 'sha256:773676f04ad03034aa8e90d33c6384c50ae0d2d7e16e055024d3ae7d6efdcb67'),
('cmx7d46l700007cpijl3pzdem', NULL, 'Auto Feeder Kolam 04', 'FEEDER-KOLAM-04', 'FEEDER', 1, NULL, 250.000, NULL, NULL, '2026-12-03 09:38:40.603', '2026-12-03 09:38:40.603', NULL, NULL, NULL, 0, 'sha256:6ae5b1745289192a23fc0444655b142acdfbebfd942f60d4c74343cf3e85607e');

-- --------------------------------------------------------

--
-- Table structure for table `device_metric_readings`
--

CREATE TABLE `device_metric_readings` (
  `id` varchar(30) NOT NULL,
  `pondId` varchar(30) NOT NULL,
  `deviceId` varchar(30) NOT NULL,
  `metricKey` varchar(100) NOT NULL,
  `value` decimal(14,4) NOT NULL,
  `unit` varchar(30) NOT NULL,
  `measuredAt` datetime(3) NOT NULL,
  `receivedAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `externalEventId` varchar(191) DEFAULT NULL,
  `rawPayload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`rawPayload`)),
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `feeder_executions`
--

CREATE TABLE `feeder_executions` (
  `id` varchar(30) NOT NULL,
  `reminderEventId` varchar(30) DEFAULT NULL,
  `activityId` varchar(30) DEFAULT NULL,
  `pondId` varchar(30) NOT NULL,
  `deviceId` varchar(30) NOT NULL,
  `feedItemId` varchar(30) DEFAULT NULL,
  `deviceCodeSnapshot` varchar(100) NOT NULL,
  `deviceNameSnapshot` varchar(100) NOT NULL,
  `feedItemNameSnapshot` varchar(120) DEFAULT NULL,
  `feedItemUnitSnapshot` varchar(30) DEFAULT NULL,
  `idempotencyKey` varchar(191) NOT NULL,
  `externalExecutionId` varchar(191) DEFAULT NULL,
  `targetThrowCount` int(11) NOT NULL,
  `confirmedSuccessfulThrows` int(11) DEFAULT NULL,
  `doseGramsPerThrow` decimal(12,3) DEFAULT NULL,
  `status` enum('PENDING','SENT','SUCCEEDED','PARTIAL','FAILED','UNKNOWN') NOT NULL DEFAULT 'PENDING',
  `errorCode` varchar(100) DEFAULT NULL,
  `errorMessage` text DEFAULT NULL,
  `requestPayload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`requestPayload`)),
  `responsePayload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`responsePayload`)),
  `requestedAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `commandSentAt` datetime(3) DEFAULT NULL,
  `completedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `inventory_items`
--

CREATE TABLE `inventory_items` (
  `id` varchar(30) NOT NULL,
  `name` varchar(120) NOT NULL,
  `unit` varchar(30) NOT NULL,
  `currentStock` decimal(14,3) NOT NULL DEFAULT 0.000,
  `minimumStock` decimal(14,3) NOT NULL DEFAULT 0.000,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `createdById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `inventory_items`
--

INSERT INTO `inventory_items` (`id`, `name`, `unit`, `currentStock`, `minimumStock`, `isActive`, `createdById`, `createdAt`, `updatedAt`) VALUES
('cmx7bepdf000il0pivx8nh530', 'Pakan pelet a', 'grams', 1000.000, 1000.000, 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-03 08:50:52.275', '2026-12-03 09:12:10.933');

-- --------------------------------------------------------

--
-- Table structure for table `inventory_movements`
--

CREATE TABLE `inventory_movements` (
  `id` varchar(30) NOT NULL,
  `itemId` varchar(30) NOT NULL,
  `activityId` varchar(30) DEFAULT NULL,
  `feederExecutionId` varchar(30) DEFAULT NULL,
  `direction` enum('IN','OUT') NOT NULL,
  `source` enum('MANUAL','FEEDER','CORRECTION') NOT NULL DEFAULT 'MANUAL',
  `quantity` decimal(14,3) NOT NULL,
  `unitSnapshot` varchar(30) NOT NULL,
  `balanceAfter` decimal(14,3) DEFAULT NULL,
  `note` text DEFAULT NULL,
  `idempotencyKey` varchar(191) DEFAULT NULL,
  `occurredAt` datetime(3) NOT NULL,
  `createdById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `balanceBefore` decimal(14,3) DEFAULT NULL,
  `correctionReason` text DEFAULT NULL,
  `reversalOfId` varchar(30) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `inventory_movements`
--

INSERT INTO `inventory_movements` (`id`, `itemId`, `activityId`, `feederExecutionId`, `direction`, `source`, `quantity`, `unitSnapshot`, `balanceAfter`, `note`, `idempotencyKey`, `occurredAt`, `createdById`, `createdAt`, `balanceBefore`, `correctionReason`, `reversalOfId`) VALUES
('cmx7c63zr000wl0piq8qimfts', 'cmx7bepdf000il0pivx8nh530', 'cmx7c63zh000tl0pitoil4lzw', NULL, 'IN', 'MANUAL', 1000.000, 'grams', 1000.000, NULL, NULL, '2026-12-03 09:10:00.000', 'cmwykikeg0000ngpi8mr9d7ga', '2026-12-03 09:12:10.935', 0.000, NULL, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `operational_activities`
--

CREATE TABLE `operational_activities` (
  `id` varchar(30) NOT NULL,
  `pondId` varchar(30) NOT NULL,
  `reminderEventId` varchar(30) DEFAULT NULL,
  `title` varchar(150) NOT NULL,
  `activityType` enum('FEEDING','WATER_CHANGE','WATER_ADDITION','AERATOR_USE','POND_CLEANING','WATER_QUALITY_CHECK','PROBIOTIC_TREATMENT','FOLLOW_UP','INVENTORY_ADJUSTMENT','OTHER') NOT NULL,
  `source` enum('MANUAL','AUTOMATIC') NOT NULL DEFAULT 'MANUAL',
  `status` enum('TODO','IN_PROGRESS','COMPLETED') NOT NULL DEFAULT 'COMPLETED',
  `activityAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `instruction` text DEFAULT NULL,
  `description` text DEFAULT NULL,
  `assignedToId` varchar(30) DEFAULT NULL,
  `performedById` varchar(30) DEFAULT NULL,
  `performedAt` datetime(3) DEFAULT NULL,
  `actionTaken` text DEFAULT NULL,
  `result` text DEFAULT NULL,
  `errorMessage` text DEFAULT NULL,
  `createdById` varchar(30) NOT NULL,
  `completedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL,
  `iterationNumber` int(11) DEFAULT NULL,
  `responsibleDeviceId` varchar(30) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `operational_activities`
--

INSERT INTO `operational_activities` (`id`, `pondId`, `reminderEventId`, `title`, `activityType`, `source`, `status`, `activityAt`, `instruction`, `description`, `assignedToId`, `performedById`, `performedAt`, `actionTaken`, `result`, `errorMessage`, `createdById`, `completedAt`, `createdAt`, `updatedAt`, `iterationNumber`, `responsibleDeviceId`) VALUES
('cmx60scde0007s0piqmq5qu5s', 'cmx5zfjdn0003j8pi8t95fpj4', 'cmx5zk4t2000nj8pii3q55x1z', 'Tindak Lanjut Pengingat', 'FOLLOW_UP', 'MANUAL', 'COMPLETED', '2026-12-02 11:05:00.000', 'cobain', 'Kondisi aturan \"Pausnya loncat\" terpenuhi. Jam: 17:31', NULL, 'cmx5gzsch000urspi9kx232qr', '2026-12-02 11:05:00.000', NULL, NULL, NULL, 'cmx5gzsch000urspi9kx232qr', '2026-12-02 11:05:00.000', '2026-12-02 11:05:46.658', '2026-12-02 11:05:46.658', NULL, NULL),
('cmx7c63zh000tl0pitoil4lzw', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, 'Update stok pakan', 'FEEDING', 'MANUAL', 'COMPLETED', '2026-12-03 09:10:00.000', 'makanan expired bulan sekian', NULL, NULL, 'cmx5gzsch000urspi9kx232qr', '2026-12-03 09:10:00.000', NULL, NULL, NULL, 'cmwykikeg0000ngpi8mr9d7ga', '2026-12-03 09:11:00.000', '2026-12-03 09:12:10.925', '2026-12-03 09:12:10.925', NULL, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `password_reset_tokens`
--

CREATE TABLE `password_reset_tokens` (
  `id` varchar(30) NOT NULL,
  `userId` varchar(30) NOT NULL,
  `tokenHash` varchar(191) NOT NULL,
  `expiresAt` datetime(3) NOT NULL,
  `usedAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `ponds`
--

CREATE TABLE `ponds` (
  `id` varchar(30) NOT NULL,
  `name` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `createdById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL,
  `phMinimum` decimal(5,2) NOT NULL DEFAULT 6.50,
  `phMaximum` decimal(5,2) NOT NULL DEFAULT 8.50,
  `temperatureMinimum` decimal(5,2) NOT NULL DEFAULT 28.00,
  `temperatureMaximum` decimal(5,2) NOT NULL DEFAULT 31.00,
  `tdsMinimum` decimal(5,2) NOT NULL DEFAULT 6.00,
  `tdsMaximum` decimal(5,2) NOT NULL DEFAULT 8.00
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `ponds`
--

INSERT INTO `ponds` (`id`, `name`, `description`, `isActive`, `createdById`, `createdAt`, `updatedAt`, `phMinimum`, `phMaximum`, `temperatureMinimum`, `temperatureMaximum`, `tdsMinimum`, `tdsMaximum`) VALUES
('cmx5zfjdn0003j8pi8t95fpj4', 'Kolam 1', 'Ikan Paus', 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-02 10:27:49.595', '2026-12-03 09:08:20.613', 6.50, 8.50, 6.50, 7.50, 6.50, 8.30),
('cmx79mca30002l0pi6vtbsh10', 'Kolam 2', 'Ikan duyung', 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-03 08:00:49.324', '2026-12-03 08:02:04.893', 6.50, 8.50, 6.50, 7.50, 6.50, 8.30);

-- --------------------------------------------------------

--
-- Table structure for table `push_subscriptions`
--

CREATE TABLE `push_subscriptions` (
  `id` varchar(191) NOT NULL,
  `userId` varchar(191) NOT NULL,
  `endpoint` text NOT NULL,
  `endpointHash` char(64) NOT NULL,
  `p256dh` varchar(255) NOT NULL,
  `auth` varchar(255) NOT NULL,
  `userAgent` text DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `push_subscriptions`
--

INSERT INTO `push_subscriptions` (`id`, `userId`, `endpoint`, `endpointHash`, `p256dh`, `auth`, `userAgent`, `createdAt`, `updatedAt`) VALUES
('cmx5zf6u30002j8piqfb833c0', 'cmwykikeg0000ngpi8mr9d7ga', 'https://fcm.googleapis.com/fcm/send/e1buXHgeznU:APA91bEbc6R55pQoZlJVDBLeX6B13loGDI1d7Uqv0fRVvEu3Zb2tLFATGIv1ONluNR64CaDUEdutHWLDDSVkHYBdlplxqWGRkglXIykjLLGbaSHmh-uqx0I4msB3dEVycMRkAl-eII7q', '8d25087b1ed3427e0300cd3c287772a75efe0073b8d2a3e329358ac86f6085f2', 'BKtX8heM2ua9i9gDzzHZ_VQ8shYiDITAUZ3GYVpZ5yoPbyHhasT9Krx2Iv3ATiVhRhkuWsOdCgWF0BRkUTWMnNg', '_v209MDknpm43L_yUtzPjg', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36', '2026-12-02 10:27:33.340', '2026-12-06 11:51:06.635'),
('cmx5zhdr1000bj8pi6sapk88a', 'cmx5gzsch000urspi9kx232qr', 'https://wns2-pn1p.notify.windows.com/w/?token=BQYAAABDJvO5dO2KYDXjaFpyG3CVCsZekxGf9UA%2b5LVyZCMMfs6CV31yiZm3jLqwYwoChLMGwRYfBFo5m4EOBCQq5dEzYEOtU%2fYY1%2fx417JkKFbYzS0RHP95eK1mgMKYzkNxF2XSehQK%2bfYdfdgaK%2b3VjOkb%2bxE%2b2BwTjJP9US8spQPz7gU%2bLyxTbNnhSe%2bcfuiIYuFisbzPWbyCmm7%2fE1AJgaslNQv%2b%2b%2bgpAvY%2btCApcZ62Jwj7P897aUaeVGI%2bkXKYthCEOI863KFJKKUxztL%2b3QCfcE6I%2bUmV6ZevWsAkSgPNYr4D5XQ%2bW48HNpR%2bjX34QdI%3d', '875e903a1bfecd2e464faa150aacac88f2df3596eeac380859ace4024e5fddb5', 'BLZFB5FUhuzObaAgHa_epGxXo6p11lTL_iSJyvmbo1cv1KjYU1Dfhpe-dCP9gdBlQcVlnWkHr9zdcp5ED2hNBII', 'ZVsWd5jPXwr49jibrR94wg', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0', '2026-12-02 10:29:15.613', '2026-12-03 09:20:15.025'),
('cmx5zii3g000gj8pi3ztlqngn', 'cmx5gzsch000urspi9kx232qr', 'https://fcm.googleapis.com/fcm/send/dPUOalnmKS8:APA91bGGYfUvCZ6DLWOX4J4gaxhH4dOzal3502-JGRNW9HtAJ6lTEGs7IgknrDCIDRao-0qrm89UdUsrrvXP38-9VCLWHYhkflFt1opmA5k_IctEbPi2-BlzRSSlA0K-ljQclPJ-Ndvv', '60d18cae371228062fdd9b1f38847fb54eb524cf2906b8a279f95012d45db60d', 'BNp8GZViiMijULY4s5U-w161Rdr4t_IcBVTBOhuHSLQTtgbIl5D55AMHQh5MvLhajjQQeZTFcoowNlhCcLLuHDo', 'Dt6-EKAfk2rWSyrld1tBDA', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36', '2026-12-02 10:30:07.900', '2026-12-02 12:09:33.228');

-- --------------------------------------------------------

--
-- Table structure for table `reminder_conditions`
--

CREATE TABLE `reminder_conditions` (
  `id` varchar(30) NOT NULL,
  `groupId` varchar(30) NOT NULL,
  `source` enum('WATER_QUALITY','DEVICE_TELEMETRY') NOT NULL,
  `parameter` enum('PH','TEMPERATURE','TDS') DEFAULT NULL,
  `deviceId` varchar(30) DEFAULT NULL,
  `metricKey` varchar(100) NOT NULL,
  `operator` enum('LT','LTE','GT','GTE','EQ','NEQ','BETWEEN','OUTSIDE_RANGE') NOT NULL,
  `value` decimal(14,4) NOT NULL,
  `upperValue` decimal(14,4) DEFAULT NULL,
  `unit` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `reminder_conditions`
--

INSERT INTO `reminder_conditions` (`id`, `groupId`, `source`, `parameter`, `deviceId`, `metricKey`, `operator`, `value`, `upperValue`, `unit`, `createdAt`, `updatedAt`) VALUES
('cmx5zjdjw000lj8piaurv3oxf', 'cmx5zjdjv000kj8pila6gu8br', 'DEVICE_TELEMETRY', NULL, NULL, 'SCHEDULE_WEEKLY', 'EQ', 1051.0000, 3.0000, 'WIB', '2026-12-02 10:30:48.665', '2026-12-02 10:30:48.665'),
('cmx60vsq70005fopi6molv3db', 'cmx60vsq50004fopi3fd7bqx5', 'DEVICE_TELEMETRY', NULL, NULL, 'SCHEDULE_MONTHLY', 'EQ', 1089.0000, 2.0000, 'WIB', '2026-12-02 11:08:27.819', '2026-12-02 11:08:27.819'),
('cmx62uyt90001xgpi84ubq1sm', 'cmx62uyt80000xgpizbn9unts', 'DEVICE_TELEMETRY', NULL, NULL, 'SCHEDULE_DAILY', 'EQ', 1144.0000, NULL, 'WIB', '2026-12-02 12:03:48.284', '2026-12-02 12:03:48.284'),
('cmx7delzt00027cpiz2p1o2f1', 'cmx7delzt00017cpi4zlhq3ug', 'DEVICE_TELEMETRY', NULL, NULL, 'SCHEDULE_DAILY', 'EQ', 1007.0000, NULL, 'WIB', '2026-12-03 09:46:47.128', '2026-12-03 09:46:47.128');

-- --------------------------------------------------------

--
-- Table structure for table `reminder_condition_groups`
--

CREATE TABLE `reminder_condition_groups` (
  `id` varchar(30) NOT NULL,
  `ruleId` varchar(30) NOT NULL,
  `label` varchar(100) DEFAULT NULL,
  `groupOrder` int(11) NOT NULL,
  `logicOperator` enum('AND','OR') NOT NULL DEFAULT 'AND',
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `reminder_condition_groups`
--

INSERT INTO `reminder_condition_groups` (`id`, `ruleId`, `label`, `groupOrder`, `logicOperator`, `createdAt`, `updatedAt`) VALUES
('cmx5zjdjv000kj8pila6gu8br', 'cmx5zgxjt0005j8pi9nh74qbf', 'Grup 1', 1, 'AND', '2026-12-02 10:30:48.665', '2026-12-02 10:30:48.665'),
('cmx60vsq50004fopi3fd7bqx5', 'cmx60vsq30003fopi911n2vis', 'Grup 1', 1, 'AND', '2026-12-02 11:08:27.819', '2026-12-02 11:08:27.819'),
('cmx62uyt80000xgpizbn9unts', 'cmx62181x0000ospi4pnucmmc', 'Grup 1', 1, 'AND', '2026-12-02 12:03:48.284', '2026-12-02 12:03:48.284'),
('cmx7delzt00017cpi4zlhq3ug', 'cmx60oi4i0000s0pijgk7fg6k', 'Grup 1', 1, 'AND', '2026-12-03 09:46:47.128', '2026-12-03 09:46:47.128');

-- --------------------------------------------------------

--
-- Table structure for table `reminder_events`
--

CREATE TABLE `reminder_events` (
  `id` varchar(30) NOT NULL,
  `eventKey` varchar(191) NOT NULL,
  `ruleId` varchar(30) NOT NULL,
  `triggerType` enum('WATER_QUALITY','DEVICE_METRIC','MAINTENANCE_SCHEDULE','INVENTORY_LOW') NOT NULL,
  `pondId` varchar(30) DEFAULT NULL,
  `triggerItemId` varchar(30) DEFAULT NULL,
  `triggerItemNameSnapshot` varchar(120) DEFAULT NULL,
  `parameter` enum('PH','TEMPERATURE','TDS') DEFAULT NULL,
  `observedValue` decimal(12,4) DEFAULT NULL,
  `minimumValueSnapshot` decimal(12,4) DEFAULT NULL,
  `maximumValueSnapshot` decimal(12,4) DEFAULT NULL,
  `inventoryStockSnapshot` decimal(14,3) DEFAULT NULL,
  `inventoryMinimumSnapshot` decimal(14,3) DEFAULT NULL,
  `inventoryUnitSnapshot` varchar(30) DEFAULT NULL,
  `maintenanceTaskSnapshot` varchar(191) DEFAULT NULL,
  `actionModeSnapshot` enum('MANUAL','AUTOMATIC','BOTH') NOT NULL DEFAULT 'MANUAL',
  `feederDeviceIdSnapshot` varchar(30) DEFAULT NULL,
  `feederDeviceCodeSnapshot` varchar(100) DEFAULT NULL,
  `feederDeviceNameSnapshot` varchar(100) DEFAULT NULL,
  `feedItemIdSnapshot` varchar(30) DEFAULT NULL,
  `feedItemNameSnapshot` varchar(120) DEFAULT NULL,
  `feedItemUnitSnapshot` varchar(30) DEFAULT NULL,
  `throwCountSnapshot` int(11) DEFAULT NULL,
  `doseGramsSnapshot` decimal(12,3) DEFAULT NULL,
  `reason` text NOT NULL,
  `occurredAt` datetime(3) NOT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `assignedToNameSnapshot` varchar(120) DEFAULT NULL,
  `instructionSnapshot` text DEFAULT NULL,
  `sourceDeviceMetricReadingId` varchar(30) DEFAULT NULL,
  `sourceWaterReadingId` varchar(30) DEFAULT NULL,
  `triggerConditionSnapshot` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`triggerConditionSnapshot`))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `reminder_events`
--

INSERT INTO `reminder_events` (`id`, `eventKey`, `ruleId`, `triggerType`, `pondId`, `triggerItemId`, `triggerItemNameSnapshot`, `parameter`, `observedValue`, `minimumValueSnapshot`, `maximumValueSnapshot`, `inventoryStockSnapshot`, `inventoryMinimumSnapshot`, `inventoryUnitSnapshot`, `maintenanceTaskSnapshot`, `actionModeSnapshot`, `feederDeviceIdSnapshot`, `feederDeviceCodeSnapshot`, `feederDeviceNameSnapshot`, `feedItemIdSnapshot`, `feedItemNameSnapshot`, `feedItemUnitSnapshot`, `throwCountSnapshot`, `doseGramsSnapshot`, `reason`, `occurredAt`, `createdAt`, `assignedToNameSnapshot`, `instructionSnapshot`, `sourceDeviceMetricReadingId`, `sourceWaterReadingId`, `triggerConditionSnapshot`) VALUES
('cmx5zhk9d000cj8pitjln7bhu', 'TIME_RULE:cmx5zgxjt0005j8pi9nh74qbf:2026-12-02T17-29', 'cmx5zgxjt0005j8pi9nh74qbf', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Kondisi aturan \"Pausnya loncat\" terpenuhi. Jam: 17:29', '2026-12-02 10:29:23.969', '2026-12-02 10:29:24.049', 'Fadil Bismillah', 'cobain', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1049,\"upperThreshold\":3,\"observedValue\":1049,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-02T10:29:23.969Z:SCHEDULE_WEEKLY\",\"matched\":true}]}]}'),
('cmx5zk4t2000nj8pii3q55x1z', 'TIME_RULE:cmx5zgxjt0005j8pi9nh74qbf:2026-12-02T17-31', 'cmx5zgxjt0005j8pi9nh74qbf', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Kondisi aturan \"Pausnya loncat\" terpenuhi. Jam: 17:31', '2026-12-02 10:31:23.983', '2026-12-02 10:31:23.990', 'Fadil Bismillah', 'cobain', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1051,\"upperThreshold\":3,\"observedValue\":1051,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-02T10:31:23.983Z:SCHEDULE_WEEKLY\",\"matched\":true}]}]}'),
('cmx6116fx0003kspizc7knmxb', 'TIME_RULE:cmx60oi4i0000s0pijgk7fg6k:2026-12-02T18-12', 'cmx60oi4i0000s0pijgk7fg6k', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Kondisi aturan \"Ikannya lahiran\" terpenuhi. Jam: 18:12', '2026-12-02 11:12:38.862', '2026-12-02 11:12:38.877', 'Fadil Bismillah', 'anaknya lahir woi', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1092,\"upperThreshold\":null,\"observedValue\":1092,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-02T11:12:38.862Z:SCHEDULE_DAILY\",\"matched\":true}]}]}'),
('cmx623v8e0004ospizxjsn70t', 'TIME_RULE:cmx62181x0000ospi4pnucmmc:2026-12-02T18-42', 'cmx62181x0000ospi4pnucmmc', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Kondisi aturan \"Ikannya nangis di prank\" terpenuhi. Jam: 18:42', '2026-12-02 11:42:43.913', '2026-12-02 11:42:43.934', 'Fadil Bismillah', 'Tunggu', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1122,\"upperThreshold\":null,\"observedValue\":1122,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-02T11:42:43.913Z:SCHEDULE_DAILY\",\"matched\":true}]}]}'),
('cmx62jats000aospia5bslod4', 'TIME_RULE:cmx60oi4i0000s0pijgk7fg6k:2026-12-02T18-54', 'cmx60oi4i0000s0pijgk7fg6k', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Kondisi aturan \"Ikannya lahiran\" terpenuhi. Jam: 18:54', '2026-12-02 11:54:43.976', '2026-12-02 11:54:43.984', 'Fadil bukan Ikan', 'anaknya lahir woi', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1134,\"upperThreshold\":null,\"observedValue\":1134,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-02T11:54:43.976Z:SCHEDULE_DAILY\",\"matched\":true}]}]}'),
('cmx62mdoq0003qkping4s72as', 'TIME_RULE:cmx62181x0000ospi4pnucmmc:2026-12-02T18-57', 'cmx62181x0000ospi4pnucmmc', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Ikannya nangis di prank\"Jam: 18:57', '2026-12-02 11:57:07.637', '2026-12-02 11:57:07.658', 'Fadil bukan Ikan', 'Tunggu', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1137,\"upperThreshold\":null,\"observedValue\":1137,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-02T11:57:07.637Z:SCHEDULE_DAILY\",\"matched\":true}]}]}'),
('cmx62vlrq0003xgpicydymdfw', 'TIME_RULE:cmx62181x0000ospi4pnucmmc:2026-12-02T19-04', 'cmx62181x0000ospi4pnucmmc', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Kolam 1 - Ikannya nangis di prank. Jam: 19:04', '2026-12-02 12:04:18.016', '2026-12-02 12:04:18.038', 'Fadil bukan Ikan', 'Tunggu', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1144,\"upperThreshold\":null,\"observedValue\":1144,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-02T12:04:18.016Z:SCHEDULE_DAILY\",\"matched\":true}]}]}'),
('cmx7aq50q000fl0pixif3zmt9', 'DEVICE_OFFLINE:cmx79mrfy0004l0piiq850wpm:1796284897800', 'cmx7aq50m000el0pinqhlr6pw', 'DEVICE_METRIC', 'cmx79mca30002l0pi6vtbsh10', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Auto Feeder Kolam 02 (FEEDER-KOLAM-02) offline', 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Auto Feeder Kolam 02 (FEEDER-KOLAM-02) di Kolam 2 tidak mengirim heartbeat. Periksa daya dan koneksi perangkat.', '2026-12-03 08:31:46.067', '2026-12-03 08:31:46.154', NULL, 'Periksa daya dan koneksi perangkat, lalu pastikan perangkat mengirim heartbeat kembali.', NULL, NULL, '{\"kind\":\"DEVICE_OFFLINE\",\"deviceId\":\"cmx79mrfy0004l0piiq850wpm\",\"deviceCode\":\"FEEDER-KOLAM-02\",\"deviceName\":\"Auto Feeder Kolam 02\",\"pondId\":\"cmx79mca30002l0pi6vtbsh10\",\"lastSeenAt\":1796284897800,\"offlineDetectedAt\":1796286706067,\"offlineReason\":\"HEARTBEAT_TIMEOUT\"}'),
('cmx7bepdp000kl0pir0ulgr9l', 'INVENTORY_LOW:cmx7bepdf000il0pivx8nh530:INITIAL', 'cmx7bepdk000jl0pij0e7p5h7', 'INVENTORY_LOW', NULL, 'cmx7bepdf000il0pivx8nh530', 'Pakan pelet a', NULL, NULL, NULL, NULL, 0.000, 1000.000, 'grams', NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Stok Pakan pelet a tersisa 0 grams, mencapai atau berada di bawah batas minimum 1000 grams.', '2026-12-03 08:50:52.283', '2026-12-03 08:50:52.285', NULL, 'Stok Pakan pelet a telah mencapai atau berada di bawah batas minimum. Lakukan pemeriksaan dan pengadaan barang.', NULL, NULL, NULL),
('cmx7deyt700047cpi5mc35ab7', 'TIME_RULE:cmx60oi4i0000s0pijgk7fg6k:2026-12-03T16-47', 'cmx60oi4i0000s0pijgk7fg6k', 'MAINTENANCE_SCHEDULE', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'Kolam 1 - Ikannya lahiran. Jam: 16:47', '2026-12-03 09:47:03.728', '2026-12-03 09:47:03.739', 'Fadil bukan Ikan', 'anaknya lahir woi', NULL, NULL, '{\"logicBetweenGroups\":\"AND\",\"groups\":[{\"label\":\"Grup 1\",\"logicOperator\":\"AND\",\"matched\":true,\"conditions\":[{\"label\":\"Jam\",\"source\":\"DEVICE_TELEMETRY\",\"operator\":\"EQ\",\"threshold\":1007,\"upperThreshold\":null,\"observedValue\":1007,\"unit\":\"WIB\",\"readingId\":\"CLOCK:2026-12-03T09:47:03.728Z:SCHEDULE_DAILY\",\"matched\":true}]}]}');

-- --------------------------------------------------------

--
-- Table structure for table `reminder_recipients`
--

CREATE TABLE `reminder_recipients` (
  `id` varchar(30) NOT NULL,
  `eventId` varchar(30) NOT NULL,
  `userId` varchar(30) NOT NULL,
  `readAt` datetime(3) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `reminder_recipients`
--

INSERT INTO `reminder_recipients` (`id`, `eventId`, `userId`, `readAt`, `createdAt`) VALUES
('cmx5zhk9k000dj8pi25hdm65a', 'cmx5zhk9d000cj8pitjln7bhu', 'cmx5gzsch000urspi9kx232qr', NULL, '2026-12-02 10:29:24.056'),
('cmx5zk4te000oj8piv4501g0l', 'cmx5zk4t2000nj8pii3q55x1z', 'cmx5gzsch000urspi9kx232qr', '2026-12-02 11:03:51.227', '2026-12-02 10:31:24.002'),
('cmx6116g50004kspi9gr89mcr', 'cmx6116fx0003kspizc7knmxb', 'cmx5gzsch000urspi9kx232qr', NULL, '2026-12-02 11:12:38.885'),
('cmx623v8n0005ospimimnkmm9', 'cmx623v8e0004ospizxjsn70t', 'cmx5gzsch000urspi9kx232qr', NULL, '2026-12-02 11:42:43.943'),
('cmx62jatv000bospiy568kc9f', 'cmx62jats000aospia5bslod4', 'cmx5gzsch000urspi9kx232qr', NULL, '2026-12-02 11:54:43.987'),
('cmx62mdp00004qkpi7c8lr40e', 'cmx62mdoq0003qkping4s72as', 'cmx5gzsch000urspi9kx232qr', '2026-12-02 12:08:46.356', '2026-12-02 11:57:07.668'),
('cmx62vlrv0004xgpi3k9ui9wl', 'cmx62vlrq0003xgpicydymdfw', 'cmx5gzsch000urspi9kx232qr', '2026-12-02 12:08:44.920', '2026-12-02 12:04:18.043'),
('cmx7aq50v000gl0piqyd0c8to', 'cmx7aq50q000fl0pixif3zmt9', 'cmx5gzsch000urspi9kx232qr', NULL, '2026-12-03 08:31:46.159'),
('cmx7aq50v000hl0piyrobx6dk', 'cmx7aq50q000fl0pixif3zmt9', 'cmx79w8cs0009l0piy7827f4z', NULL, '2026-12-03 08:31:46.159'),
('cmx7bepdw000ll0pij0bzsrvj', 'cmx7bepdp000kl0pir0ulgr9l', 'cmx5gzsch000urspi9kx232qr', NULL, '2026-12-03 08:50:52.292'),
('cmx7bepdw000ml0piv6jsybn7', 'cmx7bepdp000kl0pir0ulgr9l', 'cmx79w8cs0009l0piy7827f4z', NULL, '2026-12-03 08:50:52.292'),
('cmx7deytb00057cpiawaavk1l', 'cmx7deyt700047cpi5mc35ab7', 'cmx5gzsch000urspi9kx232qr', NULL, '2026-12-03 09:47:03.743');

-- --------------------------------------------------------

--
-- Table structure for table `reminder_rules`
--

CREATE TABLE `reminder_rules` (
  `id` varchar(30) NOT NULL,
  `name` varchar(150) NOT NULL,
  `triggerType` enum('WATER_QUALITY','DEVICE_METRIC','MAINTENANCE_SCHEDULE','INVENTORY_LOW') NOT NULL,
  `pondId` varchar(30) DEFAULT NULL,
  `parameter` enum('PH','TEMPERATURE','TDS') DEFAULT NULL,
  `minimumValue` decimal(12,4) DEFAULT NULL,
  `maximumValue` decimal(12,4) DEFAULT NULL,
  `triggerItemId` varchar(30) DEFAULT NULL,
  `maintenanceTask` varchar(191) DEFAULT NULL,
  `scheduledAt` datetime(3) DEFAULT NULL,
  `repeatIntervalMinutes` int(11) DEFAULT NULL,
  `nextRunAt` datetime(3) DEFAULT NULL,
  `lastTriggeredAt` datetime(3) DEFAULT NULL,
  `actionMode` enum('MANUAL','AUTOMATIC','BOTH') NOT NULL DEFAULT 'MANUAL',
  `feederDeviceId` varchar(30) DEFAULT NULL,
  `feedItemId` varchar(30) DEFAULT NULL,
  `throwCount` int(11) DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `createdById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL,
  `assignedToId` varchar(30) DEFAULT NULL,
  `instruction` text DEFAULT NULL,
  `logicBetweenGroups` enum('AND','OR') NOT NULL DEFAULT 'AND',
  `plannedIterationCount` int(11) NOT NULL DEFAULT 1,
  `scheduleTimezone` varchar(64) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `reminder_rules`
--

INSERT INTO `reminder_rules` (`id`, `name`, `triggerType`, `pondId`, `parameter`, `minimumValue`, `maximumValue`, `triggerItemId`, `maintenanceTask`, `scheduledAt`, `repeatIntervalMinutes`, `nextRunAt`, `lastTriggeredAt`, `actionMode`, `feederDeviceId`, `feedItemId`, `throwCount`, `isActive`, `createdById`, `createdAt`, `updatedAt`, `assignedToId`, `instruction`, `logicBetweenGroups`, `plannedIterationCount`, `scheduleTimezone`) VALUES
('cmx5zgxjt0005j8pi9nh74qbf', 'Pausnya loncat', 'DEVICE_METRIC', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-02 10:28:54.617', '2026-12-02 10:30:48.665', 'cmx5gzsch000urspi9kx232qr', 'cobain', 'AND', 1, 'Asia/Jakarta'),
('cmx60oi4i0000s0pijgk7fg6k', 'Ikannya lahiran', 'DEVICE_METRIC', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-02 11:02:47.490', '2026-12-03 09:46:47.128', 'cmx5gzsch000urspi9kx232qr', 'anaknya lahir woi', 'AND', 1, 'Asia/Jakarta'),
('cmx60vsq30003fopi911n2vis', 'Ikannya nikah', 'DEVICE_METRIC', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-02 11:08:27.819', '2026-12-02 11:08:27.819', 'cmx5gzsch000urspi9kx232qr', 'test test', 'AND', 1, 'Asia/Jakarta'),
('cmx62181x0000ospi4pnucmmc', 'Ikannya nangis di prank', 'DEVICE_METRIC', 'cmx5zfjdn0003j8pi8t95fpj4', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-02 11:40:40.581', '2026-12-02 12:03:48.284', 'cmx5gzsch000urspi9kx232qr', 'Tunggu', 'AND', 1, 'Asia/Jakarta'),
('cmx7aq50m000el0pinqhlr6pw', 'Perangkat IoT terputus', 'DEVICE_METRIC', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, 0, NULL, '2026-12-03 08:31:46.150', '2026-12-03 08:31:46.150', NULL, 'Periksa daya dan koneksi perangkat IoT yang terputus.', 'AND', 1, NULL),
('cmx7bepdk000jl0pij0e7p5h7', 'Stok Minimum: Pakan pelet a', 'INVENTORY_LOW', NULL, NULL, NULL, NULL, 'cmx7bepdf000il0pivx8nh530', NULL, NULL, NULL, NULL, NULL, 'MANUAL', NULL, NULL, NULL, 1, 'cmx5gzsch000urspi9kx232qr', '2026-12-03 08:50:52.280', '2026-12-03 08:50:52.280', NULL, 'Stok Pakan pelet a telah mencapai atau berada di bawah batas minimum. Lakukan pemeriksaan dan pengadaan barang.', 'AND', 1, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `reminder_rule_inventory_actions`
--

CREATE TABLE `reminder_rule_inventory_actions` (
  `id` varchar(30) NOT NULL,
  `ruleId` varchar(30) NOT NULL,
  `itemId` varchar(30) NOT NULL,
  `direction` enum('IN','OUT') NOT NULL,
  `quantity` decimal(14,3) NOT NULL,
  `unitSnapshot` varchar(30) NOT NULL,
  `note` text DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` varchar(30) NOT NULL,
  `name` varchar(120) NOT NULL,
  `email` varchar(191) NOT NULL,
  `phone` varchar(30) DEFAULT NULL,
  `passwordHash` varchar(255) NOT NULL,
  `role` enum('ADMIN','PENGELOLA') NOT NULL DEFAULT 'PENGELOLA',
  `isActive` tinyint(1) NOT NULL DEFAULT 1,
  `lastLoginAt` datetime(3) DEFAULT NULL,
  `createdById` varchar(30) DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL,
  `mustChangePassword` tinyint(1) NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `name`, `email`, `phone`, `passwordHash`, `role`, `isActive`, `lastLoginAt`, `createdById`, `createdAt`, `updatedAt`, `mustChangePassword`) VALUES
('cmwykikeg0000ngpi8mr9d7ga', 'SMART-POND Administrator', 'admin@smartpond.local', NULL, '$2b$12$frAzCizmk3maU/rvIIApAO/X4QNfhW6ZJGggC22rTR.YwQUFsZHO2', 'ADMIN', 1, '2026-12-03 09:09:21.411', NULL, '2026-11-27 05:55:53.417', '2026-12-03 09:09:21.414', 0),
('cmx5gzsch000urspi9kx232qr', 'Fadil bukan Ikan', 'fadil@gmail.com', '089606230316', '$2b$12$715GS7DIhHCtMrC4IfZnF.gTUzG.TRUYzcG2fdULgo/MNxErruJ5K', 'PENGELOLA', 1, '2026-12-02 12:19:44.657', NULL, '2026-12-02 01:51:41.633', '2026-12-02 12:19:44.676', 0),
('cmx79w8cs0009l0piy7827f4z', 'Ivan Saleh Guswanto', 'ivansalehguswanto@gmail.com', '098787676564', '$2b$12$RR/IaHkWmVtSOMfy8aqwh.rqINKr49R2uGnrm3ajH2jOLFjHV9Uf.', 'PENGELOLA', 1, '2026-12-03 08:09:26.659', 'cmwykikeg0000ngpi8mr9d7ga', '2026-12-03 08:08:30.796', '2026-12-03 08:10:10.105', 0);

-- --------------------------------------------------------

--
-- Table structure for table `user_sessions`
--

CREATE TABLE `user_sessions` (
  `id` varchar(30) NOT NULL,
  `userId` varchar(30) NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` datetime(3) NOT NULL,
  `revokedAt` datetime(3) DEFAULT NULL,
  `lastUsedAt` datetime(3) DEFAULT NULL,
  `ipAddress` varchar(45) DEFAULT NULL,
  `userAgent` text DEFAULT NULL,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `user_sessions`
--

INSERT INTO `user_sessions` (`id`, `userId`, `tokenHash`, `expiresAt`, `revokedAt`, `lastUsedAt`, `ipAddress`, `userAgent`, `createdAt`) VALUES
('cmx5zf6d70000j8pii4p8q2p6', 'cmx5gzsch000urspi9kx232qr', '6d7393872259279c7f6b2184983c9283d081ad996402d0091d844720c07af223', '2026-12-09 10:27:32.722', '2026-12-03 09:09:17.169', '2026-12-02 10:27:32.722', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36', '2026-12-02 10:27:32.731'),
('cmx5zhcxv0009j8pi1vj6bmrb', 'cmx5gzsch000urspi9kx232qr', '3416acfcac33fba904d5610e046245afaac20ace4b6aa2224edc283e5915a2a7', '2026-12-09 10:29:14.561', NULL, '2026-12-02 10:29:14.561', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0', '2026-12-02 10:29:14.563'),
('cmx5ziho4000ej8pic3ckipli', 'cmx5gzsch000urspi9kx232qr', 'c28b07c54b8dbe0a21ae42f3759ef23740d4d0e5b21f37c988aceb46241cd40a', '2026-12-09 10:30:07.346', NULL, '2026-12-02 10:30:07.346', '36.88.54.90', 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Mobile Safari/537.36', '2026-12-02 10:30:07.348'),
('cmx60aci4000pj8pifpuzvm4z', 'cmx5gzsch000urspi9kx232qr', '080fc360a8d30f94cfaf5804ce5eec9987eed22d1caccf6a04a4ed7cd3a625ce', '2026-12-09 10:51:47.019', NULL, '2026-12-02 10:51:47.019', '36.88.54.90', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36', '2026-12-02 10:51:47.020'),
('cmx63fgrg0000hopicis0vzrn', 'cmx5gzsch000urspi9kx232qr', '7f361175be13949197981384fd09131b58fa1804058ccace458711143220354d', '2026-12-09 12:19:44.657', '2026-12-03 08:06:26.867', '2026-12-02 12:19:44.657', '36.95.77.242', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36', '2026-12-02 12:19:44.668'),
('cmx79u0d10007l0pik9kdrlc2', 'cmwykikeg0000ngpi8mr9d7ga', '6a85608c792270864d4b6c686d972e0816b41d2356e1010080ceff41cc8ba0eb', '2026-12-10 08:06:47.121', NULL, '2026-12-03 08:06:47.121', '114.8.213.14', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36', '2026-12-03 08:06:47.125'),
('cmx79xfgp000bl0pi96rdtrso', 'cmx79w8cs0009l0piy7827f4z', '201c9aa9949b4ab3ea9ef42faabe52b39c9347011cd20547ba49de6c72dca78a', '2026-12-10 08:09:26.659', NULL, '2026-12-03 08:09:26.659', '114.8.213.14', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0', '2026-12-03 08:09:26.665'),
('cmx7c2h6s000rl0pio47a647z', 'cmwykikeg0000ngpi8mr9d7ga', 'c82a7f7d8220ee44e474950477b17c22140890ac99c74f452a1a91c5688f44db', '2026-12-10 09:09:21.411', NULL, '2026-12-03 09:09:21.411', '::1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36', '2026-12-03 09:09:21.412');

-- --------------------------------------------------------

--
-- Table structure for table `water_quality_readings`
--

CREATE TABLE `water_quality_readings` (
  `id` varchar(30) NOT NULL,
  `pondId` varchar(30) NOT NULL,
  `deviceId` varchar(30) DEFAULT NULL,
  `parameter` enum('PH','TEMPERATURE','TDS') NOT NULL,
  `value` decimal(12,4) NOT NULL,
  `unit` varchar(20) NOT NULL,
  `measuredAt` datetime(3) NOT NULL,
  `receivedAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `externalEventId` varchar(191) DEFAULT NULL,
  `rawPayload` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`rawPayload`)),
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Table structure for table `_prisma_migrations`
--

CREATE TABLE `_prisma_migrations` (
  `id` varchar(36) NOT NULL,
  `checksum` varchar(64) NOT NULL,
  `finished_at` datetime(3) DEFAULT NULL,
  `migration_name` varchar(255) NOT NULL,
  `logs` text DEFAULT NULL,
  `rolled_back_at` datetime(3) DEFAULT NULL,
  `started_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `applied_steps_count` int(10) UNSIGNED NOT NULL DEFAULT 0
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `_prisma_migrations`
--

INSERT INTO `_prisma_migrations` (`id`, `checksum`, `finished_at`, `migration_name`, `logs`, `rolled_back_at`, `started_at`, `applied_steps_count`) VALUES
('1dfad143-b3ba-4ad7-993b-d63524db47f8', '0c1f801f9ed8f96805f3164cfaad6d109bf4b26f20def7343f348467e51c3a34', '2026-12-01 01:59:19.250', '20261201030000_fr7_iot_registration_presence', NULL, NULL, '2026-12-01 01:59:19.135', 1),
('4ddce1ad-5c92-4700-99e3-38e486140345', 'e132a193e2af05b7bb190d3d2753d3fdf18e1f2af98387b1123d46bfbb65434f', '2026-11-30 14:57:11.577', '20261130210000_finalize_two_roles', NULL, NULL, '2026-11-30 14:57:11.559', 1),
('51bca410-d798-4f54-89b1-b5d87b153d21', '5070935395ea9c51a5e22ac1f5596a112a67bef457146595ff669da2f6d0fec2', '2026-11-27 05:40:13.295', '20261127054012_complete_requirements', NULL, NULL, '2026-11-27 05:40:12.517', 1),
('6ffa4729-4e17-412a-a662-fd7cb94a01d7', 'b1547db3b345a6ccb14c586acff4308bdb6c80f421c175d51c5445c163a27434', '2026-11-28 18:18:08.383', '20261129010000_activity_form_ui_alignment', NULL, NULL, '2026-11-28 18:18:08.280', 1),
('76364ac8-c111-41d0-862a-c25265848147', '5d48ebd0c44769d6568c93a2846ba7e47036dbebcca2ed78722b9cc12fbbc333', '2026-11-28 18:46:23.113', '20261129020000_add_petugas_role', NULL, NULL, '2026-11-28 18:46:23.101', 1),
('927e0b2f-5757-420e-8cdf-f78673e3a919', '67d24666e3bd02a8adcf9f6081c3083531e1403bbfadcca8069473f11fa47259', NULL, '20261127060450_add_user_sessions', 'A migration failed to apply. New migrations cannot be applied before the error is recovered from. Read more about how to resolve migration issues in a production database: https://pris.ly/d/migrate-resolve\n\nMigration name: 20261127060450_add_user_sessions\n\nDatabase error code: 1005\n\nDatabase error:\nCan\'t create table `smart_pond_newest`.`feeder_executions` (errno: 121 \"Duplicate key on write or update\")\n\nPlease check the query number 5 from the migration file.\n\n   0: sql_schema_connector::apply_migration::apply_script\n           with migration_name=\"20261127060450_add_user_sessions\"\n             at schema-engine\\connectors\\sql-schema-connector\\src\\apply_migration.rs:113\n   1: schema_commands::commands::apply_migrations::Applying migration\n           with migration_name=\"20261127060450_add_user_sessions\"\n             at schema-engine\\commands\\src\\commands\\apply_migrations.rs:95\n   2: schema_core::state::ApplyMigrations\n             at schema-engine\\core\\src\\state.rs:255', '2026-11-27 07:51:36.259', '2026-11-27 06:04:50.372', 0),
('a4630dcd-889f-44a3-8394-ec10e3eb9736', '1c1b7b85cfae30da757c08e74897181e763429da66c9b3bc894331ff767cd4fa', '2026-12-01 00:53:05.209', '20261201020000_add_pond_default_water_thresholds', NULL, NULL, '2026-12-01 00:53:05.179', 1),
('a5280591-cee5-4e48-a7d5-30455da70485', '9d7e6902996691b6147d47b4acef0b690964043ddaa3cd62d88a36c48d42589e', '2026-11-30 21:55:39.666', '20261201010000_unique_activity_per_reminder', NULL, NULL, '2026-11-30 21:55:39.603', 1),
('ca16a2ad-445c-4a24-a740-4ce2daf747e2', '16e89413416ba360280739cc9f2b502023cb61738de366c290e5ac63fc9b73de', '2026-11-28 16:02:03.870', '20261127060450_add_user_sessions', '', NULL, '2026-11-28 16:02:03.870', 0),
('cdbb3dbe-8ab6-4ad9-87c4-85df38e8373e', 'ac85a915a163d6a01c1039e2368075c466059540abcf5ad711aedc0289f5d916', '2026-11-29 01:19:02.126', '20261129011902_remove_petugas_role', NULL, NULL, '2026-11-29 01:19:02.035', 1),
('ea1e0310-37b6-4616-a682-a50ee9bda537', '1d50c21cc5c0e1badcef3f5caf65eb41deb876ae927700d8e720aedef4e1a477', NULL, '20261201010000_unique_activity_per_reminder', 'A migration failed to apply. New migrations cannot be applied before the error is recovered from. Read more about how to resolve migration issues in a production database: https://pris.ly/d/migrate-resolve\n\nMigration name: 20261201010000_unique_activity_per_reminder\n\nDatabase error code: 1553\n\nDatabase error:\nCannot drop index \'operational_activities_reminderEventId_idx\': needed in a foreign key constraint\n\nPlease check the query number 1 from the migration file.\n\n   0: sql_schema_connector::apply_migration::apply_script\n           with migration_name=\"20261201010000_unique_activity_per_reminder\"\n             at schema-engine\\connectors\\sql-schema-connector\\src\\apply_migration.rs:113\n   1: schema_commands::commands::apply_migrations::Applying migration\n           with migration_name=\"20261201010000_unique_activity_per_reminder\"\n             at schema-engine\\commands\\src\\commands\\apply_migrations.rs:95\n   2: schema_core::state::ApplyMigrations\n             at schema-engine\\core\\src\\state.rs:255', '2026-11-30 21:55:35.561', '2026-11-30 21:52:21.748', 0),
('f08e734f-6f20-4923-8e67-4c18c07c3c16', '56bd2bed8e3aa8fb4fb857fafcb773550193207edc58d6f781352406ee8112d6', '2026-11-27 05:22:00.682', '20261127052155_init', NULL, NULL, '2026-11-27 05:21:55.702', 1);

--
-- Indexes for dumped tables
--

--
-- Indexes for table `activity_attachments`
--
ALTER TABLE `activity_attachments`
  ADD PRIMARY KEY (`id`),
  ADD KEY `activity_attachments_activityId_idx` (`activityId`),
  ADD KEY `activity_attachments_expenseId_idx` (`expenseId`),
  ADD KEY `activity_attachments_uploadedById_fkey` (`uploadedById`),
  ADD KEY `activity_attachments_inventoryMovementId_idx` (`inventoryMovementId`);

--
-- Indexes for table `activity_expenses`
--
ALTER TABLE `activity_expenses`
  ADD PRIMARY KEY (`id`),
  ADD KEY `activity_expenses_activityId_spentAt_idx` (`activityId`,`spentAt`),
  ADD KEY `activity_expenses_category_spentAt_idx` (`category`,`spentAt`);

--
-- Indexes for table `activity_status_histories`
--
ALTER TABLE `activity_status_histories`
  ADD PRIMARY KEY (`id`),
  ADD KEY `activity_status_histories_activityId_createdAt_idx` (`activityId`,`createdAt`),
  ADD KEY `activity_status_histories_changedById_fkey` (`changedById`);

--
-- Indexes for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `audit_logs_entityType_entityId_createdAt_idx` (`entityType`,`entityId`,`createdAt`),
  ADD KEY `audit_logs_actorId_createdAt_idx` (`actorId`,`createdAt`);

--
-- Indexes for table `devices`
--
ALTER TABLE `devices`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `devices_deviceCode_key` (`deviceCode`),
  ADD UNIQUE KEY `devices_tokenId_key` (`tokenId`),
  ADD UNIQUE KEY `devices_apiTokenHash_key` (`apiTokenHash`),
  ADD KEY `devices_pondId_isActive_idx` (`pondId`,`isActive`),
  ADD KEY `devices_type_isActive_idx` (`type`,`isActive`),
  ADD KEY `devices_createdById_fkey` (`createdById`),
  ADD KEY `devices_isOnline_lastSeenAt_idx` (`isOnline`,`lastSeenAt`);

--
-- Indexes for table `device_metric_readings`
--
ALTER TABLE `device_metric_readings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `device_metric_readings_externalEventId_key` (`externalEventId`),
  ADD KEY `device_metric_readings_pondId_metricKey_measuredAt_idx` (`pondId`,`metricKey`,`measuredAt`),
  ADD KEY `device_metric_readings_deviceId_measuredAt_idx` (`deviceId`,`measuredAt`);

--
-- Indexes for table `feeder_executions`
--
ALTER TABLE `feeder_executions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `feeder_executions_idempotencyKey_key` (`idempotencyKey`),
  ADD UNIQUE KEY `feeder_executions_reminderEventId_key` (`reminderEventId`),
  ADD UNIQUE KEY `feeder_executions_activityId_key` (`activityId`),
  ADD UNIQUE KEY `feeder_executions_externalExecutionId_key` (`externalExecutionId`),
  ADD KEY `feeder_executions_pondId_requestedAt_idx` (`pondId`,`requestedAt`),
  ADD KEY `feeder_executions_deviceId_requestedAt_idx` (`deviceId`,`requestedAt`),
  ADD KEY `feeder_executions_status_requestedAt_idx` (`status`,`requestedAt`),
  ADD KEY `feeder_executions_feedItemId_fkey` (`feedItemId`);

--
-- Indexes for table `inventory_items`
--
ALTER TABLE `inventory_items`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `inventory_items_name_key` (`name`),
  ADD KEY `inventory_items_isActive_name_idx` (`isActive`,`name`),
  ADD KEY `inventory_items_createdById_fkey` (`createdById`);

--
-- Indexes for table `inventory_movements`
--
ALTER TABLE `inventory_movements`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `inventory_movements_feederExecutionId_key` (`feederExecutionId`),
  ADD UNIQUE KEY `inventory_movements_idempotencyKey_key` (`idempotencyKey`),
  ADD UNIQUE KEY `inventory_movements_reversalOfId_key` (`reversalOfId`),
  ADD KEY `inventory_movements_itemId_occurredAt_idx` (`itemId`,`occurredAt`),
  ADD KEY `inventory_movements_activityId_idx` (`activityId`),
  ADD KEY `inventory_movements_source_occurredAt_idx` (`source`,`occurredAt`),
  ADD KEY `inventory_movements_createdById_createdAt_idx` (`createdById`,`createdAt`);

--
-- Indexes for table `operational_activities`
--
ALTER TABLE `operational_activities`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `operational_activities_reminderEventId_key` (`reminderEventId`),
  ADD KEY `operational_activities_pondId_activityAt_idx` (`pondId`,`activityAt`),
  ADD KEY `operational_activities_status_activityAt_idx` (`status`,`activityAt`),
  ADD KEY `operational_activities_activityType_activityAt_idx` (`activityType`,`activityAt`),
  ADD KEY `operational_activities_createdById_createdAt_idx` (`createdById`,`createdAt`),
  ADD KEY `operational_activities_assignedToId_status_idx` (`assignedToId`,`status`),
  ADD KEY `operational_activities_performedById_performedAt_idx` (`performedById`,`performedAt`),
  ADD KEY `operational_activities_responsibleDeviceId_idx` (`responsibleDeviceId`);

--
-- Indexes for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `password_reset_tokens_tokenHash_key` (`tokenHash`),
  ADD KEY `password_reset_tokens_userId_expiresAt_idx` (`userId`,`expiresAt`);

--
-- Indexes for table `ponds`
--
ALTER TABLE `ponds`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `ponds_name_key` (`name`),
  ADD KEY `ponds_isActive_name_idx` (`isActive`,`name`),
  ADD KEY `ponds_createdById_fkey` (`createdById`);

--
-- Indexes for table `push_subscriptions`
--
ALTER TABLE `push_subscriptions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `push_subscriptions_endpointHash_key` (`endpointHash`),
  ADD KEY `push_subscriptions_userId_idx` (`userId`);

--
-- Indexes for table `reminder_conditions`
--
ALTER TABLE `reminder_conditions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `reminder_conditions_groupId_idx` (`groupId`),
  ADD KEY `reminder_conditions_deviceId_metricKey_idx` (`deviceId`,`metricKey`),
  ADD KEY `reminder_conditions_source_parameter_idx` (`source`,`parameter`);

--
-- Indexes for table `reminder_condition_groups`
--
ALTER TABLE `reminder_condition_groups`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `reminder_condition_groups_ruleId_groupOrder_key` (`ruleId`,`groupOrder`),
  ADD KEY `reminder_condition_groups_ruleId_idx` (`ruleId`);

--
-- Indexes for table `reminder_events`
--
ALTER TABLE `reminder_events`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `reminder_events_eventKey_key` (`eventKey`),
  ADD KEY `reminder_events_triggerType_occurredAt_idx` (`triggerType`,`occurredAt`),
  ADD KEY `reminder_events_pondId_occurredAt_idx` (`pondId`,`occurredAt`),
  ADD KEY `reminder_events_ruleId_occurredAt_idx` (`ruleId`,`occurredAt`),
  ADD KEY `reminder_events_triggerItemId_occurredAt_idx` (`triggerItemId`,`occurredAt`),
  ADD KEY `reminder_events_sourceWaterReadingId_fkey` (`sourceWaterReadingId`),
  ADD KEY `reminder_events_sourceDeviceMetricReadingId_fkey` (`sourceDeviceMetricReadingId`);

--
-- Indexes for table `reminder_recipients`
--
ALTER TABLE `reminder_recipients`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `reminder_recipients_eventId_userId_key` (`eventId`,`userId`),
  ADD KEY `reminder_recipients_userId_readAt_createdAt_idx` (`userId`,`readAt`,`createdAt`);

--
-- Indexes for table `reminder_rules`
--
ALTER TABLE `reminder_rules`
  ADD PRIMARY KEY (`id`),
  ADD KEY `reminder_rules_triggerType_isActive_idx` (`triggerType`,`isActive`),
  ADD KEY `reminder_rules_pondId_isActive_idx` (`pondId`,`isActive`),
  ADD KEY `reminder_rules_triggerItemId_isActive_idx` (`triggerItemId`,`isActive`),
  ADD KEY `reminder_rules_nextRunAt_isActive_idx` (`nextRunAt`,`isActive`),
  ADD KEY `reminder_rules_feedItemId_fkey` (`feedItemId`),
  ADD KEY `reminder_rules_feederDeviceId_fkey` (`feederDeviceId`),
  ADD KEY `reminder_rules_createdById_fkey` (`createdById`),
  ADD KEY `reminder_rules_assignedToId_idx` (`assignedToId`);

--
-- Indexes for table `reminder_rule_inventory_actions`
--
ALTER TABLE `reminder_rule_inventory_actions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `reminder_rule_inventory_actions_ruleId_idx` (`ruleId`),
  ADD KEY `reminder_rule_inventory_actions_itemId_idx` (`itemId`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `users_email_key` (`email`),
  ADD KEY `users_role_isActive_idx` (`role`,`isActive`),
  ADD KEY `users_createdById_fkey` (`createdById`);

--
-- Indexes for table `user_sessions`
--
ALTER TABLE `user_sessions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `user_sessions_tokenHash_key` (`tokenHash`),
  ADD KEY `user_sessions_userId_revokedAt_idx` (`userId`,`revokedAt`),
  ADD KEY `user_sessions_expiresAt_idx` (`expiresAt`);

--
-- Indexes for table `water_quality_readings`
--
ALTER TABLE `water_quality_readings`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `water_quality_readings_externalEventId_key` (`externalEventId`),
  ADD KEY `water_quality_readings_pondId_parameter_measuredAt_idx` (`pondId`,`parameter`,`measuredAt`),
  ADD KEY `water_quality_readings_deviceId_measuredAt_idx` (`deviceId`,`measuredAt`),
  ADD KEY `water_quality_readings_receivedAt_idx` (`receivedAt`);

--
-- Indexes for table `_prisma_migrations`
--
ALTER TABLE `_prisma_migrations`
  ADD PRIMARY KEY (`id`);

--
-- Constraints for dumped tables
--

--
-- Constraints for table `activity_attachments`
--
ALTER TABLE `activity_attachments`
  ADD CONSTRAINT `activity_attachments_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `activity_attachments_expenseId_fkey` FOREIGN KEY (`expenseId`) REFERENCES `activity_expenses` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `activity_attachments_inventoryMovementId_fkey` FOREIGN KEY (`inventoryMovementId`) REFERENCES `inventory_movements` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `activity_attachments_uploadedById_fkey` FOREIGN KEY (`uploadedById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `activity_expenses`
--
ALTER TABLE `activity_expenses`
  ADD CONSTRAINT `activity_expenses_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities` (`id`) ON UPDATE CASCADE;

--
-- Constraints for table `activity_status_histories`
--
ALTER TABLE `activity_status_histories`
  ADD CONSTRAINT `activity_status_histories_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `activity_status_histories_changedById_fkey` FOREIGN KEY (`changedById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD CONSTRAINT `audit_logs_actorId_fkey` FOREIGN KEY (`actorId`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `devices`
--
ALTER TABLE `devices`
  ADD CONSTRAINT `devices_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `devices_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `device_metric_readings`
--
ALTER TABLE `device_metric_readings`
  ADD CONSTRAINT `device_metric_readings_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `device_metric_readings_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`) ON UPDATE CASCADE;

--
-- Constraints for table `feeder_executions`
--
ALTER TABLE `feeder_executions`
  ADD CONSTRAINT `feeder_executions_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `feeder_executions_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `feeder_executions_feedItemId_fkey` FOREIGN KEY (`feedItemId`) REFERENCES `inventory_items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `feeder_executions_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `feeder_executions_reminderEventId_fkey` FOREIGN KEY (`reminderEventId`) REFERENCES `reminder_events` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `inventory_items`
--
ALTER TABLE `inventory_items`
  ADD CONSTRAINT `inventory_items_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `inventory_movements`
--
ALTER TABLE `inventory_movements`
  ADD CONSTRAINT `inventory_movements_activityId_fkey` FOREIGN KEY (`activityId`) REFERENCES `operational_activities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `inventory_movements_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `inventory_movements_feederExecutionId_fkey` FOREIGN KEY (`feederExecutionId`) REFERENCES `feeder_executions` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `inventory_movements_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `inventory_items` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `inventory_movements_reversalOfId_fkey` FOREIGN KEY (`reversalOfId`) REFERENCES `inventory_movements` (`id`) ON UPDATE CASCADE;

--
-- Constraints for table `operational_activities`
--
ALTER TABLE `operational_activities`
  ADD CONSTRAINT `operational_activities_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `operational_activities_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `operational_activities_performedById_fkey` FOREIGN KEY (`performedById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `operational_activities_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `operational_activities_reminderEventId_fkey` FOREIGN KEY (`reminderEventId`) REFERENCES `reminder_events` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `operational_activities_responsibleDeviceId_fkey` FOREIGN KEY (`responsibleDeviceId`) REFERENCES `devices` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `password_reset_tokens`
--
ALTER TABLE `password_reset_tokens`
  ADD CONSTRAINT `password_reset_tokens_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `ponds`
--
ALTER TABLE `ponds`
  ADD CONSTRAINT `ponds_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `push_subscriptions`
--
ALTER TABLE `push_subscriptions`
  ADD CONSTRAINT `push_subscriptions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `reminder_conditions`
--
ALTER TABLE `reminder_conditions`
  ADD CONSTRAINT `reminder_conditions_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_conditions_groupId_fkey` FOREIGN KEY (`groupId`) REFERENCES `reminder_condition_groups` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `reminder_condition_groups`
--
ALTER TABLE `reminder_condition_groups`
  ADD CONSTRAINT `reminder_condition_groups_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `reminder_rules` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `reminder_events`
--
ALTER TABLE `reminder_events`
  ADD CONSTRAINT `reminder_events_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_events_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `reminder_rules` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_events_sourceDeviceMetricReadingId_fkey` FOREIGN KEY (`sourceDeviceMetricReadingId`) REFERENCES `device_metric_readings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_events_sourceWaterReadingId_fkey` FOREIGN KEY (`sourceWaterReadingId`) REFERENCES `water_quality_readings` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_events_triggerItemId_fkey` FOREIGN KEY (`triggerItemId`) REFERENCES `inventory_items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `reminder_recipients`
--
ALTER TABLE `reminder_recipients`
  ADD CONSTRAINT `reminder_recipients_eventId_fkey` FOREIGN KEY (`eventId`) REFERENCES `reminder_events` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_recipients_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `reminder_rules`
--
ALTER TABLE `reminder_rules`
  ADD CONSTRAINT `reminder_rules_assignedToId_fkey` FOREIGN KEY (`assignedToId`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_rules_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_rules_feedItemId_fkey` FOREIGN KEY (`feedItemId`) REFERENCES `inventory_items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_rules_feederDeviceId_fkey` FOREIGN KEY (`feederDeviceId`) REFERENCES `devices` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_rules_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_rules_triggerItemId_fkey` FOREIGN KEY (`triggerItemId`) REFERENCES `inventory_items` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `reminder_rule_inventory_actions`
--
ALTER TABLE `reminder_rule_inventory_actions`
  ADD CONSTRAINT `reminder_rule_inventory_actions_itemId_fkey` FOREIGN KEY (`itemId`) REFERENCES `inventory_items` (`id`) ON UPDATE CASCADE,
  ADD CONSTRAINT `reminder_rule_inventory_actions_ruleId_fkey` FOREIGN KEY (`ruleId`) REFERENCES `reminder_rules` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `users`
--
ALTER TABLE `users`
  ADD CONSTRAINT `users_createdById_fkey` FOREIGN KEY (`createdById`) REFERENCES `users` (`id`) ON DELETE SET NULL ON UPDATE CASCADE;

--
-- Constraints for table `user_sessions`
--
ALTER TABLE `user_sessions`
  ADD CONSTRAINT `user_sessions_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE CASCADE;

--
-- Constraints for table `water_quality_readings`
--
ALTER TABLE `water_quality_readings`
  ADD CONSTRAINT `water_quality_readings_deviceId_fkey` FOREIGN KEY (`deviceId`) REFERENCES `devices` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT `water_quality_readings_pondId_fkey` FOREIGN KEY (`pondId`) REFERENCES `ponds` (`id`) ON UPDATE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
