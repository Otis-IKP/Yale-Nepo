CREATE TABLE "summer_experiences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"netid" text NOT NULL,
	"summer_year" integer NOT NULL,
	"kind" text,
	"employer" text NOT NULL,
	"industry" text,
	"job_function" text,
	"city" text,
	"state" text,
	"country" text,
	"source" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "summer_experiences" ADD CONSTRAINT "summer_experiences_netid_people_netid_fk" FOREIGN KEY ("netid") REFERENCES "public"."people"("netid") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "summer_experiences_netid" ON "summer_experiences" USING btree ("netid");--> statement-breakpoint
CREATE INDEX "summer_experiences_employer" ON "summer_experiences" USING btree (lower("employer"));