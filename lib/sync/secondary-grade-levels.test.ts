import { describe, expect, it } from "vitest";
import { resolveSecondaryGradeLevelCode, SECONDARY_GRADE_LEVEL_CODES } from "./secondary-grade-levels";

describe("catalogue canonique des niveaux secondaires", () => {
  it("résout les sept libellés visibles et les codes Supabase historiques", () => {
    for (const [visible, code] of Object.entries(SECONDARY_GRADE_LEVEL_CODES)) {
      expect(resolveSecondaryGradeLevelCode(visible)).toBe(code);
      expect(resolveSecondaryGradeLevelCode(code.toLowerCase())).toBe(code);
    }
  });
  it("ne confond jamais la 6e secondaire avec la 6e Année primaire", () => {
    expect(resolveSecondaryGradeLevelCode("6e")).toBe("6E");
    expect(resolveSecondaryGradeLevelCode("6e Année")).toBeNull();
  });
});
