/**
 * Thumbnail capture helpers, run in the ADMIN's browser.
 *
 * The game HTML runs in a sandboxed iframe (allow-scripts only: opaque
 * origin, cannot touch this page, its cookies or its storage). We inject a
 * strict CSP <meta> plus a tiny helper at the top of the game. The helper
 * answers two messages from this page:
 *   'arcade-start'   -> presses Enter, then Space (starts most games)
 *   'arcade-capture' -> sends back the biggest <canvas> as a PNG data URL
 * We then letterbox the picture into a 640x360 WebP/JPEG File.
 */

const THUMB_WIDTH = 640;
const THUMB_HEIGHT = 360;
const MAX_THUMB_BYTES = 450 * 1024; // stays under the 500 KB server limit

// Same rules as the play subdomain (no network, no forms, no frames).
const SANDBOX_CSP =
    "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; " +
    'img-src data: blob:; media-src data: blob:; font-src data:; ' +
    "connect-src 'none'; frame-src 'none'; object-src 'none'; " +
    "form-action 'none'; base-uri 'none'";

// Runs inside the iframe, before the game's own code.
const HELPER = `<script>(function () {
  function grab() {
    var best = null, area = 0, list = document.getElementsByTagName('canvas');
    for (var i = 0; i < list.length; i++) {
      var a = list[i].width * list[i].height;
      if (a > area) { area = a; best = list[i]; }
    }
    if (!best) { parent.postMessage({ arcadeThumb: 1, error: 'no-canvas' }, '*'); return; }
    try { parent.postMessage({ arcadeThumb: 1, dataUrl: best.toDataURL('image/png') }, '*'); }
    catch (e) { parent.postMessage({ arcadeThumb: 1, error: 'failed' }, '*'); }
  }
  function press(code, key) {
    var o = { code: code, key: key, bubbles: true, cancelable: true };
    try {
      document.dispatchEvent(new KeyboardEvent('keydown', o));
      setTimeout(function () { document.dispatchEvent(new KeyboardEvent('keyup', o)); }, 120);
    } catch (e) {}
  }
  addEventListener('message', function (e) {
    if (e.source !== parent) { return; }
    if (e.data === 'arcade-capture') { grab(); }
    if (e.data === 'arcade-start') { press('Enter', 'Enter'); setTimeout(function () { press('Space', ' '); }, 250); }
  });
})();<\/script>`;

export type CaptureError = 'no-canvas' | 'blank' | 'failed' | 'timeout';
export type CaptureResult = { file: File } | { error: CaptureError };

export const sleep = (ms: number) =>
    new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/** Put our CSP + helper first (after <!DOCTYPE>, so standards mode is kept). */
export function buildSrcDoc(html: string): string {
    const injected = `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">${HELPER}`;
    const doctype = html.match(/^\s*<!doctype[^>]*>/i);

    return doctype
        ? doctype[0] + injected + html.slice(doctype[0].length)
        : injected + html;
}

/** Load a game into the iframe and wait until it has loaded. */
export function loadGame(frame: HTMLIFrameElement, html: string): Promise<void> {
    return new Promise((resolve) => {
        frame.onload = () => resolve();
        frame.srcdoc = buildSrcDoc(html);
    });
}

/** Ask the game to start (presses Enter and Space inside it). */
export function startGame(frame: HTMLIFrameElement): void {
    // The sandboxed frame has an opaque origin, so '*' is required.
    frame.contentWindow?.postMessage('arcade-start', '*');
}

/** True if the image is (almost) a single colour, i.e. nothing drawn yet. */
function looksBlank(image: HTMLImageElement): boolean {
    const probe = document.createElement('canvas');
    probe.width = 16;
    probe.height = 16;
    const ctx = probe.getContext('2d');
    if (!ctx) {
        return false;
    }
    ctx.drawImage(image, 0, 0, 16, 16);
    const pixels = ctx.getImageData(0, 0, 16, 16).data;
    for (let i = 4; i < pixels.length; i += 4) {
        const diff =
            Math.abs(pixels[i] - pixels[0]) +
            Math.abs(pixels[i + 1] - pixels[1]) +
            Math.abs(pixels[i + 2] - pixels[2]);
        if (diff > 24) {
            return false;
        }
    }
    return true;
}

/** Letterbox the captured canvas into 640x360 and encode it small. */
async function toThumbnailFile(dataUrl: string): Promise<File | 'blank'> {
    const image = new Image();
    image.src = dataUrl;
    await image.decode();

    if (image.width === 0 || image.height === 0) {
        throw new Error('empty canvas');
    }
    if (looksBlank(image)) {
        return 'blank';
    }

    const canvas = document.createElement('canvas');
    canvas.width = THUMB_WIDTH;
    canvas.height = THUMB_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
        throw new Error('no 2d context');
    }

    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
    const scale = Math.min(THUMB_WIDTH / image.width, THUMB_HEIGHT / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    ctx.imageSmoothingEnabled = scale < 1; // keep pixel art crisp when enlarged
    ctx.drawImage(image, (THUMB_WIDTH - width) / 2, (THUMB_HEIGHT - height) / 2, width, height);

    const formats: Array<[string, string]> = [
        ['image/webp', 'webp'],
        ['image/jpeg', 'jpg'],
    ];
    for (const [type, extension] of formats) {
        const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, type, 0.85),
        );
        // Some browsers silently return PNG when they can't encode a type
        if (blob && blob.type === type && blob.size <= MAX_THUMB_BYTES) {
            return new File([blob], `auto-thumbnail.${extension}`, { type });
        }
    }
    throw new Error('could not encode');
}

/** Take one snapshot of the game running in the iframe. */
export function captureFrom(
    frame: HTMLIFrameElement,
    timeoutMs = 3000,
): Promise<CaptureResult> {
    return new Promise((resolve) => {
        const frameWindow = frame.contentWindow;
        if (!frameWindow) {
            resolve({ error: 'failed' });
            return;
        }

        const finish = (result: CaptureResult) => {
            window.clearTimeout(timer);
            window.removeEventListener('message', onMessage);
            resolve(result);
        };

        const onMessage = async (event: MessageEvent) => {
            // Only accept answers from OUR iframe
            if (event.source !== frameWindow) {
                return;
            }
            const data = event.data as {
                arcadeThumb?: number;
                dataUrl?: unknown;
                error?: unknown;
            } | null;
            if (!data || data.arcadeThumb !== 1) {
                return;
            }
            if (
                typeof data.dataUrl !== 'string' ||
                !data.dataUrl.startsWith('data:image/png;base64,') ||
                data.dataUrl.length > 20_000_000
            ) {
                finish({ error: data.error === 'no-canvas' ? 'no-canvas' : 'failed' });
                return;
            }
            try {
                const result = await toThumbnailFile(data.dataUrl);
                finish(result === 'blank' ? { error: 'blank' } : { file: result });
            } catch {
                finish({ error: 'failed' });
            }
        };

        const timer = window.setTimeout(() => finish({ error: 'timeout' }), timeoutMs);
        window.addEventListener('message', onMessage);
        frameWindow.postMessage('arcade-capture', '*');
    });
}

/** Start the game, let it play for a moment, then snapshot it (one retry if blank). */
export async function captureGameplay(frame: HTMLIFrameElement): Promise<CaptureResult> {
    await sleep(500);
    startGame(frame);
    await sleep(2700);
    let result = await captureFrom(frame);
    if ('error' in result && result.error === 'blank') {
        await sleep(1500);
        result = await captureFrom(frame);
    }
    return result;
}
