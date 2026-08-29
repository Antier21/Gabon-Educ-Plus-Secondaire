import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migrationPath = resolve(process.cwd(), "supabase/migrations/104_secondary_onboarding_selected_levels.sql");
const source = readFileSync(migrationPath, "utf8").replace(/\r\n/g, "\n");
const lower = source.toLowerCase();

describe("inscription atomique de l’établissement secondaire", () => {
  it("crée une RPC secondaire distincte sans modifier les anciennes migrations", () => {
    expect(lower).toContain("create or replace function public.register_secondary_school_from_onboarding(");
    expect(lower).toContain("requested_level_codes text[]");
    expect(lower).toContain("'complex_school'");
  });

  it("n’autorise que les niveaux de la 6e à la Terminale", () => {
    expect(source).toContain("array['6e','5e','4e','3e','2nde','1re','Terminale']");
    expect(lower).toContain("not (requested.code = any(allowed_level_codes))");
    expect(lower).toContain("foreach level_code in array selected_level_codes");
  });

  it("reste atomique et protège l’exécution directe", () => {
    expect(lower).toContain("language plpgsql");
    expect(lower).toContain("security definer");
    expect(lower).toContain("set search_path = public");
    expect(lower).toContain("auth.uid()");
    expect(lower).toContain("revoke all on function public.register_secondary_school_from_onboarding");
    expect(lower).toContain("from public, anon, authenticated");
    expect(lower).toContain("grant execute on function public.register_secondary_school_from_onboarding");
    expect(lower).toContain("to authenticated");
  });

  it("conserve les migrations 100 à 103 exactement après normalisation LF", () => {
    const expected: Record<string, string> = {
      "100_finance_scolarite.sql": "53d263abb73aa8a20e41197cb4e36c46679830221f490c4f1331a02711cf0c80",
      "101_finance_internal_function_privileges.sql": "e707ca867ff9ed0b7db881bce2a11fd6bf75b777f25a35e80d618467ee5bf3cc",
      "102_student_records_academic_year_integrity.sql": "22f1846efe10d1fa7b1b558c9230d59f4f5457e296a2d0d1663a1e68bdc3d470",
      "103_finance_receipt_sequence_ambiguity.sql": "30a29731842c96f93863449c30004baf6d972bfd0acb2c30eaa0fd3080de9b56",
    };
    for (const [file, hash] of Object.entries(expected)) {
      const normalized = readFileSync(resolve(process.cwd(), "supabase/migrations", file), "utf8").replace(/\r\n/g, "\n");
      expect(createHash("sha256").update(normalized).digest("hex")).toBe(hash);
    }
  });
});
