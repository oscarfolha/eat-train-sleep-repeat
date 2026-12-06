CREATE TABLE `shopping_checks` (
	`list_key` text NOT NULL,
	`food_id` integer NOT NULL,
	PRIMARY KEY(`list_key`, `food_id`),
	FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sleep_logs` (
	`date` text PRIMARY KEY NOT NULL,
	`bed_hhmm` text NOT NULL,
	`wake_hhmm` text NOT NULL,
	`minutes` integer NOT NULL,
	`quality` integer,
	`source` text DEFAULT 'manual' NOT NULL,
	CONSTRAINT "sleep_logs_minutes_chk" CHECK("sleep_logs"."minutes" between 0 and 1440),
	CONSTRAINT "sleep_logs_quality_chk" CHECK("sleep_logs"."quality" is null or "sleep_logs"."quality" between 1 and 5),
	CONSTRAINT "sleep_logs_bed_chk" CHECK("sleep_logs"."bed_hhmm" glob '[0-2][0-9]:[0-5][0-9]'),
	CONSTRAINT "sleep_logs_wake_chk" CHECK("sleep_logs"."wake_hhmm" glob '[0-2][0-9]:[0-5][0-9]')
);
