
export const HOME = '/dashboard';
export const BASE = '/course-management';

export type Session = {
  tenant: string;
  institution: string | null;
  role: string;
  email: string;
  demo: boolean;
  tenantId?: string;
  institutionId?: string | null;
  userId?: string;
  tenantType?: string;
};

const SESSION_KEY = 'neurolxp-course-session';

// Existing and tenant-specific administrator roles
const admins = [
  'Institute Admin',
  'Academy Admin',
  'Organization Admin',
  'Organisation Admin',
  'Bootcamp Admin',
  'Department Admin',
  'University Admin',
  'College Admin',
  'Institution Admin',
  'Corporate Admin',
  'NGO Admin',
  'Government Admin',
  'Skill Academy Admin'
];

const coordinators = [
  'Coordinator',
  'Manager',
  'Academic Coordinator',
  'Programme Coordinator',
  'Training Coordinator',
  'Learning Coordinator',
  'L&D Manager',
  'HR Manager',
  'Project Coordinator',
  'Programme Manager',
  'Training Manager',
  'Cohort Coordinator',
  'Department Coordinator'
];

const instructors = [
  'Faculty',
  'Trainer',
  'Mentor',
  'Instructor',
  'Teaching Assistant',
  'Training Officer',
  'Facilitator',
  'Coach'
];

const learners = [
  'Student',
  'Learner',
  'Employee',
  'Participant',
  'Beneficiary',
  'Officer',
  'Trainee',
  'Bootcamp Learner',
  'Apprentice',
  'Cadet'
];

export const allAreas = [
  'Institution Setup',
  'Academic Structure',
  'Programmes & Schemes',
  'Course Catalogue',
  'Curriculum Mapping',
  'Academic Approvals',
  'Calendar & Terms',
  'Offerings & Timetable',
  'Enrolments',
  'Credits & Progression',
  'Reports & Compliance',

  // Extended course management areas
  'Institution Management',
  'Academic Management',
  'Learning Management',
  'User Management',
  'Settings & Controls',
  'Curriculum Management',
  'Syllabus Management',
  'Learning Path Management',
  'Course Management',
  'Course Reviews',
  'Course Offerings',
  'Learner Allocation',
  'Calendar Management',
  'Learner Delivery',
  'Certificate Management',
  'Competency Management',
  'Accreditation & Quality',
  'Reports & Analytics'
];

export const tenantRoles: Record<string, {
  admin: string;
  coordinator: string;
  instructor: string;
  learner: string;
}> = {
  University: {
    admin: 'Institute Admin',
    coordinator: 'Coordinator',
    instructor: 'Faculty',
    learner: 'Student'
  },

  College: {
    admin: 'Institute Admin',
    coordinator: 'Coordinator',
    instructor: 'Faculty',
    learner: 'Student'
  },

  Institution: {
    admin: 'Institute Admin',
    coordinator: 'Coordinator',
    instructor: 'Faculty',
    learner: 'Learner'
  },

  Corporate: {
    admin: 'Organization Admin',
    coordinator: 'Manager',
    instructor: 'Trainer',
    learner: 'Employee'
  },

  NGO: {
    admin: 'Organization Admin',
    coordinator: 'Programme Coordinator',
    instructor: 'Facilitator',
    learner: 'Beneficiary'
  },

  Government: {
    admin: 'Department Admin',
    coordinator: 'Training Coordinator',
    instructor: 'Training Officer',
    learner: 'Officer'
  },

  'Skill Academy': {
    admin: 'Academy Admin',
    coordinator: 'Training Coordinator',
    instructor: 'Trainer',
    learner: 'Trainee'
  },

  Bootcamp: {
    admin: 'Bootcamp Admin',
    coordinator: 'Cohort Coordinator',
    instructor: 'Mentor',
    learner: 'Learner'
  }
};

export function getTenantType(s: Session | null): string {
  if (!s) return '';

  const candidates = [
    s.tenantType,
    s.tenant
  ];

  for (const candidate of candidates) {
    if (!candidate) continue;

    const matched = Object.keys(tenantRoles).find(
      type =>
        type.toLowerCase() ===
        candidate.trim().toLowerCase()
    );

    if (matched) return matched;
  }

  // Resolve the tenant type from existing localStorage registry.
  if (typeof window !== 'undefined') {
    try {
      const registry = JSON.parse(
        localStorage.getItem('cm-registry-v2') || 'null'
      );

      if (registry) {
        const institution = registry.institutions?.find(
          (item: { id: string }) =>
            item.id === s.institutionId
        );

        const tenantId =
          s.tenantId || institution?.tenantId;

        const tenant = registry.tenants?.find(
          (item: { id: string }) =>
            item.id === tenantId
        );

        if (tenant?.type) {
          return tenant.type;
        }
      }
    } catch {
      // Preserve compatibility with existing sessions.
    }
  }

  return '';
}

export function getTenantRoles(tenantType: string) {
  return (
    tenantRoles[tenantType] ||
    tenantRoles.Institution
  );
}

export function getAvailableRoles(
  tenantType: string
): string[] {
  const roles = getTenantRoles(tenantType);

  return [
    roles.admin,
    roles.coordinator,
    roles.instructor,
    roles.learner
  ];
}

export function isAdmin(
  s: Session | null
): boolean {
  return !!s && admins.includes(s.role);
}

export function isSuperAdmin(
  s: Session | null
): boolean {
  return !!s && s.role === 'Super Admin';
}

export function isPlatformAdmin(
  s: Session | null
): boolean {
  return !!s && s.role === 'Platform Admin';
}

export function isCoordinator(
  s: Session | null
): boolean {
  return !!s && coordinators.includes(s.role);
}

export function isInstructor(
  s: Session | null
): boolean {
  return !!s && instructors.includes(s.role);
}

// The same learner roles and identity must be used by login, allocations,
// Learning Paths and Course Delivery. Other role permissions are unchanged.
const normalizedText = (value: unknown): string =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

export function canonicalLearnerRole(role: unknown): string {
  const key = normalizedText(role);
  return learners.find(value => normalizedText(value) === key) || '';
}

export function isLearnerRole(role: unknown): boolean {
  return !!canonicalLearnerRole(role);
}

export function isLearner(
  s: Session | null
): boolean {
  return !!s && isLearnerRole(s.role);
}

export type LearnerAccount = {
  id: string;
  [key: string]: string;
};

/**
 * Resolve a demo login against the selected institution's learner records.
 * Recover a legacy/missing ID only when its email uniquely identifies an
 * active learner. An existing ID that conflicts with the email is denied.
 */
export function resolveLearnerAccount(
  s: Session | null,
  users: readonly unknown[]
): LearnerAccount | null {
  if (!s?.demo || !isLearner(s) ||
      typeof s.institutionId !== 'string' || !s.institutionId.trim()) {
    return null;
  }

  const email = normalizedText(s.email);
  if (!email) return null;

  const records = users.filter((value): value is LearnerAccount =>
    !!value &&
    typeof value === 'object' &&
    typeof (value as LearnerAccount).id === 'string' &&
    !!(value as LearnerAccount).id.trim()
  );
  const emailMatches = records.filter(
    user => normalizedText(user.email) === email
  );
  const sessionId = typeof s.userId === 'string' ? s.userId.trim() : '';
  const idMatches = sessionId
    ? records.filter(user => user.id === sessionId)
    : [];

  if (idMatches.length > 1) return null;
  const account = idMatches.length === 1
    ? idMatches[0]
    : emailMatches.length === 1 ? emailMatches[0] : null;

  if (!account ||
      normalizedText(account.email) !== email ||
      normalizedText(account.status) !== 'active' ||
      !isLearnerRole(account.role)) return null;

  if (account.institutionId && account.institutionId !== s.institutionId) {
    return null;
  }

  return account;
}

/** Read only the existing institution-scoped store, never other tenants. */
export function getActiveLearnerAccount(
  s: Session | null
): LearnerAccount | null {
  if (typeof window === 'undefined' ||
      !s?.institutionId || !isLearner(s)) return null;

  try {
    const data = JSON.parse(
      localStorage.getItem('neurolxp-foundation:' + s.institutionId) || '{}'
    );
    return resolveLearnerAccount(s, Array.isArray(data?.users) ? data.users : []);
  } catch {
    return null;
  }
}

function reconcileLearnerSession(s: Session): Session | null {
  if (!isLearner(s)) return s;

  const account = getActiveLearnerAccount(s);
  if (!account) return null;

  return {
    ...s,
    userId: account.id,
    email: account.email.trim(),
    role: canonicalLearnerRole(account.role)
  };
}

export function isAcademicTenant(
  s: Session | null
): boolean {
  return [
    'University',
    'College',
    'Institution'
  ].includes(getTenantType(s));
}

export function hasInstitution(
  s: Session | null
): boolean {
  return !!(
    s?.institution ||
    s?.institutionId
  );
}

export function allowedAreas(
  s: Session | null
): string[] {
  if (!s?.demo) return [];

  // Super Admin: registration and workspace administration.
  if (isSuperAdmin(s)) {
    return [
      'Tenant Registration',
      'Institution Registration',
      'Platform Administration',
      'Institution Handoff'
    ];
  }

  // Platform Admin: workspace enablement and handover.
  if (isPlatformAdmin(s)) {
    return ['Institution Handoff'];
  }

  // Tenant administrator.
  if (isAdmin(s) && hasInstitution(s)) {
    const tenantType = getTenantType(s);

    let areas = allAreas.filter(
      area => area !== 'Academic Approvals'
    );

    // Retain academic-specific areas for academic tenants.
    if (
      tenantType &&
      !isAcademicTenant(s)
    ) {
      areas = areas.filter(
        area =>
          ![
            'Academic Structure',
            'Academic Management',
            'Programmes & Schemes',
            'Curriculum Mapping',
            'Credits & Progression',
            'Accreditation & Quality'
          ].includes(area)
      );
    }

    return [
      ...new Set([
        ...areas,
        'Institution Handoff'
      ])
    ];
  }

  // Coordinator / Manager.
  if (isCoordinator(s)) {
    return [
      'Programmes & Schemes',
      'Course Catalogue',
      'Curriculum Mapping',
      'Calendar & Terms',
      'Offerings & Timetable',
      'Enrolments',
      'Credits & Progression',
      'Reports & Compliance',
      'Curriculum Management',
      'Syllabus Management',
      'Learning Management',
      'Learning Path Management',
      'Course Management',
      'Course Offerings',
      'Learner Allocation',
      'Calendar Management',
      'Competency Management',
      'Reports & Analytics'
    ];
  }

  // Faculty / Trainer / Mentor.
  if (isInstructor(s)) {
    return [
      'Course Catalogue',
      'Offerings & Timetable',
      'Reports & Compliance',
      'Course Management',
      'Course Offerings',
      'Learning Path Management',
      'Calendar Management',
      'Learner Delivery',
      'Competency Management',
      'Reports & Analytics'
    ];
  }

  // Student / Learner / Employee / Beneficiary / Officer.
  if (isLearner(s)) {
    return [
      'Course Catalogue',
      'Offerings & Timetable',
      'Enrolments',
      'Credits & Progression',
      'Learner Delivery',
      'Learning Path Management',
      'Calendar Management',
      'Certificate Management',
      'Competency Management'
    ];
  }

  return [];
}

export function readSession(): Session | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const s = JSON.parse(
      sessionStorage.getItem(SESSION_KEY) || 'null'
    ) as Session | null;

    if (
      !s?.demo ||
      !s.role ||
      typeof s.role !== 'string'
    ) {
      return null;
    }

    const resolved = reconcileLearnerSession(s);
    if (!resolved) return null;

    if (
      !isSuperAdmin(resolved) &&
      !allowedAreas(resolved).length
    ) {
      return null;
    }

    const tenantType = getTenantType(resolved);

    return {
      ...resolved,
      tenantType:
        tenantType || resolved.tenantType
    };
  } catch {
    return null;
  }
}

export function saveSession(s: Session): void {
  if (typeof window === 'undefined') {
    return;
  }

  if (
    !s.demo ||
    !s.role ||
    !s.email
  ) {
    throw new Error('Invalid session configuration.');
  }

  const resolved = reconcileLearnerSession(s);
  if (!resolved) {
    throw new Error(
      'Unable to match an active learner account in the selected institution. ' +
      'Check the registered learner email and institution.'
    );
  }

  if (
    !isSuperAdmin(resolved) &&
    !allowedAreas(resolved).length
  ) {
    throw new Error('Invalid role or workspace access.');
  }

  const tenantType = getTenantType(resolved);

  sessionStorage.setItem(
    SESSION_KEY,
    JSON.stringify({
      ...resolved,
      tenantType:
        tenantType || resolved.tenantType
    })
  );
}

export function clearSession(): void {
  if (typeof window === 'undefined') {
    return;
  }

  sessionStorage.removeItem(SESSION_KEY);
}

export function can(
  s: Session | null,
  area: string
): boolean {
  return allowedAreas(s).includes(area);
}

export function canAccessInstitution(
  s: Session | null,
  institutionId: string
): boolean {
  if (
    !s?.demo ||
    !institutionId
  ) {
    return false;
  }

  if (isSuperAdmin(s)) {
    return true;
  }

  if (isPlatformAdmin(s)) {
    if (typeof window === 'undefined') {
      return false;
    }

    try {
      const registry = JSON.parse(
        localStorage.getItem('cm-registry-v2') || 'null'
      );

      const institution = registry?.institutions?.find(
        (item: { id: string }) =>
          item.id === institutionId
      );

      return (
        !!institution &&
        !!s.email &&
        institution.platformEmail
          ?.trim()
          .toLowerCase() ===
        s.email.trim().toLowerCase()
      );
    } catch {
      return false;
    }
  }

  return s.institutionId === institutionId;
}

export function canManageWorkspace(
  s: Session | null,
  institutionId: string
): boolean {
  if (!s?.demo) return false;

  return (
    (
      isSuperAdmin(s) ||
      isPlatformAdmin(s) ||
      isAdmin(s)
    ) &&
    canAccessInstitution(s, institutionId)
  );
}

export function canManageAcademicConfiguration(
  s: Session | null
): boolean {
  return (
    !!s?.demo &&
    isAdmin(s) &&
    hasInstitution(s) &&
    isAcademicTenant(s)
  );
}

export function canManageLearningConfiguration(
  s: Session | null
): boolean {
  return (
    !!s?.demo &&
    isAdmin(s) &&
    hasInstitution(s)
  );
}

export function getRoleCategory(
  s: Session | null
): string {
  if (!s) return '';

  if (isSuperAdmin(s)) return 'Super Admin';
  if (isPlatformAdmin(s)) return 'Platform Admin';
  if (isAdmin(s)) return 'Admin';
  if (isCoordinator(s)) return 'Coordinator';
  if (isInstructor(s)) return 'Instructor';
  if (isLearner(s)) return 'Learner';

  return '';
}
