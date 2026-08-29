import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(join(process.cwd(), "supabase/migrations/105_secondary_teaching_assignment_integrity.sql"), "utf8").replace(/\r\n/g, "\n");

describe("migration 105 des affectations pédagogiques", () => {
  it("préserve exactement les migrations 001 à 104", () => {
    const expected: Record<string, string> = {
      "100_finance_scolarite.sql": "53d263abb73aa8a20e41197cb4e36c46679830221f490c4f1331a02711cf0c80",
      "101_finance_internal_function_privileges.sql": "e707ca867ff9ed0b7db881bce2a11fd6bf75b777f25a35e80d618467ee5bf3cc",
      "102_student_records_academic_year_integrity.sql": "22f1846efe10d1fa7b1b558c9230d59f4f5457e296a2d0d1663a1e68bdc3d470",
      "103_finance_receipt_sequence_ambiguity.sql": "30a29731842c96f93863449c30004baf6d972bfd0acb2c30eaa0fd3080de9b56",
      "104_secondary_onboarding_selected_levels.sql": "f30d8122b571a50f76597ea83cef57fa561c1eb1a3051fcd397f91c41205d2c7",
    };
    for (const [name, hash] of Object.entries(expected)) {
      const source = readFileSync(join(process.cwd(), "supabase/migrations", name), "utf8").replace(/\r\n/g, "\n");
      expect(createHash("sha256").update(source).digest("hex"), name).toBe(hash);
    }
  });

  it("interrompt l’installation en présence d’incohérences", () => {
    expect(migration).toContain("Migration 105 interrompue");
    expect(migration).toContain("lock table public.school_teaching_assignments in share row exclusive mode;");
    expect(migration).toMatch(/class_group\.school_id = assignment\.school_id/);
    expect(migration).toMatch(/subject\.school_id = assignment\.school_id/);
    expect(migration).toMatch(/subject\.is_active or not assignment\.is_active/);
    expect(migration).toMatch(/academic_year\.school_id = assignment\.school_id/);
    expect(migration).toMatch(/membership\.status = 'active'/);
  });

  it("valide chaque écriture et protège les deux unicités actives", () => {
    expect(migration).toMatch(/before insert or update/);
    expect(migration).toContain("uq_active_secondary_teaching_assignment");
    expect(migration).toContain("where is_active;");
    expect(migration).toContain("uq_active_class_head_teacher");
    expect(migration).toContain("where is_active and is_head_teacher;");
  });

  it("durcit la fonction privilégiée et notifie PostgREST", () => {
    expect(migration).toMatch(/security definer\s+set search_path = public/);
    expect(migration).toContain("revoke all on function public.validate_secondary_teaching_assignment() from public");
    expect(migration).toContain("revoke all on function public.validate_secondary_teaching_assignment() from anon");
    expect(migration).toContain("revoke all on function public.validate_secondary_teaching_assignment() from authenticated");
    expect(migration).toContain("notify pgrst, 'reload schema'");
  });
});
