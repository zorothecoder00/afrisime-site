ALTER TABLE "promo_codes" ADD COLUMN "currency" text DEFAULT 'XOF' NOT NULL;--> statement-breakpoint
ALTER TABLE "promo_codes" ADD COLUMN "countries" text[] DEFAULT ARRAY[]::text[] NOT NULL;