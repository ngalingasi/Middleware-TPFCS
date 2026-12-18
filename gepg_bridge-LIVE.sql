-- phpMyAdmin SQL Dump
-- version 5.2.1deb3
-- https://www.phpmyadmin.net/
--
-- Host: localhost:3306
-- Generation Time: Dec 18, 2026 at 03:34 PM
-- Server version: 8.0.46-0ubuntu0.24.04.6
-- PHP Version: 8.3.6

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `gepg_bridge`
--

-- --------------------------------------------------------

--
-- Table structure for table `activity_logs`
--

CREATE TABLE `activity_logs` (
  `id` int NOT NULL,
  `user_id` int DEFAULT NULL,
  `action` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `entity_type` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `entity_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `description` text COLLATE utf8mb4_general_ci,
  `ip_address` varchar(45) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_general_ci,
  `request_data` mediumtext COLLATE utf8mb4_general_ci,
  `response_data` mediumtext COLLATE utf8mb4_general_ci,
  `status` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `activity_logs`
--
-- --------------------------------------------------------

--
-- Table structure for table `alerts`
--

CREATE TABLE `alerts` (
  `id` bigint NOT NULL,
  `alert_key` varchar(100) NOT NULL,
  `severity` varchar(10) NOT NULL,
  `title` varchar(200) NOT NULL,
  `detail` text,
  `status` varchar(10) NOT NULL DEFAULT 'open',
  `opened_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `last_notified_at` datetime DEFAULT NULL,
  `notify_count` int NOT NULL DEFAULT '0',
  `resolved_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `api_keys`
--

CREATE TABLE `api_keys` (
  `id` int NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `billing_system_id` int DEFAULT NULL,
  `key_prefix` varchar(20) COLLATE utf8mb4_general_ci NOT NULL,
  `key_hash` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `status` enum('ACTIVE','DISABLED') COLLATE utf8mb4_general_ci DEFAULT 'ACTIVE',
  `created_by` int DEFAULT NULL,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `api_keys`
--

INSERT INTO `api_keys` (`id`, `name`, `billing_system_id`, `key_prefix`, `key_hash`, `status`, `created_by`, `last_used_at`, `created_at`, `updated_at`) VALUES
(58, 'CSMIS-Key', 63, 'gpg_live_1b39...d629', '47b8d1a53431a8a70bcc902b24cc9e2885cc0a8128f0246e3ffd810742f32e57', 'ACTIVE', 1, '2026-12-18 05:42:04', '2026-11-18 09:16:49', '2026-12-18 05:42:04');

-- --------------------------------------------------------

--
-- Table structure for table `api_logs`
--

CREATE TABLE `api_logs` (
  `id` int NOT NULL,
  `endpoint` varchar(191) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `method` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `request_body` text COLLATE utf8mb4_general_ci,
  `response_body` text COLLATE utf8mb4_general_ci,
  `status_code` int DEFAULT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_general_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `automation_settings`
--

CREATE TABLE `automation_settings` (
  `id` tinyint NOT NULL,
  `auto_recon_enabled` tinyint(1) NOT NULL DEFAULT '0',
  `auto_recon_time` char(5) NOT NULL DEFAULT '06:30',
  `auto_recon_retry_minutes` int NOT NULL DEFAULT '30',
  `auto_recon_max_tries` int NOT NULL DEFAULT '8',
  `alerts_enabled` tinyint(1) NOT NULL DEFAULT '0',
  `alert_gepg` tinyint(1) NOT NULL DEFAULT '1',
  `alert_events` tinyint(1) NOT NULL DEFAULT '1',
  `alert_recon` tinyint(1) NOT NULL DEFAULT '1',
  `alert_cert` tinyint(1) NOT NULL DEFAULT '1',
  `alert_cert_days` int NOT NULL DEFAULT '30',
  `updated_by` varchar(100) DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `automation_settings`
--

INSERT INTO `automation_settings` (`id`, `auto_recon_enabled`, `auto_recon_time`, `auto_recon_retry_minutes`, `auto_recon_max_tries`, `alerts_enabled`, `alert_gepg`, `alert_events`, `alert_recon`, `alert_cert`, `alert_cert_days`, `updated_by`, `updated_at`) VALUES
(1, 0, '06:30', 30, 8, 0, 1, 1, 1, 1, 30, NULL, '2026-12-02 05:01:38');

-- --------------------------------------------------------

--
-- Table structure for table `billing_systems`
--

CREATE TABLE `billing_systems` (
  `id` int NOT NULL,
  `code` varchar(12) COLLATE utf8mb4_general_ci NOT NULL,
  `name` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `contact` varchar(150) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `status` enum('ACTIVE','DISABLED') COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'ACTIVE',
  `callback_url` varchar(500) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `webhook_secret` text COLLATE utf8mb4_general_ci,
  `retry_window_hours` int NOT NULL DEFAULT '72',
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `billing_systems`
--

INSERT INTO `billing_systems` (`id`, `code`, `name`, `description`, `contact`, `status`, `callback_url`, `webhook_secret`, `retry_window_hours`, `created_by`, `created_at`, `updated_at`) VALUES
(63, 'CSMIS', 'CSMIS - System', 'Corporation sole management information system', 'mustaphakassam@gmail.com', 'ACTIVE', NULL, 'KNOL1OFxH1txoEfQp3cjcQwfLhLqRKcZ5oGDah0t3QoMLAs/4aHfsLDcugdK8OzKL0k/n5dPFHtPbFfy2iqXRUIcIu03CBYvTP3YHtMMXJtLhr1t7uES7eOYOWmzj0qb7UI=', 24, 1, '2026-11-18 08:19:55', '2026-11-18 08:19:55');

-- --------------------------------------------------------

--
-- Table structure for table `bills`
--

CREATE TABLE `bills` (
  `id` int NOT NULL,
  `bill_id` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `sub_sp_code` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `sp_sys_id` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `bill_amount` decimal(15,2) NOT NULL,
  `misc_amount` decimal(15,2) DEFAULT '0.00',
  `bill_expiry_date` datetime NOT NULL,
  `payer_id` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `cust_tin` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `cust_id_typ` varchar(5) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `cust_accnt` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `coll_cent_code` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payer_name` varchar(200) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payer_cell_num` varchar(12) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payer_email` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `generated_by` varchar(30) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `billing_system_id` int DEFAULT NULL,
  `external_ref` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `origin` varchar(10) COLLATE utf8mb4_general_ci NOT NULL DEFAULT 'api',
  `payer_sms_sent_at` datetime DEFAULT NULL,
  `bill_description` text COLLATE utf8mb4_general_ci,
  `currency` varchar(3) COLLATE utf8mb4_general_ci DEFAULT 'TZS',
  `bill_equiv_amount` decimal(15,2) DEFAULT NULL,
  `min_pay_amt` decimal(15,2) DEFAULT NULL,
  `exch_rate` decimal(15,2) DEFAULT NULL,
  `reminder_flag` tinyint(1) DEFAULT '1',
  `bill_pay_option` tinyint DEFAULT '1',
  `pay_plan` tinyint DEFAULT NULL,
  `pay_lim_typ` tinyint DEFAULT NULL,
  `pay_lim_amt` decimal(15,2) DEFAULT NULL,
  `coll_psp` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payment_control_number` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `status` enum('PENDING','APPROVED','REJECTED','PAID','CANCELLED','EXPIRED') COLLATE utf8mb4_general_ci DEFAULT 'PENDING',
  `transaction_status` varchar(2) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `transaction_status_code` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `transaction_status_desc` varchar(500) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `bill_items`
--

CREATE TABLE `bill_items` (
  `id` int NOT NULL,
  `bill_id` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `bill_item_ref` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `use_item_ref_on_pay` char(1) COLLATE utf8mb4_general_ci DEFAULT 'N',
  `bill_item_amount` decimal(15,2) NOT NULL,
  `bill_item_equiv_amount` decimal(15,2) DEFAULT NULL,
  `bill_item_misc_amount` decimal(15,2) DEFAULT '0.00',
  `gfs_code` varchar(20) COLLATE utf8mb4_general_ci NOT NULL,
  `ref_bill_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `coll_sp` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `certificates`
--

CREATE TABLE `certificates` (
  `id` int NOT NULL,
  `kind` varchar(20) COLLATE utf8mb4_general_ci NOT NULL,
  `file_name` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `content` mediumblob NOT NULL,
  `password_enc` text COLLATE utf8mb4_general_ci,
  `subject` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `valid_to` datetime DEFAULT NULL,
  `fingerprint` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `uploaded_by` int DEFAULT NULL,
  `uploaded_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `certificates`
--

INSERT INTO `certificates` (`id`, `kind`, `file_name`, `content`, `password_enc`, `subject`, `valid_to`, `fingerprint`, `uploaded_by`, `uploaded_at`, `updated_at`) VALUES
(10, 'GEPG_PUBLIC', 'gepgpubliccertificate22.pfx', 0x2d2d2d2d2d424547494e2043455254494649434154452d2d2d2d2d0a4d494944617a4343416c4f674177494241674945514467337244414e42676b71686b694739773042415173464144426d4d5245774477594456515147457768550a59573536595735705954454c4d416b474131554543424d4356466f78466a415542674e56424163544455526863694246637942545957786859573078435441480a42674e5642416f54414445544d4245474131554543784d4b5433426c636d463061573975637a454d4d416f474131554541784d44545539474d423458445445330a4d5441794e4445324d5445784d466f58445445354d5441794e4445324d5445784d466f775a6a45524d4138474131554542684d4956474675656d4675615745780a437a414a42674e5642416754416c52614d5259774641594456515148457731455958496752584d6755324673595746744d516b77427759445651514b457741780a457a415242674e5642417354436b39775a584a6864476c76626e4d784444414b42674e5642414d5441303150526a4343415349774451594a4b6f5a496876634e0a4151454242514144676745504144434341516f436767454241494e4345444b6c336466686958453336686c594a7271793530726b6268516d6245345a7176784f0a7050432b755359374c5834772b7a37382b6f4b777261524f4a6f6f652f45645466714b47364b413470745a53314e49354d553877666734497034706c796d4b630a37477144766c383843444533787a6b3541584c35756b44556637474f43436668766c764b63396744337235497757555246483461736f6c5a4b507935387771630a78734756576b326a64765466754f582b75414836617045367454354f3951566830614b357a6e3670526a2f4e6d7433444362684c713045663666364f52725a4b0a47754b785861424a5a5a536f524541533838586d614a3636724d4379595a5a7237454159326159397065376b6977726e3367684748476c426d764d5352654d580a3253747a355a64646845705a6a4b4369486c50525076635434553857776836324e7857654d4c4643526f62646d5645434177454141614d684d423877485159440a5652304f424259454646734b394b526962614639664e4c6639707835304551704f7575564d4130474353714753496233445145424377554141344942415141490a667146534d686a2b514475433463657439443734583071474d54685a52704e766d7a73624b7570664371515865664449447145694548466c494359496c7069380a2f6262696976546a4666574e566d6b616d61545944756d654c2f4f30696b5a6a6c665030716d375470444231555a324449684b383744314556434b4c5a6478660a6676344c5658466845304577456b787458674b6574496f32574d4a566f54546d6d715330616f38557752415a437856686b4937524f4c707a6b772f6672706c770a4a5a7148465a306b35436471767871496c333561634b62376f6244786f6a476a6648784d7372784f75785478617553344566477966684a3249797851412f65450a6a4676503763383645475046794d747674487a456e72737a63774c59594b743352707a356349566a43414573396b794f5578715768536846596a626d696350640a614f704157682b59334d64733249636c49612b580a2d2d2d2d2d454e442043455254494649434154452d2d2d2d2d0a, NULL, 'MOF', '2019-10-24 19:11:10', '83:D4:83:E5:62:E4:24:B9:BF:8F:87:5A:02:F4:89:95:81:0E:B2:0D:A0:05:FD:74:3D:27:AB:D2:EC:E9:46:E1', NULL, '2026-11-19 10:17:50', '2026-11-19 10:17:50'),
(18, 'SIGNING', 'tpfcs-prod.pfx', 0x30820aa202010330820a5006092a864886f70d010701a0820a4104820a3d30820a393082048a06092a864886f70d010706a082047b308204770201003082047006092a864886f70d010701305f06092a864886f70d01050d3052303106092a864886f70d01050c302404109763e9f41f1ff895f59e0edf5f16a6ea02020800300c06082a864886f70d02090500301d060960864801650304012a0410fe70c2dbbdf3c5f8a6a5f5c53da7e9aa8082040092a6a3571fa20d5be034f5b1c31965073e73a69841e225618b8763c06a8b2e6cca75ed2ea4e16a92793d11c4aab6607c60651eddd1680c09c24e8708f2151659a254ad09f82e8b22398fda442eb1289e43333907b4982e72e7d8b6d01d5d7bd8efbe32541f0576ee257c467689f81e6a6bec87fc6e6481d2aa10e470e71e2e1c30ec6048a37a9c8f61fb22978ac62a9f08740348743a48a5fe3a7a8a5acfe34f6655fa96fd2d15a234140b9ea9b6d2250b3f4e41cd0f5f6086194629726d41807b4e7216cfa7f31bb8ad172c1a1830445eaa9c2c8957496cceeb3f180ed56cb40218e0446ad175bd092378f9f60c370aab90e645293c4a01fdee40fb85a0881220da47203e9eb15cfe8a68c36d8620cfa8515a7bd1d008c617280d60ed24d9e39da7cad0cd6dcca15a0405a6dc552f44b4e68675f8ee12debafa37b2b3095e17e13fa73d39e26d7ee3af892cb13ab4925b7bda3f5f71285a00afcf97912d6072c5e54ee9d5d095e3a76fa2a286bb0a149b2b1b5d9ea18ea1ff835c59519a5df16dbaf9b4921ccbc5a1dbc8ff7c21c039cba803f515452aab04d429d3b2800a8b65d1fd98d578496456c36ff2e1c47b978f9a5541b6737ef66380b959bc5ab21e9f5ff83cf39a39c0718aab8bedde98aa0ea065bd087d99804e1c7a2b71ee0e9b158c21cdfbd27b9a8af18e2b4ad402dd7a6a8ecacc2d2d8fc46bf62ee45d091ce805d51ab14588f52ca7cbe8305ecf23d3c535ba4227e73618ab2dfba4f14f00314770019d7fd5bdc546972183d1827e0e128dcfc01a711e6f7a6de7c0f2e3a7128a139872c87d29ae8f51843c0cfc810dce125ab45c3699cec449a2031e4b35e2dedd1c4362364ab8fe7eea07dc601278a4609229238606150d26d279a3e2cce225f06acd1d6d47ac48521f281aabc2f2871586481dbc8f75052476599a7d68bc646298215ea8015ceb468fd284054e52a7237ec88d7611aeaac23f14fe3aceca46f84efe543b6866855f75bdbbae4b4ff7b7215a43c65543e81ef86e58ae68024cf5c6b9d8bef8aa8d9fb9877af93b4bf6fb0605d32e5179e121f8a51e3daba50a75140521752da313d75dc44b75ed8ff04c071ef7ead9701ed27d88b8ff511816610b2788969cb6bc460a808e325287c81386d4b4cef31b7ee8ccc23cbf34906072058381d9f266db68dba37727eaa60d61f45b423de2c30359910278c47df0c8bd959328b9f1c692efd408dee508dc7aad4572a8128cb36da81536c2f085a5f02466f238bcdb2d742180acad614aee3bc3c08cfae39365734043b044d1b96e659bc39c2f2a6fcb0e91c9ec48e7f8ced6df708205db9cebe16cad30c5f562b8836110317169a37eea44b257ff9fc432ecaed8695c6bdb0e4a02f332335bfb0cfaf9d9f799c75a0c555dd12e31e8559e0893276e3dc20f83f0fae85f2878d4308205a706092a864886f70d010701a082059804820594308205903082058c060b2a864886f70d010c0a0102a082053930820535305f06092a864886f70d01050d3052303106092a864886f70d01050c30240410ba7c754bcc1702cea1c597d2d37514f702020800300c06082a864886f70d02090500301d060960864801650304012a0410a4b039e8cb7a7f268918e0aed05b61d9048204d0b53d8ea8064c4274cf326e687a29e089fbbe230f6d922241c65719f673c7bdfe2546185b3017d6dcd024097a5a1f4a69b1550beec43b2f745dc316dc0e62bab9c7fbc7ebede17dd7ceb11fcd745161dd53de0af2526c2c1035a475551abe4f121148de68eec4ab2672172649329fcb9ff9e75db91e6b4b0403e1ce73d5a5ecc37b9075e2ad47ce61fc83600d8f88a4d5fedc2e09814a075e16aa4f3898806607a45b27dfd286be1a4eb4ae6b5f2dca7998b576d7db1c8d12d980100e3173f2f42858795df4bdfcc26f9947ff02f7f06271409077162eef541a824797b030b12224498d71d5f032d648d0928e5c3e53838c074a400b824a74d20b68544f690408ae0fe344d701fd2c6706d67f0336dacd0ad51469542213f9a3efca9e78186036d844a2c03654d1303c62f778814bba5be9f8361d6b77ca1841e0b6100d872873a6d66bd179d0d0ec847fbbf8213164c45fe31b46302498f74cae34ed681f7879e0682e40cb98613ac3aab2b984c6e2f293efe3198668a2260627f1de720536facc2e478db0fdda7b6830111aebff15e77530dccb0461df5622007faa6cecfcb5272a07b45156505d74e6590fda815c9d2d30b589ff13285b074847f42089244e5ec4c8144a8ed24ac97fca57b6bcfd8d13c59f59ec8f98a11130b52704ea850349f07a343a25904443c5c2838944cc135fa893d7bd0c4a4d2277f7f3b81e136edc1314e4bc15e5c6fa7fd96b739f87c7edd3c03f2c16ebce3a56b5bbf4f4d3bdcd99c60685e8590b70faec77453ab95d43cf0954f48f752556e54e9a4156792f01e309ff1f284935a13da1e7bff3c493d7f1cb1cd212f7d34b763b662e2d86ac5755bc759305161d1a03135a5d9488c52bbfd388f2cc2d13055f9cf4d562b4819b7934194018b3725e370f1c98fef997b5dc0b8f6a7d78965c1508b6147922cacd55f86fe77c2109aabbd32cdbc9bd6b701b30c7920146de832077aa1199238e4be47df95da6eb50328bee0755a67bcc34c3fa4c8f2a5ab28b37b59315738bfe23a381f126fa72b4cd0b68456a3c995a7867d77dcc04e6e3ca593dd3c5fc7ffc15f62b5e5500f54c9457e046081dbf8edc89dbf36e56e1b8694b8542cce5f716001e5ee028eae56cc89c619aaab5e6faa920fee56e147fe7cbc9ce49b4e6d955a34ee5f00a50a9157b595c4238d4f9923526cfc12098e99c650b545571b0e23baccaa166656a770c38977b60872d7934d65eb27e8d9ee6729236b885c2117d00df3fa700a00f2316a6d909039c38279e3fa4a07672618a80e15ebbfe0092bd97166decf57d35b7f8611429dcbd3db87cd091dc7e72ca41cf3b4264aee89411dfb70d04ce39f1c82cda94d366083bb3edff9962954ee717d846bf5756308851e8c27ef6ab5dd5e588012edcdbe8e67e6e766b3a798713b4ef8df20001f4fb673fcd132bc0e36d9dc46e028bb0550e7063768259839737acf76c5d59c5d70707e615dcca4b3cf5c45d563a10bb8c1f43dc49261f7d3be06fc33b86e37e8e2bfb00b1d2fd6716222985f2c3590b763b0e18b620b35ac79557b83c33e8ba23a28e9b2019aa28f8424ee1ab0a8057bf405caa975c83953dfbaf9f2a13f214c74b5675dd4b6bff5968cbde9a36f6d333da9379552dcb26834ab5e9dd0595366cb19729bd23e4c8c3b1f0998c8ef60f2a3caaa2d9fc5a5bd608d3562a376f601e20bdfca26714f111b20a5a0b60aa40a6fa46273140301906092a864886f70d010914310c1e0a00540050004600430053302306092a864886f70d01091531160414b1f18f5efb65b94ade94ade52a8eac9b316d3c1830493031300d06096086480165030402010500042079f850e82e04bceb25b5518ea7b59d3940267b7aca597c964b6662e9ac220c5b041067fe44306a89be2ca25e7f454b02309602020800, 'OxVGWUN6uiQyjUByH1f5k5MRAIR6D+Lt5Rq9Q3wSsUZLYumE2cAa', 'TPFCS', '2028-12-13 23:24:18', '32:54:EF:C2:01:8C:F8:7A:3D:C0:3A:B1:87:2E:7F:D4:18:00:1F:50:4B:A6:8C:22:7F:FA:37:0B:CC:08:5F:B3', 1, '2026-12-15 08:35:05', '2026-12-15 08:35:05');

-- --------------------------------------------------------

--
-- Table structure for table `digest_deliveries`
--

CREATE TABLE `digest_deliveries` (
  `id` bigint NOT NULL,
  `run_id` bigint DEFAULT NULL,
  `recipient_id` int DEFAULT NULL,
  `recipient_name` varchar(100) DEFAULT NULL,
  `channel` varchar(10) NOT NULL,
  `address` varchar(150) DEFAULT NULL,
  `status` varchar(10) NOT NULL,
  `error` varchar(500) DEFAULT NULL,
  `subject` varchar(200) DEFAULT NULL,
  `message` text,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `digest_recipients`
--

CREATE TABLE `digest_recipients` (
  `id` int NOT NULL,
  `user_id` int DEFAULT NULL,
  `name` varchar(100) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `mobile` varchar(20) DEFAULT NULL,
  `send_email` tinyint(1) NOT NULL DEFAULT '1',
  `send_sms` tinyint(1) NOT NULL DEFAULT '0',
  `send_alerts` tinyint(1) NOT NULL DEFAULT '0',
  `billing_system_id` int DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `created_by` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `digest_recipients`
--

INSERT INTO `digest_recipients` (`id`, `user_id`, `name`, `email`, `mobile`, `send_email`, `send_sms`, `send_alerts`, `billing_system_id`, `active`, `created_by`, `created_at`) VALUES
(1, 1, NULL, NULL, NULL, 0, 1, 0, NULL, 1, 'admin', '2026-12-01 23:23:27'),
(2, 2, NULL, NULL, NULL, 0, 1, 0, NULL, 1, 'admin', '2026-12-01 23:23:38');

-- --------------------------------------------------------

--
-- Table structure for table `digest_runs`
--

CREATE TABLE `digest_runs` (
  `id` bigint NOT NULL,
  `scheduled_for` date DEFAULT NULL,
  `trigger_kind` varchar(10) NOT NULL,
  `triggered_by` varchar(100) DEFAULT NULL,
  `started_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `finished_at` datetime DEFAULT NULL,
  `recipients` int NOT NULL DEFAULT '0',
  `sent` int NOT NULL DEFAULT '0',
  `failed` int NOT NULL DEFAULT '0'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `digest_settings`
--

CREATE TABLE `digest_settings` (
  `id` tinyint NOT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT '0',
  `send_time` char(5) NOT NULL DEFAULT '18:00',
  `days` varchar(10) NOT NULL DEFAULT 'every',
  `send_empty` tinyint(1) NOT NULL DEFAULT '1',
  `updated_by` varchar(100) DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `digest_settings`
--

INSERT INTO `digest_settings` (`id`, `enabled`, `send_time`, `days`, `send_empty`, `updated_by`, `updated_at`) VALUES
(1, 1, '18:00', 'every', 1, 'admin', '2026-12-01 23:27:53');

-- --------------------------------------------------------

--
-- Table structure for table `digest_templates`
--

CREATE TABLE `digest_templates` (
  `channel` varchar(10) NOT NULL,
  `subject` varchar(200) DEFAULT NULL,
  `body` text NOT NULL,
  `updated_by` varchar(100) DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

--
-- Dumping data for table `digest_templates`
--

INSERT INTO `digest_templates` (`channel`, `subject`, `body`, `updated_by`, `updated_at`) VALUES
('sms', NULL, 'TPFCS {{date}}: {{bills_created}} bills, {{payments_count}} payments ({{payments_total}}). Open bills {{bills_open}}. Undelivered {{pending_events}}.', 'admin', '2026-12-01 23:25:31');

-- --------------------------------------------------------

--
-- Table structure for table `event_deliveries`
--

CREATE TABLE `event_deliveries` (
  `id` bigint NOT NULL,
  `event_id` bigint NOT NULL,
  `attempt` int NOT NULL,
  `url` varchar(500) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `http_status` int DEFAULT NULL,
  `ok` tinyint(1) NOT NULL DEFAULT '0',
  `error` varchar(500) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `response_snippet` varchar(500) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `duration_ms` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `gfs_codes`
--

CREATE TABLE `gfs_codes` (
  `id` int NOT NULL,
  `code` varchar(20) COLLATE utf8mb4_general_ci NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `billing_system_id` int DEFAULT NULL,
  `status` enum('ACTIVE','INACTIVE') COLLATE utf8mb4_general_ci DEFAULT 'ACTIVE',
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `gfs_codes`
--

INSERT INTO `gfs_codes` (`id`, `code`, `description`, `billing_system_id`, `status`, `created_by`, `created_at`, `updated_at`) VALUES
(61, '140401', 'CIT', 63, 'ACTIVE', 1, '2026-11-18 09:16:01', '2026-11-27 12:34:09');

-- --------------------------------------------------------

--
-- Table structure for table `message_logs`
--

CREATE TABLE `message_logs` (
  `id` bigint NOT NULL,
  `direction` varchar(20) NOT NULL,
  `operation` varchar(60) DEFAULT NULL,
  `billing_system_id` int DEFAULT NULL,
  `billing_system_code` varchar(20) DEFAULT NULL,
  `bill_id` varchar(100) DEFAULT NULL,
  `reference` varchar(191) DEFAULT NULL,
  `method` varchar(10) DEFAULT NULL,
  `url` varchar(500) DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `forwarded_for` varchar(255) DEFAULT NULL,
  `user_agent` varchar(500) DEFAULT NULL,
  `request_headers` text,
  `request_body` mediumtext,
  `status_code` int DEFAULT NULL,
  `response_body` mediumtext,
  `ack_code` varchar(10) DEFAULT NULL,
  `ok` tinyint(1) NOT NULL DEFAULT '0',
  `error` varchar(500) DEFAULT NULL,
  `duration_ms` int DEFAULT NULL,
  `truncated` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `otp_verifications`
--

CREATE TABLE `otp_verifications` (
  `id` int NOT NULL,
  `email` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `otp_code` varchar(6) COLLATE utf8mb4_general_ci NOT NULL,
  `expires_at` datetime NOT NULL,
  `used` tinyint(1) NOT NULL DEFAULT '0',
  `attempts` tinyint UNSIGNED NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `outbound_events`
--

CREATE TABLE `outbound_events` (
  `id` bigint NOT NULL,
  `billing_system_id` int NOT NULL,
  `type` varchar(40) COLLATE utf8mb4_general_ci NOT NULL,
  `bill_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payload` mediumtext COLLATE utf8mb4_general_ci NOT NULL,
  `delivery_status` enum('PENDING','DELIVERED','DEAD','PULL_ONLY') COLLATE utf8mb4_general_ci NOT NULL,
  `attempts` int NOT NULL DEFAULT '0',
  `next_attempt_at` datetime DEFAULT NULL,
  `deadline_at` datetime DEFAULT NULL,
  `last_attempt_at` datetime DEFAULT NULL,
  `last_http_status` int DEFAULT NULL,
  `last_error` varchar(500) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payer_messages`
--

CREATE TABLE `payer_messages` (
  `id` bigint NOT NULL,
  `bill_id` varchar(100) NOT NULL,
  `channel` varchar(10) NOT NULL DEFAULT 'sms',
  `phone_masked` varchar(20) DEFAULT NULL,
  `status` varchar(10) NOT NULL,
  `error` varchar(500) DEFAULT NULL,
  `message` text,
  `trigger_kind` varchar(10) NOT NULL DEFAULT 'auto',
  `created_by` varchar(100) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `id` int NOT NULL,
  `transaction_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `sp_code` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `pay_ref_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `bill_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payment_control_number` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `bill_amount` decimal(15,2) DEFAULT NULL,
  `paid_amount` decimal(15,2) DEFAULT NULL,
  `bill_pay_option` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `currency` varchar(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `transaction_datetime` datetime DEFAULT NULL,
  `used_payment_channel` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payer_cell_num` varchar(15) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payer_name` varchar(200) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payer_email` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `psp_receipt_number` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `psp_name` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `psp_code` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `credited_account_number` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `payment_type` enum('OFFLINE','ONLINE') COLLATE utf8mb4_general_ci DEFAULT 'OFFLINE',
  `authorization_code` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `status` enum('PENDING','ACKNOWLEDGED','PROCESSED') COLLATE utf8mb4_general_ci DEFAULT 'PENDING',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `reconciliation_requests`
--

CREATE TABLE `reconciliation_requests` (
  `id` int NOT NULL,
  `reconciliation_request_id` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `sp_code` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `sp_sys_id` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `transaction_date` date NOT NULL,
  `reconciliation_option` tinyint DEFAULT NULL,
  `status` enum('PENDING','PROCESSING','COMPLETED','FAILED') COLLATE utf8mb4_general_ci DEFAULT 'PENDING',
  `status_code` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `auto` tinyint(1) NOT NULL DEFAULT '0',
  `differences` int DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `reconciliation_transactions`
--

CREATE TABLE `reconciliation_transactions` (
  `id` int NOT NULL,
  `reconciliation_request_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `sp_bill_id` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `bill_control_number` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `psp_transaction_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `paid_amount` decimal(15,2) DEFAULT NULL,
  `bill_amount` decimal(15,2) DEFAULT NULL,
  `bill_pay_option` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `currency` varchar(3) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `pay_ref_id` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `transaction_datetime` datetime DEFAULT NULL,
  `credited_account_number` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `used_payment_channel` varchar(50) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `psp_name` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `psp_code` varchar(10) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `depositor_cell_num` varchar(15) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `depositor_name` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `depositor_email` varchar(100) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `remarks` text COLLATE utf8mb4_general_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Table structure for table `system_config`
--

CREATE TABLE `system_config` (
  `id` int NOT NULL,
  `config_key` varchar(191) COLLATE utf8mb4_general_ci NOT NULL,
  `config_value` text COLLATE utf8mb4_general_ci,
  `description` text COLLATE utf8mb4_general_ci,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `system_config`
--

INSERT INTO `system_config` (`id`, `config_key`, `config_value`, `description`, `created_at`, `updated_at`) VALUES
(51, 'gepg_sp_code', 'SP99784', 'SP Code', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(52, 'gepg_sub_sp_code', '2001', 'Sub SP Code', '2026-11-19 10:18:56', '2026-12-11 08:36:30'),
(53, 'gepg_sys_code', 'LTPFCS002', 'System Code', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(54, 'gepg_coll_cent_code', 'CC1003029398752', 'Collection Centre Code', '2026-11-19 10:18:56', '2026-12-11 09:33:34'),
(55, 'gepg_com', 'default.sp.in', 'Gepg-Com', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(56, 'gepg_com_reuse', 'reusebill.sp.in', 'Gepg-Com for reuse', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(57, 'gepg_com_change', 'changebill.sp.in', 'Gepg-Com for bill change', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(58, 'gepg_alg', '00S2', 'Gepg-Alg', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(59, 'gepg_ip', 'http://154.118.230.202:80', 'GePG Host', '2026-11-19 10:18:56', '2026-11-23 08:46:06'),
(60, 'gepg_endpoint_bill_submission', '/api/bill/20/submission', 'Bill Submission Path', '2026-11-19 10:18:56', '2026-11-23 08:45:23'),
(61, 'gepg_endpoint_bill_cancellation', '/api/bill/20/cancellation', 'Bill Cancellation Path', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(62, 'gepg_endpoint_reconciliation', '/api/reconciliation/20/request', 'Reconciliation Path', '2026-11-19 10:18:56', '2026-11-19 10:18:56'),
(63, 'gepg_environment', 'PRODUCTION', 'Environment', '2026-11-19 10:19:09', '2026-11-19 10:19:09'),
(64, 'gepg_sp_name', 'TANZANIA POLICE FORCE CORPORATION SOLE', 'SP Name', '2026-11-20 11:04:37', '2026-11-20 11:04:37'),
(65, 'gepg_transfer_beneficiary_name', 'TANZANIA POLICE FORCE CORPORATION SOLE', 'Beneficiary', '2026-11-20 11:07:29', '2026-11-20 11:07:29'),
(67, 'gepg_endpoint_bill_reuse', '/api/bill/20/reuse-submission', 'Control Number Reuse Path', '2026-11-23 08:45:23', '2026-11-23 08:47:28'),
(68, 'gepg_endpoint_bill_update', '/api/bill/20/change-submission', 'Bill Update Path', '2026-11-23 08:45:23', '2026-11-23 08:47:28');

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` int NOT NULL,
  `username` varchar(50) COLLATE utf8mb4_general_ci NOT NULL,
  `email` varchar(100) COLLATE utf8mb4_general_ci NOT NULL,
  `password` varchar(255) COLLATE utf8mb4_general_ci NOT NULL,
  `full_name` varchar(200) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `mobile` varchar(20) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `role` enum('ADMIN','USER','VIEWER') COLLATE utf8mb4_general_ci DEFAULT 'USER',
  `status` enum('ACTIVE','INACTIVE','SUSPENDED') COLLATE utf8mb4_general_ci DEFAULT 'ACTIVE',
  `must_change_password` tinyint(1) NOT NULL DEFAULT '0',
  `last_login` datetime DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `username`, `email`, `password`, `full_name`, `mobile`, `role`, `status`, `must_change_password`, `last_login`, `created_at`, `updated_at`) VALUES
(1, 'admin', 'admin@gepg-bridge.local', '$2b$10$1UYQtg.JL0Rodt0xfPCLfe3CkwuM0G9eMowrZrPJft039mGU0mcwW', 'System Administrator', '0719525658', 'ADMIN', 'ACTIVE', 0, '2026-12-18 00:42:26', '2026-07-09 15:02:09', '2026-12-17 21:42:26'),
(2, 'reuben', 'reuben.komba@tpf.go.tz', '$2b$10$1UYQtg.JL0Rodt0xfPCLfe3CkwuM0G9eMowrZrPJft039mGU0mcwW', 'reuben komba', '0762992000', 'ADMIN', 'ACTIVE', 0, '2026-12-15 20:21:30', '2026-07-09 15:02:09', '2026-12-15 17:21:30');

-- --------------------------------------------------------

--
-- Table structure for table `user_sessions`
--

CREATE TABLE `user_sessions` (
  `id` int NOT NULL,
  `user_id` int NOT NULL,
  `token` varchar(191) COLLATE utf8mb4_general_ci NOT NULL,
  `ip_address` varchar(45) COLLATE utf8mb4_general_ci DEFAULT NULL,
  `user_agent` text COLLATE utf8mb4_general_ci,
  `expires_at` datetime NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `activity_logs`
--
ALTER TABLE `activity_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_action` (`action`),
  ADD KEY `idx_entity_type` (`entity_type`),
  ADD KEY `idx_created_at` (`created_at`);

--
-- Indexes for table `alerts`
--
ALTER TABLE `alerts`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_alert_key` (`alert_key`,`status`),
  ADD KEY `idx_alert_status` (`status`,`opened_at`);

--
-- Indexes for table `api_keys`
--
ALTER TABLE `api_keys`
  ADD PRIMARY KEY (`id`),
  ADD KEY `created_by` (`created_by`),
  ADD KEY `idx_key_hash` (`key_hash`),
  ADD KEY `idx_status` (`status`),
  ADD KEY `idx_api_keys_system` (`billing_system_id`);

--
-- Indexes for table `api_logs`
--
ALTER TABLE `api_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_endpoint` (`endpoint`),
  ADD KEY `idx_created_at` (`created_at`);

--
-- Indexes for table `automation_settings`
--
ALTER TABLE `automation_settings`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `billing_systems`
--
ALTER TABLE `billing_systems`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `code` (`code`),
  ADD KEY `created_by` (`created_by`);

--
-- Indexes for table `bills`
--
ALTER TABLE `bills`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `bill_id` (`bill_id`),
  ADD UNIQUE KEY `uq_bills_system_ref` (`billing_system_id`,`external_ref`),
  ADD KEY `idx_bill_id` (`bill_id`),
  ADD KEY `idx_control_number` (`payment_control_number`),
  ADD KEY `idx_status` (`status`),
  ADD KEY `idx_created_at` (`created_at`),
  ADD KEY `idx_bills_system` (`billing_system_id`),
  ADD KEY `idx_bills_origin` (`origin`);

--
-- Indexes for table `bill_items`
--
ALTER TABLE `bill_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_bill_id` (`bill_id`);

--
-- Indexes for table `certificates`
--
ALTER TABLE `certificates`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `kind` (`kind`);

--
-- Indexes for table `digest_deliveries`
--
ALTER TABLE `digest_deliveries`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_digest_delivery_run` (`run_id`),
  ADD KEY `idx_digest_delivery_created` (`created_at`);

--
-- Indexes for table `digest_recipients`
--
ALTER TABLE `digest_recipients`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_digest_recipient_user` (`user_id`),
  ADD KEY `idx_digest_recipient_system` (`billing_system_id`);

--
-- Indexes for table `digest_runs`
--
ALTER TABLE `digest_runs`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_digest_run_day` (`scheduled_for`);

--
-- Indexes for table `digest_settings`
--
ALTER TABLE `digest_settings`
  ADD PRIMARY KEY (`id`);

--
-- Indexes for table `digest_templates`
--
ALTER TABLE `digest_templates`
  ADD PRIMARY KEY (`channel`);

--
-- Indexes for table `event_deliveries`
--
ALTER TABLE `event_deliveries`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_deliveries_event` (`event_id`);

--
-- Indexes for table `gfs_codes`
--
ALTER TABLE `gfs_codes`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `code` (`code`),
  ADD KEY `created_by` (`created_by`),
  ADD KEY `idx_code` (`code`),
  ADD KEY `idx_status` (`status`),
  ADD KEY `idx_gfs_system` (`billing_system_id`);

--
-- Indexes for table `message_logs`
--
ALTER TABLE `message_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_msg_created` (`created_at`),
  ADD KEY `idx_msg_direction` (`direction`,`created_at`),
  ADD KEY `idx_msg_bill` (`bill_id`),
  ADD KEY `idx_msg_system` (`billing_system_id`,`created_at`),
  ADD KEY `idx_msg_ack` (`ack_code`);

--
-- Indexes for table `otp_verifications`
--
ALTER TABLE `otp_verifications`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_email_otp` (`email`,`otp_code`,`used`),
  ADD KEY `idx_expires_at` (`expires_at`);

--
-- Indexes for table `outbound_events`
--
ALTER TABLE `outbound_events`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_events_due` (`delivery_status`,`next_attempt_at`),
  ADD KEY `idx_events_system` (`billing_system_id`,`id`),
  ADD KEY `idx_events_bill` (`bill_id`);

--
-- Indexes for table `payer_messages`
--
ALTER TABLE `payer_messages`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_payer_msg_bill` (`bill_id`),
  ADD KEY `idx_payer_msg_created` (`created_at`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `transaction_id` (`transaction_id`),
  ADD KEY `idx_transaction_id` (`transaction_id`),
  ADD KEY `idx_bill_id` (`bill_id`),
  ADD KEY `idx_control_number` (`payment_control_number`),
  ADD KEY `idx_status` (`status`),
  ADD KEY `idx_created_at` (`created_at`);

--
-- Indexes for table `reconciliation_requests`
--
ALTER TABLE `reconciliation_requests`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `reconciliation_request_id` (`reconciliation_request_id`),
  ADD KEY `idx_request_id` (`reconciliation_request_id`),
  ADD KEY `idx_transaction_date` (`transaction_date`),
  ADD KEY `idx_status` (`status`);

--
-- Indexes for table `reconciliation_transactions`
--
ALTER TABLE `reconciliation_transactions`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_request_id` (`reconciliation_request_id`),
  ADD KEY `idx_bill_id` (`sp_bill_id`),
  ADD KEY `idx_control_number` (`bill_control_number`);

--
-- Indexes for table `system_config`
--
ALTER TABLE `system_config`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `config_key` (`config_key`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD UNIQUE KEY `email` (`email`),
  ADD KEY `idx_username` (`username`),
  ADD KEY `idx_email` (`email`),
  ADD KEY `idx_status` (`status`);

--
-- Indexes for table `user_sessions`
--
ALTER TABLE `user_sessions`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `token` (`token`),
  ADD KEY `idx_token` (`token`),
  ADD KEY `idx_user_id` (`user_id`),
  ADD KEY `idx_expires_at` (`expires_at`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `activity_logs`
--
ALTER TABLE `activity_logs`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `alerts`
--
ALTER TABLE `alerts`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `api_keys`
--
ALTER TABLE `api_keys`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=64;

--
-- AUTO_INCREMENT for table `api_logs`
--
ALTER TABLE `api_logs`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `billing_systems`
--
ALTER TABLE `billing_systems`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=80;

--
-- AUTO_INCREMENT for table `bills`
--
ALTER TABLE `bills`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `bill_items`
--
ALTER TABLE `bill_items`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `certificates`
--
ALTER TABLE `certificates`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=21;

--
-- AUTO_INCREMENT for table `digest_deliveries`
--
ALTER TABLE `digest_deliveries`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `digest_recipients`
--
ALTER TABLE `digest_recipients`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `digest_runs`
--
ALTER TABLE `digest_runs`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `event_deliveries`
--
ALTER TABLE `event_deliveries`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `gfs_codes`
--
ALTER TABLE `gfs_codes`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=70;

--
-- AUTO_INCREMENT for table `message_logs`
--
ALTER TABLE `message_logs`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `otp_verifications`
--
ALTER TABLE `otp_verifications`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `outbound_events`
--
ALTER TABLE `outbound_events`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payer_messages`
--
ALTER TABLE `payer_messages`
  MODIFY `id` bigint NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `reconciliation_requests`
--
ALTER TABLE `reconciliation_requests`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `reconciliation_transactions`
--
ALTER TABLE `reconciliation_transactions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `system_config`
--
ALTER TABLE `system_config`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=79;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` int NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=45;

--
-- AUTO_INCREMENT for table `user_sessions`
--
ALTER TABLE `user_sessions`
  MODIFY `id` int NOT NULL AUTO_INCREMENT;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
