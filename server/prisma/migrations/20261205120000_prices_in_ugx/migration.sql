-- Prices are now in Ugandan shillings. The old placeholder fees were small
-- numbers (for example 50). Scale only those placeholders, never a fee that
-- has already been set in shillings.
UPDATE "service_category_configs" SET "minPrice" = "minPrice" * 1000 WHERE "minPrice" < 1000;
