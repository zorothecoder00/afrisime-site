ALTER TABLE "orders" ADD COLUMN "country" text DEFAULT 'TG' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "currency" text DEFAULT 'XOF' NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "countries" text[] DEFAULT ARRAY['TG']::text[] NOT NULL;