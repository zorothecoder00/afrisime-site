ALTER TABLE "leads" ADD COLUMN "country" text DEFAULT 'TG' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "country" text DEFAULT 'TG' NOT NULL;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "countries" text[] DEFAULT ARRAY[]::text[] NOT NULL;