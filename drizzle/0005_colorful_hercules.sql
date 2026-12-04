CREATE TABLE `weigh_ins` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`weight_kg` real NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "weigh_ins_weight_chk" CHECK("weigh_ins"."weight_kg" >= 30 and "weigh_ins"."weight_kg" <= 300)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `weigh_ins_date_idx` ON `weigh_ins` (`date`);