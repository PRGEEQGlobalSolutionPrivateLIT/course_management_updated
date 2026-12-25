import JSZip from 'jszip';

export const isScorm = (type: string) =>
  type === 'SCORM 1.2' || type === 'SCORM 2004';

export const isLearningPackage = (type: string) =>
  isScorm(type) || type === 'xAPI (Tin Can)' || type === 'cmi5 Package';

export type ScormItem = {
  id: string;
  title: string;
  launch: string;
  // Optional for backwards compatibility with previously saved packages.
  kind?: 'sco' | 'asset' | 'activity';
};

export type ScormInfo = {
  prepared?: { token: string; playerOrigin: string };
  version: string;
  manifest: string;
  launch: string;
  items: ScormItem[];
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const nonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && !!value.trim();

export function scormInfo(raw?: string): ScormInfo | undefined {
  try {
    const parsed: unknown = JSON.parse(raw || 'null');
    if (!isObject(parsed) || !isObject(parsed.scorm)) return undefined;
    const info = parsed.scorm;
    if (
      !nonEmptyString(info.version) ||
      !isLearningPackage(info.version) ||
      !nonEmptyString(info.manifest) ||
      !nonEmptyString(info.launch) ||
      !Array.isArray(info.items) ||
      !info.items.length ||
      !info.items.every(item =>
        isObject(item) &&
        nonEmptyString(item.id) &&
        typeof item.title === 'string' &&
        nonEmptyString(item.launch)
      )
    ) return undefined;

    // Existing packages have no kind field; retain their original metadata.
    return info as unknown as ScormInfo;
  } catch {
    return undefined;
  }
}

const children = (e: Element, n: string) =>
  Array.from(e.children).filter(x => x.localName === n);

const descendants = (e: Element, n: string) =>
  Array.from(e.getElementsByTagName('*')).filter(x => x.localName === n);

const EXPANDED_LIMIT = 200 * 1024 * 1024;
const MANIFEST_LIMIT = 5 * 1024 * 1024;
const ENTRY_LIMIT = 10000;

function uncompressedSize(entry: JSZip.JSZipObject): number {
  const size = (entry as unknown as {
    _data?: { uncompressedSize?: number };
  })._data?.uncompressedSize;

  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size < 0) {
    throw Error('Cannot verify package size.');
  }

  return size;
}

function requireUniqueItems(items: ScormItem[]) {
  if (!items.length) throw Error('No launchable learning objects.');

  const ids = new Set<string>();
  for (const item of items) {
    if (!item.id || ids.has(item.id)) {
      throw Error('Missing or duplicate learning object identifier: ' + item.id);
    }
    ids.add(item.id);
  }
}

export async function prepareScorm(
  file: Blob,
  expected: string
): Promise<ScormInfo> {
  if (!isLearningPackage(expected)) {
    throw Error('Unsupported learning package type.');
  }
  if (!file.size) throw Error('Choose a non-empty learning package.');

  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw Error('Invalid learning package ZIP.');
  }

  const entries = Object.values(zip.files);
  if (entries.length > ENTRY_LIMIT) throw Error('Too many package entries.');

  let size = 0;
  for (const e of entries) {
    const original = e.unsafeOriginalName || e.name;

    if (
      original.startsWith('/') ||
      original.includes('\\') ||
      /^[a-z]:/i.test(original) ||
      original.split('/').includes('..')
    ) {
      throw Error('Unsafe package path.');
    }

    if (!e.dir) {
      size += uncompressedSize(e);
      if (size > EXPANDED_LIMIT) {
        throw Error('Extracted package exceeds 200 MB.');
      }
    }
  }

  const manifestName =
    expected === 'xAPI (Tin Can)'
      ? 'tincan.xml'
      : expected === 'cmi5 Package'
        ? 'cmi5.xml'
        : 'imsmanifest.xml';

  const manifests = entries.filter(
    e => !e.dir && e.name.split('/').pop()?.toLowerCase() === manifestName
  );

  const rootManifests = manifests.filter(
    e => e.name.toLowerCase() === manifestName
  );
  const root = rootManifests.length === 1
    ? rootManifests[0]
    : manifests.length === 1
      ? manifests[0]
      : undefined;

  if (!root) throw Error('Missing or ambiguous ' + manifestName);

  if (uncompressedSize(root) > MANIFEST_LIMIT) {
    throw Error('Package manifest exceeds 5 MB.');
  }

  const raw = await root.async('string');
  if (/<!DOCTYPE|<!ENTITY/i.test(raw)) throw Error('Unsafe manifest XML.');

  const doc = new DOMParser().parseFromString(raw, 'application/xml');
  const m = doc.documentElement;
  if (doc.getElementsByTagName('parsererror').length || m.localName === 'parsererror') {
    throw Error('Invalid manifest.');
  }

  const origin = 'https://package.invalid/';
  const base = new URL(
    root.name.split('/').map(encodeURIComponent).join('/'),
    origin
  );

  const resolve = (el: Element, href: string) => {
    const chain: Element[] = [];
    for (let p: Element | null = el; p; p = p.parentElement) {
      chain.unshift(p);
    }

    let u = base;
    for (const p of chain) {
      const b = p.getAttributeNS(
        'http://www.w3.org/XML/1998/namespace',
        'base'
      );
      if (b) u = new URL(b, u);
    }

    u = new URL(href, u);
    if (u.origin !== new URL(origin).origin || u.username || u.password) {
      throw Error('External package resource is unsupported.');
    }

    let path: string;
    try {
      path = decodeURIComponent(u.pathname.slice(1));
    } catch {
      throw Error('Invalid package resource path.');
    }

    if (
      path.startsWith('/') ||
      path.includes('\\') ||
      path.split('/').includes('..') ||
      !zip.file(path)
    ) {
      throw Error('Missing or unsafe package resource: ' + path);
    }

    return u.pathname.slice(1) + u.search + u.hash;
  };

  // Retain the existing xAPI/cmi5 manifest and launch discovery.
  // These formats do not use the SCORM CMI completion model.
  if (!isScorm(expected)) {
    const xapi = expected === 'xAPI (Tin Can)';
    if (m.localName !== (xapi ? 'tincan' : 'courseStructure')) {
      throw Error('Invalid package manifest root.');
    }

    const items: ScormInfo['items'] = [];

    for (const item of descendants(m, xapi ? 'activity' : 'au')) {
      const launchNode = children(item, xapi ? 'launch' : 'url')[0];
      const href = launchNode?.textContent?.trim();

      if (!launchNode || !href) {
        if (xapi) continue;
        throw Error('Missing AU launch URL.');
      }

      const id = item.getAttribute('id');
      if (!id) throw Error('Missing activity identifier.');

      const title =
        children(item, xapi ? 'name' : 'title')[0]?.textContent?.trim() || id;

      items.push({
        id,
        title,
        launch: resolve(launchNode, href),
        kind: 'activity'
      });
    }

    requireUniqueItems(items);

    return {
      version: expected,
      manifest: root.name,
      launch: items[0].launch,
      items
    };
  }

  if (m.localName !== 'manifest') throw Error('Invalid SCORM manifest.');

  const metadata = children(m, 'metadata')[0];
  const schema = metadata &&
    children(metadata, 'schemaversion')[0]?.textContent?.trim();

  const version =
    schema && /^1\.2$/.test(schema)
      ? 'SCORM 1.2'
      : schema && /^(2004|CAM 1\.3|1\.3)/i.test(schema)
        ? 'SCORM 2004'
        : '';

  if (!version) throw Error('Unsupported SCORM version.');
  if (version !== expected) {
    throw Error('Selected and detected SCORM versions do not match.');
  }

  const orgs = children(m, 'organizations')[0];
  if (!orgs) throw Error('Missing organizations.');

  const org =
    children(orgs, 'organization').find(
      x => x.getAttribute('identifier') === orgs.getAttribute('default')
    ) || children(orgs, 'organization')[0];

  if (!org) throw Error('Missing organization.');

  const resources = children(m, 'resources')[0];
  if (!resources) throw Error('Missing resources.');

  const map = new Map<string, Element>();
  for (const resource of children(resources, 'resource')) {
    const resourceId = resource.getAttribute('identifier');
    if (!resourceId || map.has(resourceId)) {
      throw Error('Missing or duplicate resource identifier.');
    }
    map.set(resourceId, resource);
  }

  for (const r of map.values()) {
    for (const f of children(r, 'file')) {
      const href = f.getAttribute('href');
      if (href) resolve(f, href);
    }

    for (const d of children(r, 'dependency')) {
      const ref = d.getAttribute('identifierref');
      if (!ref || !map.has(ref)) throw Error('Missing resource dependency.');
    }
  }

  const items: ScormInfo['items'] = [];

  for (const item of descendants(org, 'item')) {
    const ref = item.getAttribute('identifierref');
    if (!ref) continue;

    const r = map.get(ref);
    if (!r) throw Error('Missing referenced resource.');

    const href = r.getAttribute('href');
    if (!href) throw Error('Missing launch file.');

    let launch = resolve(r, href);
    const params = item.getAttribute('parameters');

    if (params) {
      const u = new URL(launch, origin);
      const p = params.replace(/^[?&]/, '');
      u.search += (u.search ? '&' : '?') + p;
      launch = u.pathname.slice(1) + u.search + u.hash;
    }

    const resourceType = Array.from(r.attributes).find(
      a => a.localName.toLowerCase() === 'scormtype'
    )?.value.toLowerCase();

    items.push({
      id: item.getAttribute('identifier') || ref,
      title: children(item, 'title')[0]?.textContent || ref,
      launch,
      kind: resourceType === 'asset' ? 'asset' : 'sco'
    });
  }

  requireUniqueItems(items);

  return {
    version,
    manifest: root.name,
    launch: items[0].launch,
    items
  };
}

/* ------------------------------------------------------------
   SCORM runtime data normalization and topic completion policy
   ------------------------------------------------------------
   The player supplies CMI values belonging to the current SCO.
   These helpers do not create attempts, write learner storage,
   execute packages, or implement SCORM 2004 sequencing.
*/

export type ScormRuntimeValues = Readonly<Record<string, unknown>>;
export type ScormCompletionStatus = 'completed' | 'incomplete' | 'not attempted' | 'unknown';
export type ScormSuccessStatus = 'passed' | 'failed' | 'unknown';

export type ScormRuntimeProgress = {
  lessonStatus: string;
  completionStatus: ScormCompletionStatus;
  successStatus: ScormSuccessStatus;
  completed: boolean;
  scoreRaw: number | null;
  scoreMin: number | null;
  scoreMax: number | null;
  scoreScaled: number | null;
  scorePercent: number | null;
  progressMeasure: number | null;
  location: string;
  suspendData: string;
  entry: string;
  exit: string;
  sessionTime: string;
  totalTime: string;
};

function runtimeText(values: ScormRuntimeValues, key: string): string {
  const value = values[key];
  if (typeof value === 'string') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

function runtimeNumber(values: ScormRuntimeValues, key: string): number | null {
  const value = runtimeText(values, key).trim();
  if (!value || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value)) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function validRange(value: number | null, min: number, max: number) {
  return value !== null && value >= min && value <= max;
}

function normalizeScore(
  version: string,
  raw: number | null,
  min: number | null,
  max: number | null,
  scaled: number | null
): number | null {
  if (version === 'SCORM 2004' && scaled !== null) {
    return validRange(scaled, -1, 1) ? scaled * 100 : null;
  }

  if (raw === null) return null;

  if (min !== null && max !== null) {
    if (max <= min || raw < min || raw > max) return null;
    const result = ((raw - min) / (max - min)) * 100;
    return Number.isFinite(result) ? result : null;
  }

  // SCORM 1.2 raw scores conventionally use the 0–100 range.
  // Never guess a raw percentage for SCORM 2004 without scale/range data.
  if (version === 'SCORM 1.2' && validRange(raw, 0, 100)) return raw;

  return null;
}

export function readScormRuntimeProgress(
  version: string,
  values: ScormRuntimeValues
): ScormRuntimeProgress | null {
  if (!isScorm(version) || !isObject(values)) return null;

  const legacy = version === 'SCORM 1.2';

  const lessonStatus = legacy
    ? runtimeText(values, 'cmi.core.lesson_status').trim().toLowerCase()
    : '';

  let completionStatus: ScormCompletionStatus = 'unknown';
  let successStatus: ScormSuccessStatus = 'unknown';

  if (legacy) {
    if (lessonStatus === 'passed' || lessonStatus === 'completed') {
      completionStatus = 'completed';
    } else if (lessonStatus === 'incomplete' || lessonStatus === 'not attempted') {
      completionStatus = lessonStatus;
    }
    // "failed" alone does not reliably establish completion in SCORM 1.2.
    if (lessonStatus === 'passed' || lessonStatus === 'failed') {
      successStatus = lessonStatus;
    }
  } else {
    const completed = runtimeText(values, 'cmi.completion_status').trim().toLowerCase();
    const success = runtimeText(values, 'cmi.success_status').trim().toLowerCase();

    if (completed === 'completed' || completed === 'incomplete' || completed === 'not attempted') {
      completionStatus = completed;
    }
    if (success === 'passed' || success === 'failed') successStatus = success;
  }

  const scorePrefix = legacy ? 'cmi.core.score.' : 'cmi.score.';
  const scoreRaw = runtimeNumber(values, scorePrefix + 'raw');
  const scoreMin = runtimeNumber(values, scorePrefix + 'min');
  const scoreMax = runtimeNumber(values, scorePrefix + 'max');
  const reportedScaled = legacy ? null : runtimeNumber(values, 'cmi.score.scaled');
  const scoreScaled = validRange(reportedScaled, -1, 1) ? reportedScaled : null;
  const measure = legacy ? null : runtimeNumber(values, 'cmi.progress_measure');

  return {
    lessonStatus,
    completionStatus,
    successStatus,
    completed: completionStatus === 'completed',
    scoreRaw,
    scoreMin,
    scoreMax,
    scoreScaled,
    scorePercent: normalizeScore(version, scoreRaw, scoreMin, scoreMax, reportedScaled),
    progressMeasure: validRange(measure, 0, 1) ? measure : null,
    location: runtimeText(values, legacy ? 'cmi.core.lesson_location' : 'cmi.location'),
    suspendData: runtimeText(values, 'cmi.suspend_data'),
    entry: runtimeText(values, legacy ? 'cmi.core.entry' : 'cmi.entry'),
    exit: runtimeText(values, legacy ? 'cmi.core.exit' : 'cmi.exit'),
    sessionTime: runtimeText(values, legacy ? 'cmi.core.session_time' : 'cmi.session_time'),
    totalTime: runtimeText(values, legacy ? 'cmi.core.total_time' : 'cmi.total_time')
  };
}

// Return the state needed to relaunch the same learning object.
// The player must persist the full CMI snapshot within the scoped attempt,
// set the correct entry mode, and restore values on Initialize.
export function scormResumeData(
  version: string,
  values: ScormRuntimeValues
) {
  const progress = readScormRuntimeProgress(version, values);
  if (!progress) return null;

  return {
    location: progress.location,
    suspendData: progress.suspendData,
    entry: progress.entry,
    exit: progress.exit,
    hasResumeData: !!(
      progress.location ||
      progress.suspendData ||
      progress.exit === 'suspend'
    )
  };
}

export type ScormPackageProgress = {
  supported: boolean;
  totalItems: number;
  completedItems: number;
  percent: number;
  completed: boolean;
  successStatus: ScormSuccessStatus;
  scoredItems: number;
  scorePercent: number | null;
  meetsCompletionRule: boolean;
  reason: string;
};

// Local NeuroLXP topic policy, not a full SCORM sequencing implementation.
// Assets do not supply SCO runtime evidence. A package containing only
// assets needs an explicitly configured manual completion rule.
export function scormPackageProgress(
  info: ScormInfo,
  runtimeByItem: Readonly<Record<string, ScormRuntimeValues | undefined>>,
  rule = 'Package completion',
  threshold?: number
): ScormPackageProgress {
  const result: ScormPackageProgress = {
    supported: false,
    totalItems: 0,
    completedItems: 0,
    percent: 0,
    completed: false,
    successStatus: 'unknown',
    scoredItems: 0,
    scorePercent: null,
    meetsCompletionRule: false,
    reason: ''
  };

  if (!isScorm(info.version)) {
    return { ...result, reason: 'A connected xAPI or cmi5 runtime is required.' };
  }

  const items = info.items.filter(item => item.kind !== 'asset' && item.kind !== 'activity');
  if (new Set(info.items.map(item => item.id)).size !== info.items.length) {
    return { ...result, reason: 'Duplicate learning object identifiers require package review.' };
  }
  if (!items.length) {
    return { ...result, reason: 'No tracked SCOs. Use an explicitly configured manual rule if appropriate.' };
  }

  const progress = items.map(item => {
    const snapshot = Object.prototype.hasOwnProperty.call(runtimeByItem, item.id)
      ? runtimeByItem[item.id]
      : undefined;
    return snapshot ? readScormRuntimeProgress(info.version, snapshot) : null;
  });

  const completedItems = progress.filter(p => p?.completed).length;
  const completed = completedItems === items.length;
  const scores = progress.flatMap(p => p && p.scorePercent !== null ? [p.scorePercent] : []);
  const scoreKeys = info.version === 'SCORM 1.2'
    ? ['cmi.core.score.raw']
    : ['cmi.score.scaled', 'cmi.score.raw'];
  const invalidScore = items.some((item, index) => {
    const snapshot = Object.prototype.hasOwnProperty.call(runtimeByItem, item.id)
      ? runtimeByItem[item.id]
      : undefined;
    return !!snapshot && progress[index]?.scorePercent == null &&
      scoreKeys.some(key => runtimeText(snapshot, key).trim() !== '');
  });
  const successStatus: ScormSuccessStatus =
    progress.some(p => p?.successStatus === 'failed') ? 'failed' :
    progress.every(p => p?.successStatus === 'passed') ? 'passed' : 'unknown';

  const summary: ScormPackageProgress = {
    ...result,
    supported: true,
    totalItems: items.length,
    completedItems,
    percent: completed ? 100 : Math.min(99, Math.round(100 * completedItems / items.length)),
    completed,
    successStatus,
    scoredItems: scores.length,
    // Display statistic only: the passing rule is checked per scored SCO.
    scorePercent: scores.length ? scores.reduce((sum, n) => sum + n, 0) / scores.length : null
  };

  if (rule === 'Manual acknowledgement' || rule === 'View content') {
    return { ...summary, reason: 'Completion requires learner acknowledgement.' };
  }

  if (rule === 'Package completion' || rule === 'External completion') {
    return {
      ...summary,
      meetsCompletionRule: completed,
      reason: completed ? '' : 'Complete all tracked learning objects.'
    };
  }

  if (rule === 'Passing score') {
    if (typeof threshold !== 'number' || !Number.isFinite(threshold) || threshold < 1 || threshold > 100) {
      return { ...summary, reason: 'Configure a valid passing score percentage.' };
    }

    const passes = completed &&
      successStatus !== 'failed' &&
      scores.length > 0 &&
      !invalidScore &&
      scores.every(score => score >= threshold);

    return {
      ...summary,
      meetsCompletionRule: passes,
      reason: passes ? '' :
        !completed ? 'Complete all tracked learning objects.' :
        successStatus === 'failed' ? 'A learning object reports a failed result.' :
        invalidScore ? 'A reported score cannot be compared with the passing percentage.' :
        !scores.length ? 'No comparable score has been reported.' :
        'Every scored learning object must meet the configured passing percentage.'
    };
  }

  return { ...summary, reason: 'Completion rule is not supported by SCORM.' };
}

/* Existing package preparation endpoint. */
export async function prepareScormUpload(
  file: Blob,
  expected: string
): Promise<ScormInfo> {
  const info = await prepareScorm(file, expected);
  const response = await fetch('/api/scorm-preview', {
    method: 'POST',
    body: file
  });

  if (!response.ok) {
    throw Error('Learning package preparation failed: ' + (await response.text()).slice(0, 500));
  }

  const prepared: unknown = await response.json();
  if (
    !isObject(prepared) ||
    typeof prepared.token !== 'string' ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(prepared.token) ||
    typeof prepared.playerOrigin !== 'string'
  ) {
    throw Error('Invalid prepared package');
  }

  // Keep the player's postMessage destination scoped to an HTTP(S) origin.
  let playerUrl: URL;
  try {
    playerUrl = new URL(prepared.playerOrigin);
  } catch {
    throw Error('Invalid prepared package player origin.');
  }
  if (!['http:', 'https:'].includes(playerUrl.protocol) ||
      playerUrl.username || playerUrl.password ||
      playerUrl.pathname !== '/' || playerUrl.search || playerUrl.hash) {
    throw Error('Invalid prepared package player origin.');
  }

  return {
    ...info,
    prepared: {
      token: prepared.token,
      playerOrigin: playerUrl.origin
    }
  };
}
