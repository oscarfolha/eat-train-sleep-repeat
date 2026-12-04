CREATE TABLE `day_templates` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `foods` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`names` text,
	`search_name` text NOT NULL,
	`brand` text,
	`unit` text NOT NULL,
	`kcal_per_100` real NOT NULL,
	`protein_per_100` real NOT NULL,
	`carbs_per_100` real NOT NULL,
	`fat_per_100` real NOT NULL,
	`source` text NOT NULL,
	`external_id` text,
	`created_at` integer NOT NULL,
	CONSTRAINT "foods_unit_chk" CHECK("foods"."unit" in ('g', 'ml', 'unit')),
	CONSTRAINT "foods_values_chk" CHECK("foods"."kcal_per_100" >= 0 and "foods"."protein_per_100" >= 0 and "foods"."carbs_per_100" >= 0 and "foods"."fat_per_100" >= 0)
);
--> statement-breakpoint
CREATE INDEX `foods_search_idx` ON `foods` (`search_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `foods_source_external_idx` ON `foods` (`source`,`external_id`);--> statement-breakpoint
CREATE TABLE `meal_groups` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`meal_id` integer NOT NULL,
	`label` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `meal_groups_meal_idx` ON `meal_groups` (`meal_id`);--> statement-breakpoint
CREATE TABLE `meal_log_choices` (
	`meal_log_id` integer NOT NULL,
	`meal_group_id` integer NOT NULL,
	`meal_option_id` integer NOT NULL,
	PRIMARY KEY(`meal_log_id`, `meal_group_id`),
	FOREIGN KEY (`meal_log_id`) REFERENCES `meal_logs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`meal_group_id`) REFERENCES `meal_groups`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`meal_option_id`) REFERENCES `meal_options`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `meal_logs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`meal_id` integer NOT NULL,
	`status` text NOT NULL,
	`completed_at` integer,
	FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "meal_logs_status_chk" CHECK("meal_logs"."status" in ('done', 'skipped'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meal_logs_date_meal_idx` ON `meal_logs` (`date`,`meal_id`);--> statement-breakpoint
CREATE TABLE `meal_option_items` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`meal_option_id` integer NOT NULL,
	`food_id` integer NOT NULL,
	`quantity` real NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`meal_option_id`) REFERENCES `meal_options`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`food_id`) REFERENCES `foods`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "meal_option_items_qty_chk" CHECK("meal_option_items"."quantity" > 0)
);
--> statement-breakpoint
CREATE INDEX `meal_option_items_option_idx` ON `meal_option_items` (`meal_option_id`);--> statement-breakpoint
CREATE INDEX `meal_option_items_food_idx` ON `meal_option_items` (`food_id`);--> statement-breakpoint
CREATE TABLE `meal_options` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`meal_group_id` integer NOT NULL,
	`label` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`meal_group_id`) REFERENCES `meal_groups`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `meal_options_group_idx` ON `meal_options` (`meal_group_id`);--> statement-breakpoint
CREATE TABLE `meals` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`day_template_id` integer NOT NULL,
	`name` text NOT NULL,
	`time_hhmm` text NOT NULL,
	`reminder_enabled` integer DEFAULT true NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`day_template_id`) REFERENCES `day_templates`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "meals_time_chk" CHECK("meals"."time_hhmm" glob '[0-2][0-9]:[0-5][0-9]')
);
--> statement-breakpoint
CREATE INDEX `meals_template_idx` ON `meals` (`day_template_id`,`time_hhmm`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `week_plan` (
	`weekday` integer PRIMARY KEY NOT NULL,
	`day_template_id` integer,
	FOREIGN KEY (`day_template_id`) REFERENCES `day_templates`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "week_plan_weekday_chk" CHECK("week_plan"."weekday" between 0 and 6)
);
