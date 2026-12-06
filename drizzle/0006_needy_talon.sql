CREATE TABLE `exercises` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`source` text NOT NULL,
	`external_id` text,
	`name` text NOT NULL,
	`names` text,
	`instructions` text,
	`search_name` text NOT NULL,
	`category` text NOT NULL,
	`tracking` text NOT NULL,
	`equipment` text NOT NULL,
	`primary_muscles` text NOT NULL,
	`secondary_muscles` text NOT NULL,
	`images` text NOT NULL,
	`met` real NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT "exercises_tracking_chk" CHECK("exercises"."tracking" in ('reps', 'time')),
	CONSTRAINT "exercises_met_chk" CHECK("exercises"."met" > 0 and "exercises"."met" <= 25)
);
--> statement-breakpoint
CREATE INDEX `exercises_search_idx` ON `exercises` (`search_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `exercises_source_external_idx` ON `exercises` (`source`,`external_id`);--> statement-breakpoint
CREATE TABLE `session_exercises` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_id` integer NOT NULL,
	`exercise_id` integer NOT NULL,
	`workout_exercise_id` integer,
	`exercise_name` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`origin` text NOT NULL,
	`skipped` integer DEFAULT false NOT NULL,
	`rest_sec` integer DEFAULT 90 NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `workout_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`workout_exercise_id`) REFERENCES `workout_exercises`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `session_exercises_session_idx` ON `session_exercises` (`session_id`);--> statement-breakpoint
CREATE INDEX `session_exercises_exercise_idx` ON `session_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `session_sets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`session_exercise_id` integer NOT NULL,
	`set_index` integer NOT NULL,
	`reps` integer,
	`weight_kg` real,
	`duration_sec` integer,
	`completed_at` integer,
	FOREIGN KEY (`session_exercise_id`) REFERENCES `session_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "session_sets_values_chk" CHECK(("session_sets"."weight_kg" is null or ("session_sets"."weight_kg" >= 0 and "session_sets"."weight_kg" <= 500)) and ("session_sets"."reps" is null or ("session_sets"."reps" >= 1 and "session_sets"."reps" <= 100)))
);
--> statement-breakpoint
CREATE INDEX `session_sets_exercise_idx` ON `session_sets` (`session_exercise_id`);--> statement-breakpoint
CREATE TABLE `week_workouts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`weekday` integer NOT NULL,
	`workout_id` integer,
	`effective_from` text NOT NULL,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "week_workouts_weekday_chk" CHECK("week_workouts"."weekday" between 0 and 6)
);
--> statement-breakpoint
CREATE INDEX `week_workouts_day_idx` ON `week_workouts` (`weekday`,`effective_from`);--> statement-breakpoint
CREATE TABLE `workout_exercises` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`workout_id` integer NOT NULL,
	`exercise_id` integer NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`sets` integer,
	`reps` integer,
	`duration_sec` integer,
	`target_weight_kg` real,
	`rest_sec` integer DEFAULT 90 NOT NULL,
	`note` text,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `workout_exercises_workout_idx` ON `workout_exercises` (`workout_id`);--> statement-breakpoint
CREATE INDEX `workout_exercises_exercise_idx` ON `workout_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `workout_sessions` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`date` text NOT NULL,
	`workout_id` integer,
	`workout_name` text NOT NULL,
	`status` text NOT NULL,
	`started_at` integer NOT NULL,
	`completed_at` integer,
	`kcal` real,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "workout_sessions_status_chk" CHECK("workout_sessions"."status" in ('in_progress', 'done', 'skipped'))
);
--> statement-breakpoint
CREATE INDEX `workout_sessions_date_idx` ON `workout_sessions` (`date`);--> statement-breakpoint
CREATE TABLE `workouts` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`color` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
