
import {
  registry,
  getInstitution,
  getTenantType,
  canShareAcademicContent
} from '../administration/registry';

export type RecordRow = {
  id: string;
  [key: string]: string;
};

export type Data = {
  [key: string]: RecordRow[];
};

const STORAGE_PREFIX = 'neurolxp-foundation:';
const UPDATE_EVENT = 'neurolxp-foundation-updated';

export const modules = [
  'Institution Management',
  'Academic Management',
  'User Management',
  'Settings & Controls',
  'Regulatory Frameworks',
  'Credit Management',
  'Course Management',
  'Assessment',
  'Calendar & Events',
  'Meeting & Collaboration',
  'Survey & Polling',
  'Attendance',
  'E-Lab',
  'Accreditation & Quality',
  'Reports & Analytics',

  // Extended modules
  'Learning Management',
  'Curriculum Management',
  'Syllabus Management',
  'Learning Path Management',
  'Course Reviews',
  'Course Offerings',
  'Learner Allocation',
  'Learner Delivery',
  'Certificate Management',
  'Competency Management',
  'Resume Builder'
];

export const actions = [
  'view',
  'create',
  'edit',
  'delete',
  'review',
  'approve',
  'publish',
  'export',

  // Extended actions
  'import',
  'share',
  'adopt',
  'assign',
  'archive',
  'revise',
  'verify',
  'download'
];

const adminRoles = [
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

const academicTypes = [
  'University',
  'College',
  'Institution'
];

const protectedStatuses = [
  'Published',
  'Archived',
  'Superseded'
];

const versionedCollections = [
  'curricula',
  'syllabi',
  'learningPaths',
  'digitalCourses'
];

const moduleParents: Record<string, string> = {
  'Curriculum Management': 'Academic Management',
  'Syllabus Management': 'Academic Management',
  'Learning Management': 'Academic Management',
  'Course Reviews': 'Course Management',
  'Course Offerings': 'Course Management',
  'Learner Allocation': 'Course Management',
  'Learner Delivery': 'Course Management',
  'Learning Path Management': 'Course Management'
};

export type FoundationUpdate = {
  institutionId: string;
  collections: string[];
  timestamp: string;
};

export type RecordReference = {
  collection: string;
  field: string;
  label?: string;
};

export type RecordValidation = {
  required?: string[];
  unique?: string[];
  references?: RecordReference[];
};

export type AuditEntry = {
  actor?: string;
  module: string;
  action: string;
  collection?: string;
  recordId?: string;
  description: string;
};

export type SharedAcademicRecord = {
  sourceInstitutionId: string;
  sourceInstitutionName: string;
  sourceProgrammeId: string;
  sourceRecordId: string;
  sourceVersion: string;
  contentType: 'curriculum' | 'syllabus';
  record: RecordRow;
};

export type FoundationBackup = {
  institutionId: string;
  exportedAt: string;
  version: number;
  data: Data;
};

// -----------------------------------------------------
// Common utilities
// -----------------------------------------------------

function browserAvailable(): boolean {
  return typeof window !== 'undefined';
}

function normalize(value?: string): string {
  return (value || '').trim().toLowerCase();
}

function timestamp(): string {
  return new Date().toISOString();
}

function sameRecord(
  first: RecordRow,
  second: RecordRow
): boolean {
  const firstKeys = Object.keys(first).sort();
  const secondKeys = Object.keys(second).sort();

  if (firstKeys.length !== secondKeys.length) {
    return false;
  }

  return firstKeys.every(
    (key, index) =>
      key === secondKeys[index] &&
      first[key] === second[key]
  );
}

export function createRecordId(
  prefix = 'record'
): string {
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
  ) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }

  return `${prefix}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 12)}`;
}

export function foundationKey(id: string): string {
  return `${STORAGE_PREFIX}${id}`;
}

function normalizeData(value: unknown): Data {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return {};
  }

  const result: Data = {};

  Object.entries(
    value as Record<string, unknown>
  ).forEach(([collection, rows]) => {
    if (!Array.isArray(rows)) return;

    result[collection] = rows.filter(
      (row): row is RecordRow =>
        !!row &&
        typeof row === 'object' &&
        typeof row.id === 'string'
    );
  });

  return result;
}

// -----------------------------------------------------
// Existing storage functions
// -----------------------------------------------------

export function load(id: string): Data {
  if (!browserAvailable() || !id) {
    return {};
  }

  try {
    const stored = localStorage.getItem(
      foundationKey(id)
    );

    return normalizeData(
      JSON.parse(stored || '{}')
    );
  } catch {
    return {};
  }
}

// Preserve exact course versions referenced by existing offerings.
// Course Management stores revisions using the same course ID and a version.
function courseVersionKey(row: RecordRow): string {
  return JSON.stringify([row.id, row.version || '']);
}

function preserveOfferingCourseVersions(previous: Data, next: Data): Data {
  const courses = [...(next.courses || [])];
  const keys = new Set(courses.map(courseVersionKey));
  const pinned = new Set<string>();
  for (const offering of next.offerings || []) {
    const courseId = offering.course || (next.curriculumCourses || [])
      .find(row => row.id === offering.mapping)?.course;
    if (courseId && offering.version) {
      pinned.add(JSON.stringify([courseId, offering.version]));
    }
  }
  let changed = false;
  for (const course of previous.courses || []) {
    const key = courseVersionKey(course);
    if (pinned.has(key) && !keys.has(key)) {
      courses.push(course);
      keys.add(key);
      changed = true;
    }
  }
  return changed ? {...next, courses} : next;
}

export function save(
  id: string,
  data: Data
): void {
  if (!browserAvailable()) {
    throw new Error(
      'Foundation storage is available only in the browser.'
    );
  }

  if (!id?.trim()) {
    throw new Error('Institution ID is required.');
  }

  const previous = load(id);
  const next = preserveOfferingCourseVersions(previous, normalizeData(data));

  const collections = [
    ...new Set([
      ...Object.keys(previous),
      ...Object.keys(next)
    ])
  ].filter(
    key =>
      JSON.stringify(previous[key] || []) !==
      JSON.stringify(next[key] || [])
  );

  try {
    localStorage.setItem(
      foundationKey(id),
      JSON.stringify(next)
    );
  } catch (error) {
    if (
      error instanceof DOMException &&
      (
        error.name === 'QuotaExceededError' ||
        error.name === 'NS_ERROR_DOM_QUOTA_REACHED'
      )
    ) {
      throw new Error(
        'Browser storage is full. Export a backup and remove unnecessary data before saving.'
      );
    }

    throw error;
  }

  window.dispatchEvent(
    new CustomEvent<FoundationUpdate>(
      UPDATE_EVENT,
      {
        detail: {
          institutionId: id,
          collections,
          timestamp: timestamp()
        }
      }
    )
  );
}

// -----------------------------------------------------
// Tenant-specific module configuration
// -----------------------------------------------------

export function getInstitutionType(
  institutionId: string
): string {
  return getTenantType(
    institutionId,
    registry()
  );
}

export function isAcademicInstitution(
  institutionId: string
): boolean {
  return academicTypes.includes(
    getInstitutionType(institutionId)
  );
}

export function getAvailableModules(
  institutionId: string
): string[] {
  const tenantType = getInstitutionType(
    institutionId
  );

  if (
    !tenantType ||
    academicTypes.includes(tenantType)
  ) {
    return [...modules];
  }

  return modules.filter(
    module =>
      ![
        'Regulatory Frameworks',
        'Credit Management',
        'Accreditation & Quality'
      ].includes(module)
  );
}

export function isModuleEnabled(
  id: string,
  module: string,
  data: Data = load(id)
): boolean {
  const configuration = data.modules || [];

  if (
    configuration.some(
      row =>
        row.module === module &&
        row.enabled === 'No'
    )
  ) {
    return false;
  }

  const parent = moduleParents[module];

  if (
    parent &&
    configuration.some(
      row =>
        row.module === parent &&
        row.enabled === 'No'
    )
  ) {
    return false;
  }

  return true;
}

// -----------------------------------------------------
// Existing permissions with extended tenant roles
// -----------------------------------------------------

export function permitted(
  id: string,
  role: string,
  email: string,
  module: string,
  action: string,
  scope = ''
): boolean {
  if (
    !id ||
    !role ||
    !email ||
    !module ||
    !action
  ) {
    return false;
  }

  const d = load(id);

  if (!isModuleEnabled(id, module, d)) {
    return false;
  }

  // Preserve existing administrator behaviour.
  if (adminRoles.includes(role)) {
    return true;
  }

  const user = (d.users || []).find(
    row =>
      normalize(row.email) === normalize(email) &&
      row.role === role &&
      row.status === 'Active'
  );

  if (!user) {
    return false;
  }

  const override = (d.overrides || []).find(
    row =>
      normalize(row.email) === normalize(email) &&
      row.module === module &&
      row.action === action
  );

  const roleGrant = (d.permissions || []).find(
    row =>
      row.role === role &&
      row.module === module &&
      row.action === action
  );

  const grant = override || roleGrant;

  const scopeAllowed =
    !scope ||
    !user.scope ||
    user.scope === scope;

  return (
    grant?.allowed === 'Yes' &&
    scopeAllowed
  );
}

export function getPermittedActions(
  id: string,
  role: string,
  email: string,
  module: string,
  scope = ''
): string[] {
  return actions.filter(
    action =>
      permitted(
        id,
        role,
        email,
        module,
        action,
        scope
      )
  );
}

export function getPermittedModules(
  id: string,
  role: string,
  email: string,
  scope = ''
): string[] {
  return getAvailableModules(id).filter(
    module =>
      permitted(
        id,
        role,
        email,
        module,
        'view',
        scope
      )
  );
}

// -----------------------------------------------------
// Record retrieval
// -----------------------------------------------------

export function getRecords(
  id: string,
  collection: string
): RecordRow[] {
  return load(id)[collection] || [];
}

export function getRecord(
  id: string,
  collection: string,
  recordId: string
): RecordRow | undefined {
  return getRecords(
    id,
    collection
  ).find(row => row.id === recordId);
}

export function findRecords(
  id: string,
  collection: string,
  filters: Record<string, string>
): RecordRow[] {
  return getRecords(
    id,
    collection
  ).filter(
    row =>
      Object.entries(filters).every(
        ([key, value]) =>
          row[key] === value
      )
  );
}

export function getPublishedRecords(
  id: string,
  collection: string
): RecordRow[] {
  return getRecords(
    id,
    collection
  ).filter(
    row => row.status === 'Published'
  );
}

export function getApprovedRecords(
  id: string,
  collection: string
): RecordRow[] {
  return getRecords(
    id,
    collection
  ).filter(
    row =>
      row.status === 'Approved' ||
      row.status === 'Published'
  );
}

// -----------------------------------------------------
// Validation and duplicate protection
// -----------------------------------------------------

export function validateRecord(
  id: string,
  collection: string,
  row: RecordRow,
  rules: RecordValidation = {},
  data: Data = load(id)
): string[] {
  const errors: string[] = [];

  for (const field of rules.required || []) {
    if (!row[field]?.trim()) {
      errors.push(`${field} is required.`);
    }
  }

  const uniqueFields = rules.unique || [];

  if (uniqueFields.length) {
    const duplicate = (
      data[collection] || []
    ).some(
      item =>
        item.id !== row.id &&
        uniqueFields.every(
          field =>
            normalize(item[field]) ===
            normalize(row[field])
        )
    );

    if (duplicate) {
      errors.push(
        `A record with the same ${uniqueFields.join(
          ', '
        )} already exists.`
      );
    }
  }

  for (const reference of rules.references || []) {
    const value = row[reference.field];

    if (!value) continue;

    const exists = (
      data[reference.collection] || []
    ).some(item => item.id === value);

    if (!exists) {
      errors.push(
        `Select a valid ${
          reference.label || reference.field
        }.`
      );
    }
  }

  return errors;
}

// -----------------------------------------------------
// Audit history
// -----------------------------------------------------

function appendAudit(
  data: Data,
  entry: AuditEntry
): Data {
  const record: RecordRow = {
    id: createRecordId('audit'),
    actor: entry.actor || '',
    module: entry.module,
    action: entry.action,
    collection: entry.collection || '',
    recordId: entry.recordId || '',
    description: entry.description,
    timestamp: timestamp()
  };

  return {
    ...data,
    foundationAudit: [
      record,
      ...(data.foundationAudit || [])
    ]
  };
}

export function addAudit(
  id: string,
  entry: AuditEntry
): void {
  save(
    id,
    appendAudit(load(id), entry)
  );
}

export function getAuditHistory(
  id: string,
  collection?: string,
  recordId?: string
): RecordRow[] {
  return getRecords(
    id,
    'foundationAudit'
  ).filter(
    row =>
      (!collection ||
        row.collection === collection) &&
      (!recordId ||
        row.recordId === recordId)
  );
}

// -----------------------------------------------------
// Record creation and editing
// -----------------------------------------------------

export function upsertRecord(
  id: string,
  collection: string,
  input: RecordRow,
  options: {
    actor?: string;
    module?: string;
    validation?: RecordValidation;
  } = {}
): RecordRow {
  const data = load(id);

  const rows = data[collection] || [];

  const existing = rows.find(
    row => row.id === input.id
  );

  const next: RecordRow = {
    ...existing,
    ...input,
    id: input.id || createRecordId(collection),
    institutionId: id,
    createdAt:
      existing?.createdAt ||
      input.createdAt ||
      timestamp(),
    updatedAt: timestamp()
  };

  if (
    existing &&
    versionedCollections.includes(collection) &&
    protectedStatuses.includes(existing.status)
  ) {
    throw new Error(
      'Published or historical records cannot be overwritten. Create a new revision.'
    );
  }

  if (
    versionedCollections.includes(collection) &&
    protectedStatuses.includes(next.status)
  ) {
    throw new Error(
      'Use the record lifecycle function to publish or archive this record.'
    );
  }

  const errors = validateRecord(
    id,
    collection,
    next,
    options.validation,
    data
  );

  if (errors.length) {
    throw new Error(errors.join(' '));
  }

  const updatedRows = existing
    ? rows.map(
        row =>
          row.id === next.id ? next : row
      )
    : [...rows, next];

  const updated = appendAudit(
    {
      ...data,
      [collection]: updatedRows
    },
    {
      actor: options.actor,
      module:
        options.module || 'Foundation',
      action: existing ? 'edit' : 'create',
      collection,
      recordId: next.id,
      description: `${
        existing ? 'Updated' : 'Created'
      } ${collection} record.`
    }
  );

  save(id, updated);

  return next;
}

// -----------------------------------------------------
// Record dependency protection
// -----------------------------------------------------

export function getRecordDependencies(
  id: string,
  recordId: string,
  excludedCollection = ''
): {
  collection: string;
  recordId: string;
  field: string;
}[] {
  const data = load(id);

  const dependencies: {
    collection: string;
    recordId: string;
    field: string;
  }[] = [];

  const ignoredCollections = [
    'foundationAudit',
    'foundationVersions'
  ];

  Object.entries(data).forEach(
    ([collection, rows]) => {
      if (
        ignoredCollections.includes(collection)
      ) {
        return;
      }

      rows.forEach(row => {
        if (
          collection === excludedCollection &&
          row.id === recordId
        ) {
          return;
        }

        Object.entries(row).forEach(
          ([field, value]) => {
            if (
              field !== 'id' &&
              value === recordId
            ) {
              dependencies.push({
                collection,
                recordId: row.id,
                field
              });
            }
          }
        );
      });
    }
  );

  return dependencies;
}

export function deleteRecord(
  id: string,
  collection: string,
  recordId: string,
  actor = ''
): void {
  const data = load(id);

  const rows = data[collection] || [];

  const record = rows.find(
    row => row.id === recordId
  );

  if (!record) {
    throw new Error('Record not found.');
  }

  if (
    [
      'Approved',
      'Published',
      'Archived',
      'Superseded'
    ].includes(record.status)
  ) {
    throw new Error(
      'Approved or historical records cannot be deleted.'
    );
  }

  const dependencies = getRecordDependencies(
    id,
    recordId,
    collection
  );

  if (dependencies.length) {
    throw new Error(
      'This record is linked to other records and cannot be deleted.'
    );
  }

  const next = appendAudit(
    {
      ...data,
      [collection]: rows.filter(
        row => row.id !== recordId
      )
    },
    {
      actor,
      module: 'Foundation',
      action: 'delete',
      collection,
      recordId,
      description: `Deleted ${collection} record.`
    }
  );

  save(id, next);
}

// -----------------------------------------------------
// Review, approval and publication lifecycle
// -----------------------------------------------------

export const lifecycleTransitions: Record<
  string,
  string[]
> = {
  Draft: ['Submitted'],
  Submitted: ['Approved', 'Rejected', 'Draft'],
  Rejected: ['Draft'],
  Approved: ['Published'],
  Published: ['Archived', 'Superseded'],
  Archived: [],
  Superseded: []
};

export function transitionRecord(
  id: string,
  collection: string,
  recordId: string,
  nextStatus: string,
  actor = '',
  remarks = ''
): RecordRow {
  const data = load(id);

  const rows = data[collection] || [];

  const record = rows.find(
    row => row.id === recordId
  );

  if (!record) {
    throw new Error('Record not found.');
  }

  const currentStatus =
    record.status || 'Draft';

  if (
    !(lifecycleTransitions[currentStatus] || [])
      .includes(nextStatus)
  ) {
    throw new Error(
      `Cannot change status from ${currentStatus} to ${nextStatus}.`
    );
  }

  if (
    nextStatus === 'Rejected' &&
    !remarks.trim()
  ) {
    throw new Error(
      'Rejection remarks are required.'
    );
  }

  const next: RecordRow = {
    ...record,
    status: nextStatus,
    updatedAt: timestamp(),
    updatedBy: actor
  };

  if (nextStatus === 'Submitted') {
    next.submittedAt = timestamp();
    next.submittedBy = actor;
  }

  if (nextStatus === 'Approved') {
    next.approvedAt = timestamp();
    next.approvedBy = actor;
  }

  if (nextStatus === 'Published') {
    next.publishedAt = timestamp();
    next.publishedBy = actor;
  }

  if (nextStatus === 'Archived') {
    next.archivedAt = timestamp();
    next.archivedBy = actor;
  }

  if (nextStatus === 'Superseded') {
    next.supersededAt = timestamp();
    next.supersededBy = actor;
  }

  if (remarks) {
    next.reviewRemarks = remarks;
  }

  let updated: Data = {
    ...data,
    [collection]: rows.map(
      row => row.id === recordId ? next : row
    )
  };

  if (
    nextStatus === 'Published' ||
    nextStatus === 'Archived' ||
    nextStatus === 'Superseded'
  ) {
    updated = appendSnapshot(
      updated,
      collection,
      next,
      actor
    );
  }

  updated = appendAudit(
    updated,
    {
      actor,
      module: 'Foundation',
      action: nextStatus.toLowerCase(),
      collection,
      recordId,
      description: `${currentStatus} → ${nextStatus}`
    }
  );

  save(id, updated);

  return next;
}

// -----------------------------------------------------
// Version history and snapshots
// -----------------------------------------------------

function appendSnapshot(
  data: Data,
  collection: string,
  row: RecordRow,
  actor = ''
): Data {
  const snapshot: RecordRow = {
    id: createRecordId('snapshot'),
    collection,
    recordId: row.id,
    rootId: row.rootId || row.id,
    version: row.version || '1',
    status: row.status || 'Draft',
    snapshot: JSON.stringify(row),
    actor,
    createdAt: timestamp()
  };

  return {
    ...data,
    foundationVersions: [
      snapshot,
      ...(data.foundationVersions || [])
    ]
  };
}

export function createSnapshot(
  id: string,
  collection: string,
  recordId: string,
  actor = ''
): void {
  const data = load(id);

  const row = (
    data[collection] || []
  ).find(item => item.id === recordId);

  if (!row) {
    throw new Error('Record not found.');
  }

  save(
    id,
    appendSnapshot(
      data,
      collection,
      row,
      actor
    )
  );
}

export function getVersionHistory(
  id: string,
  collection: string,
  recordId: string
): RecordRow[] {
  const data = load(id);

  const row = (
    data[collection] || []
  ).find(item => item.id === recordId);

  const rootId =
    row?.rootId || recordId;

  return (
    data.foundationVersions || []
  ).filter(
    item =>
      item.collection === collection &&
      (
        item.recordId === recordId ||
        item.rootId === rootId
      )
  );
}

export function createRevision(
  id: string,
  collection: string,
  recordId: string,
  actor = ''
): RecordRow {
  const data = load(id);

  const rows = data[collection] || [];

  const source = rows.find(
    row => row.id === recordId
  );

  if (!source) {
    throw new Error('Source record not found.');
  }

  if (
    ![
      'Approved',
      'Published',
      'Superseded'
    ].includes(source.status)
  ) {
    throw new Error(
      'Only approved or published records can be revised.'
    );
  }

  const rootId =
    source.rootId || source.id;

  const related = rows.filter(
    row =>
      (row.rootId || row.id) === rootId
  );

  if (
    related.some(
      row =>
        [
          'Draft',
          'Submitted',
          'Rejected'
        ].includes(row.status)
    )
  ) {
    throw new Error(
      'An unfinished revision already exists.'
    );
  }

  const versions = related.map(
    row => {
      const version = Number(row.version || '1');

      return Number.isFinite(version)
        ? version
        : 1;
    }
  );

  const nextVersion =
    Math.max(1, ...versions) + 1;

  const revision: RecordRow = {
    ...source,
    id: createRecordId(collection),
    rootId,
    previousVersionId: source.id,
    version: String(nextVersion),
    status: 'Draft',
    institutionId: id,
    createdAt: timestamp(),
    updatedAt: timestamp(),
    createdBy: actor,
    updatedBy: actor,
    submittedAt: '',
    submittedBy: '',
    approvedAt: '',
    approvedBy: '',
    publishedAt: '',
    publishedBy: '',
    archivedAt: '',
    archivedBy: '',
    supersededAt: '',
    supersededBy: '',
    reviewRemarks: ''
  };

  let next = appendSnapshot(
    data,
    collection,
    source,
    actor
  );

  next = appendAudit(
    {
      ...next,
      [collection]: [
        ...rows,
        revision
      ]
    },
    {
      actor,
      module: 'Foundation',
      action: 'revise',
      collection,
      recordId: revision.id,
      description: `Created version ${nextVersion} from ${source.id}.`
    }
  );

  save(id, next);

  return revision;
}

export function compareVersions(
  first: RecordRow,
  second: RecordRow
): {
  field: string;
  previous: string;
  current: string;
}[] {
  const ignored = [
    'id',
    'createdAt',
    'updatedAt',
    'createdBy',
    'updatedBy'
  ];

  const fields = [
    ...new Set([
      ...Object.keys(first),
      ...Object.keys(second)
    ])
  ];

  return fields
    .filter(
      field =>
        !ignored.includes(field) &&
        (first[field] || '') !==
          (second[field] || '')
    )
    .map(field => ({
      field,
      previous: first[field] || '',
      current: second[field] || ''
    }));
}

// -----------------------------------------------------
// University–College academic content sharing
// -----------------------------------------------------

function resolveProgrammeId(
  row: RecordRow,
  data: Data
): string {
  if (row.programme) {
    return row.programme;
  }

  if (row.programmeId) {
    return row.programmeId;
  }

  const curriculumId =
    row.curriculum ||
    row.curriculumId;

  if (curriculumId) {
    const curriculum = (
      data.curricula || []
    ).find(
      item => item.id === curriculumId
    );

    return (
      curriculum?.programme ||
      curriculum?.programmeId ||
      ''
    );
  }

  return '';
}

export function getSharedAcademicRecords(
  collegeInstitutionId: string,
  collegeProgrammeId: string,
  contentType: 'curriculum' | 'syllabus'
): SharedAcademicRecord[] {
  const r = registry();

  if (
    getTenantType(
      collegeInstitutionId,
      r
    ) !== 'College'
  ) {
    return [];
  }

  const collection =
    contentType === 'curriculum'
      ? 'curricula'
      : 'syllabi';

  const result: SharedAcademicRecord[] = [];

  const seen = new Set<string>();

  for (const permission of r.sharingPermissions || []) {
    if (
      permission.collegeInstitutionId !==
        collegeInstitutionId ||
      permission.programmeId !==
        collegeProgrammeId ||
      permission.status !== 'Active' ||
      !permission.universityProgrammeId
    ) {
      continue;
    }

    const universityId =
      permission.universityInstitutionId;

    const universityProgrammeId =
      permission.universityProgrammeId;

    if (
      !canShareAcademicContent(
        universityId,
        collegeInstitutionId,
        collegeProgrammeId,
        contentType,
        r,
        universityProgrammeId
      )
    ) {
      continue;
    }

    const university = getInstitution(
      universityId,
      r
    );

    if (!university) continue;

    const universityData = load(
      universityId
    );

    const records = (
      universityData[collection] || []
    ).filter(
      row =>
        row.status === 'Published' &&
        resolveProgrammeId(
          row,
          universityData
        ) === universityProgrammeId
    );

    for (const record of records) {
      const key =
        `${universityId}:${record.id}`;

      if (seen.has(key)) continue;

      seen.add(key);

      result.push({
        sourceInstitutionId: universityId,
        sourceInstitutionName: university.name,
        sourceProgrammeId: universityProgrammeId,
        sourceRecordId: record.id,
        sourceVersion: record.version || '1',
        contentType,
        record: { ...record }
      });
    }
  }

  return result;
}

export function getSharedCurricula(
  collegeInstitutionId: string,
  collegeProgrammeId: string
): SharedAcademicRecord[] {
  return getSharedAcademicRecords(
    collegeInstitutionId,
    collegeProgrammeId,
    'curriculum'
  );
}

export function getSharedSyllabi(
  collegeInstitutionId: string,
  collegeProgrammeId: string
): SharedAcademicRecord[] {
  return getSharedAcademicRecords(
    collegeInstitutionId,
    collegeProgrammeId,
    'syllabus'
  );
}

// -----------------------------------------------------
// Adoption tracking
// -----------------------------------------------------

export function getAdoptedAcademicRecords(
  institutionId: string,
  programmeId?: string
): RecordRow[] {
  return getRecords(
    institutionId,
    'academicAdoptions'
  ).filter(
    row =>
      !programmeId ||
      row.programmeId === programmeId
  );
}

export function recordAcademicAdoption(
  collegeInstitutionId: string,
  collegeProgrammeId: string,
  shared: SharedAcademicRecord,
  localRecordId: string,
  actor = ''
): RecordRow {
  const available = getSharedAcademicRecords(
    collegeInstitutionId,
    collegeProgrammeId,
    shared.contentType
  );

  const source = available.find(
    item =>
      item.sourceInstitutionId ===
        shared.sourceInstitutionId &&
      item.sourceRecordId ===
        shared.sourceRecordId &&
      item.sourceVersion ===
        shared.sourceVersion
  );

  if (!source) {
    throw new Error(
      'The selected academic content is no longer available for adoption.'
    );
  }

  const data = load(
    collegeInstitutionId
  );

  const collection =
    shared.contentType === 'curriculum'
      ? 'curricula'
      : 'syllabi';

  const localRecord = (
    data[collection] || []
  ).find(row => row.id === localRecordId);

  if (
    !localRecord ||
    resolveProgrammeId(
      localRecord,
      data
    ) !== collegeProgrammeId
  ) {
    throw new Error(
      'Create a valid local adoption record for the selected programme first.'
    );
  }

  const adoptions =
    data.academicAdoptions || [];

  const duplicate = adoptions.some(
    row =>
      row.programmeId === collegeProgrammeId &&
      row.contentType === shared.contentType &&
      row.sourceInstitutionId ===
        source.sourceInstitutionId &&
      row.sourceRecordId ===
        source.sourceRecordId &&
      row.sourceVersion ===
        source.sourceVersion
  );

  if (duplicate) {
    throw new Error(
      'This academic content version has already been adopted.'
    );
  }

  const adoption: RecordRow = {
    id: createRecordId('adoption'),
    institutionId: collegeInstitutionId,
    programmeId: collegeProgrammeId,
    contentType: source.contentType,
    sourceInstitutionId:
      source.sourceInstitutionId,
    sourceInstitutionName:
      source.sourceInstitutionName,
    sourceProgrammeId:
      source.sourceProgrammeId,
    sourceRecordId:
      source.sourceRecordId,
    sourceVersion:
      source.sourceVersion,
    localRecordId,
    sourceSnapshot:
      JSON.stringify(source.record),
    status: 'Draft',
    adoptedBy: actor,
    adoptedAt: timestamp(),
    createdAt: timestamp(),
    updatedAt: timestamp()
  };

  const next = appendAudit(
    {
      ...data,
      academicAdoptions: [
        ...adoptions,
        adoption
      ]
    },
    {
      actor,
      module: 'Academic Management',
      action: 'adopt',
      collection: 'academicAdoptions',
      recordId: adoption.id,
      description:
        `Recorded adoption of ${source.contentType} version ${source.sourceVersion} from ${source.sourceInstitutionName}.`
    }
  );

  save(
    collegeInstitutionId,
    next
  );

  return adoption;
}

// -----------------------------------------------------
// Learning path storage helpers
// -----------------------------------------------------

export function getLearningPaths(
  institutionId: string,
  programmeId?: string
): RecordRow[] {
  return getRecords(
    institutionId,
    'learningPaths'
  ).filter(
    row =>
      !programmeId ||
      row.programmeId === programmeId ||
      row.programme === programmeId
  );
}

export function getLearningPathItems(
  institutionId: string,
  learningPathId: string
): RecordRow[] {
  return getRecords(
    institutionId,
    'learningPathItems'
  )
    .filter(
      row =>
        row.learningPathId === learningPathId
    )
    .sort(
      (a, b) =>
        Number(a.order || '0') -
        Number(b.order || '0')
    );
}

export function getLearnerPathAssignments(
  institutionId: string,
  learnerId: string
): RecordRow[] {
  return getRecords(
    institutionId,
    'learningPathAssignments'
  ).filter(
    row => row.learnerId === learnerId
  );
}

// -----------------------------------------------------
// LocalStorage synchronization
// -----------------------------------------------------

export function subscribeFoundation(
  institutionId: string,
  callback: (
    data: Data,
    update?: FoundationUpdate
  ) => void
): () => void {
  if (!browserAvailable()) {
    return () => {};
  }

  const handleUpdate = (event: Event) => {
    const update = (
      event as CustomEvent<FoundationUpdate>
    ).detail;

    if (
      update?.institutionId === institutionId
    ) {
      callback(
        load(institutionId),
        update
      );
    }
  };

  const handleStorage = (
    event: StorageEvent
  ) => {
    if (
      event.key === foundationKey(institutionId) ||
      event.key === null
    ) {
      callback(load(institutionId));
    }
  };

  window.addEventListener(
    UPDATE_EVENT,
    handleUpdate
  );

  window.addEventListener(
    'storage',
    handleStorage
  );

  return () => {
    window.removeEventListener(
      UPDATE_EVENT,
      handleUpdate
    );

    window.removeEventListener(
      'storage',
      handleStorage
    );
  };
}

// -----------------------------------------------------
// Backup and import
// -----------------------------------------------------

export function exportFoundation(
  institutionId: string
): string {
  const backup: FoundationBackup = {
    institutionId,
    exportedAt: timestamp(),
    version: 1,
    data: load(institutionId)
  };

  return JSON.stringify(
    backup,
    null,
    2
  );
}

export function importFoundation(
  institutionId: string,
  json: string,
  actor = ''
): Data {
  let backup: FoundationBackup;

  try {
    backup = JSON.parse(json);
  } catch {
    throw new Error(
      'Invalid foundation backup file.'
    );
  }

  if (
    !backup ||
    backup.institutionId !== institutionId ||
    backup.version !== 1 ||
    !backup.data ||
    typeof backup.data !== 'object' ||
    Array.isArray(backup.data)
  ) {
    throw new Error(
      'Invalid backup or backup belongs to another institution.'
    );
  }

  const current = load(
    institutionId
  );

  const incoming = normalizeData(
    backup.data
  );

  const merged: Data = {
    ...current
  };

  for (const [collection, rows] of Object.entries(
    incoming
  )) {
    const existing = [
      ...(merged[collection] || [])
    ];

    const keyOf = (row: RecordRow) => collection === 'courses'
      ? courseVersionKey(row) : row.id;
    const records = new Map(
      existing.map(row => [keyOf(row), row])
    );

    for (const row of rows) {
      if (
        row.institutionId &&
        row.institutionId !== institutionId
      ) {
        throw new Error(
          'Backup contains a record belonging to another institution.'
        );
      }

      const previous = records.get(
        keyOf(row)
      );

      if (previous) {
        if (
          !sameRecord(previous, row)
        ) {
          throw new Error(
            `Conflicting record found in ${collection}: ${row.id}. Existing data has not been overwritten.`
          );
        }

        continue;
      }

      records.set(
        keyOf(row),
        { ...row }
      );
    }

    merged[collection] = [
      ...records.values()
    ];
  }

  const next = appendAudit(
    merged,
    {
      actor,
      module: 'Foundation',
      action: 'import',
      description:
        'Foundation backup merged without overwriting existing records.'
    }
  );

  save(institutionId, next);

  return next;
}

export function getStorageUsage(
  institutionId: string
): {
  records: number;
  collections: number;
  bytes: number;
} {
  const data = load(institutionId);

  const records = Object.values(data)
    .reduce(
      (total, rows) =>
        total + rows.length,
      0
    );

  const bytes = new TextEncoder()
    .encode(JSON.stringify(data))
    .length;

  return {
    records,
    collections: Object.keys(data).length,
    bytes
  };
}
