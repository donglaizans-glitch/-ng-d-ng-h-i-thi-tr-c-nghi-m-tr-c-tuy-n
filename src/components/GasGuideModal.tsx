/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  ExternalLink,
  Database,
  Download,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  FileCode,
  Table,
  Zap,
} from 'lucide-react';
import { GAS_SCRIPT_SOURCE } from '../gas/gasScriptCode';
import {
  getGasWebAppUrl,
  setGasWebAppUrl,
  getGoogleSheetUrl,
  setGoogleSheetUrl,
  testGasConnection,
  requestInitSheets,
  fetchAllAdminResults,
  syncAllResultsToGas,
} from '../services/gasApi';
import { saveSheetConfigToCloud } from '../services/cloudSync';

interface GasGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export const GasGuideModal: React.FC<GasGuideModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const [urlInput, setUrlInput] = useState<string>(getGasWebAppUrl());
  const [sheetUrlInput, setSheetUrlInput] = useState<string>(getGoogleSheetUrl());
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'config' | 'code' | 'structure' | 'guide'>('config');
  const [initingSheets, setInitingSheets] = useState<boolean>(false);
  const [initResult, setInitResult] = useState<string | null>(null);

  if (!isOpen) return null;

  const autoSyncNow = async (targetGasUrl: string) => {
    if (!targetGasUrl.trim()) return;
    setSyncing(true);
    try {
      const { rows } = await fetchAllAdminResults();
      const syncRes = await syncAllResultsToGas(rows);
      if (syncRes.success) {
        setInitResult(`✅ ${syncRes.message}`);
      } else {
        setInitResult(`⚠️ ${syncRes.message}`);
      }
    } catch (err: any) {
      setInitResult('⚠️ Lỗi tự động đồng bộ: ' + (err?.message || 'Không xác định'));
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveUrl = async () => {
    setGasWebAppUrl(urlInput);
    setGoogleSheetUrl(sheetUrlInput);
    try {
      await saveSheetConfigToCloud(urlInput, sheetUrlInput);
    } catch (err: any) {
      setInitResult('⚠️ Chưa đồng bộ được liên kết lên đám mây: ' + (err?.message || 'Không xác định'));
    }
    onSaved();
    if (urlInput.trim()) {
      void autoSyncNow(urlInput);
    }
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    setInitResult(null);
    try {
      const res = await testGasConnection(urlInput);
      setTestResult(res);
      if (res.success) {
        setGasWebAppUrl(urlInput);
        setGoogleSheetUrl(sheetUrlInput);
        try {
          await saveSheetConfigToCloud(urlInput, sheetUrlInput);
        } catch {
          // ignore cloud sync error here; local saved
        }
        onSaved();
        await autoSyncNow(urlInput);
      }
    } catch (e: any) {
      setTestResult({
        success: false,
        message: e.message || 'Lỗi kết nối không xác định',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleInitSheets = async () => {
    setInitingSheets(true);
    setInitResult(null);
    try {
      const res = await requestInitSheets(urlInput);
      if (res.success) {
        await autoSyncNow(urlInput);
      } else {
        setInitResult(res.message);
      }
    } catch (e: any) {
      setInitResult('Lỗi khởi tạo: ' + e.message);
    } finally {
      setInitingSheets(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(GAS_SCRIPT_SOURCE);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleDownloadCode = () => {
    const blob = new Blob([GAS_SCRIPT_SOURCE], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Code.gs';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-2 sm:p-4 backdrop-blur-sm animate-in fade-in overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full my-2 sm:my-8 overflow-hidden flex flex-col max-h-[92dvh]">
        {/* Modal Header */}
        <div className="bg-[#0B2545] text-white px-4 sm:px-6 py-3 sm:py-4 border-b-2 border-amber-500 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 rounded-lg bg-amber-500 text-slate-950 font-bold shrink-0">
              <Database className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-sm sm:text-base md:text-lg uppercase text-amber-200 truncate">
                LIÊN KẾT GOOGLE SHEET
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white text-xl font-bold p-1 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5 sm:w-6 sm:h-6" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-slate-100 border-b border-slate-200 px-3 sm:px-6 flex items-center gap-1 sm:gap-2 overflow-x-auto shrink-0">
          <button
            onClick={() => setActiveTab('config')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 font-bold text-xs uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'config'
                ? 'border-amber-500 text-[#0B2545] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Zap className="w-4 h-4 text-amber-500 shrink-0" />
            <span>Cài đặt & Kết nối URL</span>
          </button>

          <button
            onClick={() => setActiveTab('guide')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 font-bold text-xs uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'guide'
                ? 'border-amber-500 text-[#0B2545] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <HelpCircle className="w-4 h-4 text-blue-600 shrink-0" />
            <span>Hướng dẫn 5 bước</span>
          </button>

          <button
            onClick={() => setActiveTab('code')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 font-bold text-xs uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'code'
                ? 'border-amber-500 text-[#0B2545] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileCode className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Mã nguồn Code.gs (v6)</span>
          </button>

          <button
            onClick={() => setActiveTab('structure')}
            className={`py-2.5 sm:py-3 px-3 sm:px-4 font-bold text-xs uppercase tracking-wider border-b-2 transition-all cursor-pointer flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 ${
              activeTab === 'structure'
                ? 'border-amber-500 text-[#0B2545] bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table className="w-4 h-4 text-purple-600 shrink-0" />
            <span>Cấu trúc trang KetQua</span>
          </button>
        </div>

        {/* Tab Content Body */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 sm:space-y-6 flex-1">
          {activeTab === 'config' && (
            <div className="space-y-5">

              {/* Input GAS Web App URL */}
              <div className="space-y-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-800">
                  URL Ứng dụng Web Google Apps Script (Web App URL)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="flex-1 px-3 sm:px-4 py-2.5 text-[16px] sm:text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#133E87] outline-none font-mono"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={handleTestConnection}
                      disabled={testing || !urlInput.trim()}
                      className="flex-1 sm:flex-none justify-center px-3.5 sm:px-4 py-2.5 rounded-xl font-bold text-xs bg-[#133E87] hover:bg-[#0B2545] text-white transition-all disabled:opacity-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Zap className={`w-3.5 h-3.5 ${testing ? 'animate-bounce' : ''}`} />
                      <span>{testing ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}</span>
                    </button>

                    <button
                      onClick={handleSaveUrl}
                      disabled={syncing}
                      className="flex-1 sm:flex-none justify-center px-3.5 sm:px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white transition-all cursor-pointer whitespace-nowrap"
                    >
                      {syncing ? 'Đang đồng bộ...' : 'Lưu URL & Đồng bộ'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Direct Google Sheet Link */}
              <div className="space-y-2 pt-2 border-t border-slate-200">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-800">
                  Link trang Google Sheet kết quả (tùy chọn)
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={sheetUrlInput}
                    onChange={(e) => setSheetUrlInput(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="flex-1 px-3 sm:px-4 py-2.5 text-[16px] sm:text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-emerald-600 outline-none font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleSaveUrl}
                    className="px-4 py-2.5 rounded-xl font-bold text-xs bg-emerald-600 hover:bg-emerald-700 text-white transition-all cursor-pointer shrink-0"
                  >
                    Lưu liên kết
                  </button>
                </div>
              </div>

              {testResult && (
                <div
                  className={`p-4 rounded-xl border text-xs leading-relaxed flex items-start gap-3 ${
                    testResult.success
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-red-50 border-red-300 text-red-900'
                  }`}
                >
                  {testResult.success ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold">
                      {testResult.success ? 'KẾT NỐI THÀNH CÔNG!' : 'KẾT NỐI THẤT BẠI!'}
                    </div>
                    <div className="mt-1">{testResult.message}</div>
                    {testResult.latencyMs && (
                      <div className="mt-1 font-mono text-[11px] opacity-80">
                        Độ trễ phản hồi máy chủ: {testResult.latencyMs}ms
                      </div>
                    )}
                  </div>
                </div>
              )}

              {urlInput.trim() && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3">
                  <div>
                    <div className="font-bold text-xs text-slate-800">
                      Khởi tạo & định dạng trang KetQua
                    </div>
                  </div>
                  <button
                    onClick={handleInitSheets}
                    disabled={initingSheets}
                    className="px-4 py-2 rounded-lg font-bold text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 transition-all cursor-pointer shrink-0"
                  >
                    {initingSheets ? 'Đang khởi tạo...' : 'Khởi tạo trang KetQua'}
                  </button>
                </div>
              )}

              {initResult && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-900">
                  {initResult}
                </div>
              )}

              <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  Muốn xóa liên kết Google Sheet hiện tại?
                </span>
                <button
                  onClick={() => {
                    setUrlInput('');
                    setSheetUrlInput('');
                    setGasWebAppUrl('');
                    setGoogleSheetUrl('');
                    void saveSheetConfigToCloud('', '');
                    setTestResult(null);
                    setInitResult(null);
                    onSaved();
                  }}
                  className="text-xs font-bold text-red-600 hover:underline cursor-pointer"
                >
                  Xóa liên kết Google Sheets
                </button>
              </div>
            </div>
          )}

          {activeTab === 'guide' && (
            <div className="grid grid-cols-1 gap-3">
              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-[#0B2545] text-amber-300 font-bold flex items-center justify-center shrink-0 text-sm">
                  1
                </div>
                <div className="space-y-1">
                  <h4 className="font-bold text-xs md:text-sm text-slate-900">
                    Mở hoặc tạo Google Sheet kết quả thi
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Dùng Google Sheet hiện có của bạn hoặc tạo mới tại{' '}
                    <a
                      href="https://sheets.new"
                      target="_blank"
                      rel="noreferrer"
                      className="text-blue-600 font-bold underline inline-flex items-center gap-1"
                    >
                      sheets.new <ExternalLink className="w-3 h-3" />
                    </a>. Sheet chỉ cần 1 trang duy nhất là <strong>KetQua</strong>.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-[#0B2545] text-amber-300 font-bold flex items-center justify-center shrink-0 text-sm">
                  2
                </div>
                <div className="space-y-1">
                  <h4 className="font-bold text-xs md:text-sm text-slate-900">
                    Mở Apps Script
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Trên thanh menu Google Sheet chọn: <strong>Tiện ích mở rộng</strong> → <strong>Apps Script</strong>.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-[#0B2545] text-amber-300 font-bold flex items-center justify-center shrink-0 text-sm">
                  3
                </div>
                <div className="space-y-1">
                  <h4 className="font-bold text-xs md:text-sm text-slate-900">
                    Xóa mã cũ và dán mã mới v6
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Trong file <code>Code.gs</code>, bấm <strong>Ctrl + A</strong> → <strong>Delete</strong> → chuyển sang tab <strong>"Mã nguồn Code.gs (v6)"</strong> bấm sao chép và dán đè vào → nhấn <strong>Lưu (Ctrl + S)</strong>.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl border-2 border-amber-400 bg-amber-50/50 flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-amber-500 text-slate-950 font-black flex items-center justify-center shrink-0 text-sm">
                  4
                </div>
                <div className="space-y-1.5">
                  <h4 className="font-black text-xs md:text-sm text-amber-950 uppercase">
                    Triển khai phiên bản mới (RẤT QUAN TRỌNG)
                  </h4>
                  <ul className="text-xs text-slate-700 list-disc pl-5 space-y-1">
                    <li>Lần đầu: <strong>Triển khai → Tùy chọn triển khai mới → Ứng dụng web</strong>.</li>
                    <li>Đã từng triển khai: <strong>Triển khai → Quản lý triển khai → Sửa (bút chì) → Phiên bản chọn "Phiên bản mới" → Triển khai</strong>.</li>
                    <li>Thực thi dưới dạng: <strong>Tôi (Me)</strong>.</li>
                    <li>
                      <strong className="text-red-700 bg-red-100 px-1 py-0.5 rounded">
                        Ai có quyền truy cập: BẤT KỲ AI (ANYONE)
                      </strong>
                    </li>
                  </ul>
                </div>
              </div>

              <div className="p-4 rounded-xl border border-slate-200 bg-white flex items-start gap-3">
                <div className="w-7 h-7 rounded-full bg-[#0B2545] text-amber-300 font-bold flex items-center justify-center shrink-0 text-sm">
                  5
                </div>
                <div className="space-y-1">
                  <h4 className="font-bold text-xs md:text-sm text-slate-900">
                    Dán URL (.../exec) vào web thi
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Sao chép <strong>URL Ứng dụng web</strong> (dạng <code>https://script.google.com/macros/s/.../exec</code>), dán vào tab <strong>"Cài đặt & Kết nối URL"</strong> rồi bấm <strong>"Kiểm tra kết nối"</strong>.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'code' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <p className="text-xs text-slate-600">
                  Mã nguồn <strong>Code.gs (bản v6 — 1 trang KetQua, đồng bộ mật khẩu quản trị)</strong>:
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleDownloadCode}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 transition-all cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Tải file .gs</span>
                  </button>

                  <button
                    onClick={handleCopyCode}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-black bg-emerald-600 hover:bg-emerald-500 text-white shadow transition-all cursor-pointer"
                  >
                    {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedCode ? 'ĐÃ SAO CHÉP MÃ!' : 'SAO CHÉP TOÀN BỘ MÃ'}</span>
                  </button>
                </div>
              </div>

              <div className="relative rounded-xl overflow-hidden border border-slate-800 bg-[#07192F]">
                <pre className="p-4 text-xs font-mono text-emerald-300 overflow-x-auto max-h-96 leading-relaxed">
                  <code>{GAS_SCRIPT_SOURCE}</code>
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'structure' && (
            <div className="space-y-4 text-xs text-slate-700 leading-relaxed">
              <p>
                Google Sheet <strong>chỉ gồm duy nhất 1 trang tính tên <code>KetQua</code></strong> với 6 cột được tự động tô màu đẹp mắt:
              </p>

              <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 space-y-3">
                <div className="font-bold text-sm text-[#133E87] flex items-center gap-2">
                  <Database className="w-4 h-4 text-emerald-500" />
                  <span>Sheet duy nhất: KetQua (6 cột)</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-slate-300 text-[11px] font-mono">
                    <thead>
                      <tr className="bg-[#0B2545] text-white">
                        <th className="border p-2">A: Thời gian nộp</th>
                        <th className="border p-2">B: Họ và tên</th>
                        <th className="border p-2">C: Đơn vị</th>
                        <th className="border p-2">D: Số câu đúng</th>
                        <th className="border p-2 bg-amber-600 text-white">E: Dự đoán</th>
                        <th className="border p-2">F: Thời gian làm</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="bg-white">
                        <td className="border p-2 text-center bg-blue-50 font-bold leading-tight">
                          <div>09:30:12</div>
                          <div className="text-slate-600 font-normal">25/12/2026</div>
                        </td>
                        <td className="border p-2 font-bold text-[#0B2545]">Đại úy Nguyễn Văn An</td>
                        <td className="border p-2">Tàu 015 Trần Hưng Đạo</td>
                        <td className="border p-2 text-center font-bold bg-emerald-100 text-emerald-800">20/20</td>
                        <td className="border p-2 text-center font-bold text-amber-900 bg-amber-50">125</td>
                        <td className="border p-2 text-center font-bold">02:15</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-100 px-4 sm:px-6 py-3 sm:py-3.5 border-t border-slate-200 flex items-center justify-end shrink-0">
          <button
            onClick={onClose}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-[#0B2545] hover:bg-[#133E87] text-amber-300 transition-all cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
