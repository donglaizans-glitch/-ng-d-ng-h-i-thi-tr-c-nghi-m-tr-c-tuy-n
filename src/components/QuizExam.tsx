/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from 'react';
import { 
  Clock, 
  CheckCircle, 
  AlertCircle, 
  Bookmark, 
  ArrowLeft, 
  ArrowRight, 
  Send, 
  User, 
  Building2, 
  Info,
  HelpCircle,
  RotateCcw,
  Users,
  Sparkles
} from 'lucide-react';
import { Question, Candidate, AnswerRecord, WeekInfo } from '../types';

interface QuizExamProps {
  week: WeekInfo;
  questions: Question[];
  candidate: Candidate;
  onSubmit: (answers: AnswerRecord, timeTakenSeconds: number) => void;
  isSubmitting: boolean;
}

export const QuizExam: React.FC<QuizExamProps> = ({
  week,
  questions,
  candidate,
  onSubmit,
  isSubmitting
}) => {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<AnswerRecord>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [showSubmitModal, setShowSubmitModal] = useState<boolean>(false);
  
  // Total seconds calculation (e.g. 20 mins = 1200s)
  const totalDurationSeconds = (week.timeLimitMinutes || 20) * 60;
  const [secondsRemaining, setSecondsRemaining] = useState<number>(totalDurationSeconds);
  const [timeTakenSeconds, setTimeTakenSeconds] = useState<number>(0);

  const storageKey = `ld162_draft_${week.id}_${candidate.phoneOrId || candidate.fullName}`;

  // Restore draft state from localStorage if available
  useEffect(() => {
    try {
      const savedDraft = localStorage.getItem(storageKey);
      if (savedDraft) {
        const parsed = JSON.parse(savedDraft);
        if (parsed.answers) setAnswers(parsed.answers);
        if (parsed.flagged) setFlagged(parsed.flagged);
        if (parsed.secondsRemaining && parsed.secondsRemaining > 0) {
          setSecondsRemaining(parsed.secondsRemaining);
          setTimeTakenSeconds(totalDurationSeconds - parsed.secondsRemaining);
        }
      }
    } catch (e) {
      console.warn('Không thể đọc draft từ localStorage:', e);
    }
  }, [storageKey, totalDurationSeconds]);

  // Save draft periodically
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        answers,
        flagged,
        secondsRemaining,
        lastUpdated: Date.now()
      }));
    } catch (e) {
      // Storage error
    }
  }, [answers, flagged, secondsRemaining, storageKey]);

  // Handle countdown timer
  useEffect(() => {
    if (secondsRemaining <= 0) {
      handleFinalSubmit();
      return;
    }

    const timer = setInterval(() => {
      setSecondsRemaining(prev => {
        if (prev <= 1) {
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
      setTimeTakenSeconds(prev => prev + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [secondsRemaining]);

  const handleFinalSubmit = useCallback(() => {
    try {
      localStorage.removeItem(storageKey);
    } catch (e) {}
    setShowSubmitModal(false);
    onSubmit(answers, timeTakenSeconds);
  }, [answers, timeTakenSeconds, onSubmit, storageKey]);

  // Select an option or update prediction value
  const handleSelectOption = (value: string) => {
    const currentQ = questions[currentIndex];
    if (!currentQ) return;
    setAnswers(prev => ({
      ...prev,
      [currentQ.id]: value
    }));
  };

  // Toggle flag
  const handleToggleFlag = () => {
    const currentQ = questions[currentIndex];
    if (!currentQ) return;
    setFlagged(prev => ({
      ...prev,
      [currentQ.id]: !prev[currentQ.id]
    }));
  };

  // Current question
  const currentQ = questions[currentIndex] || questions[0];

  // Keyboard navigation shortcuts (disabled when user is in input box or modal)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (showSubmitModal) return;

      // Don't hijack keystrokes if typing inside prediction number input
      if (currentQ?.type === 'prediction' && (e.target as HTMLElement)?.tagName === 'INPUT') {
        return;
      }

      const key = e.key.toUpperCase();
      if (currentQ?.type !== 'prediction') {
        if (['A', 'B', 'C', 'D'].includes(key)) {
          handleSelectOption(key);
        } else if (key === '1') {
          handleSelectOption('A');
        } else if (key === '2') {
          handleSelectOption('B');
        } else if (key === '3') {
          handleSelectOption('C');
        } else if (key === '4') {
          handleSelectOption('D');
        }
      }

      if (e.key === 'ArrowRight' && currentIndex < questions.length - 1) {
        setCurrentIndex(prev => prev + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex(prev => prev - 1);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, questions.length, showSubmitModal, currentQ]);

  // Count answered questions (non-empty string)
  const answeredCount = Object.values(answers).filter(v => v !== undefined && String(v).trim() !== '').length;
  const totalCount = questions.length;
  const progressPercent = totalCount > 0 ? Math.round((answeredCount / totalCount) * 100) : 0;
  const unansweredCount = totalCount - answeredCount;

  // Remaining time
  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const isUrgent = secondsRemaining < 120; // Dưới 2 phút

  // Check prediction answer dynamically
  const predictionQuestion = questions.find(q => q.type === 'prediction');
  const predictionAnswer = predictionQuestion ? answers[predictionQuestion.id] : (answers[21] || answers[20]);
  const choiceCount = questions.filter(q => q.type !== 'prediction').length;

  return (
    <div className="max-w-7xl mx-auto space-y-4">
      {/* Top Sticky Bar: Timer, Candidate Info & Progress */}
      <div className="sticky top-1.5 sm:top-2 z-30 bg-[#0B2545] text-white rounded-xl shadow-xl border-2 border-amber-500/80 p-2.5 sm:p-3 md:p-4 backdrop-blur-md">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2 md:gap-3">
          {/* Candidate badge + mobile timer & submit in one compact row */}
          <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-start min-w-0">
            <div className="flex items-center gap-2 min-w-0 flex-1 md:flex-initial">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-amber-500 text-slate-950 font-bold flex items-center justify-center text-xs sm:text-sm shadow shrink-0">
                {candidate.fullName.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="text-xs md:text-sm font-bold text-amber-200 truncate">
                  {candidate.fullName}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-300 flex items-center gap-1 min-w-0">
                  <Building2 className="w-3 h-3 text-slate-400 shrink-0" />
                  <span className="truncate">{candidate.unit}</span>
                </div>
              </div>
            </div>

            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <div className={`flex items-center gap-1 px-2 py-1 rounded-lg font-mono font-bold text-xs border whitespace-nowrap ${
                isUrgent
                  ? 'bg-red-600/90 text-white border-red-400 animate-pulse'
                  : 'bg-blue-950/90 text-amber-300 border-amber-500/50'
              }`}>
                <Clock className={`w-3.5 h-3.5 shrink-0 ${isUrgent ? 'text-white' : 'text-amber-400'}`} />
                <span>{formattedTime}</span>
              </div>
              <button
                onClick={() => setShowSubmitModal(true)}
                className="bg-red-600 hover:bg-red-500 text-white font-bold text-[11px] px-2.5 py-1.5 rounded-lg flex items-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Send className="w-3 h-3 shrink-0" />
                <span>Nộp bài</span>
              </button>
            </div>
          </div>

          {/* Center: Progress Bar */}
          <div className="w-full md:max-w-xs flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px] sm:text-xs">
              <span className="text-slate-300">Tiến độ làm bài:</span>
              <span className="font-bold text-amber-300">{answeredCount}/{totalCount} câu ({progressPercent}%)</span>
            </div>
            <div className="w-full h-2 sm:h-2.5 bg-blue-950 rounded-full overflow-hidden border border-blue-900">
              <div 
                className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-300 rounded-full"
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>
          </div>

          {/* Right (Desktop): Countdown Timer & Submit Button */}
          <div className="hidden md:flex items-center gap-3 w-auto justify-end shrink-0">
            <div className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg font-mono font-bold text-lg border ${
              isUrgent
                ? 'bg-red-600/90 text-white border-red-400 animate-pulse'
                : 'bg-blue-950/90 text-amber-300 border-amber-500/50'
            }`}>
              <Clock className={`w-5 h-5 ${isUrgent ? 'text-white' : 'text-amber-400'}`} />
              <span>{formattedTime}</span>
            </div>

            <button
              onClick={() => setShowSubmitModal(true)}
              disabled={isSubmitting}
              className="flex items-center gap-2 bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 text-white font-extrabold text-sm px-5 py-2.5 rounded-lg shadow-md hover:shadow-lg transition-all border border-red-400 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{isSubmitting ? 'ĐANG NỘP...' : 'NỘP BÀI THI'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Layout: Question Area (Col 8) & Question Palette (Col 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Question Card & Navigation */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden">
            {/* Question Card Header */}
            <div className="bg-slate-50 px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className={`font-extrabold text-xs px-2.5 py-1 rounded ${
                  currentQ.type === 'prediction'
                    ? 'bg-gradient-to-r from-amber-500 to-red-600 text-slate-950 font-black'
                    : 'bg-[#0B2545] text-amber-300'
                }`}>
                  CÂU HỎI {String(currentIndex + 1).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}
                  {currentQ.type === 'prediction' && ' (CÂU DỰ ĐOÁN)'}
                </span>
              </div>
            </div>

            {/* Question Body */}
            <div className="p-4 sm:p-6 md:p-8 space-y-4 sm:space-y-6">
              <h3 className="text-[15px] sm:text-base md:text-lg font-bold text-slate-900 leading-relaxed">
                {currentQ.question}
              </h3>

              {/* CASE 1: PREDICTION QUESTION */}
              {currentQ.type === 'prediction' ? (
                <div className="space-y-4 bg-amber-50/60 p-4 sm:p-6 rounded-2xl border-2 border-amber-300">
                  <div className="max-w-md space-y-3">
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-800">
                      Số người dự đoán trả lời đúng {choiceCount}/{choiceCount} câu:
                    </label>
                    <div className="relative">
                      <Users className="w-5 h-5 text-amber-600 absolute left-3.5 top-3.5" />
                      <input
                        type="number"
                        min="1"
                        max="100000"
                        value={answers[currentQ.id] || ''}
                        onChange={(e) => handleSelectOption(e.target.value)}
                        placeholder="Ví dụ: 125"
                        className="w-full pl-11 pr-4 py-3 text-lg font-bold font-mono text-[#0B2545] border-2 border-amber-400 rounded-xl focus:ring-4 focus:ring-amber-200 focus:border-[#0B2545] outline-none bg-white shadow-inner"
                        autoFocus
                      />
                    </div>

                    {/* Quick Presets */}
                    <div className="flex items-center gap-1.5 flex-wrap text-xs pt-1">
                      <span className="text-slate-500 font-medium">Chọn nhanh:</span>
                      {[50, 100, 125, 150, 200, 250].map(val => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => handleSelectOption(String(val))}
                          className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:border-amber-500 hover:bg-amber-100 text-slate-700 font-mono font-bold transition-all cursor-pointer text-xs"
                        >
                          {val.toLocaleString('vi-VN')}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* CASE 2: STANDARD MULTIPLE CHOICE (Câu 1 - 20) */
                <div className="space-y-3">
                  {currentQ.options && (['A', 'B', 'C', 'D'] as const).map((key) => {
                    const optionText = currentQ.options?.[key];
                    if (!optionText) return null;
                    const isSelected = answers[currentQ.id] === key;

                    return (
                      <button
                        key={key}
                        onClick={() => handleSelectOption(key)}
                        className={`w-full text-left p-3 sm:p-4 rounded-xl border-2 transition-all flex items-start gap-2.5 sm:gap-4 cursor-pointer relative group ${
                          isSelected
                            ? 'bg-blue-50/80 border-[#133E87] shadow-md ring-1 ring-[#133E87]'
                            : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/60'
                        }`}
                      >
                        {/* Letter Badge */}
                        <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full font-black text-xs sm:text-sm flex items-center justify-center shrink-0 transition-all ${
                          isSelected
                            ? 'bg-[#0B2545] text-amber-300 shadow'
                            : 'bg-slate-100 text-slate-700 group-hover:bg-slate-200'
                        }`}>
                          {key}
                        </div>

                        {/* Option Text */}
                        <div className="flex-1 text-sm md:text-base font-medium text-slate-800 pt-0.5 leading-relaxed min-w-0">
                          {optionText}
                        </div>

                        {/* Selected Radio Indicator */}
                        <div className="shrink-0 pt-1">
                          <div className={`w-4 h-4 sm:w-5 sm:h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                            isSelected
                              ? 'border-[#0B2545] bg-[#0B2545]'
                              : 'border-slate-300 group-hover:border-slate-400'
                          }`}>
                            {isSelected && (
                              <div className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-amber-400"></div>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Navigation Controls */}
            <div className="bg-slate-50 px-3 sm:px-6 py-3 sm:py-4 border-t border-slate-200 flex items-center justify-between gap-2">
              <button
                onClick={() => setCurrentIndex(prev => Math.max(0, prev - 1))}
                disabled={currentIndex === 0}
                className={`flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs md:text-sm font-bold border transition-all whitespace-nowrap ${
                  currentIndex === 0
                    ? 'opacity-40 cursor-not-allowed text-slate-400 border-slate-200'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100 cursor-pointer shadow-sm'
                }`}
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span>Câu trước</span>
              </button>

              {currentIndex < totalCount - 1 ? (
                <button
                  onClick={() => setCurrentIndex(prev => Math.min(totalCount - 1, prev + 1))}
                  className="flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs md:text-sm font-bold bg-[#133E87] hover:bg-[#0B2545] text-white transition-all shadow-sm cursor-pointer whitespace-nowrap"
                >
                  <span>Câu tiếp theo</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <button
                  onClick={() => setShowSubmitModal(true)}
                  className="flex items-center gap-1 sm:gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs md:text-sm font-black bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white transition-all shadow-md cursor-pointer animate-pulse-gold whitespace-nowrap"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span>Nộp bài ngay</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Question Palette Sidebar */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-xl shadow-md border border-slate-200 overflow-hidden sticky top-24">
            <div className="bg-[#0B2545] text-white px-4 py-3 border-b-2 border-amber-500 flex items-center justify-between">
              <h4 className="font-bold text-xs uppercase tracking-wider text-amber-200">
                BẢN ĐỒ CÂU HỎI ({totalCount} CÂU)
              </h4>
              <span className="text-xs font-mono text-amber-400">
                {answeredCount}/{totalCount} ĐÃ LÀM
              </span>
            </div>

            <div className="p-3 sm:p-4 space-y-3 sm:space-y-4">
              {/* Question Grid (7 columns x 3 rows = 21 questions) */}
              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = answers[q.id] !== undefined && String(answers[q.id]).trim() !== '';
                  const isFlag = Boolean(flagged[q.id]);
                  const isPrediction = q.type === 'prediction';

                  let btnStyle = 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200';
                  if (isAnswered) {
                    btnStyle = 'bg-emerald-600 text-white border-emerald-700 shadow-sm';
                  }
                  if (isFlag) {
                    btnStyle = 'bg-amber-400 text-slate-950 border-amber-500 font-bold';
                  }
                  if (isCurrent) {
                    btnStyle += ' ring-2 ring-offset-1 ring-[#0B2545] font-black scale-105';
                  }

                  return (
                    <button
                      key={q.id}
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-9 sm:h-11 rounded-lg border text-[11px] sm:text-xs font-bold flex flex-col items-center justify-center relative transition-all cursor-pointer ${btnStyle}`}
                      title={
                        isPrediction
                          ? `Câu ${idx + 1} (Câu dự đoán số người đúng ${choiceCount}/${choiceCount} câu): ${isAnswered ? answers[q.id] + ' người' : 'Chưa nhập'}`
                          : `Câu ${idx + 1}${isAnswered ? ' - Đã chọn ' + answers[q.id] : ' - Chưa trả lời'}`
                      }
                    >
                      <span className="flex items-center gap-0.5">
                        {idx + 1}
                        {isPrediction && <span className="text-[10px] text-amber-300">★</span>}
                      </span>
                      {isAnswered && (
                        <span className="text-[9px] opacity-90 leading-none truncate max-w-[2.2rem]">
                          {isPrediction ? '✓' : answers[q.id]}
                        </span>
                      )}
                      {isFlag && (
                        <div className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full border border-white"></div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Legend */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                <div className="flex items-center gap-1.5">
                  <div className="w-3.5 h-3.5 rounded bg-slate-100 border border-slate-300"></div>
                  <span>Chưa làm ({unansweredCount})</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-amber-600">★</span>
                  <span>Câu {totalCount} (Dự đoán)</span>
                </div>
              </div>

              {/* Big Submit Button in Sidebar */}
              <div className="pt-2">
                <button
                  onClick={() => setShowSubmitModal(true)}
                  disabled={isSubmitting}
                  className="w-full py-3 px-4 rounded-xl font-black text-sm uppercase tracking-wider text-white bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer border border-red-500"
                >
                  <Send className="w-4 h-4" />
                  <span>{isSubmitting ? 'ĐANG XỬ LÝ...' : 'NỘP BÀI THI'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full max-h-[90dvh] overflow-y-auto">
            <div className="bg-[#0B2545] text-white px-4 sm:px-5 py-3.5 sm:py-4 border-b-2 border-amber-500 flex items-center justify-between">
              <h3 className="font-bold text-sm sm:text-base uppercase text-amber-200">
                XÁC NHẬN NỘP BÀI THI
              </h3>
              <button
                onClick={() => setShowSubmitModal(false)}
                className="text-slate-400 hover:text-white text-lg font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4">
              <div className="text-center">
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-2.5 sm:mb-3">
                  <Send className="w-7 h-7 sm:w-8 sm:h-8" />
                </div>
                <h4 className="font-bold text-slate-800 text-base sm:text-lg">
                  Xác nhận nộp bài?
                </h4>
              </div>

              {/* Statistics summary */}
              <div className="bg-slate-50 rounded-xl p-3.5 sm:p-4 border border-slate-200 space-y-2 text-xs sm:text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Đã hoàn thành:</span>
                  <span className="font-bold text-emerald-700">{answeredCount}/{totalCount} câu</span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-600">Câu dự đoán:</span>
                  <span className={`font-mono font-bold ${predictionAnswer ? 'text-[#0B2545]' : 'text-red-600'}`}>
                    {predictionAnswer ? `${Number(predictionAnswer).toLocaleString('vi-VN')} người` : 'Chưa nhập'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
                  <span className="text-slate-600">Thời gian còn lại:</span>
                  <span className="font-mono font-bold text-[#0B2545]">{formattedTime}</span>
                </div>
              </div>

              {(!predictionAnswer || unansweredCount > 0) && (
                <div className="bg-amber-50 border border-amber-300 text-amber-900 text-xs rounded-lg p-3 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Lưu ý trước khi nộp:</span>
                  </div>
                  {unansweredCount > 0 && (
                    <p>• Đồng chí còn <strong>{unansweredCount} câu</strong> chưa hoàn thành.</p>
                  )}
                  {!predictionAnswer && (
                    <p>• Đồng chí chưa nhập <strong>Câu {totalCount} (Dự đoán số người trả lời đúng {choiceCount} câu)</strong>!</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 sm:gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="py-2.5 px-2.5 sm:px-4 rounded-xl font-bold text-xs sm:text-sm text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-all cursor-pointer"
                >
                  Tiếp tục làm bài
                </button>

                <button
                  type="button"
                  onClick={handleFinalSubmit}
                  disabled={isSubmitting}
                  className="py-2.5 px-2.5 sm:px-4 rounded-xl font-extrabold text-xs sm:text-sm text-white bg-gradient-to-r from-red-600 to-red-700 hover:from-red-500 hover:to-red-600 shadow-md transition-all cursor-pointer border border-red-500"
                >
                  {isSubmitting ? 'Đang gửi bài...' : 'Xác nhận nộp bài'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
