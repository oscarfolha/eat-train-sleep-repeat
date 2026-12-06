CREATE TABLE `water_logs` (
	`date` text PRIMARY KEY NOT NULL,
	`glasses` integer NOT NULL,
	CONSTRAINT "water_logs_glasses_chk" CHECK("water_logs"."glasses" between 0 and 30)
);
--> statement-breakpoint
ALTER TABLE `workout_sessions` ADD `note` text;