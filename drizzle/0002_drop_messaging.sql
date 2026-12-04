ALTER TABLE "bot_claims" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "bot_state" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "phone_link_codes" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "bot_claims" CASCADE;--> statement-breakpoint
DROP TABLE "bot_state" CASCADE;--> statement-breakpoint
DROP TABLE "phone_link_codes" CASCADE;--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_phone_e164_unique";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "phone_e164";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "phone_verified_at";