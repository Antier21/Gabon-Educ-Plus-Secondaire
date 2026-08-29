import { describe, expect, it } from "vitest";
import type { ClassRecord } from "@/lib/class-store";
import type { PlatformWorkspace, TeachingAssignment } from "@/lib/platform/types";
import { assignmentsForTeacher, eligibleSecondaryTeachers, findMatchingActiveAssignment, isSubjectCompatibleWithLevel, replaceHeadTeacher, validateTeachingAssignment } from "./teaching-assignments";

const now = "2026-08-29T00:00:00.000Z";
const classes: ClassRecord[] = [
  { id: "c6", schoolId: "s1", name: "6e A", level: "6e", room: "", academicYear: "2026-2027", mainSubject: "", students: [], updatedAt: now },
  { id: "c4", schoolId: "s1", name: "4e A", level: "4e", room: "", academicYear: "2026-2027", mainSubject: "", students: [], updatedAt: now },
];
const assignment = (overrides: Partial<TeachingAssignment> = {}): TeachingAssignment => ({
  id: "a1", schoolId: "s1", academicYearId: "y1", classId: "c4", subjectId: "spanish", teacherId: "t1",
  startsOn: "", endsOn: "", temporary: false, headTeacher: false, active: true, createdAt: now, updatedAt: now, ...overrides,
});
const workspace = (): PlatformWorkspace => ({
  school: { id: "s1", schoolType: "complex_school", schoolSector: "public", name: "Lycée", acronym: "S1", registrationNumber: "", province: "", district: "", neighborhood: "", phone: "", email: "", address: "", city: "", website: "", logoUrl: "", stampUrl: "", headName: "", motto: "", activeAcademicYearId: "y1", periodSystem: "trimester", maxScore: 20, passThreshold: 10, bulletinModel: "", timezone: "Africa/Libreville", language: "fr", isActive: true, createdAt: now, updatedAt: now },
  users: [
    { id: "t1", schoolId: "s1", firstName: "A", lastName: "Un", email: "", phone: "", role: "teacher", status: "active", scopeClassIds: [], invitationStatus: "accepted", invitedAt: now, expiresAt: "", createdAt: now, updatedAt: now },
    { id: "inactive", schoolId: "s1", firstName: "B", lastName: "Deux", email: "", phone: "", role: "teacher", status: "suspended", scopeClassIds: [], invitationStatus: "accepted", invitedAt: now, expiresAt: "", createdAt: now, updatedAt: now },
    { id: "other", schoolId: "s2", firstName: "C", lastName: "Trois", email: "", phone: "", role: "teacher", status: "active", scopeClassIds: [], invitationStatus: "accepted", invitedAt: now, expiresAt: "", createdAt: now, updatedAt: now },
  ],
  academicYears: [{ id: "y1", schoolId: "s1", label: "2026-2027", startsOn: "", endsOn: "", active: true, archived: false, createdAt: now, updatedAt: now }],
  periods: [], levels: [], students: [], guardians: [], guardianLinks: [],
  subjects: [
    { id: "spanish", schoolId: "s1", code: "ESP", label: "Espagnol", color: "", icon: "", levelId: "", coefficient: 1, weeklyHours: 0, category: "", bulletinOrder: 1, active: true, createdAt: now, updatedAt: now },
    { id: "custom", schoolId: "s1", code: "ROB", label: "Robotique", color: "", icon: "", levelId: "", coefficient: 1, weeklyHours: 0, category: "", bulletinOrder: 2, active: true, createdAt: now, updatedAt: now },
  ], assignments: [], timetable: [], attendance: [], announcements: [], documents: [], migrationJournal: [], reportWorkflow: [], updatedAt: now,
});

describe("affectations pédagogiques secondaires", () => {
  it("ne propose que les enseignants actifs et acceptés de l’établissement", () => {
    expect(eligibleSecondaryTeachers(workspace().users, "s1").map((item) => item.id)).toEqual(["t1"]);
  });
  it("autorise plusieurs matières et plusieurs classes sans attribution automatique", () => {
    const state = workspace();
    state.assignments = [assignment(), assignment({ id: "a2", subjectId: "custom" }), assignment({ id: "a3", classId: "c6", subjectId: "custom" })];
    expect(assignmentsForTeacher(state, "t1")).toHaveLength(3);
  });
  it("refuse un doublon actif mais conserve la même combinaison inactive", () => {
    const state = workspace(); state.assignments = [assignment()];
    expect(validateTeachingAssignment(state, classes, assignment({ id: "new" }))).toContain("existe déjà");
    state.assignments[0].active = false;
    expect(validateTeachingAssignment(state, classes, assignment({ id: "new" }))).toBeNull();
  });
  it("retrouve une affectation active existante pour la promouvoir sans duplication", () => {
    const state = workspace();
    state.assignments = [assignment(), assignment({ id: "inactive-a", active: false })];
    expect(findMatchingActiveAssignment(state.assignments, assignment({ id: "new" }))?.id).toBe("a1");
    expect(findMatchingActiveAssignment([assignment({ active: false })], assignment({ id: "new" }))).toBeUndefined();
  });
  it("vérifie établissement, classe, matière, année et enseignant actif", () => {
    expect(validateTeachingAssignment(workspace(), classes, assignment({ schoolId: "s2" }))).toContain("établissement");
    expect(validateTeachingAssignment(workspace(), classes, assignment({ classId: "missing" }))).toContain("classe");
    expect(validateTeachingAssignment(workspace(), classes, assignment({ subjectId: "missing" }))).toContain("matière");
    expect(validateTeachingAssignment(workspace(), classes, assignment({ academicYearId: "missing" }))).toContain("année");
    expect(validateTeachingAssignment(workspace(), classes, assignment({ teacherId: "inactive" }))).toContain("actif");
    expect(validateTeachingAssignment(workspace(), classes, assignment({ teacherId: "other" }))).toContain("actif");
  });
  it("refuse une classe rattachée à une autre année scolaire", () => {
    const state = workspace();
    state.academicYears.push({ ...state.academicYears[0], id: "y2", label: "2027-2028", active: false });
    expect(validateTeachingAssignment(state, classes, assignment({ academicYearId: "y2" }))).toContain("année scolaire sélectionnée");
  });
  it("applique l’Espagnol par niveau et autorise les matières personnalisées", () => {
    expect(isSubjectCompatibleWithLevel("Espagnol", "6e")).toBe(false);
    expect(isSubjectCompatibleWithLevel("Espagnol", "5e")).toBe(false);
    for (const level of ["4e", "3e", "2nde", "1re", "Terminale"]) expect(isSubjectCompatibleWithLevel("Espagnol", level)).toBe(true);
    expect(validateTeachingAssignment(workspace(), classes, assignment({ classId: "c6" }))).toContain("pas autorisée");
    expect(validateTeachingAssignment(workspace(), classes, assignment({ classId: "c6", subjectId: "custom" }))).toBeNull();
  });
  it("remplace le professeur principal sans supprimer ses autres affectations ni dupliquer la nouvelle", () => {
    const oldHead = assignment({ id: "old", teacherId: "t2", headTeacher: true });
    const oldOther = assignment({ id: "other-subject", teacherId: "t2", subjectId: "custom" });
    const selected = assignment({ id: "selected" });
    const result = replaceHeadTeacher([oldHead, oldOther, selected], selected, "later");
    expect(result).toHaveLength(3);
    expect(result.find((item) => item.id === "old")?.headTeacher).toBe(false);
    expect(result.find((item) => item.id === "other-subject")).toEqual(oldOther);
    expect(result.find((item) => item.id === "selected")?.headTeacher).toBe(true);
  });
  it("limite l’espace enseignant à ses affectations actives dans son établissement", () => {
    const state = workspace();
    state.assignments = [assignment(), assignment({ id: "colleague", teacherId: "t2" }), assignment({ id: "foreign", schoolId: "s2" }), assignment({ id: "inactive-a", active: false })];
    expect(assignmentsForTeacher(state, "t1").map((item) => item.id)).toEqual(["a1"]);
  });
});
