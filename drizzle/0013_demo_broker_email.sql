-- The app was renamed from Policyline; the demo broker's login follows its brokerage, Harbor Lane Insurance.
UPDATE "users" SET "email" = 'broker@harborlane.test'
WHERE "email" = 'broker@policyline.test'
  AND NOT EXISTS (SELECT 1 FROM "users" WHERE "email" = 'broker@harborlane.test');
