export const SECONDARY_GRADE_LEVEL_CODES = {
  "6e": "6E",
  "5e": "5E",
  "4e": "4E",
  "3e": "3E",
  "2nde": "2NDE",
  "1re": "1ERE",
  Terminale: "TLE",
} as const;

function key(value: string) {
  return value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
}

const aliases = new Map<string, string>([
  ...Object.entries(SECONDARY_GRADE_LEVEL_CODES).flatMap(([visible, code]) => [
    [key(visible), code],
    [key(code), code],
  ] as const),
  ["SIXIEME", "6E"], ["CINQUIEME", "5E"], ["QUATRIEME", "4E"],
  ["TROISIEME", "3E"], ["SECONDE", "2NDE"], ["PREMIERE", "1ERE"],
]);

/** Renvoie le code global Supabase, sans confondre le primaire « 6e Année ». */
export function resolveSecondaryGradeLevelCode(value: string): string | null {
  return aliases.get(key(value)) || null;
}
