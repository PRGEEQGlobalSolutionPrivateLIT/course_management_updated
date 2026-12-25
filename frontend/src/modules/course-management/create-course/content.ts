export const groups: Record<string, string[]> = {
  'Create Content': [
    'Create with Text Editor',
    'Plain Text',
    'Markdown',
    'Data Tables',
    'Hyperlinks',
    'Dynamic Maps',
    'Product Cards',
    'Rich HTML5'
  ],

  'Upload & Media': [
    'Video File',
    'YouTube / Vimeo',
    'PDF Document',
    'Word Document',
    'PowerPoint',
    'Excel Spreadsheet',
    'Audio / Podcast',
    'Image'
  ],

  'Learning Packages': [
    'SCORM 1.2',
    'SCORM 2004',
    'xAPI (Tin Can)',
    'cmi5 Package'
  ],

  'External Tools': [
    'LTI 1.3 Advantage',
    'External Website',
    'Digital Textbook',
    'Embedded Tool'
  ],

  'Interactive': [
    'Interactive HTML5',
    'Interactive Video',
    'Simulation',
    'In-the-Flow-of-Work Snippet',
    'H5P'
  ],

  'Immersive': [
    'WebXR Module',
    'AR Overlay',
    'VR Simulation',
    '3D Learning Asset'
  ],

  'AI & Adaptive': [
    'AI Role-Play',
    'AI Tutor',
    'Adaptive Learning Branch',
    'Dynamic Chat Interface'
  ],

  'Live & UGC': [
    'Virtual Instructor-Led Training',
    'Zoom',
    'Microsoft Teams',
    'Google Meet',
    'User-Generated Content',
    'Screen Recording'
  ],

  'LMS Modules': [
    'Assessment',
    'E-Lab',
    'Survey & Polling',
    'Discussion Forum',
    'Meeting & Collaboration',
    'Calendar Event',
    'Competency Activity',
    'Resume Builder'
  ],

  'Content Library': [
    'Browse Existing Content'
  ]
};

export const fileTypes: Record<string, string> = {
  'Video File': '.mp4,.webm',
  'PDF Document': '.pdf',
  'Word Document': '.docx',
  'PowerPoint': '.pptx',
  'Excel Spreadsheet': '.xlsx,.csv',
  'Audio / Podcast': '.mp3,.wav',
  'Image': '.png,.jpg,.jpeg,.webp',
  'SCORM 1.2': '.zip',
  'SCORM 2004': '.zip',
  'cmi5 Package': '.zip',
  'Interactive HTML5': '.zip',
  'xAPI (Tin Can)': '.zip',
  'WebXR Module': '.zip',
  'VR Simulation': '.zip',
  'AR Overlay': '.glb,.usdz',
  'Interactive Video': '.mp4,.webm',
  'Simulation': '.zip',
  '3D Learning Asset': '.glb,.gltf,.usdz',
  'Screen Recording': '.mp4,.webm',
  'H5P': '.h5p'
};

export const editorTypes = [
  'Create with Text Editor',
  'Plain Text',
  'Markdown',
  'Data Tables',
  'Dynamic Maps',
  'Product Cards',
  'Rich HTML5',
  'In-the-Flow-of-Work Snippet',
  'User-Generated Content'
];

export const textTypes: string[] = [];

export const moduleRoutes: Record<string, string> = {
  'Virtual Instructor-Led Training': '/meetings/create',
  'Meeting & Collaboration': '/meetings/create',
  'Assessment': '/assessments/create/details',
  'Survey & Polling': '/survey-polling/create',
  'Resume Builder': '/resume-builder'
};

export const packageTypes = [
  'SCORM 1.2',
  'SCORM 2004',
  'xAPI (Tin Can)',
  'cmi5 Package',
  'Interactive HTML5',
  'WebXR Module',
  'VR Simulation',
  'H5P'
];

export const urlTypes = [
  'Hyperlinks',
  'YouTube / Vimeo',
  'External Website',
  'Digital Textbook',
  'Embedded Tool',
  'Zoom',
  'Microsoft Teams',
  'Google Meet'
];

export const id = () => crypto.randomUUID();

export type Topic = {
  id: string;
  title: string;
  type: string;
  description: string;
  duration: string;
  source: string;
  file: string;
  completion: string;
  required: string;
  config: string;
  document?: string;
  fileKey?: string;

  // Optional so that previously saved drafts and published courses remain readable.
  // Keep this independent of config, which may contain player/package metadata.
  completionThreshold?: string;
};

/* ---------------------------------------------
   Shared topic completion configuration
   ---------------------------------------------
   These definitions do not award learner completion.
   Players must supply real evidence for automatic rules.
   Existing saved rule strings are kept unchanged.
*/

export const completionRules = [
  'Manual acknowledgement',
  'View content',
  'Watch percentage',
  'Watch full video',
  'Listen percentage',
  'Listen full audio',
  'Page coverage',
  'Slide coverage',
  'Package completion',
  'Interactive completion',
  'Passing score',
  'External completion'
] as const;

export type CompletionRule = typeof completionRules[number];

type CompletionSettings = Pick<Topic, 'type' | 'completion' | 'completionThreshold'>;

const manualRules: readonly CompletionRule[] = [
  'Manual acknowledgement',
  'View content'
];

export function isCompletionRule(value: unknown): value is CompletionRule {
  return typeof value === 'string' &&
    (completionRules as readonly string[]).includes(value);
}

// Available authoring choices by format, not a guarantee that a runtime exists.
// External/provider-based rules must still be verified by the actual integration.
export function completionRulesFor(type: string): CompletionRule[] {
  switch (type) {
    case 'Video File':
    case 'Screen Recording':
    case 'YouTube / Vimeo':
      return [
        'Manual acknowledgement',
        'View content',
        'Watch percentage',
        'Watch full video'
      ];

    case 'Audio / Podcast':
      return [
        'Manual acknowledgement',
        'View content',
        'Listen percentage',
        'Listen full audio'
      ];

    case 'SCORM 1.2':
    case 'SCORM 2004':
    case 'H5P':
      return [
        'Package completion',
        'Passing score',
        'External completion',
        'Manual acknowledgement'
      ];

    case 'xAPI (Tin Can)':
    case 'cmi5 Package':
      return [
        'External completion',
        'Passing score',
        'Manual acknowledgement'
      ];

    case 'Interactive Video':
      return [
        'Interactive completion',
        'Passing score',
        'Manual acknowledgement'
      ];

    case 'Interactive HTML5':
    case 'Simulation':
    case 'WebXR Module':
    case 'VR Simulation':
      return ['Interactive completion', 'Passing score', 'External completion', 'Manual acknowledgement'];

    case 'AR Overlay':
    case '3D Learning Asset':
      return [
        'Interactive completion',
        'External completion',
        'Manual acknowledgement'
      ];

    case 'Adaptive Learning Branch':
      return ['Interactive completion', 'External completion'];

    case 'PDF Document':
    case 'Digital Textbook':
      return [...manualRules, 'Page coverage', ...(type === 'Digital Textbook' ? ['External completion' as const] : [])];

    case 'PowerPoint':
      return [...manualRules, 'Slide coverage'];

    case 'External Website':
    case 'Embedded Tool':
      return [...manualRules, 'External completion'];

    case 'LTI 1.3 Advantage':
    case 'Assessment':
    case 'E-Lab':
    case 'Competency Activity':
      return ['External completion', 'Passing score'];

    case 'AI Role-Play':
    case 'AI Tutor':
    case 'Dynamic Chat Interface':
    case 'Virtual Instructor-Led Training':
    case 'Zoom':
    case 'Microsoft Teams':
    case 'Google Meet':
    case 'Survey & Polling':
    case 'Discussion Forum':
    case 'Meeting & Collaboration':
    case 'Calendar Event':
    case 'Resume Builder':
      return ['External completion'];

    case 'Create with Text Editor':
    case 'Plain Text':
    case 'Markdown':
    case 'Data Tables':
    case 'Hyperlinks':
    case 'Dynamic Maps':
    case 'Product Cards':
    case 'Rich HTML5':
    case 'Word Document':
    case 'Excel Spreadsheet':
    case 'Image':
    case 'In-the-Flow-of-Work Snippet':
    case 'User-Generated Content':
    case '':
      return [...manualRules];

    default:
      // The real format must be resolved for library imports/unknown activities.
      return ['External completion'];
  }
}

// Recommended default when a creator selects a new content format.
// Do not call this to overwrite existing saved rules on load or during delivery.
export function defaultCompletionRule(type: string): CompletionRule {
  switch (type) {
    case 'Video File':
    case 'Screen Recording':
      return 'Watch percentage';

    case 'Audio / Podcast':
      return 'Listen percentage';

    default:
      return completionRulesFor(type)[0] || 'External completion';
  }
}

export function requiresCompletionThreshold(rule: string): boolean {
  return rule === 'Watch percentage' ||
    rule === 'Listen percentage' ||
    rule === 'Page coverage' ||
    rule === 'Slide coverage' ||
    rule === 'Passing score';
}

export function defaultCompletionThreshold(rule: string): string {
  switch (rule) {
    case 'Watch percentage':
    case 'Listen percentage':
      return '90';

    case 'Page coverage':
    case 'Slide coverage':
      return '100';

    case 'Passing score':
      return '70';

    default:
      return '';
  }
}

export function completionThresholdLabel(rule: string): string {
  switch (rule) {
    case 'Watch percentage':
      return 'Required watch percentage (%)';

    case 'Listen percentage':
      return 'Required listening percentage (%)';

    case 'Page coverage':
      return 'Required page coverage (%)';

    case 'Slide coverage':
      return 'Required slide coverage (%)';

    case 'Passing score':
      return 'Minimum passing score (%)';

    default:
      return '';
  }
}

// Legacy audio topics may use the old generic Watch percentage rule.
// Resolve it without rewriting the original persisted rule string.
// Invalid/inapplicable rules return null, not automatic or manual completion.
export function resolveCompletionRule(topic: CompletionSettings): CompletionRule | null {
  const saved = typeof topic.completion === 'string'
    ? topic.completion.trim()
    : '';

  let rule: string = saved;

  if (!rule) {
    // Preserve missing-rule compatibility for manual formats only.
    if (!completionRulesFor(topic.type).includes('Manual acknowledgement')) {
      return null;
    }
    rule = 'Manual acknowledgement';
  }

  if (topic.type === 'Audio / Podcast' && rule === 'Watch percentage') {
    rule = 'Listen percentage';
  }

  return isCompletionRule(rule) && completionRulesFor(topic.type).includes(rule)
    ? rule
    : null;
}

// Read the percentage as a validated number. Missing older thresholds use
// the recommended rule default; explicitly blank or invalid values fail closed.
export function resolveCompletionThreshold(topic: CompletionSettings): number | null {
  const rule = resolveCompletionRule(topic);

  if (!rule || !requiresCompletionThreshold(rule)) return null;

  const raw = topic.completionThreshold === undefined
    ? defaultCompletionThreshold(rule)
    : topic.completionThreshold;

  if (typeof raw !== 'string' || !/^\d+(?:\.\d+)?$/.test(raw.trim())) {
    return null;
  }

  const value = Number(raw);
  return Number.isFinite(value) && value >= 1 && value <= 100
    ? value
    : null;
}

// The creator can use this before saving/publishing and the learner can
// report invalid configuration without silently bypassing the requirement.
export function completionRuleError(topic: CompletionSettings): string {
  if (!topic.type) return 'Select a content format.';

  const rule = resolveCompletionRule(topic);
  if (!rule) {
    return 'Select a valid completion rule for this content format.';
  }

  if (requiresCompletionThreshold(rule) && resolveCompletionThreshold(topic) === null) {
    return 'Enter a completion percentage between 1 and 100.';
  }

  return '';
}

// View content retains the existing acknowledgement behaviour;
// opening a preview alone never completes a learner topic.
export function isManualCompletion(topic: CompletionSettings): boolean {
  const rule = resolveCompletionRule(topic);
  return rule === 'Manual acknowledgement' || rule === 'View content';
}

export type Lesson = {
  id: string;
  title: string;
  topics: Topic[];
};

export type Chapter = {
  id: string;
  title: string;
  lessons: Lesson[];
};

export type Draft = {
  id: string;
  step: number;
  flowVersion?: number;
  fields: Record<string, string>;
  chapters: Chapter[];

  outcomes: {
    id: string;
    code: string;
    name: string;
    mapping: Record<string, string>;
  }[];
};

// Store one editable text value per module using
// the existing node metadata convention.
// Stable node IDs preserve module outcome references
// during structure operations and course revisions.

export const moduleOutcomeKey = (nodeId: string) =>
  'moduleOutcomes:' + nodeId + ':text';

export const fresh = (): Draft => ({
  id: id(),
  step: 0,

  fields: {
    version: '1',
    pricing: 'Free',
    visibility: 'Visible',
    access: 'Required',
    link: 'Standalone',
    color: '#2D4CC8',
    internal: '30',
    external: '70',
    passing: '40',
    completion: 'All required topics'
  },

  chapters: [
    {
      id: id(),
      title: 'Chapter 1',

      lessons: [
        {
          id: id(),
          title: 'Lesson 1',
          topics: []
        }
      ]
    }
  ],

  outcomes: []
});
