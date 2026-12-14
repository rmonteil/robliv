import { Capacitor } from '@capacitor/core'

export interface ScannerHandle {
  stop(): Promise<void>
  /** Lampe torche, si l'appareil le permet. */
  toggleTorch?(): Promise<void>
}

export class ScanError extends Error {
  constructor(
    public kind: 'permission' | 'no-camera' | 'unsupported',
    message: string,
  ) {
    super(message)
  }
}

/**
 * Démarre la caméra et appelle onCode pour chaque code-barre lu.
 * Android : ML Kit (caméra native derrière la WebView).
 * Web : getUserMedia + BarcodeDetector natif, sinon ZXing en WebAssembly.
 */
export async function startScanner(
  onCode: (raw: string) => void,
  video: HTMLVideoElement,
): Promise<ScannerHandle> {
  if (!Capacitor.isNativePlatform()) return startWeb(onCode, video)
  try {
    return await startNative(onCode)
  } catch (e) {
    if (e instanceof ScanError && e.kind === 'permission') throw e
    // ML Kit indisponible sur cet appareil : on scanne dans la WebView, comme sur le web.
    console.warn('[robliv] scan natif impossible, repli web', e)
    document.documentElement.classList.remove('native-scanning')
    try {
      return await startWeb(onCode, video)
    } catch (webError) {
      throw new ScanError(
        'unsupported',
        `Caméra indisponible (natif : ${errorText(e)} ; web : ${errorText(webError)})`,
      )
    }
  }
}

export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || e.name
  if (typeof e === 'object' && e && 'message' in e)
    return String((e as { message: unknown }).message)
  return String(e)
}

async function startNative(onCode: (raw: string) => void): Promise<ScannerHandle> {
  const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
  const { camera } = await BarcodeScanner.requestPermissions()
  if (camera !== 'granted' && camera !== 'limited') {
    throw new ScanError('permission', 'Autorisez l’accès à la caméra dans les réglages Android.')
  }
  document.documentElement.classList.add('native-scanning')
  const listener = await BarcodeScanner.addListener('barcodesScanned', (e) => {
    for (const b of e.barcodes) if (b.rawValue) onCode(b.rawValue)
  })
  try {
    await BarcodeScanner.startScan({ formats: [BarcodeFormat.Ean13] })
  } catch (e) {
    await listener.remove()
    document.documentElement.classList.remove('native-scanning')
    throw e
  }
  return {
    async stop() {
      await listener.remove()
      await BarcodeScanner.stopScan()
      document.documentElement.classList.remove('native-scanning')
    },
    async toggleTorch() {
      await BarcodeScanner.toggleTorch()
    },
  }
}

interface Detector {
  detect(source: HTMLVideoElement): Promise<{ rawValue: string }[]>
}

async function createDetector(): Promise<Detector> {
  const Native = (globalThis as { BarcodeDetector?: any }).BarcodeDetector // eslint-disable-line @typescript-eslint/no-explicit-any
  if (Native) {
    try {
      const formats: string[] = await Native.getSupportedFormats()
      if (formats.includes('ean_13')) return new Native({ formats: ['ean_13'] })
    } catch {
      /* repli sur ZXing */
    }
  }
  const [{ BarcodeDetector, prepareZXingModule }, { default: wasmUrl }] = await Promise.all([
    import('barcode-detector/ponyfill'),
    import('zxing-wasm/reader/zxing_reader.wasm?url'),
  ])
  // Le .wasm est servi par l'app elle-même (et mis en cache hors ligne), pas par un CDN.
  prepareZXingModule({
    overrides: {
      locateFile: (path: string, prefix: string) =>
        path.endsWith('.wasm') ? wasmUrl : prefix + path,
    },
  })
  return new BarcodeDetector({ formats: ['ean_13'] })
}

async function startWeb(
  onCode: (raw: string) => void,
  video: HTMLVideoElement,
): Promise<ScannerHandle> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new ScanError('unsupported', 'Ce navigateur ne donne pas accès à la caméra.')
  }
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
    })
  } catch (e) {
    const name = (e as DOMException).name
    if (name === 'NotAllowedError') {
      throw new ScanError('permission', 'Autorisez l’accès à la caméra pour scanner.')
    }
    throw new ScanError('no-camera', 'Aucune caméra disponible. Tapez l’ISBN à la place.')
  }
  video.srcObject = stream
  video.muted = true
  video.playsInline = true
  await video.play()

  const detector = await createDetector()
  let running = true
  let torch = false
  const loop = async () => {
    while (running) {
      if (video.readyState >= 2) {
        try {
          for (const code of await detector.detect(video)) onCode(code.rawValue)
        } catch {
          /* image illisible : on continue */
        }
      }
      await new Promise((r) => setTimeout(r, 120))
    }
  }
  void loop()

  const track = stream.getVideoTracks()[0]
  return {
    async stop() {
      running = false
      stream.getTracks().forEach((t) => t.stop())
      video.srcObject = null
    },
    async toggleTorch() {
      torch = !torch
      await track
        ?.applyConstraints({ advanced: [{ torch } as MediaTrackConstraintSet] })
        .catch(() => {})
    },
  }
}
