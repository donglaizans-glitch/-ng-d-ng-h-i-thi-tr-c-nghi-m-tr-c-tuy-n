/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  RefreshCw,
  RotateCcw,
  Upload,
  Users,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Question, WeekId } from '../types';
import { WEEKS_DATA } from '../data/mockData';
import {
  ContestMonthConfig,
  MAX_CHOICE_QUESTIONS_PER_WEEK,
  formatMonthYearLabel,
  getCurrentContestMonth,
  getMonthKey,
  getNextContestMonth,
} from '../utils/adminLogic';
import {
  getActiveContestMonth,
  getAvailableContestMonths,
  getGoogleSheetUrl,
  getGasWebAppUrl,
  getQuestionsForWeekSync,
  MonthlyQuestionBank,
  replaceWeekQuestionsBatch,
  resetWeekQuestionsToDefault,
  setAdminAuthenticated,
  setStoredAdminPassword,
  startNewMonthQuestionCycle,
  switchActiveContestMonth,
  syncWeekQuestionsToGas,
} from '../services/gasApi';
import {
  LoadedWorkbook,
  ParsedExcelResult,
  downloadQuestionTemplateXlsx,
  findMatchingSheetName,
  loadExcelWorkbook,
  parseQuestionsFromWorkbookSheet,
} from '../utils/excelQuestions';

interface AdminDashboardProps {
  onLogout: () => void;
  onBackToExam: () => void;
  onOpenGasModal: () => void;
  onOpenGoogleSheetsPage: () => void;
  onQuestionsChanged: () => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onLogout,
  onBackToExam,
  onOpenGasModal,
  onOpenGoogleSheetsPage,
  onQuestionsChanged,
}) => {
  const [viewMode, setViewMode] = useState<'hub' | 'import'>('hub');

  // Month & week selection
  const [activeMonth, setActiveMonth] = useState<ContestMonthConfig>(() =>
    getActiveContestMonth()
  );
  const [availableMonths, setAvailableMonths] = useState<MonthlyQuestionBank[]>(() =>
    getAvailableContestMonths()
  );
  const [targetMonth, setTargetMonth] = useState<ContestMonthConfig>(() => {
    const months = getAvailableContestMonths();
    const latest = months[months.length - 1] || getActiveContestMonth();
    return getNextContestMonth({ month: latest.month, year: latest.year });
  });
  const [confirmNewMonthOpen, setConfirmNewMonthOpen] = useState<boolean>(false);

  const [selectedWeekId, setSelectedWeekId] = useState<WeekId>('Tuan_1');
  const [weekQuestions, setWeekQuestions] = useState<Question[]>([]);
  const [showCurrentQuestions, setShowCurrentQuestions] = useState<boolean>(false);

  // Excel import state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [loadedWorkbook, setLoadedWorkbook] = useState<LoadedWorkbook | null>(null);
  const [selectedSheetName, setSelectedSheetName] = useState<string>('');
  const [parsedResult, setParsedResult] = useState<ParsedExcelResult | null>(null);
  const [importError, setImportError] = useState<string>('');
  const [importSuccess, setImportSuccess] = useState<string>('');
  const [isSyncingQuestions, setIsSyncingQuestions] = useState<boolean>(false);

  // Change password modal
  const [showPasswordModal, setShowPasswordModal] = useState<boolean>(false);
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const hasSheetLink = Boolean(getGasWebAppUrl() || getGoogleSheetUrl());

  const refreshWeekData = (wId: WeekId) => {
    setWeekQuestions(getQuestionsForWeekSync(wId));
    setAvailableMonths(getAvailableContestMonths());
  };

  useEffect(() => {
    refreshWeekData(selectedWeekId);
  }, [selectedWeekId]);

  const formatWeekLabel = (wId: string) => wId.replace('Tuan_', 'Tuần ');

  const handleSelectWeek = (wId: WeekId) => {
    setSelectedWeekId(wId);
    setImportError('');
    setImportSuccess('');

    if (loadedWorkbook) {
      const matched = findMatchingSheetName(loadedWorkbook.sheetNames, wId);
      setSelectedSheetName(matched);
      try {
        const parsed = parseQuestionsFromWorkbookSheet(loadedWorkbook, matched, wId);
        setParsedResult(parsed);
      } catch (err: any) {
        setImportError(err?.message || 'Không thể đọc trang tính Excel.');
        setParsedResult(null);
      }
    }
  };

  const handleSwitchMonth = (monthKey: string) => {
    const found = availableMonths.find((m) => getMonthKey(m) === monthKey);
    if (!found) return;
    const config = { month: found.month, year: found.year };
    switchActiveContestMonth(config);
    setActiveMonth(config);
    setImportError('');
    setImportSuccess('');
    refreshWeekData(selectedWeekId);
    onQuestionsChanged();
  };

  const handleConfirmNewMonth = () => {
    startNewMonthQuestionCycle(targetMonth);
    setActiveMonth(targetMonth);
    setTargetMonth(getNextContestMonth(targetMonth));
    setConfirmNewMonthOpen(false);
    setImportError('');
    setImportSuccess(`Đã chuyển sang ${formatMonthYearLabel(targetMonth)}.`);
    refreshWeekData(selectedWeekId);
    onQuestionsChanged();
  };

  const processExcelFile = async (file: File) => {
    setImportError('');
    setImportSuccess('');

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!['xlsx', 'xls', 'csv'].includes(ext)) {
      setImportError('Vui lòng chọn file Excel định dạng .xlsx, .xls hoặc .csv.');
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const loaded = loadExcelWorkbook(file.name, buffer);
      const matchedSheet = findMatchingSheetName(loaded.sheetNames, selectedWeekId);
      const parsed = parseQuestionsFromWorkbookSheet(loaded, matchedSheet, selectedWeekId);

      setLoadedWorkbook(loaded);
      setSelectedSheetName(matchedSheet);
      setParsedResult(parsed);

      if (parsed.validInputs.length === 0) {
        setImportError(
          'Không tìm thấy câu hỏi hợp lệ nào trong file. Hãy kiểm tra lại các cột: CauHoi, DapAnA, DapAnB, DapAnC, DapAnD, DapAnDung.'
        );
      }
    } catch (err: any) {
      setLoadedWorkbook(null);
      setParsedResult(null);
      setImportError(err?.message || 'Không thể đọc file Excel. Vui lòng kiểm tra lại định dạng file.');
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processExcelFile(file);
    }
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processExcelFile(file);
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!loadedWorkbook) return;
    setSelectedSheetName(sheetName);
    setImportError('');
    setImportSuccess('');
    try {
      const parsed = parseQuestionsFromWorkbookSheet(loadedWorkbook, sheetName, selectedWeekId);
      setParsedResult(parsed);
      if (parsed.validInputs.length === 0) {
        setImportError('Trang tính này không có câu hỏi hợp lệ.');
      }
    } catch (err: any) {
      setImportError(err?.message || 'Không thể đọc trang tính đã chọn.');
      setParsedResult(null);
    }
  };

  const handleClearFile = () => {
    setLoadedWorkbook(null);
    setSelectedSheetName('');
    setParsedResult(null);
    setImportError('');
    setImportSuccess('');
  };

  const pushQuestionsToGoogleSheet = async (wId: WeekId, questionsList: Question[]) => {
    setIsSyncingQuestions(true);
    try {
      const res = await syncWeekQuestionsToGas(wId, questionsList);
      return res;
    } finally {
      setIsSyncingQuestions(false);
    }
  };

  const handleManualSyncQuestions = async () => {
    if (!getGasWebAppUrl()) {
      setImportError('Chưa gắn URL Web App Google Apps Script. Hãy bấm "Liên kết Sheet" ở góc trên để cài đặt.');
      return;
    }
    setImportError('');
    setImportSuccess('');
    const current = getQuestionsForWeekSync(selectedWeekId);
    const res = await pushQuestionsToGoogleSheet(selectedWeekId, current);
    if (res.success) {
      setImportSuccess(res.message);
    } else {
      setImportError(res.message);
    }
  };

  const handleApplyImportedQuestions = async () => {
    if (!parsedResult || parsedResult.validInputs.length === 0) {
      setImportError('Chưa có câu hỏi hợp lệ để cập nhật.');
      return;
    }

    const { savedCount, updatedPrediction } = replaceWeekQuestionsBatch(
      selectedWeekId,
      parsedResult.validInputs,
      parsedResult.predictionText
    );

    const updatedList = getQuestionsForWeekSync(selectedWeekId);
    refreshWeekData(selectedWeekId);
    onQuestionsChanged();
    setImportError('');

    const baseMsg = `Đã cập nhật thành công ${savedCount} câu hỏi trắc nghiệm${
      updatedPrediction ? ' và câu dự đoán' : ''
    } cho ${formatWeekLabel(selectedWeekId)} (${formatMonthYearLabel(activeMonth)}) từ file "${
      loadedWorkbook?.fileName || 'Excel'
    }".`;

    setLoadedWorkbook(null);
    setSelectedSheetName('');
    setParsedResult(null);

    if (getGasWebAppUrl()) {
      const syncRes = await pushQuestionsToGoogleSheet(selectedWeekId, updatedList);
      if (syncRes.success) {
        setImportSuccess(`${baseMsg} Đồng bộ Google Sheet: ${syncRes.message}`);
      } else {
        setImportSuccess(baseMsg);
        setImportError(`Đã lưu trên web nhưng chưa đồng bộ được lên tab ${selectedWeekId} của Google Sheet: ${syncRes.message}`);
      }
    } else {
      setImportSuccess(baseMsg);
    }
  };

  const handleResetWeekToDefault = () => {
    if (
      !window.confirm(
        `Khôi phục bộ câu hỏi mặc định ban đầu cho ${formatWeekLabel(selectedWeekId)} (${formatMonthYearLabel(activeMonth)})?`
      )
    ) {
      return;
    }
    resetWeekQuestionsToDefault(selectedWeekId);
    refreshWeekData(selectedWeekId);
    onQuestionsChanged();
    setImportSuccess(
      `Đã khôi phục bộ câu hỏi mặc định cho ${formatWeekLabel(selectedWeekId)}.`
    );
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPasswordInput.length < 4) {
      setPasswordFeedback({ type: 'err', text: 'Mật khẩu mới cần tối thiểu 4 ký tự.' });
      return;
    }
    if (newPasswordInput !== confirmPasswordInput) {
      setPasswordFeedback({ type: 'err', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setStoredAdminPassword(newPasswordInput);
    setPasswordFeedback({ type: 'ok', text: 'Đã cập nhật mật khẩu quản trị thành công!' });
    setNewPasswordInput('');
    setConfirmPasswordInput('');
  };

  const handleLogoutClick = () => {
    setAdminAuthenticated(false);
    onLogout();
  };

  const currentChoiceQuestions = weekQuestions.filter((q) => q.type !== 'prediction');
  const getWeekChoiceCount = (wId: WeekId) =>
    getQuestionsForWeekSync(wId).filter((q) => q.type !== 'prediction').length;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Slim Utility Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          {viewMode === 'import' ? (
            <button
              type="button"
              onClick={() => {
                setViewMode('hub');
                setImportError('');
                setImportSuccess('');
              }}
              className="inline-flex items-center gap-1.5 font-semibold text-[#133E87] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToExam}
              className="inline-flex items-center gap-1.5 font-semibold text-[#133E87] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Trang thi</span>
            </button>
          )}
          <span className="text-slate-300">/</span>
          <span className="font-semibold text-slate-700">
            {viewMode === 'hub' ? 'Quản trị' : 'Thêm câu hỏi từ Excel'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenGasModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
            <span>Liên kết Sheet</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setPasswordFeedback(null);
              setShowPasswordModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-300 transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#133E87]" />
            <span>Đổi mật khẩu</span>
          </button>

          <button
            type="button"
            onClick={handleLogoutClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-red-600 hover:bg-red-700 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </div>

      {/* VIEW 1: MINIMAL 2-FRAME ADMIN HUB */}
      {viewMode === 'hub' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-8 md:py-14">
          {/* Frame 1: Kết quả thi -> Chuyển tới trang Google Sheet */}
          <button
            type="button"
            onClick={onOpenGoogleSheetsPage}
            className="group text-left bg-[#0B2545] hover:bg-[#10325c] text-white rounded-2xl p-8 md:p-10 shadow-lg hover:shadow-xl border-2 border-[#0B2545] hover:border-amber-400 transition-all cursor-pointer flex flex-col items-start gap-5 min-h-[210px] justify-center"
          >
            <div className="w-14 h-14 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform">
              <Users className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold text-amber-300 tracking-tight">
                Kết quả thi
              </h2>
              <p className="text-sm text-slate-200 leading-relaxed">
                {hasSheetLink
                  ? 'Tự động chuyển tới trang Google Sheet đã liên kết để xem và tải báo cáo.'
                  : 'Mở trang tổng hợp Google Sheet để xem kết quả và cấu hình liên kết.'}
              </p>
            </div>
          </button>

          {/* Frame 2: Thêm câu hỏi -> Nhập 20 câu từ file Excel */}
          <button
            type="button"
            onClick={() => setViewMode('import')}
            className="group text-left bg-white hover:bg-slate-50 text-[#0B2545] rounded-2xl p-8 md:p-10 shadow-md hover:shadow-xl border-2 border-slate-200 hover:border-[#133E87] transition-all cursor-pointer flex flex-col items-start gap-5 min-h-[210px] justify-center"
          >
            <div className="w-14 h-14 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center text-[#133E87] group-hover:scale-105 transition-transform">
              <BookOpen className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold text-[#0B2545] tracking-tight">
                Thêm câu hỏi
              </h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                Nhập 20 câu hỏi mới của tuần từ file Excel đã làm sẵn theo mẫu.
              </p>
            </div>
          </button>
        </div>
      )}

      {/* VIEW 2: EXCEL QUESTION IMPORT */}
      {viewMode === 'import' && (
        <div className="space-y-5">
          {/* Month & Week Selector */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 md:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Calendar className="w-5 h-5 text-[#133E87] shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#0B2545]">
                    Nhập 20 câu hỏi từ file Excel
                  </h2>
                  <p className="text-xs text-slate-500">
                    Đợt thi: <strong>{formatMonthYearLabel(activeMonth)}</strong> — chọn đúng tuần cần cập nhật trước khi tải file lên.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Chọn đợt thi tháng"
                  value={getMonthKey(activeMonth)}
                  onChange={(e) => handleSwitchMonth(e.target.value)}
                  className="px-2.5 py-1.5 text-xs font-bold border border-slate-300 rounded-lg bg-slate-50 text-[#0B2545]"
                >
                  {availableMonths.map((m) => {
                    const key = getMonthKey(m);
                    const isDef = key === getMonthKey(getCurrentContestMonth());
                    return (
                      <option key={key} value={key}>
                        {formatMonthYearLabel(m)} {isDef ? '(Tháng hiện tại)' : ''}
                      </option>
                    );
                  })}
                </select>

                <button
                  type="button"
                  onClick={() => setConfirmNewMonthOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-amber-200 bg-[#0B2545] hover:bg-[#133E87] transition-colors cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Sang tháng mới</span>
                </button>
              </div>
            </div>

            {confirmNewMonthOpen && (
              <div className="bg-amber-50 border border-amber-300 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-amber-950">
                  <span>Tạo bộ đề mới cho:</span>
                  <select
                    aria-label="Chọn tháng mới"
                    value={targetMonth.month}
                    onChange={(e) =>
                      setTargetMonth((prev) => ({ ...prev, month: Number(e.target.value) }))
                    }
                    className="px-2 py-1 border border-amber-300 rounded bg-white font-semibold"
                  >
                    {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                      <option key={m} value={m}>
                        Tháng {String(m).padStart(2, '0')}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Chọn năm mới"
                    value={targetMonth.year}
                    onChange={(e) =>
                      setTargetMonth((prev) => ({ ...prev, year: Number(e.target.value) }))
                    }
                    className="px-2 py-1 border border-amber-300 rounded bg-white font-semibold"
                  >
                    {[2026, 2027, 2028, 2029, 2030].map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmNewMonthOpen(false)}
                    className="px-3 py-1.5 rounded-lg font-semibold text-slate-700 bg-white border border-slate-300 cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="button"
                    onClick={handleConfirmNewMonth}
                    className="px-3 py-1.5 rounded-lg font-bold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer"
                  >
                    Xác nhận
                  </button>
                </div>
              </div>
            )}

            {/* Week Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100">
              {WEEKS_DATA.map((w) => {
                const count = getWeekChoiceCount(w.id);
                const active = selectedWeekId === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => handleSelectWeek(w.id)}
                    className={`px-3 py-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#0B2545] text-amber-300 border-[#0B2545] shadow-sm'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="text-sm font-bold">Tuần {w.weekNumber}</div>
                    <div
                      className={`text-[11px] font-mono ${
                        active ? 'text-amber-100/90' : 'text-slate-500'
                      }`}
                    >
                      Hiện có {count}/{MAX_CHOICE_QUESTIONS_PER_WEEK} câu
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Feedback Banners */}
          {importError && (
            <div
              role="alert"
              className="bg-red-50 border border-red-300 text-red-800 text-xs md:text-sm rounded-xl p-4 flex items-start gap-2.5"
            >
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>{importError}</span>
            </div>
          )}

          {importSuccess && (
            <div
              role="status"
              className="bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs md:text-sm rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{importSuccess}</span>
              </div>
              <button
                type="button"
                onClick={onBackToExam}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                Về trang thi
              </button>
            </div>
          )}

          {/* Upload Zone */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-[#0B2545]">
                  Tải file Excel cho {formatWeekLabel(selectedWeekId)} ({formatMonthYearLabel(activeMonth)})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Hỗ trợ <strong>.xlsx, .xls, .csv</strong> theo form chuẩn: <code>ID, CauHoi, DapAnA, DapAnB, DapAnC, DapAnD, DapAnDung, GiaiThich</code>.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleManualSyncQuestions()}
                  disabled={isSyncingQuestions}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingQuestions ? 'animate-spin' : ''}`} />
                  <span>
                    {isSyncingQuestions
                      ? 'Đang đẩy lên Sheet...'
                      : `Đồng bộ ${currentChoiceQuestions.length} câu lên ${selectedWeekId}`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadQuestionTemplateXlsx(selectedWeekId, weekQuestions)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#133E87] bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>Tải file Excel mẫu (.xlsx)</span>
                </button>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileInputChange}
              className="hidden"
            />

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center transition-all cursor-pointer ${
                isDragging
                  ? 'border-[#133E87] bg-blue-50'
                  : 'border-slate-300 hover:border-[#133E87] hover:bg-slate-50'
              }`}
            >
              <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto mb-3">
                <Upload className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-slate-800">
                {loadedWorkbook
                  ? `Đã chọn: ${loadedWorkbook.fileName}`
                  : 'Nhấn để chọn file Excel hoặc kéo thả vào đây'}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Hệ thống tự đọc 20 câu hỏi trắc nghiệm từ file (tự chọn sheet {selectedWeekId} nếu có nhiều sheet).
              </div>
            </div>

            {/* Multi-sheet picker */}
            {loadedWorkbook && loadedWorkbook.sheetNames.length > 1 && (
              <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                <label htmlFor="excel-sheet-select" className="font-semibold text-slate-700">
                  Chọn trang tính (sheet) trong file:
                </label>
                <select
                  id="excel-sheet-select"
                  value={selectedSheetName}
                  onChange={(e) => handleSheetChange(e.target.value)}
                  className="px-2.5 py-1.5 rounded border border-slate-300 bg-white font-bold text-[#0B2545]"
                >
                  {loadedWorkbook.sheetNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Preview Parsed Questions */}
            {parsedResult && (
              <div className="space-y-4 pt-2 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#0B2545]">
                      Xem trước ({parsedResult.validInputs.length} câu hợp lệ
                      {parsedResult.invalidCount > 0 ? `, ${parsedResult.invalidCount} dòng lỗi` : ''}
                      )
                    </span>
                    {parsedResult.truncatedFromCount && (
                      <span className="text-amber-700 font-medium">
                        · File có {parsedResult.truncatedFromCount} câu hợp lệ, chỉ lấy 20 câu đầu tiên.
                      </span>
                    )}
                    {parsedResult.predictionText && (
                      <span className="text-emerald-700 font-medium">
                        · Có kèm câu dự đoán.
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearFile}
                      className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 cursor-pointer"
                    >
                      Chọn file khác
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyImportedQuestions}
                      disabled={parsedResult.validInputs.length === 0}
                      className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      Cập nhật {parsedResult.validInputs.length} câu vào {formatWeekLabel(selectedWeekId)}
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-[420px] overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 sticky top-0">
                      <tr className="text-slate-600 font-bold">
                        <th className="py-2.5 px-3 w-12">STT</th>
                        <th className="py-2.5 px-3 min-w-[240px]">Nội dung câu hỏi</th>
                        <th className="py-2.5 px-3 min-w-[200px]">Các phương án A / B / C / D</th>
                        <th className="py-2.5 px-3 text-center w-20">Đáp án</th>
                        <th className="py-2.5 px-3 w-36">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {parsedResult.rows.map((row, idx) => (
                        <tr
                          key={`${row.rowNumber}-${idx}`}
                          className={row.error ? 'bg-red-50/70' : 'hover:bg-slate-50'}
                        >
                          <td className="py-2.5 px-3 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">
                            {row.question || <span className="text-red-500 italic">(Trống)</span>}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 space-y-0.5">
                            <div><strong>A.</strong> {row.optionA || '—'}</div>
                            <div><strong>B.</strong> {row.optionB || '—'}</div>
                            <div><strong>C.</strong> {row.optionC || '—'}</div>
                            <div><strong>D.</strong> {row.optionD || '—'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-center font-mono font-bold text-[#0B2545]">
                            {row.correctOption || '—'}
                          </td>
                          <td className="py-2.5 px-3">
                            {row.error ? (
                              <span className="text-red-700 font-semibold">{row.error}</span>
                            ) : (
                              <span className="text-emerald-700 font-semibold">Hợp lệ</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Current Week Questions Preview */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCurrentQuestions((prev) => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="text-sm font-bold text-[#0B2545]">
                Xem bộ câu hỏi hiện tại của {formatWeekLabel(selectedWeekId)} ({currentChoiceQuestions.length}/{MAX_CHOICE_QUESTIONS_PER_WEEK} câu trắc nghiệm)
              </div>
              {showCurrentQuestions ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showCurrentQuestions && (
              <div className="border-t border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => void handleManualSyncQuestions()}
                    disabled={isSyncingQuestions}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingQuestions ? 'animate-spin' : ''}`} />
                    <span>
                      {isSyncingQuestions
                        ? 'Đang đẩy lên Sheet...'
                        : `Đồng bộ ${currentChoiceQuestions.length} câu lên tab ${selectedWeekId}`}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetWeekToDefault}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Khôi phục câu hỏi mặc định</span>
                  </button>
                </div>

                {currentChoiceQuestions.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Tuần này chưa có câu hỏi trắc nghiệm nào.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg max-h-[380px] overflow-y-auto">
                    {currentChoiceQuestions.map((q, idx) => (
                      <div key={q.id} className="p-3 text-xs space-y-1">
                        <div className="font-semibold text-slate-900">
                          <span className="text-[#133E87] font-mono mr-1.5">Câu {idx + 1}:</span>
                          {q.question}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-slate-600 pl-1">
                          {(['A', 'B', 'C', 'D'] as const).map((opt) => (
                            <div
                              key={opt}
                              className={
                                q.correctOption === opt ? 'text-emerald-700 font-bold' : ''
                              }
                            >
                              {opt}. {q.options?.[opt]}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Change Password Modal */}
      {showPasswordModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Đổi mật khẩu quản trị"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="bg-[#0B2545] text-white px-5 py-3.5 border-b-2 border-amber-500 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-200">
                <KeyRound className="w-4 h-4 text-amber-400" />
                <span>Đổi mật khẩu quản trị</span>
              </div>
              <button
                type="button"
                onClick={() => setShowPasswordModal(false)}
                aria-label="Đóng"
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="p-5 space-y-4">
              {passwordFeedback && (
                <div
                  className={`text-xs rounded-lg p-3 border ${
                    passwordFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-red-50 border-red-300 text-red-800'
                  }`}
                >
                  {passwordFeedback.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mật khẩu mới
                </label>
                <input
                  type="password"
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] outline-none"
                  placeholder="Nhập mật khẩu mới (tối thiểu 4 ký tự)"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  type="password"
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] outline-none"
                  placeholder="Nhập lại mật khẩu mới"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-bold text-amber-300 bg-[#0B2545] hover:bg-[#133E87] cursor-pointer"
                >
                  Lưu mật khẩu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
