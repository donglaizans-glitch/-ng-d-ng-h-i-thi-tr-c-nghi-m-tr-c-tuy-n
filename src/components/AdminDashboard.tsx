/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  RotateCcw,
  Upload,
  Users,
  AlertTriangle,
  X,
} from 'lucide-react';
import { Question } from '../types';
import { MAX_CHOICE_QUESTIONS_PER_WEEK, MAX_QUESTION_BANK_SIZE } from '../utils/adminLogic';
import {
  getGoogleSheetUrl,
  getGasWebAppUrl,
  getQuestionsForWeekSync,
  replaceWeekQuestionsBatch,
  resetWeekQuestionsToDefault,
  setAdminAuthenticated,
  changeAdminPasswordRemote,
} from '../services/gasApi';
import { saveQuestionBankToCloud } from '../services/cloudSync';
import {
  LoadedWorkbook,
  ParsedExcelResult,
  downloadQuestionTemplateXlsx,
  loadExcelWorkbook,
  parseQuestionsFromPastedText,
  parseQuestionsFromWorkbookSheet,
} from '../utils/excelQuestions';

const SINGLE_EXAM_ID = 'Tuan_1' as const;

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
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [examQuestions, setExamQuestions] = useState<Question[]>([]);
  const [showCurrentQuestions, setShowCurrentQuestions] = useState<boolean>(false);

  // Excel upload state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [loadedWorkbook, setLoadedWorkbook] = useState<LoadedWorkbook | null>(null);
  const [selectedSheetName, setSelectedSheetName] = useState<string>('');

  // Paste from Excel state
  const [pasteText, setPasteText] = useState<string>('');

  // Shared preview & feedback
  const [parsedResult, setParsedResult] = useState<ParsedExcelResult | null>(null);
  const [importError, setImportError] = useState<string>('');
  const [importSuccess, setImportSuccess] = useState<string>('');

  // Change password modal
  const [showPasswordModal, setShowPasswordModal] = useState<boolean>(false);
  const [currentPasswordInput, setCurrentPasswordInput] = useState<string>('');
  const [newPasswordInput, setNewPasswordInput] = useState<string>('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState<string>('');
  const [isSavingPassword, setIsSavingPassword] = useState<boolean>(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: 'ok' | 'err' | 'warn';
    text: string;
  } | null>(null);

  const hasSheetLink = Boolean(getGasWebAppUrl() || getGoogleSheetUrl());

  const refreshQuestions = () => {
    setExamQuestions(getQuestionsForWeekSync(SINGLE_EXAM_ID));
  };

  useEffect(() => {
    refreshQuestions();
  }, []);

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
      const firstSheet = loaded.sheetNames[0];
      const parsed = parseQuestionsFromWorkbookSheet(loaded, firstSheet, SINGLE_EXAM_ID);

      setLoadedWorkbook(loaded);
      setSelectedSheetName(firstSheet);
      setParsedResult(parsed);

      if (parsed.validInputs.length === 0) {
        setImportError(
          'Không tìm thấy câu hỏi hợp lệ nào trong file. Hãy kiểm tra các cột: CauHoi, DapAnA, DapAnB, DapAnC, DapAnD, DapAnDung.'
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
      const parsed = parseQuestionsFromWorkbookSheet(loadedWorkbook, sheetName, SINGLE_EXAM_ID);
      setParsedResult(parsed);
      if (parsed.validInputs.length === 0) {
        setImportError('Trang tính này không có câu hỏi hợp lệ.');
      }
    } catch (err: any) {
      setImportError(err?.message || 'Không thể đọc trang tính đã chọn.');
      setParsedResult(null);
    }
  };

  const handlePasteTextChange = (val: string) => {
    setPasteText(val);
    setImportError('');
    setImportSuccess('');
    if (!val.trim()) {
      setParsedResult(null);
      return;
    }
    const parsed = parseQuestionsFromPastedText(val, SINGLE_EXAM_ID);
    setParsedResult(parsed);
    if (parsed.validInputs.length === 0) {
      setImportError(
        'Chưa đọc được câu hỏi hợp lệ. Hãy bôi đen các dòng trong Excel (gồm CauHoi, DapAnA, DapAnB, DapAnC, DapAnD, DapAnDung), nhấn Ctrl+C rồi dán Ctrl+V vào đây.'
      );
    }
  };

  const handleClearInput = () => {
    setLoadedWorkbook(null);
    setSelectedSheetName('');
    setPasteText('');
    setParsedResult(null);
    setImportError('');
    setImportSuccess('');
  };

  const handleApplyImportedQuestions = async () => {
    if (!parsedResult || parsedResult.validInputs.length === 0) {
      setImportError('Chưa có câu hỏi hợp lệ để cập nhật.');
      return;
    }

    const { savedCount, updatedPrediction } = replaceWeekQuestionsBatch(
      SINGLE_EXAM_ID,
      parsedResult.validInputs,
      parsedResult.predictionText
    );

    const updatedQuestions = getQuestionsForWeekSync(SINGLE_EXAM_ID);
    let syncedCloud = false;
    let cloudErrMsg = '';
    try {
      await saveQuestionBankToCloud(SINGLE_EXAM_ID, updatedQuestions, false);
      syncedCloud = true;
    } catch (e: any) {
      cloudErrMsg = e?.message || '';
      console.warn('Chưa đồng bộ được bộ câu hỏi lên đám mây:', e);
    }

    refreshQuestions();
    onQuestionsChanged();
    const drawCount = Math.min(MAX_CHOICE_QUESTIONS_PER_WEEK, savedCount);
    if (syncedCloud) {
      setImportError('');
      setImportSuccess(
        `Đã cập nhật ${savedCount} câu hỏi vào ngân hàng${updatedPrediction ? ' và câu dự đoán' : ''} — mỗi lượt thi tự động lấy ngẫu nhiên ${drawCount} câu trên mọi thiết bị.`
      );
    } else {
      setImportError(
        cloudErrMsg || 'Đã lưu cục bộ trên máy này nhưng chưa đồng bộ được lên đám mây.'
      );
      setImportSuccess(
        `Đã cập nhật ${savedCount} câu hỏi vào bộ nhớ tạm${updatedPrediction ? ' và câu dự đoán' : ''} (mỗi lượt thi lấy ngẫu nhiên ${drawCount} câu).`
      );
    }

    setLoadedWorkbook(null);
    setSelectedSheetName('');
    setPasteText('');
    setParsedResult(null);
  };

  const handleResetToDefault = async () => {
    if (!window.confirm('Khôi phục bộ câu hỏi mặc định ban đầu cho bài thi?')) {
      return;
    }
    resetWeekQuestionsToDefault(SINGLE_EXAM_ID);
    try {
      await saveQuestionBankToCloud(SINGLE_EXAM_ID, getQuestionsForWeekSync(SINGLE_EXAM_ID), true);
    } catch (e) {
      console.warn('Chưa đồng bộ được bộ câu hỏi mặc định lên đám mây:', e);
    }
    refreshQuestions();
    onQuestionsChanged();
    setImportError('');
    setImportSuccess('Đã khôi phục bộ câu hỏi mặc định trên mọi thiết bị.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCurrent = currentPasswordInput.trim();
    const cleanNew = newPasswordInput.trim();
    const cleanConfirm = confirmPasswordInput.trim();

    if (!cleanCurrent) {
      setPasswordFeedback({ type: 'err', text: 'Vui lòng nhập mật khẩu hiện tại.' });
      return;
    }
    if (cleanNew.length < 4) {
      setPasswordFeedback({ type: 'err', text: 'Mật khẩu mới cần tối thiểu 4 ký tự.' });
      return;
    }
    if (cleanNew !== cleanConfirm) {
      setPasswordFeedback({ type: 'err', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }

    setIsSavingPassword(true);
    setPasswordFeedback(null);
    try {
      const result = await changeAdminPasswordRemote(cleanCurrent, cleanNew);
      if (result.success) {
        setPasswordFeedback({
          type: result.syncedToCloud ? 'ok' : 'warn',
          text: result.message,
        });
        setCurrentPasswordInput('');
        setNewPasswordInput('');
        setConfirmPasswordInput('');
      } else {
        setPasswordFeedback({ type: 'err', text: result.message });
      }
    } catch {
      setPasswordFeedback({
        type: 'err',
        text: 'Không thể cập nhật mật khẩu lúc này. Vui lòng thử lại.',
      });
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleLogoutClick = () => {
    setAdminAuthenticated(false);
    onLogout();
  };

  const currentChoiceQuestions = examQuestions.filter((q) => q.type !== 'prediction');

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
            {viewMode === 'hub' ? 'Quản trị' : 'Ngân hàng câu hỏi'}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 py-4 sm:py-8 md:py-14">
          {/* Frame 1: Kết quả thi */}
          <button
            type="button"
            onClick={onOpenGoogleSheetsPage}
            className="group text-center bg-[#0B2545] hover:bg-[#10325c] text-white rounded-2xl p-6 sm:p-8 md:p-10 shadow-lg hover:shadow-xl border-2 border-[#0B2545] hover:border-amber-400 transition-all cursor-pointer flex flex-col items-center justify-center gap-3 sm:gap-4 min-h-[160px] sm:min-h-[210px]"
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform">
              <Users className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold text-amber-300 tracking-tight">
                Kết quả thi
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Xem và xuất bảng điểm thí sinh.
              </p>
            </div>
          </button>

          {/* Frame 2: Thêm câu hỏi */}
          <button
            type="button"
            onClick={() => setViewMode('import')}
            className="group text-center bg-[#0B2545] hover:bg-[#10325c] text-white rounded-2xl p-6 sm:p-8 md:p-10 shadow-lg hover:shadow-xl border-2 border-[#0B2545] hover:border-amber-400 transition-all cursor-pointer flex flex-col items-center justify-center gap-3 sm:gap-4 min-h-[160px] sm:min-h-[210px]"
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl bg-amber-400/15 border border-amber-400/40 flex items-center justify-center text-amber-300 group-hover:scale-105 transition-transform">
              <BookOpen className="w-6 h-6 sm:w-7 sm:h-7" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-xl sm:text-2xl font-bold text-amber-300 tracking-tight">
                Thêm câu hỏi
              </h2>
              <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                Tải file Excel hoặc dán bộ câu hỏi; mỗi lượt thi lấy ngẫu nhiên 20 câu.
              </p>
            </div>
          </button>
        </div>
      )}

      {/* VIEW 2: SINGLE-FILE EXCEL QUESTION UPDATER */}
      {viewMode === 'import' && (
        <div className="space-y-5">
          {/* Header & Mode Switch */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#0B2545]">
                  Ngân hàng câu hỏi (mỗi lượt thi lấy ngẫu nhiên {MAX_CHOICE_QUESTIONS_PER_WEEK} câu)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Đang có: <strong>{currentChoiceQuestions.length} câu hỏi</strong> trong ngân hàng (tối đa {MAX_QUESTION_BANK_SIZE} câu)
                </p>
              </div>

              <button
                type="button"
                onClick={() => downloadQuestionTemplateXlsx(examQuestions)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#133E87] bg-blue-50 hover:bg-blue-100 border border-blue-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                <span>Tải file Excel mẫu (.xlsx)</span>
              </button>
            </div>

            {/* Tabs: Upload file vs Paste directly from Excel */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setInputMode('upload');
                  handleClearInput();
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  inputMode === 'upload'
                    ? 'bg-[#0B2545] text-amber-300'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Upload className="w-4 h-4" />
                <span>Tải file Excel (.xlsx, .xls, .csv)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setInputMode('paste');
                  handleClearInput();
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  inputMode === 'paste'
                    ? 'bg-[#0B2545] text-amber-300'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <ClipboardPaste className="w-4 h-4" />
                <span>Dán trực tiếp từ Excel</span>
              </button>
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

          {/* Input Panel */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
            {inputMode === 'upload' ? (
              <>
                <p className="text-xs text-slate-500 break-words">
                  Cột: <code>CauHoi, DapAnA, DapAnB, DapAnC, DapAnD, DapAnDung</code>
                </p>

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
                  className={`border-2 border-dashed rounded-xl p-5 sm:p-8 text-center transition-all cursor-pointer ${
                    isDragging
                      ? 'border-[#133E87] bg-blue-50'
                      : 'border-slate-300 hover:border-[#133E87] hover:bg-slate-50'
                  }`}
                >
                  <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto mb-3">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div className="text-sm font-bold text-slate-800 break-words">
                    {loadedWorkbook
                      ? `Đã chọn: ${loadedWorkbook.fileName}`
                      : 'Chọn hoặc kéo thả file Excel (.xlsx, .xls, .csv)'}
                  </div>
                </div>

                {loadedWorkbook && loadedWorkbook.sheetNames.length > 1 && (
                  <div className="flex flex-wrap items-center gap-2 text-xs bg-slate-50 border border-slate-200 rounded-lg p-3">
                    <label htmlFor="excel-sheet-select" className="font-semibold text-slate-700">
                      Chọn trang tính (sheet) trong file:
                    </label>
                    <select
                      id="excel-sheet-select"
                      value={selectedSheetName}
                      onChange={(e) => handleSheetChange(e.target.value)}
                      className="px-2.5 py-1.5 text-[16px] sm:text-xs rounded border border-slate-300 bg-white font-bold text-[#0B2545]"
                    >
                      {loadedWorkbook.sheetNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2">
                <label
                  htmlFor="paste-excel-textarea"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Dán dữ liệu từ Excel (Ctrl + C → Ctrl + V):
                </label>
                <textarea
                  id="paste-excel-textarea"
                  value={pasteText}
                  onChange={(e) => handlePasteTextChange(e.target.value)}
                  rows={8}
                  placeholder="Dán dữ liệu copy từ Excel vào đây..."
                  className="w-full p-3 text-[16px] sm:text-xs font-mono border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#133E87] outline-none bg-slate-50"
                />
              </div>
            )}

            {/* Preview Parsed Questions */}
            {parsedResult && parsedResult.rows.length > 0 && (
              <div className="space-y-4 pt-3 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#0B2545]">
                      Xem trước ({parsedResult.validInputs.length} câu hợp lệ
                      {parsedResult.invalidCount > 0 ? `, ${parsedResult.invalidCount} dòng lỗi` : ''}
                      )
                    </span>
                    {parsedResult.truncatedFromCount && (
                      <span className="text-amber-700 font-medium">
                        · Có {parsedResult.truncatedFromCount} câu hợp lệ, chỉ lấy {MAX_QUESTION_BANK_SIZE} câu đầu tiên.
                      </span>
                    )}
                    {parsedResult.predictionText && (
                      <span className="text-emerald-700 font-medium">
                        · Có kèm câu dự đoán.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleClearInput}
                      className="px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 cursor-pointer"
                    >
                      Xóa / Chọn lại
                    </button>
                    <button
                      type="button"
                      onClick={handleApplyImportedQuestions}
                      disabled={parsedResult.validInputs.length === 0}
                      className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                    >
                      Cập nhật {parsedResult.validInputs.length} câu vào ngân hàng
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

          {/* Collapsible Current Questions Preview */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowCurrentQuestions((prev) => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <div className="text-sm font-bold text-[#0B2545]">
                Ngân hàng câu hỏi đang dùng ({currentChoiceQuestions.length} câu — thi ngẫu nhiên {Math.min(MAX_CHOICE_QUESTIONS_PER_WEEK, currentChoiceQuestions.length)} câu/lượt)
              </div>
              {showCurrentQuestions ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {showCurrentQuestions && (
              <div className="border-t border-slate-200 p-4 space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleResetToDefault}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Khôi phục câu hỏi mặc định</span>
                  </button>
                </div>

                {currentChoiceQuestions.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    Chưa có câu hỏi trắc nghiệm nào. Hãy tải file Excel hoặc dán bộ câu hỏi ở phía trên.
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
          className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Đổi mật khẩu quản trị"
        >
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden">
            <div className="bg-[#0B2545] text-white px-4 sm:px-5 py-3.5 border-b-2 border-amber-500 flex items-center justify-between shrink-0">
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

            <form onSubmit={handleChangePassword} className="p-4 sm:p-5 space-y-3.5 sm:space-y-4 overflow-y-auto">
              {passwordFeedback && (
                <div
                  className={`text-xs rounded-lg p-3 border ${
                    passwordFeedback.type === 'ok'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : passwordFeedback.type === 'warn'
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-red-50 border-red-300 text-red-800'
                  }`}
                >
                  {passwordFeedback.text}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mật khẩu hiện tại
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={currentPasswordInput}
                  onChange={(e) => setCurrentPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-[16px] sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] outline-none"
                  placeholder="Nhập mật khẩu hiện tại"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Mật khẩu mới
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={newPasswordInput}
                  onChange={(e) => setNewPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-[16px] sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] outline-none"
                  placeholder="Nhập mật khẩu mới (tối thiểu 4 ký tự)"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Xác nhận mật khẩu mới
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  className="w-full px-3 py-2 text-[16px] sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] outline-none"
                  placeholder="Nhập lại mật khẩu mới"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  disabled={isSavingPassword}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={isSavingPassword}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-amber-300 bg-[#0B2545] hover:bg-[#133E87] disabled:opacity-60 cursor-pointer"
                >
                  {isSavingPassword ? 'Đang lưu...' : 'Lưu mật khẩu'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
