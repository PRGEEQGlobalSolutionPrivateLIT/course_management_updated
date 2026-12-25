
export type Tenant = {
  id: string;
  name: string;
  type: string;
  code: string;
  country: string;
  state: string;
  timezone: string;
  language: string;
};

export type Institution = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  city: string;
  address: string;
  email: string;
  enabled: boolean;
  platformEmail: string;
  adminEmail: string;
  handoff: 'Pending' | 'Submitted' | 'Accepted';
  notes: string;
  profile?: RegistrationProfile;
  createdAt?: string;
  updatedAt?: string;
};

export const types = [
  'University',
  'College',
  'Institution',
  'Corporate',
  'NGO',
  'Government',
  'Skill Academy',
  'Bootcamp'
];

export const classifications: Record<string, string[]> = {
  University: [
    'State Public University',
    'Central University',
    'Private University',
    'Deemed-to-be University',
    'Other University'
  ],

  College: [
    'Affiliated College',
    'Autonomous College',
    'Constituent College',
    'Independent College'
  ],

  Institution: [
    'Technical Institution',
    'Professional Institution',
    'Research Institution',
    'Training Institution',
    'Other Institution'
  ],

  Corporate: [
    'Private Limited Company',
    'Public Limited Company',
    'Limited Liability Partnership',
    'Startup',
    'Multinational Corporation',
    'Public Sector Enterprise',
    'Other Corporate Organisation'
  ],

  NGO: [
    'Trust',
    'Society',
    'Section 8 Company',
    'Foundation',
    'Community Organisation',
    'International NGO',
    'Other Non-Profit Organisation'
  ],

  Government: [
    'Central Government',
    'State Government',
    'Local Government',
    'Government Department',
    'Government Agency',
    'Statutory Body',
    'Public Sector Organisation',
    'Government Training Institution'
  ],

  'Skill Academy': [
    'Vocational Training Academy',
    'Technical Training Academy',
    'Professional Training Academy',
    'Sector Skill Training Centre',
    'Certification Academy',
    'Industrial Training Centre',
    'Other Skill Academy'
  ],

  Bootcamp: [
    'Technology Bootcamp',
    'Coding Bootcamp',
    'Data Science Bootcamp',
    'Design Bootcamp',
    'Career Development Bootcamp',
    'Professional Bootcamp',
    'Other Bootcamp'
  ]
};

export type AuthoritySource =
  | 'Registered University'
  | 'External Authority'
  | 'Self';

export type AuthorityKind =
  | 'Regulatory Body'
  | 'Affiliating Body'
  | 'Awarding Body'
  | 'Syllabus Authority'
  | 'Certification Body'
  | 'Accreditation Body';

export type AuthorityStatus =
  | 'Draft'
  | 'Approved'
  | 'Inactive';

export type AffiliationStatus =
  | 'Draft'
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Expired'
  | 'Inactive';

export type RegistrationProfile = {
  classification: string;
  shortName: string;
  established: string;
  postalCode: string;
  website: string;
  phone: string;
  representative: string;
  designation: string;
  representativeEmail: string;
  awarding: string;
  affiliation: string;
  authorityReference: string;
  documentReference: string;

  // Academic authority configuration
  affiliationSource?: AuthoritySource;
  affiliatingUniversityId?: string;
  externalUniversityId?: string;
  awardingBodyId?: string;
  awardingBodySource?: AuthoritySource;
  syllabusAuthority?: string;
  syllabusAuthorityId?: string;
  syllabusAuthoritySource?: AuthoritySource;
  regulatoryBody?: string;
  regulatoryBodyId?: string;
  affiliationEffectiveDate?: string;
  affiliationExpiryDate?: string;
  autonomyReference?: string;

  // Corporate configuration
  industry?: string;
  businessSector?: string;
  organisationSize?: string;
  companyRegistrationNumber?: string;

  // NGO configuration
  ngoRegistrationNumber?: string;
  focusArea?: string;
  beneficiaryCategory?: string;
  operationalRegion?: string;

  // Government configuration
  governmentLevel?: string;
  ministry?: string;
  governmentDepartment?: string;
  jurisdiction?: string;
  governmentAuthority?: string;

  // Skill Academy configuration
  skillSector?: string;
  certificationBody?: string;
  accreditationBody?: string;
  trainingDomain?: string;
  trainingCentreCode?: string;

  // Bootcamp configuration
  bootcampDomain?: string;
  deliveryMode?: string;
  programmeDuration?: string;
  targetAudience?: string;

  // Common optional configuration
  registrationNumber?: string;
  organisationCategory?: string;
};

export type ExternalAuthority = {
  id: string;
  name: string;
  code: string;
  kind: AuthorityKind;
  country: string;
  state: string;
  website: string;
  reference: string;
  documentReference: string;
  status: AuthorityStatus;
  createdByInstitutionId: string;
  createdAt: string;
  updatedAt: string;
};

export type ProgrammeAffiliation = {
  id: string;
  collegeInstitutionId: string;
  programmeId: string;
  programmeName: string;

  authoritySource: AuthoritySource;

  universityInstitutionId?: string;
  externalAuthorityId?: string;

  awardingBodyId?: string;
  awardingBodyName: string;
  awardingBodySource?: AuthoritySource;

  syllabusAuthorityId?: string;
  syllabusAuthorityName: string;
  syllabusAuthoritySource?: AuthoritySource;

  affiliationReference: string;
  documentReference: string;

  effectiveDate: string;
  expiryDate: string;

  status: AffiliationStatus;

  createdAt: string;
  updatedAt: string;
};

export type SharingPermission = {
  id: string;
  universityInstitutionId: string;
  collegeInstitutionId: string;
  programmeId: string;
  universityProgrammeId?: string;
  affiliationId: string;

  allowCurriculumSharing: boolean;
  allowSyllabusSharing: boolean;

  status: 'Active' | 'Inactive';

  createdAt: string;
  updatedAt: string;
};

export type Registry = {
  tenants: Tenant[];
  institutions: Institution[];
  audit: string[];

  // Optional to preserve compatibility with existing records
  externalAuthorities?: ExternalAuthority[];
  programmeAffiliations?: ProgrammeAffiliation[];
  sharingPermissions?: SharingPermission[];
  schemaVersion?: number;
};

export type RegistrationField = {
  key: keyof RegistrationProfile;
  label: string;
  type?: 'text' | 'email' | 'number' | 'date' | 'select' | 'url' | 'tel';
  required?: boolean;
  options?: string[];
};

export const commonRegistrationFields: RegistrationField[] = [
  {
    key: 'classification',
    label: 'Classification',
    type: 'select',
    required: true
  },
  {
    key: 'shortName',
    label: 'Short Name',
    type: 'text'
  },
  {
    key: 'established',
    label: 'Established Year',
    type: 'number'
  },
  {
    key: 'postalCode',
    label: 'Postal Code',
    type: 'text'
  },
  {
    key: 'website',
    label: 'Website',
    type: 'url'
  },
  {
    key: 'phone',
    label: 'Contact Number',
    type: 'tel'
  },
  {
    key: 'representative',
    label: 'Authorised Representative',
    type: 'text'
  },
  {
    key: 'designation',
    label: 'Designation',
    type: 'text'
  },
  {
    key: 'representativeEmail',
    label: 'Representative Email',
    type: 'email'
  }
];

export const tenantRegistrationFields: Record<
  string,
  RegistrationField[]
> = {
  University: [
    {
      key: 'regulatoryBody',
      label: 'Regulatory Body'
    },
    {
      key: 'awarding',
      label: 'Awarding Body'
    },
    {
      key: 'syllabusAuthority',
      label: 'Syllabus Authority'
    },
    {
      key: 'authorityReference',
      label: 'Recognition Reference'
    },
    {
      key: 'documentReference',
      label: 'Supporting Document Reference'
    }
  ],

  College: [
    {
      key: 'affiliationSource',
      label: 'Affiliation Source',
      type: 'select',
      options: [
        'Registered University',
        'External Authority',
        'Self'
      ]
    },
    {
      key: 'affiliation',
      label: 'Affiliating University'
    },
    {
      key: 'awarding',
      label: 'Awarding Body'
    },
    {
      key: 'syllabusAuthority',
      label: 'Syllabus Authority'
    },
    {
      key: 'authorityReference',
      label: 'Affiliation Reference'
    },
    {
      key: 'affiliationEffectiveDate',
      label: 'Affiliation Effective Date',
      type: 'date'
    },
    {
      key: 'affiliationExpiryDate',
      label: 'Affiliation Expiry Date',
      type: 'date'
    },
    {
      key: 'autonomyReference',
      label: 'Autonomy Reference'
    },
    {
      key: 'documentReference',
      label: 'Supporting Document Reference'
    }
  ],

  Institution: [
    {
      key: 'regulatoryBody',
      label: 'Regulatory Body'
    },
    {
      key: 'awarding',
      label: 'Awarding Body'
    },
    {
      key: 'affiliation',
      label: 'Affiliating Authority'
    },
    {
      key: 'authorityReference',
      label: 'Recognition Reference'
    }
  ],

  Corporate: [
    {
      key: 'industry',
      label: 'Industry'
    },
    {
      key: 'businessSector',
      label: 'Business Sector'
    },
    {
      key: 'organisationSize',
      label: 'Organisation Size',
      type: 'select',
      options: [
        '1–50',
        '51–200',
        '201–500',
        '501–1000',
        '1001–5000',
        '5000+'
      ]
    },
    {
      key: 'companyRegistrationNumber',
      label: 'Company Registration Number'
    }
  ],

  NGO: [
    {
      key: 'ngoRegistrationNumber',
      label: 'NGO Registration Number'
    },
    {
      key: 'focusArea',
      label: 'Primary Focus Area'
    },
    {
      key: 'beneficiaryCategory',
      label: 'Beneficiary Category'
    },
    {
      key: 'operationalRegion',
      label: 'Operational Region'
    }
  ],

  Government: [
    {
      key: 'governmentLevel',
      label: 'Government Level',
      type: 'select',
      options: [
        'Central',
        'State',
        'District',
        'Local',
        'Other'
      ]
    },
    {
      key: 'ministry',
      label: 'Ministry'
    },
    {
      key: 'governmentDepartment',
      label: 'Department'
    },
    {
      key: 'jurisdiction',
      label: 'Jurisdiction'
    },
    {
      key: 'governmentAuthority',
      label: 'Governing Authority'
    }
  ],

  'Skill Academy': [
    {
      key: 'skillSector',
      label: 'Skill Sector'
    },
    {
      key: 'trainingDomain',
      label: 'Training Domain'
    },
    {
      key: 'certificationBody',
      label: 'Certification Body'
    },
    {
      key: 'accreditationBody',
      label: 'Accreditation Body'
    },
    {
      key: 'trainingCentreCode',
      label: 'Training Centre Code'
    }
  ],

  Bootcamp: [
    {
      key: 'bootcampDomain',
      label: 'Bootcamp Domain'
    },
    {
      key: 'deliveryMode',
      label: 'Delivery Mode',
      type: 'select',
      options: [
        'Online',
        'Offline',
        'Hybrid'
      ]
    },
    {
      key: 'programmeDuration',
      label: 'Typical Programme Duration'
    },
    {
      key: 'targetAudience',
      label: 'Target Audience'
    },
    {
      key: 'certificationBody',
      label: 'Certification Body'
    }
  ]
};

const REGISTRY_KEY = 'cm-registry-v2';
const REGISTRY_VERSION = 3;

const seed: Registry = {
  tenants: [],
  institutions: [],
  audit: [],
  externalAuthorities: [],
  programmeAffiliations: [],
  sharingPermissions: [],
  schemaVersion: REGISTRY_VERSION
};

function cloneSeed(): Registry {
  return structuredClone(seed);
}

function normalize(value?: string): string {
  return (value || '').trim().toLowerCase();
}

function now(): string {
  return new Date().toISOString();
}

function today(): string {
  const date = new Date();

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-');
}

function validDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function normalizeRegistry(value: unknown): Registry {
  if (!value || typeof value !== 'object') {
    return cloneSeed();
  }

  const r = value as Partial<Registry>;

  return {
    ...r,
    tenants: Array.isArray(r.tenants) ? r.tenants : [],
    institutions: Array.isArray(r.institutions)
      ? r.institutions
      : [],
    audit: Array.isArray(r.audit) ? r.audit : [],
    externalAuthorities: Array.isArray(r.externalAuthorities)
      ? r.externalAuthorities
      : [],
    programmeAffiliations: Array.isArray(r.programmeAffiliations)
      ? r.programmeAffiliations
      : [],
    sharingPermissions: Array.isArray(r.sharingPermissions)
      ? r.sharingPermissions
      : [],
    schemaVersion: REGISTRY_VERSION
  };
}

export function createRegistryId(prefix = 'reg'): string {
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

export function registry(): Registry {
  if (typeof window === 'undefined') {
    return cloneSeed();
  }

  try {
    const stored = localStorage.getItem(REGISTRY_KEY);

    if (!stored) {
      return cloneSeed();
    }

    return normalizeRegistry(JSON.parse(stored));
  } catch {
    return cloneSeed();
  }
}

export function persist(r: Registry, event: string): void {
  if (typeof window === 'undefined') {
    return;
  }

  const data = normalizeRegistry(r);

  const next: Registry = {
    ...data,
    audit: [
      `${new Date().toLocaleString()} — ${event}`,
      ...data.audit
    ],
    schemaVersion: REGISTRY_VERSION
  };

  localStorage.setItem(
    REGISTRY_KEY,
    JSON.stringify(next)
  );

  window.dispatchEvent(
    new CustomEvent('cm-registry-updated', {
      detail: {
        event,
        registry: next
      }
    })
  );
}

export function setupKey(id: string): string {
  return `cm-setup-id:${id}`;
}

export function ready(id: string): boolean {
  if (typeof window === 'undefined') {
    return false;
  }

  try {
    return (
      JSON.parse(
        localStorage.getItem(setupKey(id)) || 'null'
      )?.complete === true
    );
  } catch {
    return false;
  }
}

// -----------------------------------------------------
// Tenant registration helpers
// -----------------------------------------------------

export function getTenant(
  tenantId: string,
  data: Registry = registry()
): Tenant | undefined {
  return data.tenants.find(
    tenant => tenant.id === tenantId
  );
}

export function getInstitution(
  institutionId: string,
  data: Registry = registry()
): Institution | undefined {
  return data.institutions.find(
    institution => institution.id === institutionId
  );
}

export function getInstitutionTenant(
  institutionId: string,
  data: Registry = registry()
): Tenant | undefined {
  const institution = getInstitution(
    institutionId,
    data
  );

  if (!institution) {
    return undefined;
  }

  return getTenant(institution.tenantId, data);
}

export function getTenantType(
  institutionId: string,
  data: Registry = registry()
): string {
  return (
    getInstitutionTenant(institutionId, data)?.type || ''
  );
}

export function getClassifications(
  tenantType: string
): string[] {
  return [...(classifications[tenantType] || [])];
}

export function getRegistrationFields(
  tenantType: string,
  classification?: string
): RegistrationField[] {
  const common = commonRegistrationFields.map(field => ({
    ...field,
    options:
      field.key === 'classification'
        ? getClassifications(tenantType)
        : field.options
  }));

  let specific = [
    ...(tenantRegistrationFields[tenantType] || [])
  ];

  if (
    tenantType === 'College' &&
    classification !== 'Autonomous College'
  ) {
    specific = specific.filter(
      field => field.key !== 'autonomyReference'
    );
  }

  return [...common, ...specific];
}

export function emptyRegistrationProfile(): RegistrationProfile {
  return {
    classification: '',
    shortName: '',
    established: '',
    postalCode: '',
    website: '',
    phone: '',
    representative: '',
    designation: '',
    representativeEmail: '',
    awarding: '',
    affiliation: '',
    authorityReference: '',
    documentReference: ''
  };
}

export function getRegistrationProfile(
  institution: Institution
): RegistrationProfile {
  return {
    ...emptyRegistrationProfile(),
    ...(institution.profile || {})
  };
}

// -----------------------------------------------------
// Registration validation
// -----------------------------------------------------

export function validateTenantRegistration(
  tenant: Tenant,
  data: Registry = registry()
): string[] {
  const errors: string[] = [];

  if (!tenant.name?.trim()) {
    errors.push('Tenant name is required.');
  }

  if (!tenant.code?.trim()) {
    errors.push('Tenant code is required.');
  }

  if (!types.includes(tenant.type)) {
    errors.push('Select a valid tenant type.');
  }

  if (!tenant.country?.trim()) {
    errors.push('Country is required.');
  }

  if (
    tenant.code?.trim() &&
    data.tenants.some(
      item =>
        item.id !== tenant.id &&
        normalize(item.code) === normalize(tenant.code)
    )
  ) {
    errors.push('Tenant code already exists.');
  }

  if (
    tenant.name?.trim() &&
    data.tenants.some(
      item =>
        item.id !== tenant.id &&
        normalize(item.name) === normalize(tenant.name) &&
        item.type === tenant.type &&
        normalize(item.country) === normalize(tenant.country) &&
        normalize(item.state) === normalize(tenant.state)
    )
  ) {
    errors.push('A matching tenant is already registered.');
  }

  return errors;
}

export function validateInstitutionRegistration(
  institution: Institution,
  data: Registry = registry()
): string[] {
  const errors: string[] = [];

  const tenant = getTenant(
    institution.tenantId,
    data
  );

  if (!tenant) {
    errors.push('Select a valid tenant.');
  }

  if (!institution.name?.trim()) {
    errors.push('Institution or organisation name is required.');
  }

  if (!institution.code?.trim()) {
    errors.push('Institution or organisation code is required.');
  }

  if (
    institution.code?.trim() &&
    data.institutions.some(
      item =>
        item.id !== institution.id &&
        item.tenantId === institution.tenantId &&
        normalize(item.code) === normalize(institution.code)
    )
  ) {
    errors.push('Institution code already exists for this tenant.');
  }

  if (
    institution.email &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
      institution.email.trim()
    )
  ) {
    errors.push('Enter a valid email address.');
  }

  const profile = institution.profile;

  if (profile && tenant) {
    const allowed = classifications[tenant.type] || [];

    if (
      profile.classification &&
      !allowed.includes(profile.classification)
    ) {
      errors.push(
        'Classification does not match the selected tenant type.'
      );
    }

    if (
      profile.representativeEmail &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
        profile.representativeEmail.trim()
      )
    ) {
      errors.push('Enter a valid representative email.');
    }

    if (profile.established) {
      const year = Number(profile.established);

      if (
        !Number.isInteger(year) ||
        year <= 0 ||
        year > new Date().getFullYear()
      ) {
        errors.push('Enter a valid established year.');
      }
    }

    if (
      profile.affiliationEffectiveDate &&
      !validDate(profile.affiliationEffectiveDate)
    ) {
      errors.push('Enter a valid affiliation effective date.');
    }

    if (
      profile.affiliationExpiryDate &&
      !validDate(profile.affiliationExpiryDate)
    ) {
      errors.push('Enter a valid affiliation expiry date.');
    }

    if (
      profile.affiliationEffectiveDate &&
      profile.affiliationExpiryDate &&
      profile.affiliationExpiryDate <
        profile.affiliationEffectiveDate
    ) {
      errors.push(
        'Affiliation expiry date cannot be before the effective date.'
      );
    }

    if (tenant.type === 'College') {
      if (
        profile.affiliationSource === 'Registered University'
      ) {
        const university = getInstitution(
          profile.affiliatingUniversityId || '',
          data
        );

        if (
          !university ||
          getTenantType(university.id, data) !== 'University'
        ) {
          errors.push('Select a valid registered university.');
        }
      }

      if (
        profile.affiliationSource === 'External Authority' &&
        profile.externalUniversityId
      ) {
        const authority = getExternalAuthority(
          profile.externalUniversityId,
          data
        );

        if (
          !authority ||
          authority.kind !== 'Affiliating Body' ||
          authority.status !== 'Approved'
        ) {
          errors.push('Select a valid approved external university.');
        }
      }

      if (
        profile.affiliationSource === 'Self' &&
        (
          profile.classification === 'Affiliated College' ||
          profile.classification === 'Constituent College'
        )
      ) {
        errors.push(
          'This college classification requires an affiliating authority.'
        );
      }
    }
  }

  return errors;
}

// -----------------------------------------------------
// University and college helpers
// -----------------------------------------------------

export function getRegisteredUniversities(
  data: Registry = registry()
): Institution[] {
  const universityTenantIds = new Set(
    data.tenants
      .filter(tenant => tenant.type === 'University')
      .map(tenant => tenant.id)
  );

  return data.institutions
    .filter(institution =>
      universityTenantIds.has(institution.tenantId)
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function getRegisteredColleges(
  data: Registry = registry()
): Institution[] {
  const collegeTenantIds = new Set(
    data.tenants
      .filter(tenant => tenant.type === 'College')
      .map(tenant => tenant.id)
  );

  return data.institutions
    .filter(institution =>
      collegeTenantIds.has(institution.tenantId)
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function isAutonomousCollege(
  institutionId: string,
  data: Registry = registry()
): boolean {
  const institution = getInstitution(
    institutionId,
    data
  );

  return (
    getTenantType(institutionId, data) === 'College' &&
    institution?.profile?.classification === 'Autonomous College'
  );
}

export function getAffiliatingUniversity(
  collegeInstitutionId: string,
  data: Registry = registry()
): Institution | undefined {
  const college = getInstitution(
    collegeInstitutionId,
    data
  );

  if (
    !college ||
    getTenantType(collegeInstitutionId, data) !== 'College'
  ) {
    return undefined;
  }

  const universityId =
    college.profile?.affiliatingUniversityId;

  if (!universityId) {
    return undefined;
  }

  const university = getInstitution(
    universityId,
    data
  );

  if (
    !university ||
    getTenantType(university.id, data) !== 'University'
  ) {
    return undefined;
  }

  return university;
}

export function linkCollegeToUniversity(
  collegeInstitutionId: string,
  universityInstitutionId: string,
  data: Registry = registry()
): Registry {
  const college = getInstitution(
    collegeInstitutionId,
    data
  );

  const university = getInstitution(
    universityInstitutionId,
    data
  );

  if (
    !college ||
    getTenantType(collegeInstitutionId, data) !== 'College'
  ) {
    throw new Error('Invalid college.');
  }

  if (
    !university ||
    getTenantType(universityInstitutionId, data) !== 'University'
  ) {
    throw new Error('Invalid university.');
  }

  const next: Registry = {
    ...data,
    institutions: data.institutions.map(institution =>
      institution.id === collegeInstitutionId
        ? {
            ...institution,
            updatedAt: now(),
            profile: {
              ...getRegistrationProfile(institution),
              affiliationSource: 'Registered University',
              affiliatingUniversityId: university.id,
              externalUniversityId: '',
              affiliation: university.name
            }
          }
        : institution
    )
  };

  persist(
    next,
    `${college.name} linked to ${university.name}`
  );

  return registry();
}

export function getAffiliatedColleges(
  universityInstitutionId: string,
  data: Registry = registry()
): Institution[] {
  const activeProgrammeCollegeIds = new Set(
    (data.programmeAffiliations || [])
      .filter(
        item =>
          item.authoritySource === 'Registered University' &&
          item.universityInstitutionId === universityInstitutionId &&
          isAffiliationActive(item)
      )
      .map(item => item.collegeInstitutionId)
  );

  return getRegisteredColleges(data).filter(
    college =>
      (
        college.profile?.affiliationSource ===
          'Registered University' &&
        college.profile?.affiliatingUniversityId ===
          universityInstitutionId
      ) ||
      activeProgrammeCollegeIds.has(college.id)
  );
}

// -----------------------------------------------------
// External authority management
// -----------------------------------------------------

export function getExternalAuthorities(
  data: Registry = registry()
): ExternalAuthority[] {
  return [...(data.externalAuthorities || [])];
}

export function getExternalAuthority(
  authorityId: string,
  data: Registry = registry()
): ExternalAuthority | undefined {
  return getExternalAuthorities(data).find(
    authority => authority.id === authorityId
  );
}

export function getExternalUniversities(
  data: Registry = registry()
): ExternalAuthority[] {
  return getExternalAuthorities(data)
    .filter(
      authority =>
        authority.kind === 'Affiliating Body' &&
        authority.status === 'Approved'
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function saveExternalAuthority(
  input: ExternalAuthority,
  data: Registry = registry()
): Registry {
  if (!input.name?.trim()) {
    throw new Error('Authority name is required.');
  }

  if (!input.reference?.trim()) {
    throw new Error('Authority reference is required.');
  }

  if (
    !getInstitution(
      input.createdByInstitutionId,
      data
    )
  ) {
    throw new Error('Invalid authority owner.');
  }

  const authorities = getExternalAuthorities(data);

  const existing = authorities.find(
    item => item.id === input.id
  );

  if (
    existing &&
    existing.createdByInstitutionId !==
      input.createdByInstitutionId
  ) {
    throw new Error('Authority ownership cannot be changed.');
  }

  const duplicate = authorities.some(
    item =>
      item.id !== input.id &&
      item.kind === input.kind &&
      normalize(item.name) === normalize(input.name) &&
      normalize(item.country) === normalize(input.country) &&
      normalize(item.state) === normalize(input.state)
  );

  if (duplicate) {
    throw new Error('External authority already exists.');
  }

  if (
    existing?.status === 'Approved' &&
    (
      existing.kind !== input.kind ||
      normalize(existing.name) !== normalize(input.name) ||
      normalize(existing.reference) !== normalize(input.reference)
    )
  ) {
    throw new Error(
      'Approved authority identity cannot be changed directly.'
    );
  }

  const record: ExternalAuthority = {
    ...input,
    id: input.id || createRegistryId('authority'),
    name: input.name.trim(),
    createdAt: existing?.createdAt || now(),
    updatedAt: now()
  };

  const next: Registry = {
    ...data,
    externalAuthorities: [
      ...authorities.filter(item => item.id !== record.id),
      record
    ]
  };

  persist(
    next,
    `${existing ? 'Updated' : 'Created'} external authority: ${record.name}`
  );

  return registry();
}

export function linkCollegeToExternalUniversity(
  collegeInstitutionId: string,
  authorityId: string,
  data: Registry = registry()
): Registry {
  const college = getInstitution(
    collegeInstitutionId,
    data
  );

  const authority = getExternalAuthority(
    authorityId,
    data
  );

  if (
    !college ||
    getTenantType(collegeInstitutionId, data) !== 'College'
  ) {
    throw new Error('Invalid college.');
  }

  if (
    !authority ||
    authority.kind !== 'Affiliating Body' ||
    authority.status !== 'Approved'
  ) {
    throw new Error('Select an approved external university.');
  }

  const next: Registry = {
    ...data,
    institutions: data.institutions.map(institution =>
      institution.id === collegeInstitutionId
        ? {
            ...institution,
            updatedAt: now(),
            profile: {
              ...getRegistrationProfile(institution),
              affiliationSource: 'External Authority',
              affiliatingUniversityId: '',
              externalUniversityId: authority.id,
              affiliation: authority.name
            }
          }
        : institution
    )
  };

  persist(
    next,
    `${college.name} linked to external authority ${authority.name}`
  );

  return registry();
}

// -----------------------------------------------------
// Programme-wise affiliation
// -----------------------------------------------------

export function getProgrammeAffiliations(
  collegeInstitutionId: string,
  data: Registry = registry()
): ProgrammeAffiliation[] {
  return (data.programmeAffiliations || []).filter(
    item => item.collegeInstitutionId === collegeInstitutionId
  );
}

export function isAffiliationActive(
  affiliation: ProgrammeAffiliation,
  date: string = today()
): boolean {
  if (
    affiliation.status !== 'Approved' ||
    !validDate(date) ||
    !validDate(affiliation.effectiveDate)
  ) {
    return false;
  }

  if (affiliation.effectiveDate > date) {
    return false;
  }

  if (
    affiliation.expiryDate &&
    (
      !validDate(affiliation.expiryDate) ||
      affiliation.expiryDate < date
    )
  ) {
    return false;
  }

  return true;
}

export function getActiveProgrammeAffiliation(
  collegeInstitutionId: string,
  programmeId: string,
  data: Registry = registry(),
  date: string = today()
): ProgrammeAffiliation | undefined {
  return getProgrammeAffiliations(
    collegeInstitutionId,
    data
  )
    .filter(
      item =>
        item.programmeId === programmeId &&
        isAffiliationActive(item, date)
    )
    .sort(
      (a, b) =>
        b.effectiveDate.localeCompare(a.effectiveDate)
    )[0];
}

function datesOverlap(
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string
): boolean {
  const aEnd = firstEnd || '9999-12-31';
  const bEnd = secondEnd || '9999-12-31';

  return (
    firstStart <= bEnd &&
    secondStart <= aEnd
  );
}

function validateAuthoritySelection(
  source: AuthoritySource | undefined,
  authorityId: string | undefined,
  ownerInstitutionId: string,
  data: Registry
): boolean {
  if (source === 'Registered University') {
    return (
      !!authorityId &&
      getTenantType(authorityId, data) === 'University'
    );
  }

  if (source === 'External Authority') {
    return (
      !!authorityId &&
      getExternalAuthority(authorityId, data)?.status === 'Approved'
    );
  }

  if (source === 'Self') {
    return (
      !authorityId ||
      authorityId === ownerInstitutionId
    );
  }

  return false;
}

export function validateProgrammeAffiliation(
  input: ProgrammeAffiliation,
  data: Registry = registry()
): string[] {
  const errors: string[] = [];

  const college = getInstitution(
    input.collegeInstitutionId,
    data
  );

  if (
    !college ||
    getTenantType(input.collegeInstitutionId, data) !== 'College'
  ) {
    errors.push('Select a valid college.');
  }

  if (!input.programmeId?.trim()) {
    errors.push('Select a programme.');
  }

  if (!input.programmeName?.trim()) {
    errors.push('Programme name is required.');
  }

  if (!input.affiliationReference?.trim()) {
    errors.push('Affiliation reference is required.');
  }

  if (!validDate(input.effectiveDate)) {
    errors.push('A valid effective date is required.');
  }

  if (
    input.expiryDate &&
    !validDate(input.expiryDate)
  ) {
    errors.push('Enter a valid expiry date.');
  }

  if (
    input.expiryDate &&
    input.expiryDate < input.effectiveDate
  ) {
    errors.push('Expiry date cannot be before effective date.');
  }

  if (
    ![
      'Registered University',
      'External Authority',
      'Self'
    ].includes(input.authoritySource)
  ) {
    errors.push('Select a valid affiliation authority source.');
  }

  if (
    input.authoritySource === 'Registered University'
  ) {
    if (
      !input.universityInstitutionId ||
      getTenantType(input.universityInstitutionId, data) !==
        'University'
    ) {
      errors.push('Select a valid registered university.');
    }
  }

  if (
    input.authoritySource === 'External Authority'
  ) {
    const authority = getExternalAuthority(
      input.externalAuthorityId || '',
      data
    );

    if (
      !authority ||
      authority.kind !== 'Affiliating Body' ||
      authority.status !== 'Approved'
    ) {
      errors.push('Select an approved external university.');
    }
  }

  if (
    input.authoritySource === 'Self' &&
    !isAutonomousCollege(input.collegeInstitutionId, data)
  ) {
    errors.push(
      'Self-governed programme affiliation requires verified authoring authority.'
    );
  }

  if (!input.awardingBodyName?.trim()) {
    errors.push('Awarding body is required.');
  }

  if (!input.syllabusAuthorityName?.trim()) {
    errors.push('Syllabus authority is required.');
  }

  if (input.status === 'Approved') {
    if (
      !validateAuthoritySelection(
        input.awardingBodySource,
        input.awardingBodyId,
        input.collegeInstitutionId,
        data
      )
    ) {
      errors.push('Select a valid awarding authority.');
    }

    if (
      !validateAuthoritySelection(
        input.syllabusAuthoritySource,
        input.syllabusAuthorityId,
        input.collegeInstitutionId,
        data
      )
    ) {
      errors.push('Select a valid syllabus authority.');
    }

    if (
      input.syllabusAuthoritySource === 'Self' &&
      (
        !isAutonomousCollege(input.collegeInstitutionId, data) ||
        !college?.profile?.autonomyReference?.trim()
      )
    ) {
      errors.push(
        'An autonomy reference is required for self-authoring.'
      );
    }

    if (
      input.awardingBodySource === 'Self' &&
      !college?.profile?.authorityReference?.trim()
    ) {
      errors.push(
        'An awarding authority reference is required.'
      );
    }
  }

  const duplicate = (
    data.programmeAffiliations || []
  ).some(
    item =>
      item.id !== input.id &&
      item.collegeInstitutionId === input.collegeInstitutionId &&
      item.programmeId === input.programmeId &&
      ['Draft', 'Pending', 'Approved'].includes(item.status) &&
      ['Draft', 'Pending', 'Approved'].includes(input.status) &&
      datesOverlap(
        item.effectiveDate,
        item.expiryDate,
        input.effectiveDate,
        input.expiryDate
      )
  );

  if (duplicate) {
    errors.push(
      'An overlapping affiliation already exists for this programme.'
    );
  }

  return errors;
}

export function saveProgrammeAffiliation(
  input: ProgrammeAffiliation,
  data: Registry = registry()
): Registry {
  const errors = validateProgrammeAffiliation(
    input,
    data
  );

  if (errors.length) {
    throw new Error(errors.join(' '));
  }

  const affiliations = data.programmeAffiliations || [];

  const existing = affiliations.find(
    item => item.id === input.id
  );

  if (
    existing &&
    (
      existing.collegeInstitutionId !== input.collegeInstitutionId ||
      existing.programmeId !== input.programmeId
    )
  ) {
    throw new Error(
      'The college and programme of an affiliation cannot be changed.'
    );
  }

  if (
    existing?.status === 'Approved' ||
    existing?.status === 'Expired' ||
    existing?.status === 'Inactive'
  ) {
    throw new Error(
      'Historical or approved affiliations cannot be overwritten. Create a new affiliation record.'
    );
  }

  const record: ProgrammeAffiliation = {
    ...input,
    id: input.id || createRegistryId('affiliation'),

    universityInstitutionId:
      input.authoritySource === 'Registered University'
        ? input.universityInstitutionId
        : undefined,

    externalAuthorityId:
      input.authoritySource === 'External Authority'
        ? input.externalAuthorityId
        : undefined,

    createdAt: existing?.createdAt || now(),
    updatedAt: now()
  };

  const next: Registry = {
    ...data,
    programmeAffiliations: [
      ...affiliations.filter(item => item.id !== record.id),
      record
    ]
  };

  persist(
    next,
    `${existing ? 'Updated' : 'Created'} programme affiliation: ${record.programmeName}`
  );

  return registry();
}

export function deactivateProgrammeAffiliation(
  affiliationId: string,
  data: Registry = registry()
): Registry {
  const affiliation = (
    data.programmeAffiliations || []
  ).find(item => item.id === affiliationId);

  if (!affiliation) {
    throw new Error('Programme affiliation not found.');
  }

  const next: Registry = {
    ...data,

    programmeAffiliations: (
      data.programmeAffiliations || []
    ).map(item =>
      item.id === affiliationId
        ? {
            ...item,
            status: 'Inactive',
            updatedAt: now()
          }
        : item
    ),

    sharingPermissions: (
      data.sharingPermissions || []
    ).map(item =>
      item.affiliationId === affiliationId
        ? {
            ...item,
            status: 'Inactive',
            updatedAt: now()
          }
        : item
    )
  };

  persist(
    next,
    `Deactivated programme affiliation: ${affiliation.programmeName}`
  );

  return registry();
}

// -----------------------------------------------------
// Curriculum and syllabus sharing permissions
// -----------------------------------------------------

export function getSharingPermissions(
  data: Registry = registry()
): SharingPermission[] {
  return [...(data.sharingPermissions || [])];
}

export function saveSharingPermission(
  input: SharingPermission,
  data: Registry = registry()
): Registry {
  const affiliation = (
    data.programmeAffiliations || []
  ).find(item => item.id === input.affiliationId);

  if (
    !affiliation ||
    !isAffiliationActive(affiliation)
  ) {
    throw new Error(
      'An active approved programme affiliation is required.'
    );
  }

  if (
    affiliation.authoritySource !== 'Registered University' ||
    affiliation.universityInstitutionId !==
      input.universityInstitutionId ||
    affiliation.collegeInstitutionId !==
      input.collegeInstitutionId ||
    affiliation.programmeId !== input.programmeId
  ) {
    throw new Error(
      'Sharing permission does not match the programme affiliation.'
    );
  }

  if (!input.universityProgrammeId?.trim()) {
    throw new Error(
      'Select the corresponding university programme.'
    );
  }

  const permissions = getSharingPermissions(data);

  const existing = permissions.find(
    item =>
      item.id === input.id ||
      (
        item.affiliationId === input.affiliationId &&
        item.programmeId === input.programmeId &&
        item.universityInstitutionId ===
          input.universityInstitutionId &&
        item.collegeInstitutionId ===
          input.collegeInstitutionId
      )
  );

  if (
    existing &&
    existing.affiliationId !== input.affiliationId
  ) {
    throw new Error(
      'Sharing permission affiliation cannot be changed.'
    );
  }

  const record: SharingPermission = {
    ...input,
    id:
      existing?.id ||
      input.id ||
      createRegistryId('sharing'),
    createdAt: existing?.createdAt || now(),
    updatedAt: now()
  };

  const next: Registry = {
    ...data,
    sharingPermissions: [
      ...permissions.filter(item => item.id !== record.id),
      record
    ]
  };

  persist(
    next,
    `Updated curriculum and syllabus sharing for programme ${record.programmeId}`
  );

  return registry();
}

export function canShareAcademicContent(
  universityInstitutionId: string,
  collegeInstitutionId: string,
  programmeId: string,
  contentType: 'curriculum' | 'syllabus',
  data: Registry = registry(),
  universityProgrammeId?: string
): boolean {
  const affiliation = getActiveProgrammeAffiliation(
    collegeInstitutionId,
    programmeId,
    data
  );

  if (
    !affiliation ||
    affiliation.authoritySource !== 'Registered University' ||
    affiliation.universityInstitutionId !==
      universityInstitutionId
  ) {
    return false;
  }

  const permission = getSharingPermissions(data).find(
    item =>
      item.affiliationId === affiliation.id &&
      item.universityInstitutionId === universityInstitutionId &&
      item.collegeInstitutionId === collegeInstitutionId &&
      item.programmeId === programmeId &&
      !!universityProgrammeId &&
      item.universityProgrammeId === universityProgrammeId &&
      item.status === 'Active'
  );

  if (!permission) {
    return false;
  }

  return contentType === 'curriculum'
    ? permission.allowCurriculumSharing
    : permission.allowSyllabusSharing;
}

// -----------------------------------------------------
// Dynamic academic authoring permissions
// -----------------------------------------------------

export type SyllabusCapabilities = {
  canCreate: boolean;
  canImport: boolean;
  canAdopt: boolean;
  canShare: boolean;
  canAddSupplementaryContent: boolean;
  reason: string;
};

export function getSyllabusCapabilities(
  institutionId: string,
  programmeId?: string,
  data: Registry = registry()
): SyllabusCapabilities {
  const institution = getInstitution(
    institutionId,
    data
  );

  const tenantType = getTenantType(
    institutionId,
    data
  );

  const denied: SyllabusCapabilities = {
    canCreate: false,
    canImport: false,
    canAdopt: false,
    canShare: false,
    canAddSupplementaryContent: false,
    reason: 'Institution or programme authority is not configured.'
  };

  if (!institution || !tenantType) {
    return denied;
  }

  if (tenantType === 'University') {
    return {
      canCreate: true,
      canImport: true,
      canAdopt: false,
      canShare: true,
      canAddSupplementaryContent: true,
      reason: 'University academic authoring workspace.'
    };
  }

  if (tenantType === 'College') {
    if (!programmeId) {
      return {
        ...denied,
        reason: 'Select a programme to determine syllabus authority.'
      };
    }

    const affiliation = getActiveProgrammeAffiliation(
      institutionId,
      programmeId,
      data
    );

    if (!affiliation) {
      return {
        ...denied,
        reason: 'An approved active programme affiliation is required.'
      };
    }

    const selfAuthoring =
      affiliation.syllabusAuthoritySource === 'Self' &&
      isAutonomousCollege(institutionId, data) &&
      !!institution.profile?.autonomyReference?.trim();

    const registeredUniversity =
      affiliation.authoritySource === 'Registered University' &&
      !!affiliation.universityInstitutionId;

    const sharingAvailable =
      registeredUniversity &&
      getSharingPermissions(data).some(
        permission =>
          permission.affiliationId === affiliation.id &&
          permission.collegeInstitutionId === institutionId &&
          permission.programmeId === programmeId &&
          permission.universityInstitutionId ===
            affiliation.universityInstitutionId &&
          permission.status === 'Active' &&
          permission.allowSyllabusSharing &&
          !!permission.universityProgrammeId
      );

    if (selfAuthoring) {
      return {
        canCreate: true,
        canImport: true,
        canAdopt: sharingAvailable,
        canShare: false,
        canAddSupplementaryContent: true,
        reason: 'Autonomous college with configured programme syllabus authority.'
      };
    }

    if (registeredUniversity) {
      return {
        canCreate: false,
        canImport: true,
        canAdopt: sharingAvailable,
        canShare: false,
        canAddSupplementaryContent: true,
        reason: sharingAvailable
          ? 'University syllabus sharing is enabled.'
          : 'University syllabus sharing permission is required for adoption.'
      };
    }

    if (
      affiliation.authoritySource === 'External Authority'
    ) {
      return {
        canCreate: false,
        canImport: true,
        canAdopt: false,
        canShare: false,
        canAddSupplementaryContent: true,
        reason: 'Import the official syllabus from the external university.'
      };
    }

    return denied;
  }

  if (
    [
      'Institution',
      'Corporate',
      'NGO',
      'Government',
      'Skill Academy',
      'Bootcamp'
    ].includes(tenantType)
  ) {
    return {
      canCreate: true,
      canImport: true,
      canAdopt: false,
      canShare: false,
      canAddSupplementaryContent: true,
      reason: 'Organisation-specific training curriculum workspace.'
    };
  }

  return denied;
}

// -----------------------------------------------------
// Registry backup and synchronization
// -----------------------------------------------------

export function exportRegistry(): string {
  return JSON.stringify(
    registry(),
    null,
    2
  );
}

export function subscribeRegistry(
  callback: (data: Registry) => void
): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }

  const handleUpdate = () => {
    callback(registry());
  };

  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === REGISTRY_KEY ||
      event.key === null
    ) {
      callback(registry());
    }
  };

  window.addEventListener(
    'cm-registry-updated',
    handleUpdate
  );

  window.addEventListener(
    'storage',
    handleStorage
  );

  return () => {
    window.removeEventListener(
      'cm-registry-updated',
      handleUpdate
    );

    window.removeEventListener(
      'storage',
      handleStorage
    );
  };
}
