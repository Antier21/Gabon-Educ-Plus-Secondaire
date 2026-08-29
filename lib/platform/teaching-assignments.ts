import type { ClassRecord } from "@/lib/class-store";
import type { AcademicYear, PlatformWorkspace, SchoolSubject, SchoolUser, TeachingAssignment } from "@/lib/platform/types";
import { isSubjectAllowedForLevel } from "@/lib/school-profiles";

const normalize = (value: string) => value.trim().toLocaleLowerCase("fr");

export function isSubjectCompatibleWithLevel(subjectLabel: string, level: string) {
  return isSubjectAllowedForLevel(subjectLabel, level);
}

export function findMatchingActiveAssignment(
  assignments: readonly TeachingAssignment[],
  draft: Pick<TeachingAssignment, "schoolId" | "academicYearId" | "classId" | "subjectId" | "teacherId">,
) {
  return assignments.find((item) =>
    item.active &&
    item.schoolId === draft.schoolId &&
    item.academicYearId === draft.academicYearId &&
    item.classId === draft.classId &&
    item.subjectId === draft.subjectId &&
    item.teacherId === draft.teacherId
  );
}

export function eligibleSecondaryTeachers(users: readonly SchoolUser[], schoolId: string) {
  return users.filter((user) =>
    user.schoolId === schoolId &&
    ["teacher", "head_teacher"].includes(user.role) &&
    user.status === "active" &&
    user.invitationStatus === "accepted"
  );
}

export type AssignmentDraft = Pick<TeachingAssignment,
  "id" | "schoolId" | "academicYearId" | "classId" | "subjectId" | "teacherId" |
  "startsOn" | "endsOn" | "temporary" | "headTeacher" | "active" | "createdAt" | "updatedAt"
>;

export function validateTeachingAssignment(
  workspace: PlatformWorkspace,
  classes: readonly ClassRecord[],
  draft: AssignmentDraft,
): string | null {
  const schoolId = workspace.school?.id;
  if (!schoolId || draft.schoolId !== schoolId) return "L’établissement de l’affectation est invalide.";

  const classRecord = classes.find((item) => item.id === draft.classId);
  if (!classRecord || (classRecord.schoolId && classRecord.schoolId !== schoolId))
    return "La classe n’appartient pas à cet établissement.";

  const subject = workspace.subjects.find((item) => item.id === draft.subjectId && item.active);
  if (!subject || subject.schoolId !== schoolId) return "La matière n’appartient pas à cet établissement ou est inactive.";
  if (!isSubjectCompatibleWithLevel(subject.label, classRecord.level))
    return `La matière « ${subject.label} » n’est pas autorisée en ${classRecord.level}.`;

  const year = workspace.academicYears.find((item) => item.id === draft.academicYearId);
  if (!year || year.schoolId !== schoolId) return "L’année scolaire n’appartient pas à cet établissement.";
  if (classRecord.academicYear && normalize(classRecord.academicYear) !== normalize(year.label))
    return "La classe ne correspond pas à l’année scolaire sélectionnée.";

  const teacher = eligibleSecondaryTeachers(workspace.users, schoolId).find((item) => item.id === draft.teacherId);
  if (!teacher) return "L’enseignant doit être actif dans cet établissement.";

  const duplicate = draft.active && findMatchingActiveAssignment(
    workspace.assignments.filter((item) => item.id !== draft.id),
    draft,
  );
  if (duplicate) return "Cette affectation active existe déjà pour cet enseignant, cette classe, cette matière et cette année.";

  return null;
}

export function replaceHeadTeacher(
  assignments: readonly TeachingAssignment[],
  selected: TeachingAssignment,
  changedAt: string,
) {
  return assignments.map((item) => {
    if (item.id === selected.id) return { ...item, headTeacher: true, updatedAt: changedAt };
    if (item.active && item.headTeacher && item.classId === selected.classId && item.academicYearId === selected.academicYearId)
      return { ...item, headTeacher: false, updatedAt: changedAt };
    return item;
  });
}

export function assignmentsForTeacher(workspace: PlatformWorkspace, teacherId: string) {
  const schoolId = workspace.school?.id;
  return workspace.assignments.filter((item) =>
    item.active && item.teacherId === teacherId && item.schoolId === schoolId
  );
}

export function subjectForAssignment(subjects: readonly SchoolSubject[], assignment: TeachingAssignment) {
  return subjects.find((subject) => subject.id === assignment.subjectId && subject.schoolId === assignment.schoolId);
}

export function yearForAssignment(years: readonly AcademicYear[], assignment: TeachingAssignment) {
  return years.find((year) => year.id === assignment.academicYearId && year.schoolId === assignment.schoolId);
}
