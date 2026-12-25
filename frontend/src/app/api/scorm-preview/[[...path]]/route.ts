import JSZip from 'jszip';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const storage = join(tmpdir(), 'neurolxp-scorm-prepared-v2');
const validToken = (v:string) => /^[0-9a-f-]{36}$/i.test(v);
const folder = (token:string) => join(storage,token);

const LIMIT = 200 * 1024 * 1024;
const UPLOAD_LIMIT = 50 * 1024 * 1024;
const mime: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  htm: 'text/html; charset=utf-8',
  js: 'application/javascript',
  mjs: 'application/javascript',
  css: 'text/css',
  json: 'application/json',
  xml: 'application/xml',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  ico: 'image/x-icon',
  woff: 'font/woff',
  woff2: 'font/woff2',
  ttf: 'font/ttf',
  otf: 'font/otf',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  pdf: 'application/pdf',
  txt: 'text/plain',
  vtt: 'text/vtt',
  wasm: 'application/wasm',
};

function isLocalDevelopment() {
  return process.env.NODE_ENV !== 'production';
}

export async function POST(request: Request) {
  try {
    if (!isLocalDevelopment()) {
      return new Response(
        'Configure dedicated SCORM hosting for production.',
        { status: 403 }
      );
    }

    const requestUrl = new URL(request.url);
    const host = request.headers.get('host') || '';

    if (!/^localhost(?::\d+)?$/i.test(host)) {
      return new Response(
        'Open the LMS using localhost.',
        { status: 403 }
      );
    }

    const lmsOrigin = `${requestUrl.protocol}//${host}`;

    if (request.headers.get('origin') !== lmsOrigin) {
      return new Response('Origin rejected', {
        status: 403,
      });
    }

    const reader = request.body?.getReader();

    if (!reader) {
      return new Response('Missing ZIP package', {
        status: 400,
      });
    }

    const chunks: Uint8Array[] = [];
    let size = 0;

    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      size += value.byteLength;

      if (size > UPLOAD_LIMIT) {
        await reader.cancel();

        return new Response('ZIP exceeds 50 MB', {
          status: 413,
        });
      }

      chunks.push(value);
    }

    const zip = await JSZip.loadAsync(
      Buffer.concat(chunks)
    );

    const entries = Object.values(zip.files);

    if (entries.length > 10000) {
      throw new Error('Too many package entries');
    }

    let total = 0;

    for (const entry of entries) {
      const name = entry.unsafeOriginalName || entry.name;

      if (
        name.startsWith('/') ||
        name.includes('\\') ||
        name.split('/').includes('..') ||
        /^[a-z]:/i.test(name)
      ) {
        throw new Error('Unsafe package path');
      }

      if (!entry.dir) {
        const length = (
          entry as unknown as {
            _data?: {
              uncompressedSize?: number;
            };
          }
        )._data?.uncompressedSize;

        if (
          typeof length !== 'number' ||
          !Number.isFinite(length) ||
          length < 0
        ) {
          throw new Error('Unknown package entry size');
        }

        total += length;

        if (total > LIMIT) {
          throw new Error(
            'Extracted package exceeds 200 MB'
          );
        }
      }
    }

    const token = randomUUID();
    await mkdir(folder(token), { recursive: true });
    try {
      const index: Record<string,string> = Object.create(null);
      for (const entry of entries) {
        if (entry.dir) continue;
        const key = randomUUID();
        await writeFile(join(folder(token),key), await entry.async('nodebuffer'));
        index[entry.name] = key;
      }
      await writeFile(join(folder(token),'index.json'), JSON.stringify(index));
    } catch (error) { await rm(folder(token),{recursive:true,force:true}); throw error; }

    const playerOrigin = new URL(lmsOrigin);
    playerOrigin.hostname = '127.0.0.1';

    return Response.json({
      token,
      playerOrigin: playerOrigin.origin,
    });

  } catch (error) {
    return new Response(
      error instanceof Error
        ? error.message
        : 'Invalid ZIP',
      { status: 400 }
    );
  }
}

const api = `<script>
(function () {
  try {
    if (
      window.parent !== window &&
      window.parent.API &&
      window.parent.API_1484_11
    ) {
      window.API = window.parent.API;
      window.API_1484_11 = window.parent.API_1484_11;
      return;
    }
  } catch (e) {}

  const values = Object.assign(Object.create(null), {
    'cmi.core.student_id': 'preview',
    'cmi.core.student_name': 'Creator Preview',
    'cmi.core.lesson_status': 'not attempted',
    'cmi.core.entry': 'ab-initio',
    'cmi.core.lesson_mode': 'normal',
    'cmi.core.credit': 'no-credit',
    'cmi.core.score.raw': '',
    'cmi.core.lesson_location': '',
    'cmi.core.total_time': '0000:00:00.00',

    'cmi.learner_id': 'preview',
    'cmi.learner_name': 'Creator Preview',
    'cmi.completion_status': 'unknown',
    'cmi.success_status': 'unknown',
    'cmi.entry': 'ab-initio',
    'cmi.mode': 'normal',
    'cmi.credit': 'no-credit',
    'cmi.location': '',
    'cmi.total_time': 'PT0S',

    'cmi.suspend_data': '',
    'cmi.interactions._count': '0',
    'cmi.objectives._count': '0'
  });

  const ok = function () {
    return 'true';
  };

  const get = function (key) {
    if (
      Object.prototype.hasOwnProperty.call(values, key)
    ) {
      return values[key];
    }

    return /\\._count$/.test(key) ? '0' : '';
  };

  const set = function (key, value) {
    values[key] = String(value);

    const match = key.match(
      /^(cmi\\.(?:interactions|objectives))\\.(\\d+)\\./
    );

    if (match) {
      const countKey = match[1] + '._count';

      values[countKey] = String(
        Math.max(
          Number(values[countKey] || 0),
          Number(match[2]) + 1
        )
      );
    }

    return 'true';
  };

  const zero = function () {
    return '0';
  };

  const blank = function () {
    return '';
  };

  window.API = {
    LMSInitialize: ok,
    LMSFinish: ok,
    LMSGetValue: get,
    LMSSetValue: set,
    LMSCommit: ok,
    LMSGetLastError: zero,
    LMSGetErrorString: blank,
    LMSGetDiagnostic: blank
  };

  window.API_1484_11 = {
    Initialize: ok,
    Terminate: ok,
    GetValue: get,
    SetValue: set,
    Commit: ok,
    GetLastError: zero,
    GetErrorString: blank,
    GetDiagnostic: blank
  };
})();
</script>`;

export async function GET(
  request: Request,
  {
    params,
  }: {
    params: Promise<{ path?: string[] }>;
  }
) {
  if (!isLocalDevelopment()) {
    return new Response('Local preview only', {
      status: 403,
    });
  }

  const requestUrl = new URL(request.url);

  // Use the incoming Host header instead of the
  // hostname normalized internally by Next.js.
  const host = request.headers.get('host') || '';

  if (!/^127\.0\.0\.1(?::\d+)?$/.test(host)) {
    return new Response(
      'SCORM content must use the isolated player origin. Received host: ' +
        host,
      { status: 403 }
    );
  }

  const playerOrigin =
    `${requestUrl.protocol}//${host}`;

  const [token, ...parts] = (await params).path || [];
  if (!token || !validToken(token)) return new Response('Invalid token',{status:404});
  let index: Record<string,string>;
  try { index = JSON.parse(await readFile(join(folder(token),'index.json'),'utf8')); }
  catch { return new Response('Prepared package missing',{status:404}); }
  const has = (name:string) => Object.prototype.hasOwnProperty.call(index,name);
  if (!parts.length) return Response.json({ready:true},{headers:{'Cache-Control':'no-store'}});

  // Expose the LMS API in a same-origin parent before launching the SCO.
  if (parts.length === 1 && parts[0] === '__player__') {
    const launch = requestUrl.searchParams.get('launch');
    if (!launch) return new Response('Missing launch file', { status: 400 });
    const base = new URL(`/api/scorm-preview/${token}/`, playerOrigin);
    const target = new URL(launch, base);
    if (target.origin !== base.origin || !target.pathname.startsWith(base.pathname)) {
      return new Response('Invalid launch path', { status: 400 });
    }
    if (!has(decodeURIComponent(target.pathname.slice(base.pathname.length)))) {
      return new Response('Launch file missing', { status: 404 });
    }
    const lmsOrigin = new URL(playerOrigin);
    lmsOrigin.hostname = 'localhost';
    const standard = requestUrl.searchParams.get('standard');
    const scorm = !standard || standard === 'SCORM 1.2' || standard === 'SCORM 2004';
    const safeLaunch = JSON.stringify(target.href).replace(/</g, '\\u003c');

    return new Response(`<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Learning Package Preview</title>${scorm ? api : ''}
<style>html,body,iframe{width:100%;height:100%;margin:0;border:0;display:block;overflow:hidden;background:#252525}</style>
</head><body><script>
const player = document.createElement('iframe');
player.title = 'Learning Content';
player.setAttribute('allow','autoplay; fullscreen');
player.setAttribute('sandbox','allow-scripts allow-same-origin allow-modals allow-popups');
player.src = ${safeLaunch};
document.body.appendChild(player);
</script></body></html>`, { headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-SCORM-Preview': '1',
      'Access-Control-Allow-Origin': lmsOrigin.origin,
      'Access-Control-Expose-Headers': 'X-SCORM-Preview',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': [
        'sandbox allow-scripts allow-same-origin allow-modals allow-popups',
        "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
        `frame-src ${base.href}`, `frame-ancestors ${lmsOrigin.origin}`,
        "object-src 'none'", "base-uri 'none'", "form-action 'none'"
      ].join('; '),
    }});
  }

  const name = parts.join('/');
  const entry = has(name) ? index[name] : undefined;

  if (!entry) {
    return new Response(
      'Package resource missing',
      { status: 404 }
    );
  }

  const ext =
    name.split('.').pop()?.toLowerCase() || '';

  const origin = playerOrigin;

  const base =
    `${origin}/api/scorm-preview/${token}/`;

  const lmsOrigin = new URL(origin);
  lmsOrigin.hostname = 'localhost';

  const headers = new Headers({
    'Content-Type':
      mime[ext] || 'application/octet-stream',

    'Cache-Control': 'no-store',

    'X-SCORM-Preview': '1',

    'Access-Control-Allow-Origin':
      lmsOrigin.origin,

    'Access-Control-Expose-Headers':
      'X-SCORM-Preview, Content-Length, Content-Range',

    'X-Content-Type-Options': 'nosniff',

    'Referrer-Policy': 'no-referrer',

    'Accept-Ranges': 'bytes',

    'Content-Security-Policy': [
      'sandbox allow-scripts allow-same-origin allow-modals allow-popups',
      "default-src 'none'",
      `script-src 'unsafe-inline' 'unsafe-eval' ${base} blob:`,
      `style-src 'unsafe-inline' ${base} blob:`,
      `img-src ${base} data: blob:`,
      `media-src ${base} data: blob:`,
      `font-src ${base} data: blob:`,
      `connect-src ${base} blob:`,
      `frame-src ${base} blob:`,
      `worker-src ${base} blob:`,
      `frame-ancestors ${lmsOrigin.origin} ${origin}`,
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
    ].join('; '),
  });



  const bytes = await readFile(join(folder(token),entry));

  const range = request.headers.get('range');

  if (range) {
    const match =
      /^bytes=(\d*)-(\d*)$/.exec(range);

    if (!match || (!match[1] && !match[2])) {
      headers.set(
        'Content-Range',
        `bytes */${bytes.length}`
      );

      return new Response(null, {
        status: 416,
        headers,
      });
    }

    let start: number;
    let end: number;

    if (!match[1]) {
      const suffix = Number(match[2]);

      start = Math.max(
        0,
        bytes.length - suffix
      );

      end = bytes.length - 1;
    } else {
      start = Number(match[1]);

      end = match[2]
        ? Math.min(
            Number(match[2]),
            bytes.length - 1
          )
        : bytes.length - 1;
    }

    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 0 ||
      start >= bytes.length ||
      end < start
    ) {
      headers.set(
        'Content-Range',
        `bytes */${bytes.length}`
      );

      return new Response(null, {
        status: 416,
        headers,
      });
    }

    const chunk = bytes.slice(start, end + 1);

    headers.set(
      'Content-Range',
      `bytes ${start}-${end}/${bytes.length}`
    );

    headers.set(
      'Content-Length',
      String(chunk.byteLength)
    );

    return new Response(
      Uint8Array.from(chunk).buffer,
      {
        status: 206,
        headers,
      }
    );
  }

  headers.set(
    'Content-Length',
    String(bytes.byteLength)
  );

  return new Response(
    Uint8Array.from(bytes).buffer,
    { headers }
  );
}


// Release only the temporary preview identified by its random token.
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ path?: string[] }> }
) {
  if (!isLocalDevelopment()) {
    return new Response('Local preview only', { status: 403 });
  }
  const host = request.headers.get('host') || '';
  const origin = `${new URL(request.url).protocol}//${host}`;
  if (!/^localhost(?::\d+)?$/i.test(host) ||
      request.headers.get('origin') !== origin) {
    return new Response('Origin rejected', { status: 403 });
  }
  const path = (await params).path || [];
  if (path.length !== 1 || !/^[0-9a-f-]{36}$/i.test(path[0])) {
    return new Response('Invalid preview token', { status: 400 });
  }
  await rm(folder(path[0]), {recursive:true,force:true});
  return new Response(null, { status: 204 });
}
