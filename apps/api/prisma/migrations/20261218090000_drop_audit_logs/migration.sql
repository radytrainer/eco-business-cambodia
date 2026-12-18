-- The audit log feature was removed from the application.
DROP TABLE "audit_logs"; -- also drops its trigger, indexes and foreign key
DROP FUNCTION audit_logs_block_mutation();
DELETE FROM "permissions" WHERE "key" = 'audit.read'; -- role_permissions rows cascade
