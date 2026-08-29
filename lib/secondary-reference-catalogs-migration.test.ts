import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("migration 106 du catalogue secondaire", () => {
  const sql = readFileSync(join(process.cwd(), "supabase/migrations/106_secondary_reference_catalogs.sql"), "utf8");
  it("installe les dix matières idempotemment sans catalogue primaire", () => {
    for (const label of ["Français","Mathématiques","Anglais","Histoire-Géographie","Instruction civique","SVT","Physique-Chimie","Éducation physique et sportive","Espagnol","Philosophie"])
      expect(sql).toContain(`'${label}'`);
    expect(sql).toContain("on conflict (school_id, code) do nothing");
    expect(sql).not.toMatch(/EDM\s*\/\s*EAS/i);
    expect(sql).not.toMatch(/préscolaire|1ère Année|6e Année/i);
  });
  it("répare l’existant, sécurise les fonctions et conserve les niveaux choisis", () => {
    expect(sql).toContain("perform public.install_secondary_subject_catalog(school.id, responsible_id)");
    expect(sql.match(/set search_path = public/g)).toHaveLength(2);
    expect(sql).toContain("from public, anon, authenticated");
    expect(sql).toContain("where allowed.code = any(requested_level_codes)");
    expect(sql).toContain("notify pgrst, 'reload schema'");
  });
});
