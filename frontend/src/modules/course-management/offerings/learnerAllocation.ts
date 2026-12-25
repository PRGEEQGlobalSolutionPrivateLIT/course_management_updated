
import type { Data, RecordRow } from '../../foundation/store';

/* =========================================================
   COMMON HELPERS
========================================================= */

export const ids = (v?: string): string[] => {
  try {
    const a = JSON.parse(v || '[]');

    return Array.isArray(a)
      ? [...new Set(
          a.filter(
            (x): x is string =>
              typeof x === 'string' && x.trim() !== ''
          )
        )]
      : [];
  } catch {
    return [];
  }
};

const norm = (v?: string) =>
  (v || '').trim().toLowerCase();

const same = (a?: string, b?: string) =>
  !!norm(a) && norm(a) === norm(b);

const field = (
  row: RecordRow,
  ...keys: string[]
): string => {
  for (const key of keys) {
    const value = row[key];

    if (
      typeof value === 'string' &&
      value.trim() !== ''
    ) {
      return value;
    }
  }

  return '';
};

/* =========================================================
   LEARNER AND REGISTRATION VALIDATION
========================================================= */

export const activeLearner = (
  u: RecordRow
): boolean =>
  ['student', 'learner'].includes(norm(u.role)) &&
  norm(u.status) === 'active';

export const liveRegistration = (
  r: RecordRow
): boolean =>
  ![
    'cancelled',
    'canceled',
    'inactive',
    'deleted',
    'withdrawn',
    'archived',
    'pending',
    'rejected',
    'suspended',
    'revoked'
  ].includes(norm(r.status));

/* =========================================================
   BATCH AND SECTION GROUPS
========================================================= */

export type Group = {
  batch: string;
  section: string;
};

export function groupsOf(
  o: RecordRow
): Group[] {
  try {
    const a = JSON.parse(o.groups || 'null');

    if (Array.isArray(a)) {
      const groups: Group[] = [];

      for (const item of a) {
        if (
          !item ||
          typeof item.batch !== 'string' ||
          !item.batch.trim() ||
          typeof item.section !== 'string'
        ) {
          continue;
        }

        const group: Group = {
          batch: item.batch.trim(),
          section: item.section.trim()
        };

        if (
          !groups.some(
            g =>
              same(g.batch, group.batch) &&
              norm(g.section) === norm(group.section)
          )
        ) {
          groups.push(group);
        }
      }

      if (groups.length || !o.batch) {
        return groups;
      }
    }
  } catch {
    // Preserve compatibility with legacy offering records.
  }

  return o.batch
    ? [
        {
          batch: o.batch,
          section:
            norm(o.allocationScope) === 'batch'
              ? ''
              : o.section || ''
        }
      ]
    : [];
}

/* =========================================================
   OVERLAPPING ALLOCATION VALIDATION
========================================================= */

export const overlaps = (
  a: RecordRow,
  b: RecordRow
): boolean =>
  groupsOf(a).some(x =>
    groupsOf(b).some(
      y =>
        same(x.batch, y.batch) &&
        (
          !x.section ||
          !y.section ||
          same(x.section, y.section)
        )
    )
  );

/* =========================================================
   RECORD RESOLUTION
========================================================= */

function resolve(
  rows: RecordRow[],
  v?: string
): RecordRow | undefined {
  if (!v?.trim()) {
    return undefined;
  }

  const exact = rows.find(r => r.id === v);

  if (exact) {
    return exact;
  }

  const matches = rows.filter(
    r => same(r.name, v)
  );

  return matches.length === 1
    ? matches[0]
    : undefined;
}

/* =========================================================
   INSTITUTION AND TENANT VALIDATION
========================================================= */

function institutionMatches(
  u: RecordRow,
  o: RecordRow
): boolean {
  const learnerInstitution = field(
    u,
    'institutionId',
    'institution'
  );

  const offeringInstitution = field(
    o,
    'institutionId',
    'institution'
  );

  if (
    learnerInstitution &&
    offeringInstitution &&
    !same(
      learnerInstitution,
      offeringInstitution
    )
  ) {
    return false;
  }

  const learnerTenant = field(
    u,
    'tenantId',
    'tenant'
  );

  const offeringTenant = field(
    o,
    'tenantId',
    'tenant'
  );

  if (
    learnerTenant &&
    offeringTenant &&
    !same(learnerTenant, offeringTenant)
  ) {
    return false;
  }

  return true;
}

/* =========================================================
   PROGRAMME VALIDATION
========================================================= */

function programmeMatches(
  d: Data,
  u: RecordRow,
  o: RecordRow,
  batch?: RecordRow
): boolean {
  const mapping = (d.curriculumCourses || [])
    .find(m => m.id === o.mapping);

  const curriculumId =
    o.curriculum ||
    mapping?.curriculum ||
    '';

  const curriculum = (d.curricula || [])
    .find(c => c.id === curriculumId);

  const offeringProgramme =
    field(o, 'programme', 'programmeId') ||
    (
      curriculum
        ? field(
            curriculum,
            'programme',
            'programmeId'
          )
        : ''
    );

  if (!offeringProgramme) {
    return true;
  }

  const learnerProgramme =
    field(u, 'programme', 'programmeId') ||
    (
      batch
        ? field(
            batch,
            'programme',
            'programmeId'
          )
        : ''
    );

  if (!learnerProgramme) {
    return false;
  }

  const programmes = d.programmes || [];

  const expected = resolve(
    programmes,
    offeringProgramme
  );

  const actual = resolve(
    programmes,
    learnerProgramme
  );

  if (expected && actual) {
    return expected.id === actual.id;
  }

  return same(
    learnerProgramme,
    offeringProgramme
  );
}

/* =========================================================
   ACADEMIC OFFERING IDENTIFICATION
========================================================= */

function requiresAcademicAllocation(
  o: RecordRow
): boolean {
  const template = norm(
    field(
      o,
      'template',
      'tenantType',
      'institutionType'
    )
  );

  return (
    !!o.mapping ||
    !!o.curriculum ||
    [
      'university',
      'college',
      'school'
    ].includes(template) ||
    [
      'batch',
      'section'
    ].includes(norm(o.allocationScope))
  );
}

/* =========================================================
   ELIGIBLE LEARNER IDENTIFICATION
========================================================= */

export function eligibleLearners(
  d: Data,
  o: RecordRow
): RecordRow[] {
  const bs = d.batches || [];
  const ss = d.sections || [];
  const groups = groupsOf(o);

  const eligible = (d.users || []).filter(u => {
    if (!activeLearner(u)) {
      return false;
    }

    if (!institutionMatches(u, o)) {
      return false;
    }

    /*
     * Non-academic offerings may not require
     * an academic batch or section.
     */
    if (!groups.length) {
      if (requiresAcademicAllocation(o)) {
        return false;
      }

      const learnerBatch = resolve(bs, u.batch);

      return programmeMatches(
        d,
        u,
        o,
        learnerBatch
      );
    }

    /*
     * Academic and cohort-based offerings.
     */
    return groups.some(g => {
      const batch = resolve(bs, g.batch);

      if (!batch) {
        return false;
      }

      const scopedSections = ss.filter(
        s =>
          resolve(bs, s.batch)?.id === batch.id
      );

      const learnerBatch = resolve(
        bs,
        u.batch
      );

      const learnerSection = resolve(
        scopedSections,
        u.section
      );

      /*
       * Reject conflicting batch assignments.
       */
      if (
        u.batch &&
        learnerBatch?.id !== batch.id
      ) {
        return false;
      }

      /*
       * Reject sections belonging to
       * another batch.
       */
      if (u.section && !learnerSection) {
        return false;
      }

      /*
       * The learner must belong to either
       * the batch or a section of that batch.
       */
      if (!learnerBatch && !learnerSection) {
        return false;
      }

      if (
        !programmeMatches(d, u, o, batch)
      ) {
        return false;
      }

      /*
       * Entire batch allocation.
       */
      if (!g.section) {
        return true;
      }

      /*
       * Section-specific allocation.
       * Supports both stored IDs and names.
       */
      const targetSection = resolve(
        scopedSections,
        g.section
      );

      return (
        !!targetSection &&
        learnerSection?.id === targetSection.id
      );
    });
  });

  /*
   * Prevent duplicate learner records
   * from entering allocation results.
   */
  return eligible.filter(
    (u, index, rows) =>
      !!u.id &&
      rows.findIndex(r => r.id === u.id) === index
  );
}

/* =========================================================
   OFFERING CAPACITY
========================================================= */

function offeringCapacity(
  o: RecordRow
): number {
  const raw = field(
    o,
    'capacity',
    'maxLearners',
    'maxParticipants'
  );

  if (!raw) {
    return Infinity;
  }

  const capacity = Number(raw);

  return (
    Number.isFinite(capacity) &&
    capacity > 0
  )
    ? Math.floor(capacity)
    : Infinity;
}

/* =========================================================
   AUTOMATIC REGISTRATION SYNCHRONIZATION
========================================================= */

export function syncRegistrations(
  d: Data
): Data {
  const registrations = [
    ...(d.registrations || [])
  ];

  let changed = false;

  for (const o of d.offerings || []) {
    const status = norm(o.status);
    const method = norm(o.method);

    /*
     * Only active and scheduled offerings
     * participate in automatic allocation.
     */
    if (
      !['active', 'scheduled'].includes(status)
    ) {
      continue;
    }

    /*
     * Manual, CSV and self-enrollment
     * must not trigger automatic allocation.
     */
    if (method && method !== 'all') {
      continue;
    }

    /*
     * Respect automatic enrollment settings.
     */
    if (
      ['no', 'false', 'off', '0'].includes(
        norm(o.autoNew)
      )
    ) {
      continue;
    }

    /*
     * Do not automatically enroll every learner
     * into an unscoped non-academic offering
     * unless the all-learners method is explicit.
     */
    if (
      !groupsOf(o).length &&
      method !== 'all'
    ) {
      continue;
    }

    const capacity = offeringCapacity(o);

    let enrolledCount = new Set(
      registrations
        .filter(
          r =>
            r.offering === o.id &&
            liveRegistration(r)
        )
        .map(r => r.student)
    ).size;

    const learners = eligibleLearners(d, o);

    for (const u of learners) {
      /*
       * Preserve all existing registrations,
       * including withdrawn and cancelled records.
       *
       * This prevents automatic re-enrollment
       * after an explicit withdrawal.
       */
      const existing = registrations.some(
        r =>
          r.offering === o.id &&
          r.student === u.id
      );

      if (existing) {
        continue;
      }

      if (enrolledCount >= capacity) {
        break;
      }

      registrations.push({
        id: crypto.randomUUID(),
        offering: o.id,
        student: u.id,
        status: 'Saved',
        enrolledAt: new Date().toISOString()
      });

      enrolledCount++;
      changed = true;
    }
  }

  /*
   * Return the original object when nothing
   * changed to avoid unnecessary state updates.
   */
  return changed
    ? {
        ...d,
        registrations
      }
    : d;
}

/* =========================================================
   ALLOCATION DISPLAY TEXT
========================================================= */

export function groupText(
  d: Data,
  o: RecordRow
): string {
  const groups = groupsOf(o);

  if (!groups.length) {
    if (requiresAcademicAllocation(o)) {
      return 'Not allocated';
    }

    return norm(o.method) === 'all'
      ? 'All eligible learners'
      : 'Participant allocation';
  }

  const bs = d.batches || [];
  const ss = d.sections || [];

  return groups.map(g => {
    const batch = resolve(bs, g.batch);

    const scopedSections = batch
      ? ss.filter(
          s =>
            resolve(bs, s.batch)?.id === batch.id
        )
      : [];

    const section = g.section
      ? resolve(scopedSections, g.section)
      : undefined;

    const batchName =
      batch?.name || g.batch;

    const sectionName = g.section
      ? section?.name || g.section
      : 'Entire batch';

    return `${batchName} / ${sectionName}`;
  }).join('; ');
}

/* =========================================================
   PREREQUISITE COURSE STRUCTURE
========================================================= */

type StructureTopic = {
  id?: string;
  required?: string | boolean;
};

type StructureLesson = {
  topics?: StructureTopic[];
};

type StructureGroup = {
  lessons?: StructureLesson[];
};

function requiredTopics(
  course?: RecordRow
): StructureTopic[] {
  if (!course) {
    return [];
  }

  try {
    const structure: unknown = JSON.parse(
      course.structure || '[]'
    );

    if (!Array.isArray(structure)) {
      return [];
    }

    return (structure as StructureGroup[])
      .flatMap(g =>
        Array.isArray(g?.lessons)
          ? g.lessons
          : []
      )
      .flatMap(l =>
        Array.isArray(l?.topics)
          ? l.topics
          : []
      )
      .filter(
        t =>
          !!t?.id &&
          ![
            'no',
            'false',
            'optional',
            '0'
          ].includes(
            String(
              t.required ?? ''
            ).trim().toLowerCase()
          )
      );
  } catch {
    return [];
  }
}

/* =========================================================
   PREREQUISITE VALIDATION
========================================================= */

export function prerequisiteOK(
  d: Data,
  o: RecordRow,
  student: string,
  institution: string
): boolean {
  /*
   * Optional or disabled prerequisites
   * do not restrict learner access.
   */
  if (
    norm(o.prerequisiteMode) !== 'mandatory'
  ) {
    return true;
  }

  if (!student) {
    return false;
  }

  /*
   * Preserve approved learner exemptions.
   */
  const exempt = (
    d.offeringExemptions || []
  ).some(
    r =>
      r.offering === o.id &&
      r.student === student &&
      liveRegistration(r)
  );

  if (exempt) {
    return true;
  }

  const requirements = ids(
    o.prerequisiteCourses
  );

  if (!requirements.length) {
    return false;
  }

  /*
   * LocalStorage is only available
   * in the browser environment.
   */
  if (
    typeof window === 'undefined' ||
    !institution
  ) {
    return false;
  }

  let progress: Record<
    string,
    {
      done?: string[];
    }
  > = {};

  try {
    const saved = JSON.parse(
      window.localStorage.getItem(
        `neurolxp-learner-progress:${institution}:${student}`
      ) || '{}'
    );

    if (
      saved &&
      typeof saved === 'object' &&
      !Array.isArray(saved)
    ) {
      progress = saved;
    }
  } catch {
    return false;
  }

  const checks = requirements.map(courseId =>
    (d.offerings || []).some(previous => {
      /*
       * An offering cannot satisfy
       * its own prerequisite.
       */
      if (previous.id === o.id) {
        return false;
      }

      if (!institutionMatches(previous, o)) {
        return false;
      }

      const mappedCourse = (
        d.curriculumCourses || []
      ).find(
        m => m.id === previous.mapping
      )?.course;

      const previousCourseId =
        previous.course || mappedCourse;

      if (previousCourseId !== courseId) {
        return false;
      }

      /*
       * Validate the learner's registration
       * in the prerequisite offering.
       */
      const registered = (
        d.registrations || []
      ).some(
        r =>
          r.offering === previous.id &&
          r.student === student &&
          liveRegistration(r)
      );

      if (!registered) {
        return false;
      }

      /*
       * Use the exact course version assigned
       * to the prerequisite offering.
       */
      const course = (d.courses || []).find(
        c =>
          c.id === courseId &&
          c.version === previous.version
      );

      if (!course) {
        return false;
      }

      const topics = requiredTopics(course);

      if (!topics.length) {
        return false;
      }

      const progressKey =
        previous.id + ':' + previous.version;

      const completed =
        progress[progressKey]?.done;

      if (!Array.isArray(completed)) {
        return false;
      }

      return topics.every(
        topic =>
          !!topic.id &&
          completed.includes(topic.id)
      );
    })
  );

  return norm(o.prerequisiteLogic) === 'any'
    ? checks.some(Boolean)
    : checks.every(Boolean);
}
