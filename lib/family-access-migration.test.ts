import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const readMigration = (name: string) =>
  readFileSync(join(process.cwd(), "supabase/migrations", name), "utf8").replace(/\r\n/g, "\n");

const helper = readMigration("076_family_student_access_helper.sql");
const reportModel = readMigration("079_modele_bulletin.sql");

describe("migration 076 du lien famille-élève", () => {
  it("crée la fonction attendue avant les politiques du bulletin", () => {
    expect(helper).toMatch(/create or replace function public\.is_family_of\(target_student uuid\)/);
    expect(reportModel).toContain("public.is_family_of(sr.id)");
    expect("076_family_student_access_helper.sql" < "079_modele_bulletin.sql").toBe(true);
  });

  it("vérifie le responsable, l’élève et leur établissement commun", () => {
    expect(helper).toContain("guardian.id = link.guardian_id");
    expect(helper).toContain("student.id = link.student_id");
    expect(helper).toContain("guardian.school_id = link.school_id");
    expect(helper).toContain("student.school_id = link.school_id");
    expect(helper).toContain("guardian.profile_id = auth.uid()");
    expect(helper).toContain("guardian.status = 'active'");
  });

  it("durcit les privilèges de la fonction security definer", () => {
    expect(helper).toMatch(/security definer\s+set search_path = public/);
    expect(helper).toContain("revoke all on function public.is_family_of(uuid) from public");
    expect(helper).toContain("revoke all on function public.is_family_of(uuid) from anon");
    expect(helper).toContain("grant execute on function public.is_family_of(uuid) to authenticated");
  });
});
