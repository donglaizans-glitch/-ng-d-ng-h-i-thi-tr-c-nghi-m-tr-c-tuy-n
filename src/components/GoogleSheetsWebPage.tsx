/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  Search,
  Settings2,
} from 'lucide-react';
import {
  fetchAllAdminResults,
  getGasWebAppUrl,
  getGoogleSheetUrl,
  syncAllResultsToGas,
} from '../services/gasApi';
import { subscribeSubmissionsFromCloud } from '../services/cloudSync';
import { AdminResultRow } from '../utils/adminLogic';

interface GoogleSheetsWebPageProps {
  onBackToAdmin: () => void;
  onOpenGasModal?: () => void;
}

function getScoreBadgeClasses(correctCount: number, choiceTotal: number): string {
  const ratio = choiceTotal > 0 ? correctCount / choiceTotal : 0;
  if (ratio >= 1) return 'bg-emerald-100 text-emerald-800 border border-emerald-300';
  if (ratio >= 0.75) return 'bg-blue-100 text-blue-800 border border-blue-300';
  if (ratio >= 0.5) return 'bg-amber-100 text-amber-800 border border-amber-300';
  return 'bg-red-100 text-red-800 border border-red-300';
}

function splitSubmittedDateTime(raw: string): { time: string; date: string } {
  const s = String(raw || '').trim();
  if (!s) return { time: '—', date: '' };

  // "HH:mm:ss dd/MM/yyyy" or "HH:mm:ss\ndd/MM/yyyy"
  const mTimeFirst = s.match(/(\d{1,2}:\d{2}(?::\d{2})?)[\s\n]+(\d{1,2}\/\d{1,2}\/\d{4})/);
  if (mTimeFirst) return { time: mTimeFirst[1], date: mTimeFirst[2] };

  // "dd/MM/yyyy HH:mm:ss"
  const mDateFirst = s.match(/(\d{1,2}\/\d{1,2}\/\d{4})[\s\n]+(\d{1,2}:\d{2}(?::\d{2})?)/);
  if (mDateFirst) return { time: mDateFirst[2], date: mDateFirst[1] };

  // "yyyy-MM-dd HH:mm:ss"
  const mIso = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})[\sT]+(\d{1,2}:\d{2}(?::\d{2})?)/);
  if (mIso) {
    const dd = mIso[3].padStart(2, '0');
    const mm = mIso[2].padStart(2, '0');
    return { time: mIso[4], date: `${dd}/${mm}/${mIso[1]}` };
  }

  return { time: s, date: '' };
}

export const GoogleSheetsWebPage: React.FC<GoogleSheetsWebPageProps> = ({
  onBackToAdmin,
  onOpenGasModal,
}) => {
  const linkedSheetUrl = getGoogleSheetUrl();
  const gasWebAppUrl = getGasWebAppUrl();
  const [results, setResults] = useState<AdminResultRow[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncingSheet, setIsSyncingSheet] = useState<boolean>(false);
  const [syncNotice, setSyncNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const pushRowsToSheet = async (rowsToSync: AdminResultRow[]) => {
    if (!getGasWebAppUrl()) return;
    setIsSyncingSheet(true);
    try {
      const res = await syncAllResultsToGas(rowsToSync);
      setSyncNotice({
        type: res.success ? 'ok' : 'err',
        text: res.message,
      });
    } finally {
      setIsSyncingSheet(false);
    }
  };

  const loadData = async (autoSync = true) => {
    setIsLoading(true);
    try {
      const data = await fetchAllAdminResults();
      setResults(data.rows);
      if (autoSync && getGasWebAppUrl() && data.rows.length > 0) {
        void pushRowsToSheet(data.rows);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData(true);
    const unifiedTitle = 'Cuộc thi tìm hiểu truyền thống Lữ đoàn 162';
    const unsubscribe = subscribeSubmissionsFromCloud((cloudRecords) => {
      setResults((prev) => {
        const merged = new Map<string, AdminResultRow>();
        const keyOf = (r: { fullName: string; weekId: string; submittedAt: string; score: number }) =>
          `${r.fullName.trim().toLowerCase()}|${r.weekId}|${r.submittedAt}|${r.score}`;

        for (const r of prev) {
          merged.set(keyOf(r), r);
        }
        for (const c of cloudRecords) {
          const row: AdminResultRow = {
            id: `cloud-${c.id}`,
            fullName: c.fullName,
            unit: c.unit,
            phoneOrId: '',
            weekId: c.weekId,
            weekTitle: unifiedTitle,
            score: c.score,
            correctCount: c.correctCount,
            choiceTotal: c.choiceTotal,
            totalQuestions: c.totalQuestions,
            timeTakenSeconds: c.timeTakenSeconds,
            submittedAt: c.submittedAt,
            predictedCorrectAnswers: c.predictedCorrectAnswers,
            syncedToGoogleSheet: c.syncedToGoogleSheet,
            source: 'sheet',
          };
          merged.set(keyOf(row), row);
        }
        return Array.from(merged.values());
      });
      setIsLoading(false);
    });
    return () => {
      unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rankedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...results].sort((a, b) => {
      if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
      return a.timeTakenSeconds - b.timeTakenSeconds;
    });
    if (!q) return sorted;
    return sorted.filter(
      (r) => r.fullName.toLowerCase().includes(q) || r.unit.toLowerCase().includes(q)
    );
  }, [results, searchQuery]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(Math.max(0, sec) / 60);
    const s = Math.max(0, sec) % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleDownloadCsv = () => {
    const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Thời gian nộp',
      'Họ và tên',
      'Đơn vị',
      'Số câu đúng',
      'Dự đoán',
      'Thời gian làm',
    ];
    const lines = [
      headers.map(escapeCsv).join(','),
      ...rankedRows.map((row) => {
        const dt = splitSubmittedDateTime(row.submittedAt);
        const dtText = dt.date ? `${dt.time} ${dt.date}` : dt.time;
        return [
          dtText,
          row.fullName,
          row.unit,
          `${row.correctCount}/${row.choiceTotal}`,
          row.predictedCorrectAnswers ?? '',
          formatDuration(row.timeTakenSeconds),
        ]
          .map(escapeCsv)
          .join(',');
      }),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'KetQua_Cuoc_Thi_LD162.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const columnLetters = ['A', 'B', 'C', 'D', 'E', 'F'];

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Standalone Back Button */}
      <div className="print:hidden">
        <button
          type="button"
          onClick={onBackToAdmin}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold text-[#0B2545] bg-white hover:bg-slate-50 border border-slate-300 shadow-xs transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại Quản trị</span>
        </button>
      </div>

      {/* Top Toolbar */}
      <div className="bg-white rounded-xl border border-slate-300 p-3.5 sm:p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-[#137333] text-white flex items-center justify-center shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <h2 className="text-base sm:text-lg md:text-xl font-bold uppercase text-[#0B2545]">
            BẢNG KẾT QUẢ THI
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {linkedSheetUrl && (
            <a
              href={linkedSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-bold text-[#137333] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Google Sheet</span>
            </a>
          )}

          {onOpenGasModal && (
            <button
              type="button"
              onClick={onOpenGasModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Liên kết Sheet</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={isLoading || isSyncingSheet}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading || isSyncingSheet ? 'animate-spin' : ''}`} />
            <span>{isSyncingSheet ? 'Đang đồng bộ...' : 'Làm mới'}</span>
          </button>
        </div>
      </div>

      {/* Auto-sync Status Banner */}
      {!gasWebAppUrl ? (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs print:hidden">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Chưa liên kết Google Sheet tự động.</span>
          </div>
          {onOpenGasModal && (
            <button
              type="button"
              onClick={onOpenGasModal}
              className="px-3 py-1.5 rounded-lg font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              Cài đặt
            </button>
          )}
        </div>
      ) : syncNotice ? (
        <div
          className={`rounded-xl px-4 py-3 border text-xs flex items-center gap-2.5 print:hidden ${
            syncNotice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-red-50 border-red-300 text-red-900'
          }`}
        >
          {syncNotice.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span>{syncNotice.text}</span>
        </div>
      ) : null}

      {/* 6-Column Styled Results Table */}
      <section className="bg-white rounded-xl border border-slate-300 overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-[#0B2545] to-[#133E87] text-white px-4 py-3 md:px-5 border-b-2 border-[#D4AF37] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm font-bold text-amber-200">
            Tổng cộng: <span className="text-white font-mono">{results.length}</span> lượt thi
          </div>

          <div className="relative w-full sm:w-64 print:hidden">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm họ tên, đơn vị..."
              className="w-full pl-9 pr-3 py-2 sm:py-1.5 rounded-lg text-[16px] sm:text-xs text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-amber-300"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="p-10 sm:p-12 text-center text-sm text-slate-600">
            Đang tải dữ liệu kết quả thi...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-300 text-[11px] font-mono text-slate-500">
                  <th className="py-1 px-1.5 border-r border-slate-300 text-center w-8"></th>
                  {columnLetters.map((letter) => (
                    <th
                      key={letter}
                      className="py-1 px-2 border-r border-slate-300 last:border-r-0 text-center font-medium"
                    >
                      {letter}
                    </th>
                  ))}
                </tr>

                <tr className="bg-[#0B2545] text-white border-b-2 border-[#D4AF37] text-xs font-bold">
                  <th className="py-3 px-1.5 border-r border-blue-900 text-center font-mono text-slate-300">
                    1
                  </th>
                  <th className="py-3 px-3 border-r border-blue-900 text-center w-36 whitespace-nowrap">
                    Thời gian nộp
                  </th>
                  <th className="py-3 px-3 border-r border-blue-900 min-w-[180px]">
                    Họ và tên
                  </th>
                  <th className="py-3 px-3 border-r border-blue-900 min-w-[200px]">
                    Đơn vị
                  </th>
                  <th className="py-3 px-3 border-r border-blue-900 text-center w-32 whitespace-nowrap">
                    Số câu đúng
                  </th>
                  <th className="py-3 px-3 border-r border-blue-900 text-center w-28 whitespace-nowrap">
                    Dự đoán
                  </th>
                  <th className="py-3 px-3 text-center w-32 whitespace-nowrap">
                    Thời gian làm
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">
                {rankedRows.length === 0 ? (
                  <tr>
                    <td className="py-6 px-1.5 border-r border-slate-300 bg-slate-50 text-center font-mono text-slate-400">
                      2
                    </td>
                    <td colSpan={6} className="py-8 px-4 text-center text-slate-500 italic">
                      {searchQuery
                        ? 'Không tìm thấy kết quả phù hợp.'
                        : 'Chưa có lượt thi nào được ghi nhận.'}
                    </td>
                  </tr>
                ) : (
                  rankedRows.map((row, idx) => {
                    const dt = splitSubmittedDateTime(row.submittedAt);
                    const zebra = idx % 2 === 1 ? 'bg-slate-50/80' : 'bg-white';
                    return (
                      <tr key={`${row.id}-${idx}`} className={`${zebra} hover:bg-blue-50/50 transition-colors`}>
                        <td className="py-2.5 px-1.5 border-r border-slate-300 bg-slate-100 text-center font-mono tabular-nums text-slate-500">
                          {idx + 2}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 bg-blue-50/70 text-center font-mono tabular-nums leading-tight">
                          <div className="font-bold text-slate-900">{dt.time}</div>
                          {dt.date && (
                            <div className="text-[11px] text-slate-600 mt-0.5">{dt.date}</div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 font-bold text-[#0B2545]">
                          {row.fullName}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-slate-700">
                          {row.unit}
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 text-center">
                          <span
                            className={`inline-block px-2.5 py-0.5 rounded font-mono font-bold tabular-nums ${getScoreBadgeClasses(
                              row.correctCount,
                              row.choiceTotal
                            )}`}
                          >
                            {row.correctCount}/{row.choiceTotal}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 border-r border-slate-200 bg-amber-50/70 text-center font-mono font-bold text-amber-900 tabular-nums">
                          {row.predictedCorrectAnswers !== undefined
                            ? row.predictedCorrectAnswers
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800 tabular-nums">
                          {formatDuration(row.timeTakenSeconds)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
