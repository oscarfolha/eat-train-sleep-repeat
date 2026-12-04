CREATE TABLE `error_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`created_at` integer NOT NULL,
	`source` text NOT NULL,
	`fatal` integer DEFAULT false NOT NULL,
	`route` text,
	`message` text NOT NULL,
	`stack` text,
	`app_version` text
);
