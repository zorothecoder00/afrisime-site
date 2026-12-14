ALTER TABLE "products" ADD COLUMN "sold" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Ventes passées : quantités des commandes non annulées (même calcul que l'ancien comptage du catalogue).
UPDATE "products" AS p
SET "sold" = s.total
FROM (
  SELECT l."product_id", sum(l."quantity")::integer AS total
  FROM "order_lines" AS l
  INNER JOIN "orders" AS o ON o."id" = l."order_id"
  WHERE o."status" <> 'annulee'
  GROUP BY l."product_id"
) AS s
WHERE p."id" = s."product_id";
