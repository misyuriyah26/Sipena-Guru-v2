import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import type { IScannerControls } from '@zxing/browser';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Download,
  FlipHorizontal2,
  ImageUp,
  Keyboard,
  QrCode,
  ScanFace,
  Sparkles,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { useToast } from '../../hooks/useToast';
import type { Student, StudentAttendanceEntry } from '../../types/database';
import {
  createBarcodeScannerReader,
  dataUrlToUint8Array,
  findStudentByBarcode,
  generateAttendanceCardPngBlob,
  generateLinearBarcodeDataUrl,
  generateQrDataUrl,
  getStudentBarcodeValue,
  triggerBlobDownload,
  type AttendanceCardExportItem,
} from '../../utils/barcodeAttendance';
import { downloadPdfFile } from '../../utils/exportPdf';
import {
  detectAllFaces,
  detectSingleFace,
  loadFaceModels,
  matchFaceDescriptor,
  playAttendanceBeep,
} from '../../utils/faceAttendance';

export interface ScanFeedEvent {
  id: string;
  studentName: string;
  nis: string;
  method: 'Wajah' | 'Barcode';
  status: 'Hadir' | 'Terlambat';
  time: string;
  detail: string;
  alreadyMarked?: boolean;
}

interface ScanBannerNotification {
  id: number;
  kind: 'hadir' | 'terlambat' | 'repeat' | 'error';
  title: string;
  subtitle: string;
  time: string;
}

async function acquireCameraStream(
  preferredDeviceId: string,
  preferredFacingMode: 'user' | 'environment'
): Promise<MediaStream> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error(
      'Browser atau konteks halaman ini tidak mendukung akses kamera langsung (getUserMedia). Gunakan unggah foto atau scanner USB.'
    );
  }

  const attempts: MediaStreamConstraints[] = [];
  if (preferredDeviceId) {
    attempts.push({
      video: { deviceId: { exact: preferredDeviceId }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    attempts.push({
      video: { deviceId: { exact: preferredDeviceId } },
      audio: false,
    });
    attempts.push({
      video: { deviceId: { ideal: preferredDeviceId } },
      audio: false,
    });
  } else {
    attempts.push({
      video: { facingMode: { exact: preferredFacingMode }, width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    attempts.push({
      video: { facingMode: { exact: preferredFacingMode } },
      audio: false,
    });
  }
  attempts.push({
    video: { facingMode: { ideal: preferredFacingMode }, width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
  });
  attempts.push({
    video: true,
    audio: false,
  });

  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      return await navigator.mediaDevices.getUserMedia(constraints);
    } catch (err) {
      lastError = err;
      const errName = err instanceof DOMException ? err.name : '';
      // If permission denied or hardware busy, no need to retry softer constraints
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError' ||
        errName === 'NotReadableError' ||
        errName === 'TrackStartError'
      ) {
        throw err;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Gagal membuka kamera perangkat.');
}

function formatCameraErrorMessage(err: unknown): string {
  const errName = err instanceof DOMException ? err.name : '';
  const rawMsg = err instanceof Error ? err.message : String(err ?? '');
  const lower = rawMsg.toLowerCase();

  if (
    errName === 'NotAllowedError' ||
    errName === 'PermissionDeniedError' ||
    errName === 'SecurityError' ||
    lower.includes('permission') ||
    lower.includes('denied')
  ) {
    return 'Akses kamera ditolak oleh browser atau pembatasan bingkai pratinjau. Klik ikon izin/kamera di address bar browser untuk mengizinkan kamera, muat ulang halaman, atau gunakan Scan dari Foto / Scanner USB.';
  }
  if (
    errName === 'NotFoundError' ||
    errName === 'DevicesNotFoundError' ||
    lower.includes('requested device not found')
  ) {
    return 'Kamera tidak ditemukan pada perangkat ini. Pastikan webcam terpasang atau gunakan Scan dari Foto / Scanner USB.';
  }
  if (
    errName === 'NotReadableError' ||
    errName === 'TrackStartError' ||
    lower.includes('could not start video source')
  ) {
    return 'Kamera sedang digunakan oleh aplikasi atau tab browser lain. Tutup aplikasi tersebut lalu klik Coba Aktifkan Kamera Lagi.';
  }
  if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
    return 'Pengaturan resolusi kamera tidak didukung perangkat ini. Klik Coba Aktifkan Kamera Lagi atau pilih kamera lain.';
  }
  return rawMsg || 'Tidak dapat mengakses kamera. Periksa izin kamera pada browser.';
}

function safeStopScannerControls(controls: IScannerControls | null | undefined): void {
  if (!controls) return;
  try {
    const maybePromise = controls.stop() as unknown;
    if (maybePromise && typeof (maybePromise as Promise<unknown>).catch === 'function') {
      (maybePromise as Promise<unknown>).catch(() => {
        // Ignore async cleanup rejections (e.g. ZXing switchTorch -> setPhotoOptions failed)
      });
    }
  } catch {
    // Ignore synchronous cleanup errors
  }
}

async function attachAndPlayVideo(
  videoEl: HTMLVideoElement,
  stream: MediaStream,
  isCancelled: () => boolean
): Promise<boolean> {
  videoEl.srcObject = stream;
  try {
    await videoEl.play();
  } catch (playErr) {
    if (!(playErr instanceof DOMException && playErr.name === 'AbortError')) {
      throw playErr;
    }
  }
  if (isCancelled()) return false;

  if (videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
    return true;
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      videoEl.removeEventListener('loadedmetadata', onReady);
      videoEl.removeEventListener('canplay', onReady);
      window.clearTimeout(timerId);
      resolve();
    };
    const onReady = () => {
      if (videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
        done();
      }
    };
    const timerId = window.setTimeout(done, 2500);
    videoEl.addEventListener('loadedmetadata', onReady);
    videoEl.addEventListener('canplay', onReady);
  });

  return !isCancelled();
}

interface AttendanceScannerModalProps {
  open: boolean;
  onClose: () => void;
  initialMode: 'face' | 'barcode';
  students: Student[];
  records: StudentAttendanceEntry[];
  cutoffTime: string;
  onCutoffTimeChange: (nextTime: string) => void;
  onCheckInStudent: (
    student: Student,
    method: 'Wajah' | 'Barcode',
    detail?: string
  ) => { status: 'Hadir' | 'Terlambat'; time: string; alreadyMarked: boolean };
}

export function AttendanceScannerModal({
  open,
  onClose,
  initialMode,
  students,
  records,
  cutoffTime,
  onCutoffTimeChange,
  onCheckInStudent,
}: AttendanceScannerModalProps) {
  const { showToast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const zxingControlsRef = useRef<IScannerControls | null>(null);
  const faceIntervalRef = useRef<number | null>(null);
  const cooldownMapRef = useRef<Map<string, number>>(new Map());
  const sessionTokenRef = useRef<number>(0);
  const photoUploadRef = useRef<HTMLInputElement | null>(null);
  const manualBarcodeRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'face' | 'barcode'>(initialMode);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>(
    initialMode === 'barcode' ? 'environment' : 'user'
  );
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [mirrored, setMirrored] = useState(initialMode !== 'barcode');
  const mirroredRef = useRef(initialMode !== 'barcode');
  useEffect(() => {
    mirroredRef.current = mirrored;
  }, [mirrored]);
  const [modelsReady, setModelsReady] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [liveStatusNote, setLiveStatusNote] = useState<string>(
    'Arahkan wajah atau kode barcode/QR ke kamera.'
  );
  const [scanFeed, setScanFeed] = useState<ScanFeedEvent[]>([]);
  const [scanBanner, setScanBanner] = useState<ScanBannerNotification | null>(null);
  const bannerTimerRef = useRef<number | null>(null);

  const showScanBanner = useCallback(
    (banner: Omit<ScanBannerNotification, 'id'>) => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
      const id = Date.now();
      setScanBanner({ ...banner, id });
      bannerTimerRef.current = window.setTimeout(() => {
        setScanBanner((current) => (current?.id === id ? null : current));
        bannerTimerRef.current = null;
      }, 3800);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (bannerTimerRef.current !== null) {
        window.clearTimeout(bannerTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      const nextFacing = initialMode === 'barcode' ? 'environment' : 'user';
      setFacingMode(nextFacing);
      setSelectedDeviceId('');
      setMirrored(nextFacing === 'user');
      setCameraError(null);
      setScanBanner(null);
      setLiveStatusNote(
        initialMode === 'face'
          ? 'Memuat kamera & pengenalan wajah...'
          : 'Arahkan barcode / QR kartu siswa ke kamera atau gunakan scanner USB.'
      );
      if (initialMode === 'barcode') {
        setTimeout(() => manualBarcodeRef.current?.focus(), 120);
      }
    }
  }, [open, initialMode]);

  const enrolledFaceStudents = useMemo(
    () =>
      students.filter(
        (s) => Array.isArray(s.face_descriptor) && s.face_descriptor.length === 128
      ),
    [students]
  );

  const stopCameraAndScanners = useCallback(() => {
    sessionTokenRef.current += 1;
    if (faceIntervalRef.current !== null) {
      window.clearInterval(faceIntervalRef.current);
      faceIntervalRef.current = null;
    }
    if (zxingControlsRef.current) {
      safeStopScannerControls(zxingControlsRef.current);
      zxingControlsRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setCameraActive(false);
  }, []);

  const recordSuccessfulScan = useCallback(
    (
      student: Student,
      method: 'Wajah' | 'Barcode',
      detail: string,
      options?: { skipToast?: boolean }
    ) => {
      const nowMs = Date.now();
      const cooldownKey = `${method}:${student.id}`;
      const lastHit = cooldownMapRef.current.get(cooldownKey) ?? 0;
      if (nowMs - lastHit < 4500) {
        return;
      }
      cooldownMapRef.current.set(cooldownKey, nowMs);

      const res = onCheckInStudent(student, method, detail);
      playAttendanceBeep(res.status === 'Hadir' ? 'success' : 'warn');

      const nisInfo = student.nis ? `NIS ${student.nis} · ` : '';
      const statusLabel = res.alreadyMarked
        ? `${student.nama_lengkap} — Diperbarui (${res.status})`
        : `${student.nama_lengkap} — ${res.status}`;

      setLiveStatusNote(
        `${student.nama_lengkap} tercatat ${res.status} (${res.time}) via ${method}`
      );

      showScanBanner({
        kind: res.alreadyMarked
          ? 'repeat'
          : res.status === 'Hadir'
            ? 'hadir'
            : 'terlambat',
        title: res.alreadyMarked
          ? `Sudah Tercatat · ${student.nama_lengkap}`
          : res.status === 'Hadir'
            ? `Absensi Berhasil · ${student.nama_lengkap}`
            : `Tercatat Terlambat · ${student.nama_lengkap}`,
        subtitle: `${nisInfo}Via ${method} · ${detail}`,
        time: res.time,
      });

      if (!options?.skipToast) {
        showToast({
          variant: res.status === 'Hadir' ? 'success' : 'info',
          title: statusLabel,
          description: `${nisInfo}Pukul ${res.time} · Metode ${method}`,
        });
      }

      setScanFeed((prev) => [
        {
          id: `${student.id}-${nowMs}`,
          studentName: student.nama_lengkap,
          nis: student.nis ?? '',
          method,
          status: res.status,
          time: res.time,
          detail,
          alreadyMarked: res.alreadyMarked,
        },
        ...prev.slice(0, 29),
      ]);
    },
    [onCheckInStudent, showScanBanner, showToast]
  );

  const studentsRef = useRef(students);
  const enrolledFaceStudentsRef = useRef(enrolledFaceStudents);
  const recordSuccessfulScanRef = useRef(recordSuccessfulScan);
  useEffect(() => {
    studentsRef.current = students;
    enrolledFaceStudentsRef.current = enrolledFaceStudents;
    recordSuccessfulScanRef.current = recordSuccessfulScan;
  }, [students, enrolledFaceStudents, recordSuccessfulScan]);

  const startCameraSession = useCallback(async () => {
    stopCameraAndScanners();
    const myToken = sessionTokenRef.current;
    setCameraError(null);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Browser ini tidak mendukung akses kamera langsung. Gunakan scanner USB, input manual, atau unggah foto.'
      );
      return;
    }

    try {
      if (mode === 'face' && !modelsReady) {
        setLoadingModels(true);
        setLiveStatusNote('Memuat model pengenalan wajah lokal...');
        await loadFaceModels();
        if (sessionTokenRef.current !== myToken) return;
        setModelsReady(true);
        setLoadingModels(false);
      }

      const stream = await acquireCameraStream(selectedDeviceId, facingMode);

      if (sessionTokenRef.current !== myToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (!videoEl) {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        return;
      }

      if (mode === 'barcode') {
        const ready = await attachAndPlayVideo(
          videoEl,
          stream,
          () => sessionTokenRef.current !== myToken
        );
        if (!ready) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const reader = createBarcodeScannerReader();
        const controls = reader.scan(videoEl, (result) => {
          if (sessionTokenRef.current !== myToken || !result) return;
          const text = result.getText();
          const matched = findStudentByBarcode(text, studentsRef.current);
          if (matched) {
            recordSuccessfulScanRef.current(matched, 'Barcode', `Kode: ${text}`);
          } else {
            const nowMs = Date.now();
            const missKey = `miss:${text}`;
            if (nowMs - (cooldownMapRef.current.get(missKey) ?? 0) > 3000) {
              cooldownMapRef.current.set(missKey, nowMs);
              playAttendanceBeep('error');
              setLiveStatusNote(`Kode "${text}" tidak cocok dengan siswa terdaftar.`);
              showScanBanner({
                kind: 'error',
                title: 'Barcode / QR Tidak Dikenali',
                subtitle: `Kode "${text}" tidak terdaftar pada roster kelas ini.`,
                time: new Date().toLocaleTimeString('id-ID', {
                  hour: '2-digit',
                  minute: '2-digit',
                }),
              });
              showToast({
                variant: 'error',
                title: 'Barcode / QR tidak dikenali',
                description: `Kode "${text}" tidak cocok dengan siswa terdaftar.`,
              });
            }
          }
        });

        if (sessionTokenRef.current !== myToken) {
          safeStopScannerControls(controls);
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        zxingControlsRef.current = controls;
        setCameraActive(true);
        setLiveStatusNote('Kamera aktif — arahkan QR / Barcode siswa ke kotak bidik.');
      } else {
        const ready = await attachAndPlayVideo(
          videoEl,
          stream,
          () => sessionTokenRef.current !== myToken
        );
        if (!ready) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        setCameraActive(true);
        setLiveStatusNote(
          enrolledFaceStudentsRef.current.length > 0
            ? 'Kamera aktif — posisikan wajah siswa menghadap kamera.'
            : 'Kamera aktif, namun belum ada profil wajah siswa yang didaftarkan.'
        );

        let busy = false;
        faceIntervalRef.current = window.setInterval(async () => {
          if (
            busy ||
            sessionTokenRef.current !== myToken ||
            !videoRef.current ||
            videoRef.current.readyState < 2 ||
            videoRef.current.videoWidth === 0 ||
            videoRef.current.videoHeight === 0
          ) {
            return;
          }
          busy = true;
          try {
            const detections = await detectAllFaces(videoRef.current);
            if (sessionTokenRef.current !== myToken) return;
            const canvas = canvasRef.current;
            const video = videoRef.current;
            if (canvas && video) {
              const vw = video.videoWidth || 640;
              const vh = video.videoHeight || 480;
              if (canvas.width !== vw) canvas.width = vw;
              if (canvas.height !== vh) canvas.height = vh;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.clearRect(0, 0, vw, vh);
                for (const det of detections) {
                  const match = matchFaceDescriptor(
                    det.descriptor,
                    enrolledFaceStudentsRef.current,
                    0.52
                  );
                  const drawX = mirroredRef.current ? vw - det.box.x - det.box.width : det.box.x;
                  ctx.lineWidth = 3;
                  ctx.strokeStyle = match ? '#0f764a' : '#d97706';
                  ctx.strokeRect(drawX, det.box.y, det.box.width, det.box.height);

                  const label = match
                    ? `${match.student.nama_lengkap} (${match.confidencePct}%)`
                    : 'Wajah belum dikenali';
                  ctx.font = '600 13px sans-serif';
                  const textWidth = ctx.measureText(label).width;
                  const labelY = Math.max(22, det.box.y - 6);
                  ctx.fillStyle = match ? '#0f764a' : '#d97706';
                  ctx.fillRect(drawX, labelY - 18, textWidth + 14, 22);
                  ctx.fillStyle = '#ffffff';
                  ctx.fillText(label, drawX + 7, labelY - 3);

                  if (match) {
                    recordSuccessfulScanRef.current(
                      match.student,
                      'Wajah',
                      `Kecocokan ${match.confidencePct}%`
                    );
                  }
                }
              }
            }
          } catch {
            // Skip transient frame error
          } finally {
            busy = false;
          }
        }, 650);
      }

      // Refresh available video input labels once permission granted (without restarting camera)
      const allDevices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      if (sessionTokenRef.current === myToken) {
        setDevices(allDevices.filter((d) => d.kind === 'videoinput'));
      }
    } catch (err) {
      if (sessionTokenRef.current !== myToken) return;
      setLoadingModels(false);
      setCameraError(formatCameraErrorMessage(err));
      setLiveStatusNote('Kamera tidak tersedia — gunakan input kode atau unggah foto.');
    }
  }, [mode, modelsReady, selectedDeviceId, facingMode, stopCameraAndScanners]);

  useEffect(() => {
    if (!open) {
      stopCameraAndScanners();
      return;
    }
    const timer = window.setTimeout(() => {
      startCameraSession();
    }, 80);
    return () => {
      window.clearTimeout(timer);
      stopCameraAndScanners();
    };
  }, [open, mode, selectedDeviceId, facingMode, startCameraSession, stopCameraAndScanners]);

  const handleManualBarcodeSubmit = (e: FormEvent) => {
    e.preventDefault();
    const raw = manualCode.trim();
    if (!raw) return;
    const matched = findStudentByBarcode(raw, students);
    if (!matched) {
      playAttendanceBeep('error');
      setLiveStatusNote(`Kode/NIS "${raw}" tidak terdaftar pada roster aktif.`);
      showScanBanner({
        kind: 'error',
        title: 'Siswa Tidak Ditemukan',
        subtitle: `Kode/NIS "${raw}" tidak terdaftar pada roster kelas ini.`,
        time: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
      showToast({
        variant: 'error',
        title: 'Siswa tidak ditemukan',
        description: `Kode/NIS "${raw}" tidak terdaftar pada roster aktif.`,
      });
      setManualCode('');
      return;
    }
    recordSuccessfulScan(matched, 'Barcode', `Kode: ${raw}`);
    setManualCode('');
    manualBarcodeRef.current?.focus();
  };

  const handlePhotoScanUpload = async (file: File | null) => {
    if (!file) return;
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Gagal membaca gambar.'));
        img.src = objectUrl;
      });

      if (mode === 'barcode') {
        const reader = createBarcodeScannerReader();
        const result = await reader.decodeFromImageElement(img);
        const text = result.getText();
        const matched = findStudentByBarcode(text, students);
        if (matched) {
          recordSuccessfulScan(matched, 'Barcode', `Foto QR: ${text}`);
        } else {
          playAttendanceBeep('error');
          setLiveStatusNote(`Kode barcode "${text}" pada foto tidak cocok dengan daftar siswa.`);
          showScanBanner({
            kind: 'error',
            title: 'Barcode Foto Tidak Dikenali',
            subtitle: `Terbaca kode "${text}", namun tidak cocok dengan siswa kelas ini.`,
            time: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
          showToast({
            variant: 'error',
            title: 'Kode barcode pada foto tidak ditemukan di daftar siswa',
            description: `Terbaca: ${text}`,
          });
        }
      } else {
        setLoadingModels(true);
        await loadFaceModels();
        setModelsReady(true);
        setLoadingModels(false);

        const faces = await detectAllFaces(img);
        if (faces.length === 0) {
          playAttendanceBeep('error');
          showScanBanner({
            kind: 'error',
            title: 'Wajah Tidak Terdeteksi',
            subtitle: 'Pastikan foto jelas dan wajah menghadap kamera.',
            time: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
          showToast({
            variant: 'error',
            title: 'Tidak ada wajah terdeteksi pada foto',
          });
          return;
        }
        const matchedResults = faces
          .map((face) => matchFaceDescriptor(face.descriptor, enrolledFaceStudents, 0.52))
          .filter((m): m is NonNullable<typeof m> => Boolean(m));

        if (matchedResults.length === 0) {
          playAttendanceBeep('error');
          showScanBanner({
            kind: 'error',
            title: 'Wajah Belum Terdaftar',
            subtitle: 'Wajah pada foto belum cocok dengan profil wajah siswa.',
            time: new Date().toLocaleTimeString('id-ID', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          });
          showToast({
            variant: 'error',
            title: 'Wajah pada foto belum cocok dengan profil wajah terdaftar',
          });
        } else {
          const isMultiFace = matchedResults.length > 1;
          for (const match of matchedResults) {
            recordSuccessfulScan(
              match.student,
              'Wajah',
              `Foto (${match.confidencePct}%)`,
              { skipToast: isMultiFace }
            );
          }
          if (isMultiFace) {
            showToast({
              variant: 'success',
              title: `${matchedResults.length} siswa berhasil dikenali & diabsen`,
              description: matchedResults.map((m) => m.student.nama_lengkap).join(', '),
            });
          }
        }
      }
    } catch (err) {
      setLoadingModels(false);
      showScanBanner({
        kind: 'error',
        title: 'Gagal Memindai Gambar',
        subtitle:
          err instanceof Error ? err.message : 'Pastikan gambar jelas dan berformat PNG/JPG.',
        time: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      });
      showToast({
        variant: 'error',
        title: 'Gagal memindai gambar',
        description: err instanceof Error ? err.message : 'Pastikan gambar jelas dan berformat PNG/JPG.',
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  };

  const markedPresentCount = records.filter(
    (r) => r.status === 'Hadir' || r.status === 'Terlambat'
  ).length;
  const unmarkedAlpaCount = records.filter((r) => r.status === 'Alpa').length;

  return (
    <Modal
      open={open}
      onClose={() => {
        stopCameraAndScanners();
        onClose();
      }}
      title="Pemindai Absensi Cepat (Wajah & Barcode)"
      maxWidthClass="max-w-5xl"
    >
      <div className="space-y-4">
        {/* Top Mode & Settings Bar */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-3">
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
            <button
              type="button"
              onClick={() => {
                setMode('face');
                setSelectedDeviceId('');
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'face'
                  ? 'bg-[#0f764a] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ScanFace className="h-4 w-4 shrink-0" />
              <span>Absen Wajah ({enrolledFaceStudents.length} terdaftar)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('barcode');
                setFacingMode('environment');
                setSelectedDeviceId('');
                setMirrored(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                mode === 'barcode'
                  ? 'bg-[#0f764a] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <QrCode className="h-4 w-4 shrink-0" />
              <span>Absen Barcode / QR</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-300">
              <span>Batas Tepat Waktu:</span>
              <input
                type="time"
                value={cutoffTime}
                onChange={(e) => onCutoffTimeChange(e.target.value)}
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 tabular-nums focus:border-[#0f764a] focus:outline-none"
              />
            </label>
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Tercatat hadir: <strong className="text-[#0f764a] dark:text-emerald-400">{markedPresentCount}</strong> /{' '}
              {records.length} · Belum diabsen (Alpa):{' '}
              <strong className="text-red-600 dark:text-red-400">{unmarkedAlpaCount}</strong>
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Left Camera & Input Area */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-900 aspect-[4/3] flex items-center justify-center">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  mode === 'face' && mirrored ? '-scale-x-100' : ''
                }`}
              />
              {mode === 'face' && (
                <canvas
                  ref={canvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />
              )}
              {mode === 'barcode' && cameraActive && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-48 w-64 rounded-xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]" />
                </div>
              )}

              {loadingModels && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/80 text-white px-6 text-center">
                  <Sparkles className="h-6 w-6 text-emerald-400 animate-pulse" />
                  <p className="text-sm font-semibold">Memuat Model Pengenalan Wajah...</p>
                  <p className="text-xs text-slate-300 dark:text-slate-600">
                    Proses hanya dilakukan sekali untuk deteksi wajah real-time.
                  </p>
                </div>
              )}

              {cameraError && !cameraActive && (
                <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-slate-900/90 text-white px-6 text-center">
                  <CameraOff className="h-8 w-8 text-amber-400" />
                  <p className="text-sm font-semibold">Kamera Tidak Aktif</p>
                  <p className="text-xs text-slate-300 dark:text-slate-600 max-w-sm leading-relaxed">{cameraError}</p>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={startCameraSession}
                    icon={<Camera className="h-3.5 w-3.5" />}
                  >
                    Coba Aktifkan Kamera Lagi
                  </Button>
                </div>
              )}

              {/* Live In-Scanner Notification Banner */}
              {scanBanner && (
                <div
                  role="status"
                  aria-live="assertive"
                  className={`absolute top-3 left-3 right-3 z-30 flex items-start gap-3 rounded-xl border px-3.5 py-2.5 shadow-lg backdrop-blur-sm transition-all ${
                    scanBanner.kind === 'hadir'
                      ? 'border-emerald-300 dark:border-emerald-700/80 bg-emerald-50/95 dark:bg-emerald-950/70 text-emerald-950 dark:text-emerald-100'
                      : scanBanner.kind === 'terlambat'
                        ? 'border-amber-300 dark:border-amber-700/80 bg-amber-50/95 dark:bg-amber-950/60 text-amber-950 dark:text-amber-100'
                        : scanBanner.kind === 'repeat'
                          ? 'border-sky-300 dark:border-sky-700/80 bg-sky-50/95 dark:bg-sky-950/60 text-sky-950 dark:text-sky-100'
                          : 'border-red-300 dark:border-red-700/80 bg-red-50/95 dark:bg-red-950/60 text-red-950 dark:text-red-200'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {scanBanner.kind === 'hadir' ? (
                      <CheckCircle2 className="h-5 w-5 text-[#0f764a] dark:text-emerald-400" />
                    ) : scanBanner.kind === 'terlambat' ? (
                      <Clock className="h-5 w-5 text-amber-700 dark:text-amber-400" />
                    ) : scanBanner.kind === 'repeat' ? (
                      <UserCheck className="h-5 w-5 text-sky-700 dark:text-sky-400" />
                    ) : (
                      <XCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs sm:text-sm font-bold truncate">{scanBanner.title}</p>
                      <span className="shrink-0 rounded-md bg-white/80 dark:bg-slate-800/90 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">
                        {scanBanner.time}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] sm:text-xs opacity-90 truncate">
                      {scanBanner.subtitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScanBanner(null)}
                    aria-label="Tutup pemberitahuan scan"
                    className="rounded-md p-1 opacity-70 hover:bg-black/5 hover:opacity-100 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Camera Controls & Status Line */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="font-medium text-slate-700 dark:text-slate-300">{liveStatusNote}</p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setFacingMode('user');
                      setSelectedDeviceId('');
                      setMirrored(mode === 'face');
                    }}
                    className={`rounded px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      !selectedDeviceId && facingMode === 'user'
                        ? 'bg-[#0f764a] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Kamera Depan
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFacingMode('environment');
                      setSelectedDeviceId('');
                      setMirrored(false);
                    }}
                    className={`rounded px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      !selectedDeviceId && facingMode === 'environment'
                        ? 'bg-[#0f764a] text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Kamera Belakang
                  </button>
                </div>
                {devices.length > 1 && (
                  <select
                    aria-label="Pilih kamera"
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-800 dark:text-slate-100"
                  >
                    <option value="">Kamera Otomatis</option>
                    {devices.map((d, i) => (
                      <option key={d.deviceId || i} value={d.deviceId}>
                        {d.label || `Kamera ${i + 1}`}
                      </option>
                    ))}
                  </select>
                )}
                {mode === 'face' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setMirrored((v) => !v)}
                    icon={<FlipHorizontal2 className="h-3.5 w-3.5" />}
                  >
                    {mirrored ? 'Normal' : 'Mirror'}
                  </Button>
                )}
                <input
                  ref={photoUploadRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0] ?? null;
                    handlePhotoScanUpload(f);
                    e.target.value = '';
                  }}
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => photoUploadRef.current?.click()}
                  icon={<ImageUp className="h-3.5 w-3.5" />}
                >
                  {mode === 'face' ? 'Scan dari Foto' : 'Scan Foto QR'}
                </Button>
              </div>
            </div>

            {/* USB Barcode Scanner / Manual Fallback Bar */}
            {mode === 'barcode' && (
              <form
                onSubmit={handleManualBarcodeSubmit}
                className="flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-2.5"
              >
                <Keyboard className="h-4 w-4 text-slate-500 dark:text-slate-400 shrink-0" />
                <input
                  ref={manualBarcodeRef}
                  type="text"
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  placeholder="Scan dengan alat Barcode USB atau ketik Kode/NIS lalu Enter..."
                  className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0f764a] focus:outline-none"
                />
                <Button type="submit" size="sm">
                  Catat Hadir
                </Button>
              </form>
            )}

            {mode === 'face' && enrolledFaceStudents.length === 0 && (
              <div className="rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/45 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                Belum ada siswa yang memiliki profil wajah terdaftar. Tutup jendela ini lalu buka
                tab <strong>Wajah &amp; Kartu Barcode</strong> untuk mendaftarkan wajah siswa terlebih
                dahulu.
              </div>
            )}
          </div>

          {/* Right Live Feed */}
          <div className="lg:col-span-5 flex flex-col rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-4 py-3">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Log Check-In Langsung
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Otomatis menandai Hadir / Terlambat sesuai batas jam {cutoffTime}
              </p>
            </div>

            <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto max-h-[380px]">
              {scanFeed.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  <UserCheck className="h-6 w-6 text-slate-300 dark:text-slate-600" />
                  <p>Belum ada siswa terpindai pada sesi kamera ini.</p>
                </div>
              ) : (
                scanFeed.map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {ev.studentName}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {ev.nis ? `NIS ${ev.nis} · ` : ''}
                        {ev.method} · {ev.detail}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-bold ${
                          ev.status === 'Hadir' ? 'text-[#0f764a] dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {ev.status}
                      </div>
                      <div className="text-[11px] text-slate-400 tabular-nums">{ev.time}</div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 px-4 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
              <span>Jangan lupa klik Simpan Presensi setelah selesai.</span>
              <Button
                size="sm"
                onClick={() => {
                  stopCameraAndScanners();
                  onClose();
                }}
              >
                Selesai
              </Button>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

interface FaceEnrollmentModalProps {
  open: boolean;
  onClose: () => void;
  student: Student | null;
  onSaveDescriptor: (student: Student, descriptor: number[]) => Promise<void>;
}

export function FaceEnrollmentModal({
  open,
  onClose,
  student,
  onSaveDescriptor,
}: FaceEnrollmentModalProps) {
  const { showToast } = useToast();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [mirrored, setMirrored] = useState(true);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [loadingModels, setLoadingModels] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [capturedDescriptor, setCapturedDescriptor] = useState<number[] | null>(null);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);

  const enrollTokenRef = useRef<number>(0);

  const stopStream = useCallback(() => {
    enrollTokenRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    const myToken = enrollTokenRef.current;
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera tidak tersedia. Gunakan unggah foto siswa di bawah.');
      return;
    }
    try {
      setLoadingModels(true);
      await loadFaceModels();
      if (enrollTokenRef.current !== myToken) return;
      setLoadingModels(false);
      const stream = await acquireCameraStream(selectedDeviceId, facingMode);
      if (enrollTokenRef.current !== myToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        await attachAndPlayVideo(
          videoRef.current,
          stream,
          () => enrollTokenRef.current !== myToken
        );
      }
      if (enrollTokenRef.current !== myToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      setCameraActive(true);
      const allDevices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      if (enrollTokenRef.current === myToken) {
        setDevices(allDevices.filter((d) => d.kind === 'videoinput'));
      }
    } catch (err) {
      if (enrollTokenRef.current !== myToken) return;
      setLoadingModels(false);
      setCameraError(formatCameraErrorMessage(err));
    }
  }, [facingMode, selectedDeviceId, stopStream]);

  useEffect(() => {
    if (!open) {
      stopStream();
      setCapturedDescriptor(null);
      setPreviewDataUrl(null);
      return;
    }
    setCapturedDescriptor(null);
    setPreviewDataUrl(null);
    const timer = window.setTimeout(() => {
      startCamera();
    }, 80);
    return () => {
      window.clearTimeout(timer);
      stopStream();
    };
  }, [open, startCamera, stopStream]);

  const handleCaptureFromCamera = async () => {
    if (!videoRef.current) return;
    setCapturing(true);
    try {
      const sample = await detectSingleFace(videoRef.current);
      if (!sample) {
        showToast({
          variant: 'error',
          title: 'Wajah tidak terdeteksi',
          description: 'Pastikan wajah berada di tengah kamera dan pencahayaan cukup.',
        });
        return;
      }

      const canvas = canvasRef.current ?? document.createElement('canvas');
      const vw = videoRef.current.videoWidth || 640;
      const vh = videoRef.current.videoHeight || 480;
      canvas.width = vw;
      canvas.height = vh;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, vw, vh);
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#0f764a';
        ctx.strokeRect(sample.box.x, sample.box.y, sample.box.width, sample.box.height);
        setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.88));
      }

      setCapturedDescriptor(sample.descriptor);
      playAttendanceBeep('success');
      showToast({ variant: 'success', title: 'Sampel wajah berhasil ditangkap' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal memproses wajah',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setCapturing(false);
    }
  };

  const handleUploadPhoto = async (file: File | null) => {
    if (!file) return;
    setCapturing(true);
    const objectUrl = URL.createObjectURL(file);
    try {
      setLoadingModels(true);
      await loadFaceModels();
      setLoadingModels(false);

      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Gagal membaca berkas foto.'));
        img.src = objectUrl;
      });

      const sample = await detectSingleFace(img);
      if (!sample) {
        showToast({
          variant: 'error',
          title: 'Wajah tidak terdeteksi pada foto',
          description: 'Gunakan foto pasfoto siswa yang jelas menghadap depan.',
        });
        return;
      }

      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        ctx.lineWidth = Math.max(3, Math.round(canvas.width / 160));
        ctx.strokeStyle = '#0f764a';
        ctx.strokeRect(sample.box.x, sample.box.y, sample.box.width, sample.box.height);
        setPreviewDataUrl(canvas.toDataURL('image/jpeg', 0.88));
      }

      setCapturedDescriptor(sample.descriptor);
      playAttendanceBeep('success');
      showToast({ variant: 'success', title: 'Wajah terdeteksi & siap disimpan' });
    } catch (err) {
      setLoadingModels(false);
      showToast({
        variant: 'error',
        title: 'Gagal memproses foto siswa',
        description: err instanceof Error ? err.message : 'Format berkas tidak valid.',
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
      setCapturing(false);
    }
  };

  const handleSave = async () => {
    if (!student || !capturedDescriptor) return;
    setSaving(true);
    try {
      await onSaveDescriptor(student, capturedDescriptor);
      stopStream();
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => {
        stopStream();
        onClose();
      }}
      title={`Daftarkan Wajah — ${student?.nama_lengkap ?? ''}`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <p className="text-xs text-slate-600 dark:text-slate-300">
            Ambil foto wajah siswa lewat kamera depan/belakang atau unggah pasfoto. Sistem hanya
            menyimpan vektor fitur numerik (128 dimensi).
          </p>
        </div>

        {/* Camera Selection Bar (Front / Rear / Device / Mirror) */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/70 p-2.5">
          <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-0.5">
            <button
              type="button"
              onClick={() => {
                setPreviewDataUrl(null);
                setCapturedDescriptor(null);
                setSelectedDeviceId('');
                setFacingMode('user');
                setMirrored(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                !selectedDeviceId && facingMode === 'user'
                  ? 'bg-[#0f764a] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Kamera Depan</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPreviewDataUrl(null);
                setCapturedDescriptor(null);
                setSelectedDeviceId('');
                setFacingMode('environment');
                setMirrored(false);
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                !selectedDeviceId && facingMode === 'environment'
                  ? 'bg-[#0f764a] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Kamera Belakang</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {devices.length > 1 && (
              <select
                aria-label="Pilih perangkat kamera"
                value={selectedDeviceId}
                onChange={(e) => {
                  setPreviewDataUrl(null);
                  setCapturedDescriptor(null);
                  setSelectedDeviceId(e.target.value);
                }}
                className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-800 dark:text-slate-100"
              >
                <option value="">Kamera Otomatis</option>
                {devices.map((d, i) => (
                  <option key={d.deviceId || i} value={d.deviceId}>
                    {d.label || `Kamera ${i + 1}`}
                  </option>
                ))}
              </select>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setMirrored((v) => !v)}
              icon={<FlipHorizontal2 className="h-3.5 w-3.5" />}
            >
              {mirrored ? 'Normal' : 'Mirror'}
            </Button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-900 aspect-[4/3] flex items-center justify-center">
          {previewDataUrl && (
            <img
              src={previewDataUrl}
              alt={`Pratinjau wajah ${student?.nama_lengkap ?? 'siswa'}`}
              className="h-full w-full object-contain bg-slate-950"
            />
          )}
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''} ${
              previewDataUrl ? 'hidden' : ''
            }`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {loadingModels && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/80 text-white text-xs">
              <Sparkles className="h-5 w-5 text-emerald-400 animate-pulse" />
              <span>Memuat model pengenalan wajah...</span>
            </div>
          )}

          {cameraError && !cameraActive && !previewDataUrl && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/90 text-white px-6 text-center text-xs">
              <CameraOff className="h-7 w-7 text-amber-400" />
              <span className="max-w-sm leading-relaxed">{cameraError}</span>
              <Button
                size="sm"
                variant="outline"
                onClick={startCamera}
                icon={<Camera className="h-3.5 w-3.5" />}
              >
                Coba Aktifkan Kamera Lagi
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {previewDataUrl ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setPreviewDataUrl(null);
                  setCapturedDescriptor(null);
                  if (!cameraActive || !streamRef.current) {
                    startCamera();
                  } else if (videoRef.current && videoRef.current.paused) {
                    videoRef.current.play().catch(() => {});
                  }
                }}
              >
                Ambil Ulang
              </Button>
            ) : (
              <Button
                size="sm"
                loading={capturing}
                disabled={!cameraActive || loadingModels}
                onClick={handleCaptureFromCamera}
                icon={<Camera className="h-3.5 w-3.5" />}
              >
                Ambil Sampel Wajah
              </Button>
            )}

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                handleUploadPhoto(f);
                e.target.value = '';
              }}
            />
            <Button
              size="sm"
              variant="outline"
              loading={capturing}
              onClick={() => fileInputRef.current?.click()}
              icon={<ImageUp className="h-3.5 w-3.5" />}
            >
              Unggah Foto Siswa
            </Button>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                stopStream();
                onClose();
              }}
            >
              Batal
            </Button>
            <Button
              size="sm"
              loading={saving}
              disabled={!capturedDescriptor}
              onClick={handleSave}
              icon={<CheckCircle2 className="h-3.5 w-3.5" />}
            >
              Simpan Profil Wajah
            </Button>
          </div>
        </div>

        {capturedDescriptor && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-2 text-xs text-[#0f764a] dark:text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Vektor wajah 128 dimensi siap disimpan untuk absensi kamera otomatis.</span>
          </div>
        )}
      </div>
    </Modal>
  );
}

interface StudentBarcodeCardModalProps {
  open: boolean;
  onClose: () => void;
  student: Student | null;
  madrasahName: string;
  classLabel: string;
  onUpdateBarcodeCode: (student: Student, nextCode: string | null) => Promise<void>;
}

export function StudentBarcodeCardModal({
  open,
  onClose,
  student,
  madrasahName,
  classLabel,
  onUpdateBarcodeCode,
}: StudentBarcodeCardModalProps) {
  const { showToast } = useToast();
  const [customCode, setCustomCode] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [barcodeUrl, setBarcodeUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [downloadingCard, setDownloadingCard] = useState(false);

  const effectiveCode = useMemo(() => {
    if (!student) return '';
    return customCode.trim() || getStudentBarcodeValue(student);
  }, [student, customCode]);

  useEffect(() => {
    if (open && student) {
      setCustomCode(student.barcode_code ?? '');
    }
  }, [open, student]);

  useEffect(() => {
    if (!open || !effectiveCode) return;
    let active = true;
    generateQrDataUrl(effectiveCode, 220)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {});
    setBarcodeUrl(generateLinearBarcodeDataUrl(effectiveCode));
    return () => {
      active = false;
    };
  }, [open, effectiveCode]);

  const handleSaveCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!student) return;
    setSaving(true);
    try {
      await onUpdateBarcodeCode(student, customCode.trim() || null);
      showToast({ variant: 'success', title: 'Kode barcode siswa diperbarui' });
    } finally {
      setSaving(false);
    }
  };

  const buildCardItem = async (): Promise<AttendanceCardExportItem | null> => {
    if (!student || !effectiveCode) return null;
    const resolvedQr = qrUrl || (await generateQrDataUrl(effectiveCode, 220));
    const resolvedBar = barcodeUrl || generateLinearBarcodeDataUrl(effectiveCode);
    const nisLabel = [
      student.nis ? `NIS: ${student.nis}` : 'Tanpa NIS',
      student.nisn ? `NISN: ${student.nisn}` : '',
    ]
      .filter(Boolean)
      .join(' · ');

    return {
      madrasahName: madrasahName || 'MADRASAH IBTIDAIYAH',
      studentName: student.nama_lengkap,
      classLabel: classLabel || 'Peserta Didik Aktif',
      nisLabel,
      code: effectiveCode,
      qrDataUrl: resolvedQr,
      barcodeDataUrl: resolvedBar,
    };
  };

  const safeSlug = student
    ? student.nama_lengkap.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'siswa'
    : 'siswa';

  const handleDownloadCardPng = async () => {
    if (!student) return;
    setDownloadingCard(true);
    try {
      const card = await buildCardItem();
      if (!card) return;
      const blob = await generateAttendanceCardPngBlob(card);
      triggerBlobDownload(blob, `kartu-absensi-${safeSlug}.png`);
      showToast({ variant: 'success', title: 'Kartu absensi (.png) berhasil diunduh' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengunduh kartu absensi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setDownloadingCard(false);
    }
  };

  const handleDownloadCardPdf = async () => {
    if (!student) return;
    setDownloadingCard(true);
    try {
      const card = await buildCardItem();
      if (!card) return;
      downloadPdfFile({
        title: `Kartu Absensi — ${student.nama_lengkap}`,
        subtitle: classLabel,
        attendanceCards: [card],
        includeKop: false,
        paperSize: 'A4',
        designStyle: 'Madrasah',
      });
      showToast({ variant: 'success', title: 'Kartu absensi (.pdf) berhasil diunduh' });
    } catch (err) {
      showToast({
        variant: 'error',
        title: 'Gagal mengunduh PDF kartu absensi',
        description: err instanceof Error ? err.message : 'Terjadi kesalahan.',
      });
    } finally {
      setDownloadingCard(false);
    }
  };

  const handleDownloadQr = () => {
    if (!qrUrl || !student) return;
    try {
      const bytes = dataUrlToUint8Array(qrUrl);
      const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'image/png' });
      triggerBlobDownload(blob, `qr-${safeSlug}.png`);
    } catch {
      showToast({ variant: 'error', title: 'Gagal mengunduh gambar QR' });
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Kartu Barcode & QR — ${student?.nama_lengkap ?? ''}`}
      maxWidthClass="max-w-lg"
    >
      {student && (
        <div className="space-y-4">
          {/* Portrait Card Preview */}
          <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-xl border-2 border-[#0f764a] bg-white shadow-xs">
            <div className="border-b border-emerald-200 bg-emerald-50 px-4 py-2.5 text-center">
              <div className="text-xs font-bold tracking-wide text-[#0f764a]">
                {(madrasahName || 'MADRASAH IBTIDAIYAH').toUpperCase()}
              </div>
              <div className="text-[10px] font-semibold tracking-wider text-slate-600">
                KARTU ABSENSI PESERTA DIDIK
              </div>
            </div>

            <div className="flex flex-col items-center px-4 pt-4 pb-3 text-center">
              {qrUrl ? (
                <img
                  src={qrUrl}
                  alt={`QR Code ${student.nama_lengkap}`}
                  className="h-36 w-36 rounded-lg border border-slate-200 bg-white p-1.5"
                />
              ) : (
                <div className="flex h-36 w-36 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-400">
                  Memuat QR
                </div>
              )}

              <div className="mt-3 text-base font-bold text-slate-900 leading-snug">
                {student.nama_lengkap}
              </div>
              <div className="mt-0.5 text-xs font-medium text-slate-700">{classLabel}</div>
              <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                {student.nis ? `NIS: ${student.nis}` : 'Tanpa NIS'}
                {student.nisn ? ` · NISN: ${student.nisn}` : ''}
              </div>
              <div className="mt-1.5 text-xs font-mono font-bold text-[#0f764a]">
                {effectiveCode}
              </div>
            </div>

            <div className="mx-4 mb-3 border-t border-dashed border-slate-300 pt-2.5">
              {barcodeUrl ? (
                <div className="flex justify-center">
                  <img
                    src={barcodeUrl}
                    alt={`Barcode ${effectiveCode}`}
                    className="max-h-14 object-contain"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-center gap-1.5 text-xs text-red-600">
                  <XCircle className="h-4 w-4" />
                  <span>Kode tidak dapat dirender sebagai Code-128</span>
                </div>
              )}
            </div>
          </div>

          <form onSubmit={handleSaveCode} className="space-y-3">
            <Input
              label="Kode Barcode Kustom (Kosongkan untuk pakai kode otomatis)"
              placeholder={getStudentBarcodeValue({ ...student, barcode_code: null })}
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value)}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="gold"
                  loading={downloadingCard}
                  onClick={handleDownloadCardPng}
                  icon={<Download className="h-3.5 w-3.5" />}
                >
                  Unduh Kartu (.png)
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  loading={downloadingCard}
                  onClick={handleDownloadCardPdf}
                  icon={<Download className="h-3.5 w-3.5" />}
                >
                  Unduh Kartu (.pdf)
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={handleDownloadQr}>
                  Unduh QR
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" size="sm" variant="outline" onClick={onClose}>
                  Tutup
                </Button>
                <Button type="submit" size="sm" loading={saving}>
                  Simpan Kode
                </Button>
              </div>
            </div>
          </form>
        </div>
      )}
    </Modal>
  );
}
