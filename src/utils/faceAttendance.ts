import type { Student } from '../types/database';

type FaceApiModule = typeof import('@vladmandic/face-api');

let faceApiModulePromise: Promise<FaceApiModule> | null = null;
let modelsLoadedPromise: Promise<FaceApiModule> | null = null;

const MODEL_BASE_URL = '/face-models';

async function getFaceApi(): Promise<FaceApiModule> {
  if (!faceApiModulePromise) {
    faceApiModulePromise = import('@vladmandic/face-api');
  }
  return faceApiModulePromise;
}

export async function loadFaceModels(): Promise<FaceApiModule> {
  if (!modelsLoadedPromise) {
    modelsLoadedPromise = (async () => {
      const faceapi = await getFaceApi();
      const tfRef = (
        faceapi as unknown as {
          tf?: {
            setBackend?: (name: string) => Promise<boolean>;
            ready?: () => Promise<void>;
          };
        }
      ).tf;
      if (tfRef?.ready) {
        try {
          if (tfRef.setBackend) {
            await tfRef.setBackend('webgl').catch(() => tfRef.setBackend?.('cpu'));
          }
          await tfRef.ready();
        } catch {
          if (tfRef.setBackend) {
            await tfRef.setBackend('cpu').catch(() => {});
          }
          await tfRef.ready().catch(() => {});
        }
      }
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_BASE_URL),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_BASE_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_BASE_URL),
      ]);
      return faceapi;
    })().catch((err) => {
      modelsLoadedPromise = null;
      throw err;
    });
  }
  return modelsLoadedPromise;
}

export interface DetectedFaceSample {
  descriptor: number[];
  box: { x: number; y: number; width: number; height: number };
  score: number;
}

export async function detectSingleFace(
  input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): Promise<DetectedFaceSample | null> {
  const faceapi = await loadFaceModels();
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 320,
    scoreThreshold: 0.45,
  });
  const result = await faceapi
    .detectSingleFace(input, options)
    .withFaceLandmarks(true)
    .withFaceDescriptor();

  if (!result) return null;
  const box = result.detection.box;
  return {
    descriptor: Array.from(result.descriptor),
    box: {
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
    },
    score: result.detection.score,
  };
}

export async function detectAllFaces(
  input: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement
): Promise<DetectedFaceSample[]> {
  const faceapi = await loadFaceModels();
  const options = new faceapi.TinyFaceDetectorOptions({
    inputSize: 320,
    scoreThreshold: 0.45,
  });
  const results = await faceapi
    .detectAllFaces(input, options)
    .withFaceLandmarks(true)
    .withFaceDescriptors();

  return results.map((res) => ({
    descriptor: Array.from(res.descriptor),
    box: {
      x: res.detection.box.x,
      y: res.detection.box.y,
      width: res.detection.box.width,
      height: res.detection.box.height,
    },
    score: res.detection.score,
  }));
}

export function euclideanDistance(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export interface FaceMatchResult {
  student: Student;
  distance: number;
  confidencePct: number;
}

export function matchFaceDescriptor(
  query: number[],
  candidates: Student[],
  maxDistance = 0.52
): FaceMatchResult | null {
  let bestStudent: Student | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const student of candidates) {
    if (!Array.isArray(student.face_descriptor) || student.face_descriptor.length !== 128) {
      continue;
    }
    const dist = euclideanDistance(query, student.face_descriptor);
    if (dist < bestDistance) {
      bestDistance = dist;
      bestStudent = student;
    }
  }

  if (!bestStudent || bestDistance > maxDistance) {
    return null;
  }

  // Convert distance (0.0 exact .. 0.52 threshold) to friendly 0-100 confidence
  const confidencePct = Math.max(55, Math.min(99, Math.round((1 - bestDistance * 0.72) * 100)));
  return {
    student: bestStudent,
    distance: bestDistance,
    confidencePct,
  };
}

export function playAttendanceBeep(kind: 'success' | 'warn' | 'error' = 'success'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;
    if (kind === 'success') {
      osc.frequency.setValueAtTime(784, now);
      osc.frequency.setValueAtTime(1046.5, now + 0.08);
    } else if (kind === 'warn') {
      osc.frequency.setValueAtTime(523.25, now);
    } else {
      osc.frequency.setValueAtTime(260, now);
    }
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 350);
  } catch {
    // Audio feedback is strictly optional
  }
}
