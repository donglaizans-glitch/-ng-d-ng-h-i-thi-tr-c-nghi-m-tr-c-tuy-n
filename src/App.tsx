/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Lock } from 'lucide-react';
import { Header } from './components/Header';
import { RegistrationCard } from './components/RegistrationCard';
import { QuizExam } from './components/QuizExam';
import { ResultView } from './components/ResultView';
import { ExamHistory } from './components/ExamHistory';
import { GasGuideModal } from './components/GasGuideModal';
import { AdminLogin } from './components/AdminLogin';
import { AdminDashboard } from './components/AdminDashboard';
import { GoogleSheetsWebPage } from './components/GoogleSheetsWebPage';
import { WEEKS_DATA, CONTEST_CONFIG } from './data/mockData';
import { MAX_CHOICE_QUESTIONS_PER_WEEK } from './utils/adminLogic';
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
  isAdminAuthenticated,
  setAdminAuthenticated,
  applyCloudQuestionBank,
  applyCloudSheetConfig,
} from './services/gasApi';
import { testConnection } from './firebase';
import {
  subscribeQuestionBankFromCloud,
  subscribeSheetConfigFromCloud,
} from './services/cloudSync';

export default function App() {
  const [currentTab, setCurrentTab] = useState<'exam' | 'history' | 'admin'>('exam');
  const [adminSubView, setAdminSubView] = useState<'dashboard' | 'sheets'>('dashboard');
  const [adminLoggedIn, setAdminLoggedIn] = useState<boolean>(() => isAdminAuthenticated());
  const [questionsVersion, setQuestionsVersion] = useState<number>(0);
  const [selectedWeekId, setSelectedWeekId] = useState<WeekId>('Tuan_1');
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

    void testConnection();
    const unsubQuestions = subscribeQuestionBankFromCloud((bank) => {
      applyCloudQuestionBank(bank);
      setQuestionsVersion((v) => v + 1);
    });
    const unsubSheet = subscribeSheetConfigFromCloud((config) => {
      applyCloudSheetConfig(config);
      setGasUrlConfigured(Boolean(config.gasWebAppUrl));
    });

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      unsubQuestions();
      unsubSheet();
    };
  }, []);

  const currentWeek: WeekInfo = React.useMemo(() => {
    const base = WEEKS_DATA[0];
    const bankQuestions = getQuestionsForWeekSync('Tuan_1');
    const bankChoiceCount = bankQuestions.filter((q) => q.type !== 'prediction').length;
    const hasPrediction = bankQuestions.some((q) => q.type === 'prediction');
    const totalQuestions = Math.min(MAX_CHOICE_QUESTIONS_PER_WEEK, bankChoiceCount) + (hasPrediction ? 1 : 0);
    return {
      ...base,
      id: 'Tuan_1',
      title: 'Cuộc thi tìm hiểu truyền thống Lữ đoàn 162',
      theme: '1 bài thi trắc nghiệm duy nhất — thí sinh được phép thi lại nhiều lần, mọi lượt nộp bài đều được ghi nhận tự động vào Google Sheet.',
      status: 'open',
      totalQuestions,
      timeLimitMinutes: CONTEST_CONFIG.defaultTimeLimitMinutes || 20,
      bannerSubtitle: 'Đang mở cổng dự thi',
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionsVersion]);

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

  const handleRetake = () => {
    setExamStatus('ready');
    setCurrentResult(null);
  };

  return (
    <div className="min-h-[100dvh] w-full bg-slate-100 flex flex-col font-['Be_Vietnam_Pro',sans-serif] overflow-x-clip">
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
      <main className="flex-1 w-full bg-[#CBE0F5]">
        <div className="max-w-7xl w-full mx-auto px-3 py-3 sm:p-4 md:p-6 pb-10 sm:pb-14 md:pb-16">
          {currentTab === 'exam' && (
            <div className="space-y-6">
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
        </div>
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
      <footer className="bg-[#0B2545] text-slate-300 border-t-4 border-[#D4AF37] py-3.5 sm:py-4 px-3 sm:px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-xs mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2.5 sm:gap-3 text-center sm:text-left">
          <span className="text-slate-300 font-medium">
            © 2026 Lữ đoàn 162 - Vùng 4 Hải quân
          </span>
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
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium text-slate-300 hover:text-amber-300 bg-white/5 hover:bg-white/10 border border-slate-700/80 hover:border-amber-400/50 transition-colors cursor-pointer"
            title="Trang Quản trị"
          >
            <Lock className="w-3 h-3" />
            <span>Quản trị</span>
          </button>
        </div>
      </footer>
    </div>
  );
}
