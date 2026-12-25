/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  Download,
  Printer,
  RefreshCw,
  Settings2,
} from 'lucide-react';
import { WEEKS_DATA } from '../data/mockData';
import { WeekId } from '../types';
import {
  fetchAllAdminResults,
  getGasWebAppUrl,
  getGoogleSheetUrl,
  syncAllResultsToGas,
} from '../services/gasApi';
import {
  AdminResultRow,
  SheetTableData,
  buildFiveSheetsTables,
  generateAllSheetsCsv,
} from '../utils/adminLogic';

interface GoogleSheetsWebPageProps {
  onBackToAdmin: () => void;
  onOpenGasModal?: () => void;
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
  const [fromLiveGas, setFromLiveGas] = useState<boolean>(false);
  const [lastUpdated, setLastUpdated] = useState<string>('');
  const [activeSheetFilter, setActiveSheetFilter] = useState<WeekId | 'SUMMARY_ALL' | 'ALL'>('ALL');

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
      setFromLiveGas(data.fromLiveGas);
      setLastUpdated(new Date().toLocaleString('vi-VN'));
      if (autoSync && getGasWebAppUrl() && data.rows.length > 0) {
        void pushRowsToSheet(data.rows);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tables: SheetTableData[] = useMemo(() => {
    return buildFiveSheetsTables(results, WEEKS_DATA);
  }, [results]);

  const visibleTables = useMemo(() => {
    if (activeSheetFilter === 'ALL') return tables;
    return tables.filter((t) => t.id === activeSheetFilter);
  }, [tables, activeSheetFilter]);

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const formatWeekLabel = (weekId: WeekId) => weekId.replace('Tuan_', 'Tuần ');

  const getTierTextClass = (tierKey: 'max20' | 'from15To19' | 'from10To14' | 'below10') => {
    if (tierKey === 'max20') return 'text-emerald-700 font-bold';
    if (tierKey === 'from15To19') return 'text-[#133E87] font-semibold';
    if (tierKey === 'from10To14') return 'text-amber-700 font-semibold';
    return 'text-red-700 font-semibold';
  };

  const handleDownloadAllCsv = () => {
    const csvContent = generateAllSheetsCsv(tables);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'trang-web-google-sheets-5-bang-hoi-thi-ld162.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    window.print();
  };

  const columnLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'];

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      {/* Google Sheets Web Top Toolbar */}
      <div className="bg-white rounded-xl border border-slate-300 p-4 md:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={onBackToAdmin}
              className="inline-flex items-center gap-1.5 font-semibold text-[#133E87] hover:underline cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại Quản trị</span>
            </button>
            <span aria-hidden="true">/</span>
            <span>Trang Web Google Sheets</span>
            <span aria-hidden="true">·</span>
            <span>{fromLiveGas ? 'Đồng bộ từ Google Apps Script' : 'Dữ liệu hệ thống hội thi'}</span>
            {lastUpdated && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">Cập nhật: {lastUpdated}</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#137333] text-white flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-[#0B2545]">
                Trang Web Google Sheets — Báo Cáo 5 Bảng Kết Quả
              </h2>
              <p className="text-xs text-slate-600">
                Gồm 4 bảng kết quả từng tuần thi và 1 bảng tổng hợp cả 4 tuần · Sắp xếp điểm cao nhất, thời gian ngắn nhất trước
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {linkedSheetUrl && (
            <a
              href={linkedSheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-[#137333] bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Mở Google Sheet gốc</span>
            </a>
          )}

          {onOpenGasModal && (
            <button
              type="button"
              onClick={onOpenGasModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>Liên kết Sheet</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={isLoading || isSyncingSheet}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading || isSyncingSheet ? 'animate-spin' : ''}`} />
            <span>{isSyncingSheet ? 'Đang đồng bộ...' : 'Làm mới & Đồng bộ'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>In / PDF</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadAllCsv}
            disabled={isLoading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-[#137333] hover:bg-[#0f5b28] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Tải file CSV (5 bảng)</span>
          </button>
        </div>
      </div>

      {/* Auto-sync Status Banner */}
      {!gasWebAppUrl ? (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs print:hidden">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              <strong>Google Sheet gốc chưa tự động cập nhật dữ liệu</strong> vì chưa gắn <strong>URL Web App Google Apps Script</strong> (dạng <code>.../exec</code>). Chỉ dán link <code>docs.google.com</code> chưa thể tự ghi dữ liệu vào bảng tính.
            </span>
          </div>
          {onOpenGasModal && (
            <button
              type="button"
              onClick={onOpenGasModal}
              className="px-3 py-1.5 rounded-lg font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              Cài đặt tự động đồng bộ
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

      {/* Google Sheets Sheet Tabs Bar */}
      <div className="bg-white rounded-xl border border-slate-300 p-2.5 flex flex-wrap items-center gap-1.5 print:hidden">
        <button
          type="button"
          onClick={() => setActiveSheetFilter('ALL')}
          className={`px-3 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            activeSheetFilter === 'ALL'
              ? 'bg-[#137333] text-white'
              : 'text-slate-700 hover:bg-slate-100'
          }`}
        >
          Tất cả 5 bảng ({results.length})
        </button>

        {tables.map((table) => (
          <button
            key={table.id}
            type="button"
            onClick={() => setActiveSheetFilter(table.id)}
            className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activeSheetFilter === table.id
                ? 'bg-[#0B2545] text-amber-300 font-bold'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            {table.sheetTabLabel} ({table.rows.length})
          </button>
        ))}
      </div>

      {/* Loading State */}
      {isLoading ? (
        <div className="bg-white rounded-xl border border-slate-300 p-12 text-center text-sm text-slate-600">
          Đang tổng hợp dữ liệu 5 bảng kết quả Google Sheets...
        </div>
      ) : (
        <div className="space-y-6">
          {visibleTables.map((table) => (
            <section
              key={table.id}
              data-testid={`sheet-table-${table.id}`}
              className="bg-white rounded-xl border border-slate-300 overflow-hidden"
            >
              {/* Sheet Section Header */}
              <div className="bg-[#137333] text-white px-4 py-3 md:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm md:text-base font-bold">
                    {table.title}
                  </h3>
                  <p className="text-xs text-emerald-100 mt-0.5">
                    {table.subtitle}
                  </p>
                </div>
                <div className="text-xs font-mono tabular-nums font-bold text-emerald-50 whitespace-nowrap shrink-0">
                  Tổng lượt thi: {table.tiers.total}
                </div>
              </div>

              {/* 4-Tier Breakdown Row inside this Table */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border-b border-slate-300">
                <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Đúng tối đa 20 câu
                  </span>
                  <span className="text-sm font-bold font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                    {table.tiers.max20} người
                  </span>
                </div>

                <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Từ 15 đến 19 câu
                  </span>
                  <span className="text-sm font-bold font-mono tabular-nums text-[#133E87] whitespace-nowrap">
                    {table.tiers.from15To19} người
                  </span>
                </div>

                <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Từ 10 đến 14 câu
                  </span>
                  <span className="text-sm font-bold font-mono tabular-nums text-amber-700 whitespace-nowrap">
                    {table.tiers.from10To14} người
                  </span>
                </div>

                <div className="bg-slate-50 px-4 py-2.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700">
                    Dưới 10 câu
                  </span>
                  <span className="text-sm font-bold font-mono tabular-nums text-red-700 whitespace-nowrap">
                    {table.tiers.below10} người
                  </span>
                </div>
              </div>

              {/* Spreadsheet Grid Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    {/* Spreadsheet Column Index Bar (A..K) */}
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

                    {/* Column Headers */}
                    <tr className="bg-slate-50 border-b border-slate-300 text-[11px] font-bold text-slate-700">
                      <th className="py-2 px-1.5 border-r border-slate-300 text-center font-mono text-slate-400">
                        1
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 text-center w-11 whitespace-nowrap">
                        Hạng
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 min-w-[140px]">
                        Họ và tên
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 min-w-[155px]">
                        Đơn vị
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 min-w-[82px] whitespace-nowrap">
                        SĐT / Mã QN
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 whitespace-nowrap">
                        Tuần thi
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 text-right whitespace-nowrap">
                        Điểm số
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 text-right whitespace-nowrap">
                        Số câu đúng
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 whitespace-nowrap">
                        Phân loại
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 text-right whitespace-nowrap">
                        Thời gian
                      </th>
                      <th className="py-2 px-2 border-r border-slate-200 text-right whitespace-nowrap">
                        Dự đoán
                      </th>
                      <th className="py-2 px-2 whitespace-nowrap">
                        Thời điểm nộp
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-200">
                    {table.rows.length === 0 ? (
                      <tr>
                        <td className="py-6 px-1.5 border-r border-slate-300 bg-slate-50 text-center font-mono text-slate-400">
                          2
                        </td>
                        <td
                          colSpan={11}
                          className="py-6 px-4 text-center text-slate-500 italic"
                        >
                          Chưa có bài thi nào được ghi nhận trong bảng này.
                        </td>
                      </tr>
                    ) : (
                      table.rows.map((row, idx) => (
                        <tr
                          key={`${table.id}-${row.id}`}
                          className="hover:bg-emerald-50/40 transition-colors"
                        >
                          <td className="py-2 px-1.5 border-r border-slate-300 bg-slate-50 text-center font-mono tabular-nums text-slate-400">
                            {idx + 2}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-center font-mono tabular-nums font-bold text-[#0B2545]">
                            {row.rank}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 font-semibold text-slate-900">
                            {row.fullName}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-slate-700">
                            {row.unit}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {row.phoneOrId || '—'}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 font-medium text-slate-700 whitespace-nowrap">
                            {formatWeekLabel(row.weekId)}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums font-bold text-[#0B2545] whitespace-nowrap">
                            {row.score}/100
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {row.correctCount}/{row.choiceTotal}
                          </td>
                          <td
                            className={`py-2 px-2 border-r border-slate-200 whitespace-nowrap ${getTierTextClass(
                              row.tierKey
                            )}`}
                          >
                            {row.tierLabel}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                            {formatDuration(row.timeTakenSeconds)}
                          </td>
                          <td className="py-2 px-2 border-r border-slate-200 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {row.predictedCorrectAnswers !== undefined
                              ? `${row.predictedCorrectAnswers} người`
                              : '—'}
                          </td>
                          <td className="py-2 px-2 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {row.submittedAt}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
};
