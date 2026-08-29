import { describe, expect, it, vi } from "vitest";
import { CLASS_LEVELS, classesToCsv, parseStudentCsv, resolveConfiguredClassLevels } from "./class-store";
import { SECONDARY_LEVELS, isLevelAllowedForSchoolType } from "./school-profiles";

describe("import et export des élèves", () => {
  it("importe un CSV avec en-tête", () => { vi.stubGlobal("crypto", { randomUUID: () => "id" }); expect(parseStudentCsv("Nom;Prénom;E-mail\nOndo;Élise;elise@test.ga")).toEqual([{ id: "id", lastName: "Ondo", firstName: "Élise", email: "elise@test.ga" }]); vi.unstubAllGlobals(); });
  it("exporte une liste au format français", () => { const csv = classesToCsv({ id:"c",name:"5e A1",level:"5e",room:"",academicYear:"2026-2027",mainSubject:"Français",updatedAt:"",students:[{id:"s",firstName:"Abel",lastName:"Ondo",email:"",updatedAt:""}] }); expect(csv).toContain("Nom;Prénom;E-mail"); expect(csv).toContain('"Ondo";"Abel";""'); });
  it("limite le formulaire actif aux niveaux secondaires", () => {
    expect(CLASS_LEVELS).toEqual([...SECONDARY_LEVELS]);
    for (const level of CLASS_LEVELS) expect(isLevelAllowedForSchoolType(level, "complex_school")).toBe(true);
    for (const level of ["Petite Section", "1ère Année", "CM2"]) expect(CLASS_LEVELS).not.toContain(level);
  });
  it("limite la création aux niveaux réellement ouverts par l’établissement", () => {
    expect(resolveConfiguredClassLevels([
      { schoolId: "school-a", code: "Terminale", active: true },
      { schoolId: "school-a", code: "6ème", active: true },
      { schoolId: "school-a", code: "3e", active: false },
      { schoolId: "school-a", code: "CM2", active: true },
      { schoolId: "school-b", code: "5e", active: true },
    ], { schoolId: "school-a", schoolType: "complex_school" })).toEqual(["6e", "Terminale"]);
  });
});
