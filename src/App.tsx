/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Lock } from 'lucide-react';
import { Header } from './components/Header';
import { WeekTabs } from './components/WeekTabs';
import { RegistrationCard } from './components/RegistrationCard';
import { QuizExam } from './components/QuizExam';
import { ResultView } from './components/ResultView';
import { ExamHistory } from './components/ExamHistory';
import { GasGuideModal } from './components/GasGuideModal';
import { AdminLogin } from './components/AdminLogin';
import { AdminDashboard } from './components/AdminDashboard';
import { GoogleSheetsWebPage } from './components/GoogleSheetsWebPage';
import { WEEKS_DATA, CONTEST_CONFIG } from './data/mockData';
import { 
  WeekId, 
  WeekInfo, 
  Candidate, 
  Question, 
  AnswerRecord, 
  SubmissionResult 
} from './types';
import { 
  fetchQuestions, 
  submitQuizAnswers, 
  getGasWebAppUrl,
  getQuestionsForWeekSync,
  getActiveContestMonth,
  isAdminAuthenticated,
  setAdminAuthenticated
} from './services/gasApi';
import { buildMonthlyWeeks, getDefaultSelectedWeekId } from './utils/adminLogic';

export default function App() {
  const [currentTab, setCurrentTab] = useState<'exam' | 'history' | 'admin'>('exam');
  const [adminSubView, setAdminSubView] = useState<'dashboard' | 'sheets'>('dashboard');
  const [adminLoggedIn, setAdminLoggedIn] = useState<boolean>(() => isAdminAuthenticated());
  const [questionsVersion, setQuestionsVersion] = useState<number>(0);
  const [selectedWeekId, setSelectedWeekId] = useState<WeekId>(() =>
    getDefaultSelectedWeekId(buildMonthlyWeeks(WEEKS_DATA, getActiveContestMonth()))
  );
  const [examStatus, setExamStatus] = useState<'ready' | 'taking' | 'result'>('ready');
  
  const [currentCandidate, setCurrentCandidate] = useState<Candidate | null>(null);
  const [currentQuestions, setCurrentQuestions] = useState<Question[]>([]);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [currentResult, setCurrentResult] = useState<SubmissionResult | null>(null);
  
  const [isGasModalOpen, setIsGasModalOpen] = useState<boolean>(false);
  const [gasUrlConfigured, setGasUrlConfigured] = useState<boolean>(false);

  useEffect(() => {
    setGasUrlConfigured(Boolean(getGasWebAppUrl()));
    setAdminLoggedIn(isAdminAuthenticated());

    // Phím tắt bí mật dành riêng cho Quản trị viên (Ctrl + Shift + S) để mở bảng cài đặt nếu cần
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === 'S' || e.key === 's')) {
        e.preventDefault();
        setIsGasModalOpen(prev => !prev);
      }
    };

    // Kiểm tra URL nếu có tham số ?admin=gas hoặc ?view=admin
    if (typeof window !== 'undefined') {
      if (window.location.search.includes('admin=gas')) {
        setIsGasModalOpen(true);
      }
      if (window.location.hash === '#admin-sheets') {
        setCurrentTab('admin');
        setAdminSubView('sheets');
      } else if (window.location.search.includes('view=admin') || window.location.hash === '#admin') {
        setCurrentTab('admin');
        setAdminSubView('dashboard');
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const weeksWithCounts: WeekInfo[] = React.useMemo(() => {
    const counts: Partial<Record<WeekId, number>> = {};
    WEEKS_DATA.forEach((w) => {
      counts[w.id] = getQuestionsForWeekSync(w.id).length;
    });
    return buildMonthlyWeeks(WEEKS_DATA, getActiveContestMonth(), counts);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionsVersion]);

  const currentWeek = weeksWithCounts.find(w => w.id === selectedWeekId) || weeksWithCounts[0];

  const handleOpenAdmin = () => {
    setAdminAuthenticated(false);
    setAdminLoggedIn(false);
    setCurrentTab('admin');
    setAdminSubView('dashboard');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenGoogleSheetsPage = () => {
    setCurrentTab('admin');
    setAdminSubView('sheets');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#admin-sheets');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBackToAdminDashboard = () => {
    setAdminSubView('dashboard');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '#admin');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleExitAdmin = () => {
    setCurrentTab('exam');
    setAdminSubView('dashboard');
    if (typeof window !== 'undefined' && (window.location.hash === '#admin' || window.location.hash === '#admin-sheets')) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  };

  // Bắt đầu làm bài thi
  const handleStartExam = async (candidate: Candidate) => {
    setIsLoadingQuestions(true);
    setCurrentCandidate(candidate);

    try {
      const { questions } = await fetchQuestions(selectedWeekId);
      setCurrentQuestions(questions);
      setExamStatus('taking');
    } catch (e) {
      console.error('Lỗi chuẩn bị đề thi:', e);
    } finally {
      setIsLoadingQuestions(false);
    }
  };

  // Nộp bài thi
  const handleSubmitExam = async (answers: AnswerRecord, timeTakenSeconds: number) => {
    if (!currentCandidate) return;
    setIsSubmitting(true);

    try {
      const result = await submitQuizAnswers({
        weekId: selectedWeekId,
        candidate: currentCandidate,
        answers,
        timeTakenSeconds,
        questions: currentQuestions
      });

      setCurrentResult(result);
      setExamStatus('result');
    } catch (e) {
      console.error('Lỗi nộp bài thi:', e);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Thi lại
  const handleRetake = () => {
    setExamStatus('ready');
    setCurrentResult(null);
  };

  // Chuyển tuần
  const handleSelectWeek = (weekId: WeekId) => {
    if (examStatus === 'taking') {
      if (!window.confirm('Đồng chí đang trong quá trình làm bài thi. Chuyển tuần khác sẽ hủy bài thi hiện tại. Đồng chí có chắc chắn?')) {
        return;
      }
    }
    setSelectedWeekId(weekId);
    setExamStatus('ready');
    setCurrentResult(null);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col font-['Be_Vietnam_Pro',sans-serif]">
      {/* Official Header */}
      <Header
        currentTab={currentTab}
        onSelectTab={(tab) => {
          if (examStatus === 'taking') {
            if (!window.confirm('Đồng chí đang làm bài thi. Rời trang sẽ làm gián đoạn thời gian làm bài!')) {
              return;
            }
          }
          if (typeof window !== 'undefined' && (window.location.hash === '#admin' || window.location.hash === '#admin-sheets') && tab !== 'admin') {
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
          }
          setCurrentTab(tab);
        }}
        isExamInProgress={examStatus === 'taking'}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 md:p-6 pb-16">
        {currentTab === 'exam' && (
          <div className="space-y-6">
            {/* Week navigation (only when not actively in exam) */}
            {examStatus !== 'taking' && (
              <WeekTabs
                weeks={weeksWithCounts}
                selectedWeekId={selectedWeekId}
                onSelectWeek={handleSelectWeek}
                disabled={false}
              />
            )}

            {/* Sub-view: Ready / Register */}
            {examStatus === 'ready' && (
              <RegistrationCard
                week={currentWeek}
                onStartExam={handleStartExam}
                isLoadingQuestions={isLoadingQuestions}
              />
            )}

            {/* Sub-view: Taking exam */}
            {examStatus === 'taking' && currentCandidate && (
              <QuizExam
                week={currentWeek}
                questions={currentQuestions}
                candidate={currentCandidate}
                onSubmit={handleSubmitExam}
                isSubmitting={isSubmitting}
              />
            )}

            {/* Sub-view: Result & Certificate */}
            {examStatus === 'result' && currentResult && (
              <ResultView
                result={currentResult}
                onRetake={handleRetake}
                onViewHistory={() => setCurrentTab('history')}
                onSwitchWeek={() => {
                  setExamStatus('ready');
                  setCurrentResult(null);
                }}
              />
            )}
          </div>
        )}

        {currentTab === 'history' && (
          <ExamHistory
            onSelectResult={(res) => {
              setCurrentResult(res);
              setSelectedWeekId(res.weekId);
              setExamStatus('result');
              setCurrentTab('exam');
            }}
            onGoToContest={() => {
              setCurrentTab('exam');
              setExamStatus('ready');
            }}
          />
        )}

        {currentTab === 'admin' && (
          adminLoggedIn ? (
            adminSubView === 'sheets' ? (
              <GoogleSheetsWebPage
                onBackToAdmin={handleBackToAdminDashboard}
                onOpenGasModal={() => setIsGasModalOpen(true)}
              />
            ) : (
              <AdminDashboard
                onLogout={() => {
                  setAdminLoggedIn(false);
                  setAdminSubView('dashboard');
                }}
                onBackToExam={handleExitAdmin}
                onOpenGasModal={() => setIsGasModalOpen(true)}
                onOpenGoogleSheetsPage={handleOpenGoogleSheetsPage}
                onQuestionsChanged={() => setQuestionsVersion((v) => v + 1)}
              />
            )
          ) : (
            <AdminLogin
              onLoginSuccess={() => setAdminLoggedIn(true)}
              onBackToExam={handleExitAdmin}
            />
          )
        )}
      </main>

      {/* Google Apps Script Integration Modal */}
      <GasGuideModal
        isOpen={isGasModalOpen}
        onClose={() => setIsGasModalOpen(false)}
        onSaved={() => {
          setGasUrlConfigured(Boolean(getGasWebAppUrl()));
        }}
      />

      {/* Official Institutional Footer */}
      <footer className="bg-[#0B2545] text-slate-300 border-t-4 border-[#D4AF37] py-6 px-4 text-xs mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4 text-center md:text-left">
          <div className="space-y-1">
            <div className="font-bold text-amber-300 uppercase tracking-wider text-sm">
              {CONTEST_CONFIG.title}
            </div>
            <p className="text-amber-200/90 font-medium">
              Cơ quan chỉ đạo: Bộ Tư lệnh Vùng 4 Hải quân • Đơn vị tổ chức: Lữ đoàn 162 ("Lữ đoàn Thép")
            </p>
            <p className="text-slate-400 text-[11px]">
              Khẩu hiệu: <strong className="text-amber-300">"{CONTEST_CONFIG.traditionMotto}"</strong>
            </p>
            <p className="text-slate-500 text-[11px]">
              Dữ liệu bài thi được đồng bộ tự động và bảo mật về hệ thống lưu trữ của Ban Quản trị.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3">
            <span className="text-slate-400 font-mono">Bản quyền © 2026 Lữ đoàn 162 - Vùng 4 Hải quân</span>
            <button
              type="button"
              onClick={() => {
                if (examStatus === 'taking') {
                  if (!window.confirm('Đồng chí đang làm bài thi. Rời trang sẽ làm gián đoạn thời gian làm bài!')) {
                    return;
                  }
                }
                handleOpenAdmin();
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-slate-400 hover:text-amber-300 bg-white/5 hover:bg-white/10 border border-slate-700/80 hover:border-amber-400/50 transition-colors cursor-pointer"
              title="Trang Quản trị"
            >
              <Lock className="w-3 h-3" />
              <span>Quản trị</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
