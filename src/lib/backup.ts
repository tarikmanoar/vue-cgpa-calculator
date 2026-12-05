import { z } from 'zod'
import { GRADE_LETTERS } from '@/data/grades'
import { departments, type DepartmentId } from '@/data/departments'

// Validation of backup files for Data Management > Import.
//
// Two shapes are accepted:
//  - the app's own export ("version": "1.0"): courseGrades is an object
//    { "CSE-111": "A+", ... }; newer exports also carry activeDepartmentId
//  - "version 2" files such as demo-data/*.json: courseGrades is a list of
//    [code, grade] pairs, plus activeDepartmentId
// In both, semesterGPAs is an object { "1": 3.85, ... }.

export interface BackupData {
  activeDepartmentId?: DepartmentId
  courseGrades: Record<string, string>
  semesterGPAs: Record<number, number>
  darkMode?: boolean
}

export type ParseBackupResult =
  | { success: true; data: BackupData }
  | { success: false; message: string }

const isDepartmentId = (id: string): id is DepartmentId =>
  Object.prototype.hasOwnProperty.call(departments, id)

// '' is how the app stores a cleared grade selection; such entries are accepted and dropped
const grade = z.string().refine(
  g => g === '' || GRADE_LETTERS.includes(g),
  g => ({ message: `"${g}" is not a grade (expected one of ${GRADE_LETTERS.join(', ')})` }),
)

const gpa = z
  .number({ invalid_type_error: 'GPA must be a number' })
  .finite()
  .min(0, 'GPA must be between 0.00 and 4.00')
  .max(4, 'GPA must be between 0.00 and 4.00')

// v2 files list grades as [code, grade] pairs; turn a well-formed list into an object
const pairsToObject = (value: unknown) =>
  Array.isArray(value) && value.every(e => Array.isArray(e) && e.length === 2 && typeof e[0] === 'string')
    ? Object.fromEntries(value)
    : value

const backupSchema = z.object({
  version: z.union([z.string().min(1), z.number()], {
    errorMap: () => ({ message: 'missing file version' }),
  }),
  activeDepartmentId: z.string().optional(),
  courseGrades: z.preprocess(
    pairsToObject,
    z.record(z.string().trim().min(1, 'empty course code'), grade, {
      invalid_type_error: 'must be an object or a list of [course code, grade] pairs',
      required_error: 'missing',
    }),
  ),
  semesterGPAs: z.record(z.string().regex(/^\d+$/, 'semester must be a whole number'), gpa, {
    invalid_type_error: 'must be an object of semester: GPA',
    required_error: 'missing',
  }),
  darkMode: z.boolean().optional(),
})

/**
 * Parses and validates a backup file. Semester numbers are checked against the file's
 * department when it names a valid one, otherwise against `currentDepartmentId`.
 */
export function parseBackup(json: string, currentDepartmentId: DepartmentId): ParseBackupResult {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return { success: false, message: 'Invalid file: this is not a JSON file.' }
  }

  const schema = backupSchema.superRefine((data, ctx) => {
    const fileDepartment = data.activeDepartmentId
    if (fileDepartment !== undefined && !isDepartmentId(fileDepartment)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['activeDepartmentId'],
        message: `unknown department "${fileDepartment}"`,
      })
      return
    }
    const department = departments[(fileDepartment as DepartmentId | undefined) ?? currentDepartmentId]
    for (const key of Object.keys(data.semesterGPAs)) {
      const semester = Number(key)
      if (semester < 1 || semester > department.totalSemesters) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['semesterGPAs', key],
          message: `${department.shortName} has no semester ${key} (1-${department.totalSemesters})`,
        })
      }
    }
  })

  const result = schema.safeParse(raw)
  if (!result.success) {
    const [first, ...rest] = result.error.issues
    const where = first.path.length ? `${first.path.join('.')}: ` : ''
    const more = rest.length ? ` (and ${rest.length} more problem${rest.length > 1 ? 's' : ''})` : ''
    return { success: false, message: `Invalid file: ${where}${first.message}${more}` }
  }

  const { activeDepartmentId, courseGrades, semesterGPAs, darkMode } = result.data
  const data: BackupData = {
    courseGrades: Object.fromEntries(Object.entries(courseGrades).filter(([, g]) => g !== '')),
    semesterGPAs: Object.fromEntries(Object.entries(semesterGPAs).map(([sem, value]) => [Number(sem), value])),
  }
  if (activeDepartmentId !== undefined) data.activeDepartmentId = activeDepartmentId as DepartmentId
  if (darkMode !== undefined) data.darkMode = darkMode
  return { success: true, data }
}
