import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gamepad2,
  HelpCircle,
  RefreshCw,
  Send,
  User,
  XCircle,
} from 'lucide-react';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { LoadingState } from '../components/ui/LoadingState';
import { useToast } from '../hooks/useToast';
import { collection, getDocs, query, where, addDoc, serverTimestamp, doc, updateDoc, increment } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { LearningGame, LearningGameQuestion } from '../types/database';
import { formatDateTimeId } from '../utils/format';

interface StudentPlayPageProps {
  gameCode?: string;
  onBack?: () => void;
}

export function StudentPlayPage({ gameCode: initialCode, onBack }: StudentPlayPageProps) {
  const { showToast } = useToast();
  const [codeQuery, setCodeQuery] = useState(initialCode || '');
  const [loading, setLoading] = useState(false);
  const [game, setGame] = useState<LearningGame | null>(null);
  const trueQuestionsRef = useRef<LearningGameQuestion[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Student details form
  const [namaSiswa, setNamaSiswa] = useState('');
  const [kelasSiswa, setKelasSiswa] = useState('');
  const [phase, setPhase] = useState<'register' | 'playing' | 'result'>('register');

  // Gameplay state
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number | string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [resultData, setResultData] = useState<{
    skor: number;
    jumlah_benar: number;
    jumlah_salah: number;
    showPembahasan: boolean;
  } | null>(null);

  const fetchGameByCode = useCallback(async (code: string) => {
    if (!code.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const q = query(collection(db, 'learning_games'), where('game_code', '==', code.trim().toUpperCase()));
      const snap = await getDocs(q);
      if (snap.empty) {
        setErrorMsg(`Kode permainan "${code}" tidak ditemukan atau belum dipublikasikan.`);
        setGame(null);
      } else {
        const docData = snap.docs[0];
        const g = { id: docData.id, ...docData.data() } as LearningGame;
        if (g.status_publikasi !== 'Publik') {
          setErrorMsg(`Permainan "${g.judul}" sedang ditutup atau dalam status Draft oleh guru.`);
          setGame(null);
        } else {
          trueQuestionsRef.current = g.daftar_pertanyaan || [];
          const sanitizedQuestions = (g.daftar_pertanyaan || []).map((qItem) => ({
            ...qItem,
            jawaban_benar: undefined as any,
          }));
          setGame({ ...g, daftar_pertanyaan: sanitizedQuestions });
        }
      }
    } catch (err) {
      setErrorMsg('Gagal memuat permainan dari Firestore.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialCode) {
      fetchGameByCode(initialCode);
    }
  }, [initialCode, fetchGameByCode]);

  const handleStartGame = (e: React.FormEvent) => {
    e.preventDefault();
    if (!namaSiswa.trim()) {
      showToast({ variant: 'error', title: 'Nama Wajib Diisi', description: 'Masukkan nama lengkap Anda sebelum mulai bermain.' });
      return;
    }
    if (!kelasSiswa.trim()) {
      showToast({ variant: 'error', title: 'Kelas Wajib Diisi', description: 'Masukkan kelas Anda sebelum mulai bermain.' });
      return;
    }
    if (!game || !game.daftar_pertanyaan || game.daftar_pertanyaan.length === 0) {
      showToast({ variant: 'error', title: 'Soal Belum Tersedia', description: 'Permainan ini belum memiliki daftar soal.' });
      return;
    }
    setPhase('playing');
  };

  const handleSelectAnswer = (qIdx: number, ansIdx: number | string) => {
    setSelectedAnswers((prev) => ({ ...prev, [qIdx]: ansIdx }));
  };

  const handleSubmitGame = async () => {
    if (!game) return;
    setSubmitting(true);
    try {
      let benar = 0;
      let salah = 0;
      const questions = trueQuestionsRef.current;
      
      questions.forEach((q, idx) => {
        const studentAns = selectedAnswers[idx];
        const correctAns = q.jawaban_benar;
        if (studentAns !== undefined && studentAns === correctAns) {
          benar++;
        } else {
          salah++;
        }
      });

      const totalSoal = Math.max(1, questions.length);
      const skorFinal = Math.round((benar / totalSoal) * 100);

      // Save session to Firestore
      await addDoc(collection(db, 'learning_game_sessions'), {
        game_id: game.id,
        game_code: game.game_code,
        nama_siswa: namaSiswa.trim(),
        kelas: kelasSiswa.trim(),
        jawaban_peserta: selectedAnswers,
        skor: skorFinal,
        jumlah_benar: benar,
        jumlah_salah: salah,
        status_penyelesaian: 'Selesai',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Update game stats
      const newTotal = (game.total_dimainkan || 0) + 1;
      const oldSum = (game.nilai_rata_rata || 0) * (game.total_dimainkan || 0);
      const newAvg = Math.round(((oldSum + skorFinal) / newTotal) * 10) / 10;
      await updateDoc(doc(db, 'learning_games', game.id), {
        total_dimainkan: increment(1),
        nilai_rata_rata: newAvg,
        updatedAt: serverTimestamp(),
      }).catch(() => null);

      setResultData({
        skor: skorFinal,
        jumlah_benar: benar,
        jumlah_salah: salah,
        showPembahasan: game.pengaturan_permainan?.tampilkan_pembahasan !== false,
      });
      setPhase('result');
      showToast({ variant: 'success', title: 'Hasil Permainan Tersimpan!', description: `Skor Anda: ${skorFinal}` });
    } catch (err) {
      showToast({ variant: 'error', title: 'Gagal Mengirim Hasil', description: 'Terjadi kesalahan saat menyimpan sesi permainan.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <LoadingState label="Memuat permainan interaktif SIPENA MI..." />;
  }

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-[#0b1117] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-2xl bg-white dark:bg-[#131c26] rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header Bar */}
        <div className="bg-gradient-to-r from-emerald-800 to-teal-900 p-6 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
              <Gamepad2 className="w-6 h-6 text-emerald-300" />
            </div>
            <div>
              <span className="text-[11px] uppercase tracking-wider font-semibold bg-emerald-700/60 px-2 py-0.5 rounded text-emerald-100">
                Learning Game Center Siswa MI
              </span>
              <h1 className="text-lg font-bold mt-0.5">{game ? game.judul : 'Portal Bermain Siswa'}</h1>
            </div>
          </div>
          {onBack && (
            <button
              onClick={onBack}
              className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg text-white transition-colors cursor-pointer"
            >
              Kembali ke Aplikasi
            </button>
          )}
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {!game ? (
            <div className="space-y-4">
              <div className="text-center space-y-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Masukkan Kode Permainan</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Masukkan kode unik permainan (misal: <code>MI-ABCDE</code>) yang diberikan oleh guru Anda.
                </p>
              </div>

              <div className="flex gap-2 max-w-md mx-auto">
                <Input
                  value={codeQuery}
                  onChange={(e) => setCodeQuery(e.target.value.toUpperCase())}
                  placeholder="Contoh: MI-XXXXX"
                  className="font-mono uppercase text-center text-base"
                />
                <Button onClick={() => fetchGameByCode(codeQuery)} icon={<RefreshCw className="w-4 h-4" />}>
                  Cari Game
                </Button>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-800 text-center">
                  {errorMsg}
                </div>
              )}
            </div>
          ) : phase === 'register' ? (
            <form onSubmit={handleStartGame} className="space-y-5">
              <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50 p-4 space-y-2 text-xs">
                <p className="font-bold text-emerald-900 dark:text-emerald-200 text-sm">{game.judul}</p>
                <div className="grid grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                  <p><strong>Mapel:</strong> {game.mata_pelajaran}</p>
                  <p><strong>Kelas:</strong> {game.kelas}</p>
                  <p><strong>Jenis:</strong> {game.jenis_game}</p>
                  <p><strong>Jumlah Soal:</strong> {game.daftar_pertanyaan?.length || 0} Soal</p>
                </div>
                <p className="text-slate-700 dark:text-slate-300 pt-1">
                  <strong>Tujuan Pembelajaran:</strong> {game.tujuan_pembelajaran}
                </p>
              </div>

              <div className="space-y-4 pt-2">
                <Input
                  label="Nama Lengkap Peserta Didik"
                  value={namaSiswa}
                  onChange={(e) => setNamaSiswa(e.target.value)}
                  placeholder="Masukkan nama lengkap Anda..."
                  required
                />
                <Input
                  label="Kelas (Contoh: Kelas 4A MI)"
                  value={kelasSiswa}
                  onChange={(e) => setKelasSiswa(e.target.value)}
                  placeholder="Masukkan kelas Anda..."
                  required
                />
              </div>

              <Button type="submit" className="w-full py-3" icon={<Gamepad2 className="w-4 h-4" />}>
                Mulai Mainkan Sekarang →
              </Button>
            </form>
          ) : phase === 'playing' ? (
            (() => {
              const questions = game.daftar_pertanyaan || [];
              const currentQ = questions[currentQIdx];
              const opts = currentQ?.opsi || ['Benar', 'Salah'];

              return (
                <div className="space-y-6">
                  <div className="flex items-center justify-between text-xs text-slate-500 border-b border-slate-200 dark:border-slate-800 pb-3">
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      Soal {currentQIdx + 1} dari {questions.length}
                    </span>
                    <span>Peserta: {namaSiswa} ({kelasSiswa})</span>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-5 space-y-3">
                    <p className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {currentQ.pertanyaan}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-3">
                    {opts.map((opt, optIdx) => {
                      const isSelected = selectedAnswers[currentQIdx] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() => handleSelectAnswer(currentQIdx, optIdx)}
                          className={`text-left px-5 py-3.5 rounded-xl border text-sm transition-all cursor-pointer flex items-center justify-between ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-900 dark:text-emerald-200 font-semibold shadow-sm'
                              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300'
                          }`}
                        >
                          <span>{opt}</span>
                          <span className={`w-6 h-6 rounded-full border flex items-center justify-center text-xs ${isSelected ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300'}`}>
                            {String.fromCharCode(65 + optIdx)}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-4 border-t border-slate-200 dark:border-slate-800">
                    <Button
                      variant="outline"
                      disabled={currentQIdx === 0}
                      onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
                    >
                      ← Sebelumnya
                    </Button>

                    {currentQIdx + 1 < questions.length ? (
                      <Button onClick={() => setCurrentQIdx((i) => i + 1)}>
                        Selanjutnya →
                      </Button>
                    ) : (
                      <Button
                        onClick={handleSubmitGame}
                        loading={submitting}
                        icon={<Send className="w-4 h-4" />}
                        className="bg-emerald-700 hover:bg-emerald-800 text-white"
                      >
                        Selesai &amp; Kirim Jawaban
                      </Button>
                    )}
                  </div>
                </div>
              );
            })()
          ) : (
            resultData && (
              <div className="space-y-6 text-center">
                <div className="w-16 h-16 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center mx-auto shadow-sm">
                  <Award className="w-8 h-8" />
                </div>
                <div className="space-y-1">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Selamat, {namaSiswa}!</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Hasil permainan Anda telah berhasil direkam ke sistem.</p>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                    <p className="text-xs text-slate-500">Skor Akhir</p>
                    <p className="text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">{resultData.skor}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                    <p className="text-xs text-slate-500">Jawaban Benar</p>
                    <p className="text-2xl font-bold text-teal-600 dark:text-teal-400 mt-1">{resultData.jumlah_benar}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-4">
                    <p className="text-xs text-slate-500">Jawaban Salah</p>
                    <p className="text-2xl font-bold text-red-600 dark:text-red-400 mt-1">{resultData.jumlah_salah}</p>
                  </div>
                </div>

                <div className="pt-4 flex justify-center gap-3">
                  <Button variant="outline" onClick={() => { setPhase('register'); setSelectedAnswers({}); setCurrentQIdx(0); }}>
                    Mainkan Lagi
                  </Button>
                  {onBack && (
                    <Button onClick={onBack}>
                      Selesai
                    </Button>
                  )}
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
