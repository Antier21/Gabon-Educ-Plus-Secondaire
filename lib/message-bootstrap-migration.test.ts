import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const readMigration = (name: string) =>
  readFileSync(join(process.cwd(), "supabase/migrations", name), "utf8").replace(/\r\n/g, "\n");

const bootstrap = readMigration("075_message_delivery_schema.sql");
const deliveryChannel = readMigration("088_canal_reel_denvoi.sql");
const internalMessaging = readMigration("094_messagerie_interne.sql");

describe("migration 075 du socle de messagerie", () => {
  it("crée les trois tables avant leur enrichissement", () => {
    expect(bootstrap).toContain("create table if not exists public.message_templates");
    expect(bootstrap).toContain("create table if not exists public.message_campaigns");
    expect(bootstrap).toContain("create table if not exists public.message_recipients");
    expect("075_message_delivery_schema.sql" < "088_canal_reel_denvoi.sql").toBe(true);
    expect(deliveryChannel).toContain("alter table public.message_recipients");
  });

  it("pose les clés étrangères indispensables aux destinataires", () => {
    expect(bootstrap).toContain("campaign_id uuid not null references public.message_campaigns(id)");
    expect(bootstrap).toContain("school_id uuid not null references public.schools(id)");
    expect(bootstrap).toContain("guardian_id uuid not null references public.guardians(id)");
    expect(bootstrap).toContain("student_id uuid not null references public.student_records(id)");
  });

  it("reste compatible avec la migration idempotente 094", () => {
    for (const table of ["message_templates", "message_campaigns", "message_recipients"]) {
      expect(internalMessaging).toContain(`create table if not exists public.${table}`);
    }
    for (const column of ["sent_channel", "delivered_at", "read_at", "acknowledged_at"]) {
      expect(bootstrap).toMatch(new RegExp(`\\b${column}\\b`));
    }
  });
});
