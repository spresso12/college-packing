-- Two new review choices (see lib/report-rules.ts).
ALTER TYPE "ReliabilityEventType" ADD VALUE 'LEFT_WHILE_WAITING';
ALTER TYPE "ReliabilityEventType" ADD VALUE 'NO_REPLY';
