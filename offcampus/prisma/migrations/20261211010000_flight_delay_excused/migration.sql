-- A delayed-flight leave that was let off for free. Logged (delta 0) so the
-- app can limit how often someone uses it (2 times every 90 days).
ALTER TYPE "ReliabilityEventType" ADD VALUE 'FLIGHT_DELAY_EXCUSED';
