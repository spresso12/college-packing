-- Why a rider left a ride (a LEAVE_REASONS key, e.g. "flight_delayed"). A
-- changed or delayed flight isn't their fault, so nobody can rate it.
ALTER TABLE "PoolMember" ADD COLUMN "leaveReason" TEXT;
