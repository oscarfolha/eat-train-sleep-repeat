CREATE TABLE `food_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`food_id` integer,
	`quantity` real,
	`unit` text,
	`name` text NOT NULL,
	`kcal` real NOT NULL,
	`protein` real NOT NULL,
	`carbs` real NOT NULL,
	`fat` real NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "food_logs_values_chk" CHECK("food_logs"."kcal" >= 0 and "food_logs"."protein" >= 0 and "food_logs"."carbs" >= 0 and "food_logs"."fat" >= 0)
);
--> statement-breakpoint
CREATE INDEX `food_logs_date_idx` ON `food_logs` (`date`);--> statement-breakpoint
CREATE INDEX `food_logs_food_idx` ON `food_logs` (`food_id`);--> statement-breakpoint
ALTER TABLE `foods` ADD `serving_quantity` real;--> statement-breakpoint
ALTER TABLE `foods` ADD `serving_label` text;