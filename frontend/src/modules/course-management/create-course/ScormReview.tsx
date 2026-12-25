'use client';

import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {readPdf} from './learningDocument';
import {
  prepareScormUpload,
  scormInfo,
  isScorm,
  scormPackageProgress,
  type ScormInfo,
  type ScormPackageProgress
} from './scormPackage';
import {
  resolveCompletionRule,
  resolveCompletionThreshold
} from './content';
import s from './CreateCourse.module.css';

type PreviewTopic = {
  id?: string;
  type: string;
  config?: string;
  fileKey?: string;
  completion?: string;
  completionThreshold?: string;
};

type Props = {
  topic: PreviewTopic;
  file?: Blob;
  learner?: boolean;
  // Must be unique to institution + learner + offering + course
  // + course version + topic. Never share this key across learners.
  progressKey?: string;
  onComplete?: () => void;
};

type Cmi = Record<string, string>;
type LocalProgress = {
  schema: 2;
  signature: string;
  index: number;
  lastItemId: string;
  items: Record<string, Cmi>;
};
type LoadedProgress = {data: LocalProgress; error: string};
type Launch = {url: string; origin: string; itemId: string};

const MAX_CMI_KEYS = 1000;
const MAX_CMI_LENGTH = 300000;
const MAX_PROGRESS_LENGTH = 4 * 1024 * 1024;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const own = (value: object, key: string) =>
  Object.prototype.hasOwnProperty.call(value, key);

function packageSignature(info: ScormInfo, fileKey?: string) {
  // Prepared ZIP tokens may expire/change without changing the saved SCOs.
  return JSON.stringify([
    info.version, info.manifest, fileKey || '',
    info.items.map(item => [item.id, item.launch])
  ]);
}

function blankProgress(signature: string): LocalProgress {
  return {
    schema: 2,
    signature,
    index: 0,
    lastItemId: '',
    items: Object.create(null)
  };
}

function cleanCmi(input: unknown): Cmi | null {
  if (!isRecord(input)) return null;

  const entries = Object.entries(input);
  if (entries.length > MAX_CMI_KEYS) return null;

  const result: Cmi = Object.create(null);
  let size = 0;

  for (const [key, value] of entries) {
    if (!/^(cmi|adl\.nav)\.[\w.]+$/.test(key) || key.length >= 200) continue;
    if (typeof value !== 'string' || value.length > 65536) return null;

    size += key.length + value.length;
    if (size > MAX_CMI_LENGTH) return null;
    result[key] = value;
  }

  return JSON.stringify(result).length <= MAX_CMI_LENGTH ? result : null;
}

function readProgress(key: string, info: ScormInfo, signature: string): LoadedProgress {
  const empty = blankProgress(signature);

  if (!key) return {data: empty, error: ''};

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {data: empty, error: ''};

    if (raw.length > MAX_PROGRESS_LENGTH) {
      throw Error('Saved learning progress exceeds the browser-local limit.');
    }

    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || !isRecord(parsed.items)) {
      throw Error('Saved learning progress requires review.');
    }

    const legacy = parsed.schema === undefined;

    if (!legacy && (parsed.schema !== 2 || parsed.signature !== signature)) {
      throw Error('Saved learning progress belongs to a different package version. Ask your administrator to review the allocation.');
    }

    // Earlier browser-local builds saved SCOs using index:id.
    // Migrate only keys that match the current package in this scoped record.
    const keys = new Map<string, string>(info.items.map((item, index) => [
      legacy ? String(index) + ':' + item.id : item.id,
      item.id
    ]));

    for (const [storedKey, value] of Object.entries(parsed.items)) {
      const id = keys.get(storedKey);
      const cmi = cleanCmi(value);
      if (!id || cmi === null) {
        throw Error('Saved learning progress contains an unmatched or invalid learning object.');
      }
      empty.items[id] = cmi;
    }

    const previousIndex = typeof parsed.index === 'number' &&
      Number.isInteger(parsed.index) ? parsed.index : 0;

    const previousId = !legacy && typeof parsed.lastItemId === 'string'
      ? parsed.lastItemId
      : '';

    const matched = info.items.findIndex(item => item.id === previousId);
    empty.index = matched >= 0
      ? matched
      : Math.max(0, Math.min(previousIndex, info.items.length - 1));
    empty.lastItemId = info.items[empty.index]?.id || '';

    return {data: empty, error: ''};
  } catch (error) {
    // Do not overwrite an unreadable or conflicting earlier attempt.
    return {
      data: empty,
      error: error instanceof Error
        ? error.message
        : 'Unable to read saved learning progress.'
    };
  }
}

function writeProgress(key: string, progress: LocalProgress) {
  const json = JSON.stringify(progress);
  if (json.length > MAX_PROGRESS_LENGTH) {
    throw Error('Learning progress exceeds the browser-local limit.');
  }
  localStorage.setItem(key, json);
}

function checkedRoot(prepared: NonNullable<ScormInfo['prepared']>) {
  const origin = new URL(prepared.playerOrigin);

  if (
    origin.hostname !== '127.0.0.1' ||
    origin.origin === location.origin ||
    origin.port !== location.port ||
    origin.protocol !== location.protocol ||
    origin.username ||
    origin.password ||
    origin.pathname !== '/' ||
    origin.search ||
    origin.hash ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(prepared.token)
  ) {
    throw Error('Invalid isolated player origin.');
  }

  return new URL('/api/scorm-preview/' + prepared.token + '/', origin.origin);
}

function launchFor(info: ScormInfo, index: number, track: boolean): Launch {
  if (!info.prepared) throw Error('Learning package is not prepared.');

  const root = checkedRoot(info.prepared);
  const item = info.items[index];
  if (!item) throw Error('Learning object unavailable.');

  const target = new URL(item.launch, root);
  if (target.origin !== root.origin || !target.pathname.startsWith(root.pathname)) {
    throw Error('Invalid launch path.');
  }

  const player = new URL('__player__', root);
  player.searchParams.set('launch', item.launch);
  player.searchParams.set('standard', info.version);
  if (track) player.searchParams.set('mode', 'learner');

  return {url: player.href, origin: root.origin, itemId: item.id};
}

function messageFromPlayer(event: MessageEvent, frame: HTMLIFrameElement | null, origin: string) {
  return !!frame?.contentWindow &&
    event.origin === origin &&
    event.source === frame.contentWindow &&
    isRecord(event.data);
}

function ruleFor(topic: PreviewTopic) {
  const settings = {
    type: topic.type,
    completion: topic.completion || '',
    completionThreshold: topic.completionThreshold
  };
  return {
    rule: resolveCompletionRule(settings),
    threshold: resolveCompletionThreshold(settings)
  };
}

function summaryFor(info: ScormInfo, progress: LocalProgress, topic: PreviewTopic) {
  const {rule, threshold} = ruleFor(topic);
  return scormPackageProgress(
    info,
    progress.items,
    rule || 'Invalid completion rule',
    threshold === null ? undefined : threshold
  );
}

// Scope React state to the current content and allocated learner attempt.
// This prevents a late player message from a previous topic being saved to
// another learner's or another version's storage key.
export default function ScormReview(props: Props) {
  const {topic, learner = false, progressKey} = props;
  const identity = JSON.stringify([
    topic.id || '', topic.type, topic.fileKey || '', topic.config || '',
    learner, progressKey || ''
  ]);
  return <PackagePlayer key={identity} {...props}/>;
}

function PackagePlayer({topic, file, learner = false, progressKey, onComplete}: Props) {
  const track = learner && isScorm(topic.type) && !!progressKey?.trim();
  const storageKey = track ? progressKey! : '';

  const [info, setInfo] = useState<ScormInfo>();
  const [index, setIndex] = useState(0);
  const [launch, setLaunch] = useState<Launch | null>(null);
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState('');
  const [bridgeStatus, setBridgeStatus] = useState('');
  const [summary, setSummary] = useState<ScormPackageProgress | null>(null);
  const [evidenceSaved, setEvidenceSaved] = useState(false);

  const iframe = useRef<HTMLIFrameElement>(null);
  const saved = useRef<LocalProgress>(blankProgress(''));
  const blocked = useRef(false);
  const verified = useRef(false);
  const refreshAttempted = useRef(false);
  const completionNotified = useRef(false);
  const callback = useRef(onComplete);
  const settings = useRef(topic);

  useLayoutEffect(() => {
    callback.current = onComplete;
    settings.current = topic;
  }, [onComplete, topic]);

  useEffect(() => {
    let live = true;
    setInfo(undefined);
    setIndex(0);
    setLaunch(null);
    setError('');
    setStorageError('');
    setBridgeStatus('');
    setSummary(null);
    setEvidenceSaved(false);
    blocked.current = false;
    verified.current = false;
    refreshAttempted.current = false;
    completionNotified.current = false;

    void (async () => {
      try {
        if (location.hostname !== 'localhost') {
          throw Error('Open NeuroLXP using localhost.');
        }

        let data = scormInfo(topic.config);

        if (!data?.prepared || data.version !== topic.type) {
          const blob = file || (topic.fileKey ? await readPdf(topic.fileKey) : null);
          if (!blob) throw Error('Saved learning package unavailable.');
          if (!live) return;
          data = await prepareScormUpload(blob, topic.type);
        }

        if (!live) return;

        const signature = packageSignature(data, topic.fileKey);
        const previous = readProgress(storageKey, data, signature);

        saved.current = previous.data;
        blocked.current = !!previous.error;
        setStorageError(previous.error);
        setIndex(previous.data.index);
        setSummary(track ? summaryFor(data, previous.data, settings.current) : null);
        setInfo(data);
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Preparation failed.');
      }
    })();

    return () => { live = false; };
  }, [topic.type, topic.config, topic.fileKey, file, storageKey, track]);

  useEffect(() => {
    let live = true;
    const abort = new AbortController();

    setLaunch(null);
    setBridgeStatus('');
    if (!info?.prepared) return () => { live = false; abort.abort(); };

    void (async () => {
      try {
        const next = launchFor(info, index, track);
        const check = await fetch(next.url, {
          credentials: 'omit',
          cache: 'no-store',
          signal: abort.signal
        });

        // Reprepare an expired token from the existing saved ZIP.
        // The token is intentionally excluded from the progress signature.
        if ((check.status === 404 || check.status === 410) && !refreshAttempted.current) {
          refreshAttempted.current = true;
          const blob = file || (topic.fileKey ? await readPdf(topic.fileKey) : null);

          if (blob && live) {
            const refreshed = await prepareScormUpload(blob, topic.type);
            if (!live) return;

            if (packageSignature(refreshed, topic.fileKey) !== saved.current.signature) {
              throw Error('The saved package has changed. Review this course version before resuming.');
            }

            setInfo(refreshed);
            return;
          }
        }

        if (!check.ok || check.headers.get('X-SCORM-Preview') !== '1') {
          throw Error('Prepared package unavailable. Replace the ZIP to prepare again.');
        }

        if (live) {
          setError('');
          setLaunch(next);
        }
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : 'Launch failed.');
      }
    })();

    return () => {
      live = false;
      abort.abort();
    };
  }, [info, index, track, topic.fileKey, topic.type, file]);

  // The isolated wrapper already provides the ready/init/state protocol.
  // Install the listener in a layout effect, before the iframe can report ready.
  useLayoutEffect(() => {
    if (!track || !launch || !info || !storageKey) return;

    let ready = false;
    const deadline = window.setTimeout(() => {
      if (!ready) {
        setBridgeStatus('The player has not connected its SCORM tracking bridge. Playback may continue, but automatic completion is unavailable.');
      }
    }, 5000);

    const receive = (event: MessageEvent) => {
      if (!messageFromPlayer(event, iframe.current, launch.origin)) return;
      const data = event.data as Record<string, unknown>;

      if (data.type === 'neurolxp-scorm-ready') {
        // Reload the current attempt so another completed SCO is not lost.
        const latest = readProgress(storageKey, info, saved.current.signature);
        if (latest.error) {
          blocked.current = true;
          verified.current = false;
          setStorageError(latest.error);
        } else if (!blocked.current) {
          saved.current = latest.data;
          setSummary(summaryFor(info, latest.data, settings.current));
        }

        ready = true;
        window.clearTimeout(deadline);

        const values = own(saved.current.items, launch.itemId)
          ? cleanCmi(saved.current.items[launch.itemId]) || {}
          : {};

        iframe.current?.contentWindow?.postMessage({
          type: 'neurolxp-scorm-init',
          values
        }, launch.origin);

        setBridgeStatus('SCORM tracking connected.');
        return;
      }

      if (data.type !== 'neurolxp-scorm-state' || !ready) return;
      const values = cleanCmi(data.values);

      if (!values || !Object.keys(values).length) {
        verified.current = false;
        setBridgeStatus('Invalid SCORM runtime state received; progress was not updated.');
        setEvidenceSaved(false);
        return;
      }

      if (blocked.current) return;

      try {
        const latest = readProgress(storageKey, info, saved.current.signature);
        if (latest.error) {
          blocked.current = true;
          throw Error(latest.error);
        }

        const next: LocalProgress = {
          ...latest.data,
          index,
          lastItemId: launch.itemId,
          items: Object.assign(Object.create(null), latest.data.items, {
            [launch.itemId]: values
          })
        };

        writeProgress(storageKey, next);
        saved.current = next;
        setSummary(summaryFor(info, next, settings.current));
        setStorageError('');
        verified.current = true;
        setEvidenceSaved(true);
        setBridgeStatus('SCORM progress saved in this browser.');
      } catch (e) {
        verified.current = false;
        setEvidenceSaved(false);
        setStorageError(e instanceof Error ? e.message : 'Unable to save learning progress.');
      }
    };

    window.addEventListener('message', receive);
    return () => {
      window.clearTimeout(deadline);
      window.removeEventListener('message', receive);
    };
  }, [track, launch, info, index, storageKey]);

  // Authoring rules are evaluated separately from the runtime's raw status.
  // Changing a rule does not itself award progress.
  useEffect(() => {
    if (!track || !info) return;
    setSummary(summaryFor(info, saved.current, topic));
  }, [track, info, topic.type, topic.completion, topic.completionThreshold]);

  useEffect(() => {
    if (
      !track || !evidenceSaved || storageError ||
      !summary?.meetsCompletionRule ||
      completionNotified.current || !callback.current
    ) return;

    // The existing bridge reports both SetValue and Commit snapshots.
    // Coalesce a short burst of status/score updates before notifying delivery.
    const timer = window.setTimeout(() => {
      if (completionNotified.current || blocked.current || !verified.current || !callback.current) return;
      if (!info || !summaryFor(info, saved.current, settings.current).meetsCompletionRule) return;

      completionNotified.current = true;
      try {
        callback.current();
      } catch (e) {
        completionNotified.current = false;
        setStorageError(e instanceof Error ? e.message : 'Course completion could not be recorded.');
      }
    }, 350);

    return () => window.clearTimeout(timer);
  }, [track, evidenceSaved, storageError, summary, info, onComplete]);

  function changeItem(nextIndex: number) {
    if (!info || !info.items[nextIndex] || nextIndex === index) return;
    setError('');
    setLaunch(null);
    setIndex(nextIndex);
    setBridgeStatus('');

    if (!track || blocked.current) return;

    try {
      const latest = readProgress(storageKey, info, saved.current.signature);
      if (latest.error) {
        blocked.current = true;
        throw Error(latest.error);
      }

      const next = {
        ...latest.data,
        index: nextIndex,
        lastItemId: info.items[nextIndex].id
      };

      writeProgress(storageKey, next);
      saved.current = next;
      setStorageError('');
      setSummary(summaryFor(info, next, topic));
    } catch (e) {
      verified.current = false;
      setEvidenceSaved(false);
      setStorageError(e instanceof Error ? e.message : 'Unable to save learning position.');
    }
  }

  return (
    <div className={s.scormReviewPlayer}>
      <small>
        {learner
          ? track
            ? 'Learner playback · Browser-local SCORM progress'
            : isScorm(topic.type)
              ? 'Learner playback · Learner progress scope not connected'
              : 'Learner playback'
          : 'Creator preview · Progress is not recorded'}
      </small>

      {info && info.items.length > 1 && (
        <label>
          Learning object
          <select value={index} onChange={e => changeItem(Number(e.target.value))}>
            {info.items.map((item, i) => (
              <option key={item.id} value={i}>{item.title}</option>
            ))}
          </select>
        </label>
      )}

      {error ? (
        <p role="alert">{error}</p>
      ) : launch ? (
        <iframe
          ref={iframe}
          key={launch.itemId + ':' + launch.url}
          title="Learning package player"
          src={launch.url}
          sandbox="allow-scripts allow-same-origin allow-modals allow-popups"
          allow="autoplay; fullscreen"
          allowFullScreen
          referrerPolicy="no-referrer"
        />
      ) : (
        <p>Preparing learning content…</p>
      )}

      {track && summary && (
        <small role="status">
          {summary.completedItems} of {summary.totalItems} tracked learning objects completed
          {' · '}{summary.percent}%
          {summary.scorePercent !== null && ' · Score: ' + summary.scorePercent.toFixed(2) + '%'}
          {summary.successStatus !== 'unknown' && ' · Result: ' + summary.successStatus}
          {summary.meetsCompletionRule
            ? ' · Completion rule satisfied'
            : summary.reason ? ' · ' + summary.reason : ''}
        </small>
      )}

      {track && bridgeStatus && <small role="status">{bridgeStatus}</small>}
      {track && storageError && <p role="alert">{storageError}</p>}

      <small>
        {isScorm(topic.type)
          ? 'Isolated local SCORM player. Advanced sequencing requires a conformant runtime.'
          : 'Local content preview only · LRS and standardized launch not connected.'}
      </small>
    </div>
  );
}
