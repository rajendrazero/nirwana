CREATE TABLE "audit_chain" (
	"seq" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "audit_chain_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"entry_hash" text NOT NULL,
	"prev_hash" text,
	CONSTRAINT "audit_chain_entry_hash_unique" UNIQUE("entry_hash")
);
--> statement-breakpoint
ALTER TABLE "audit_entries" ALTER COLUMN "seq" DROP IDENTITY;--> statement-breakpoint
ALTER TABLE "audit_entries" ADD CONSTRAINT "audit_entries_seq_audit_chain_seq_fk" FOREIGN KEY ("seq") REFERENCES "public"."audit_chain"("seq") ON DELETE restrict ON UPDATE no action;