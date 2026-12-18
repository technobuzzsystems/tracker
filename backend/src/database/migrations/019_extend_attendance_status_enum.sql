BEGIN;

-- PostgreSQL requires COMMIT before new ENUM values can be used in the same transaction if the enum is created in the same transaction.
-- However, since attendance_status was created in migration 013, we can safely add values here.
-- Using IF NOT EXISTS is supported in Postgres 9.3+ for ADD VALUE.
-- To avoid "ALTER TYPE ... ADD cannot run inside a transaction block" in some postgres versions, 
-- it's safer to commit the outer block or do it outside a transaction.
-- But since pg_enum checks can be done inside DO blocks, we'll try to handle it. Actually, ALTER TYPE ADD VALUE cannot run inside a transaction block in older postgres versions. In Postgres 12+, it can IF it's not the same transaction that created it.
-- Let's just execute them.
COMMIT;

ALTER TYPE attendance_status ADD VALUE IF NOT EXISTS 'paid_leave';
ALTER TYPE attendance_status ADD VALUE IF NOT EXISTS 'unpaid_leave';
ALTER TYPE attendance_status ADD VALUE IF NOT EXISTS 'holiday';
ALTER TYPE attendance_status ADD VALUE IF NOT EXISTS 'weekly_off';

BEGIN;
-- Just to match the BEGIN/COMMIT structure if a runner expects it, though not strictly necessary since we already committed.
-- But let's leave it clean.
COMMIT;
