import { describe, expect, it } from "vitest";
import { DEFAULT_SUBJECTS_BY_SCHOOL_TYPE, filterLevelsForSchoolType, getDefaultLevelsForSchoolType, getDefaultSchoolProfile, getDefaultSubjectsForLevel, getSchoolProfileByKey, groupLevelsByCycle, isLevelAllowedForSchoolType, isPreschoolLevel, isSubjectAllowedForLevel, levelCycleForCode, normalizeSchoolLevel, PRESCHOOL_LEARNING_DOMAINS, SCHOOL_PROFILE_OPTIONS, SECONDARY_LEVELS, selectSchoolLevels } from "./school-profiles";
import { PRODUCT, PRODUCT_EDITION, productAllowsSchoolType } from "./product-edition";

describe("school profile integrity", () => {
  it("active l’édition secondaire et ses paramètres pédagogiques", () => {
    expect(PRODUCT_EDITION).toBe("secondary");
    expect(PRODUCT).toMatchObject({
      name: "Gabon Éduc+ Secondaire",
      defaultProfileKey: "secondary-school",
      maxScore: 20,
      passThreshold: 10,
      bulletinTemplate: "secondary_term_report",
    });
  });
  it("keeps the primary list separate and unifies all secondary levels", () => {
    expect(getDefaultLevelsForSchoolType("primary")).toEqual(["Petite Section","Moyenne Section","Grande Section","1ère Année","2e Année","3e Année","4e Année","5e Année"]);
    expect(getDefaultLevelsForSchoolType("middle_school")).toEqual(["6e","5e","4e","3e","2nde","1re","Terminale"]);
    expect(getDefaultLevelsForSchoolType("high_school")).toEqual(["6e","5e","4e","3e","2nde","1re","Terminale"]);
    expect(isLevelAllowedForSchoolType("3e","high_school")).toBe(true);
    expect(isLevelAllowedForSchoolType("6e Année","high_school")).toBe(false);
    expect(isLevelAllowedForSchoolType("CM2","primary")).toBe(true);
    expect(isLevelAllowedForSchoolType("2nde","high_school")).toBe(true);
  });
  it("normalizes common aliases", () => {
    expect(normalizeSchoolLevel("PS")).toBe("Petite Section");
    expect(normalizeSchoolLevel("moyenne section")).toBe("Moyenne Section");
    expect(normalizeSchoolLevel("6ème")).toBe("6e");
    expect(normalizeSchoolLevel("Seconde")).toBe("2nde");
    expect(normalizeSchoolLevel("TLE")).toBe("Terminale");
  });
  it("réserve les domaines et l’évaluation de maîtrise aux sections maternelles", () => {
    expect(isPreschoolLevel("PS")).toBe(true);
    expect(isPreschoolLevel("Grande Section")).toBe(true);
    expect(isPreschoolLevel("1ère Année")).toBe(false);
    expect(getDefaultSubjectsForLevel("Moyenne Section")).toEqual([...PRESCHOOL_LEARNING_DOMAINS]);
    expect(getDefaultSubjectsForLevel("2e Année")).not.toContain("Langage et communication");
  });
  it("distingue les cycles pédagogiques sans créer de profils séparés", () => {
    for (const level of ["6e", "5e", "4e", "3e"]) expect(levelCycleForCode(level)).toBe("Collège");
    for (const level of ["2nde", "1re", "Terminale"]) expect(levelCycleForCode(level)).toBe("Lycée");
  });
  it("associe les catalogues de matières au cycle du niveau", () => {
    expect(getDefaultSubjectsForLevel("6e")).toEqual(DEFAULT_SUBJECTS_BY_SCHOOL_TYPE.middle_school.filter((subject) => subject !== "Espagnol"));
    expect(getDefaultSubjectsForLevel("3e")).toEqual(DEFAULT_SUBJECTS_BY_SCHOOL_TYPE.middle_school);
    expect(getDefaultSubjectsForLevel("2nde")).toEqual(DEFAULT_SUBJECTS_BY_SCHOOL_TYPE.high_school);
    expect(getDefaultSubjectsForLevel("Terminale")).toEqual(DEFAULT_SUBJECTS_BY_SCHOOL_TYPE.high_school);
    for (const level of ["6e", "5e", "4e", "3e", "2nde", "1re", "Terminale"]) {
      const subjects = getDefaultSubjectsForLevel(level);
      expect(subjects).not.toContain("EDM / EAS");
      expect(subjects.some((subject) => PRESCHOOL_LEARNING_DOMAINS.includes(subject as (typeof PRESCHOOL_LEARNING_DOMAINS)[number]))).toBe(false);
    }
  });
  it("propose l’Espagnol à partir de la 4e", () => {
    expect(getDefaultSubjectsForLevel("6e")).not.toContain("Espagnol");
    expect(getDefaultSubjectsForLevel("5e")).not.toContain("Espagnol");
    expect(getDefaultSubjectsForLevel("4e")).toContain("Espagnol");
    expect(getDefaultSubjectsForLevel("3e")).toContain("Espagnol");
    for (const level of ["2nde", "1re", "Terminale"]) expect(getDefaultSubjectsForLevel(level)).toContain("Espagnol");
  });
  it("valide les affectations d’Espagnol selon le niveau exact", () => {
    expect(isSubjectAllowedForLevel("Espagnol", "6e")).toBe(false);
    expect(isSubjectAllowedForLevel("Espagnol", "5e")).toBe(false);
    expect(isSubjectAllowedForLevel("Espagnol", "4e")).toBe(true);
    expect(isSubjectAllowedForLevel("Espagnol", "3e")).toBe(true);
    expect(isSubjectAllowedForLevel("Espagnol", "2nde")).toBe(true);
    expect(isSubjectAllowedForLevel("Atelier de lecture", "6e")).toBe(true);
  });
  it("deduplicates configured levels", () => {
    const levels=[{code:"6e"},{code:"6ème"},{code:"CM2"},{code:"5e"}];
    expect(filterLevelsForSchoolType(levels,"middle_school").map(x=>normalizeSchoolLevel(x.code))).toEqual(["6e","5e"]);
  });
  it("exposes only profiles compatible with the product edition", () => {
    expect(SCHOOL_PROFILE_OPTIONS).toHaveLength(1);
    expect(SCHOOL_PROFILE_OPTIONS.every((profile) => productAllowsSchoolType(profile.schoolType))).toBe(true);
    expect(SCHOOL_PROFILE_OPTIONS[0]).toMatchObject({ key: "secondary-school", label: "Établissement secondaire", schoolType: "complex_school" });
    expect(SCHOOL_PROFILE_OPTIONS.some((profile) => profile.schoolType === "primary")).toBe(false);
    expect(SCHOOL_PROFILE_OPTIONS.some((profile) => profile.schoolType === "middle_school" || profile.schoolType === "high_school")).toBe(false);
    expect(getDefaultLevelsForSchoolType("complex_school")).toEqual(["6e","5e","4e","3e","2nde","1re","Terminale"]);
  });
  it("impose le profil unique dans l’onboarding secondaire", () => {
    expect(getDefaultSchoolProfile()).toMatchObject({ key: "secondary-school", schoolType: "complex_school" });
    expect(getSchoolProfileByKey("primary-school")).toBeNull();
    expect(getSchoolProfileByKey("middle-school")).toBeNull();
    expect(getSchoolProfileByKey("high-school")).toBeNull();
  });
  it("propose exactement les niveaux secondaires dans l’ordre scolaire", () => {
    expect(getDefaultLevelsForSchoolType("complex_school")).toEqual([...SECONDARY_LEVELS]);
    expect(groupLevelsByCycle(SECONDARY_LEVELS)).toEqual({
      "Collège": ["6e", "5e", "4e", "3e"],
      "Lycée": ["2nde", "1re", "Terminale"],
    });
  });
  it("autorise une ouverture partielle sans changer le profil", () => {
    expect(selectSchoolLevels(["Terminale", "6ème", "3e", "CM2", "PS"], "complex_school")).toEqual(["6e", "3e", "Terminale"]);
    expect(getDefaultSchoolProfile()).toMatchObject({ key: "secondary-school", schoolType: "complex_school" });
  });
  it("accepte chaque niveau secondaire et refuse les niveaux primaire et maternel", () => {
    for (const level of SECONDARY_LEVELS) {
      expect(isLevelAllowedForSchoolType(level, "complex_school")).toBe(true);
      expect(isPreschoolLevel(level)).toBe(false);
    }
    for (const level of ["Petite Section", "Grande Section", "1ère Année", "CM2"]) {
      expect(isLevelAllowedForSchoolType(level, "complex_school")).toBe(false);
    }
  });
});
