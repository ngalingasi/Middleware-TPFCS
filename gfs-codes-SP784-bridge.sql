-- ============================================================
-- GFS codes of SP784 - Tanzania Police Force Corporation Sole
-- Source: "SP784 - Tanzania Police Force Corporation Sole.xlsx", column "GFS CODE LEVEL 3 2014"
-- (12 digits). GePG live REJECTS the old 6-digit codes (tested with 140322), so only these are used.
-- Safe to run more than once: an existing code only gets its description refreshed.
-- ============================================================
-- BRIDGE (Middleware): run on the gepg_bridge database. Codes are linked to the CSMIS billing system.

SET @csmis := (SELECT `id` FROM `billing_systems` WHERE `code` = 'CSMIS' LIMIT 1);
SET @by    := (SELECT MIN(`id`) FROM `users`);

-- stop here if the CSMIS billing system is missing (the codes would be left unlinked)
SET @guard := IF(@csmis IS NULL, 'SIGNAL SQLSTATE ''45000'' SET MESSAGE_TEXT = ''Billing system CSMIS not found''', 'DO 0');
PREPARE g FROM @guard; EXECUTE g; DEALLOCATE PREPARE g;

INSERT INTO `gfs_codes` (`code`, `description`, `billing_system_id`, `status`, `created_by`) VALUES
  ('142202140001', 'Fire Arms Licences', @csmis, 'ACTIVE', @by),
  ('142201610607', 'Miscellaneous Receipts', @csmis, 'ACTIVE', @by),
  ('142201611128', 'Nursing Staff Quater Mess', @csmis, 'ACTIVE', @by),
  ('142201480016', 'Receipt from Consultancy Fees', @csmis, 'ACTIVE', @by),
  ('142201390003', 'Receipt from Contract Fee', @csmis, 'ACTIVE', @by),
  ('142201500001', 'Receipt from security Fees', @csmis, 'ACTIVE', @by),
  ('142201430029', 'Receipt from Training and Examination Fees', @csmis, 'ACTIVE', @by)
ON DUPLICATE KEY UPDATE `description` = VALUES(`description`), `billing_system_id` = VALUES(`billing_system_id`), `status` = 'ACTIVE';

-- Switch off the 6-digit codes (GePG refuses them) and the UAT test code 140401. Kept, not deleted.
UPDATE `gfs_codes` SET `status` = 'INACTIVE' WHERE `code` IN ('140377','140368','140109','140320','140311','140322','140315','140401');

-- Verification
SELECT g.`code`, g.`description`, g.`status`, b.`code` AS linked_to FROM `gfs_codes` g LEFT JOIN `billing_systems` b ON b.`id` = g.`billing_system_id` ORDER BY g.`status`, g.`code`;
