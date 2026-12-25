/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { 
  Clock, 
  HelpCircle, 
  FileCheck2, 
  ShieldCheck, 
  ExternalLink
} from 'lucide-react';
import { CONTEST_CONFIG } from '../data/mockData';

interface HeaderProps {
  currentTab: 'exam' | 'history' | 'admin';
  onSelectTab: (tab: 'exam' | 'history' | 'admin') => void;
  isExamInProgress: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  onSelectTab,
  isExamInProgress
}) => {
  const [currentDateTime, setCurrentDateTime] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const days = ['Chủ Nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
      const dayName = days[now.getDay()];
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const hours = String(now.getHours()).padStart(2, '0');
      const minutes = String(now.getMinutes()).padStart(2, '0');
      const seconds = String(now.getSeconds()).padStart(2, '0');
      setCurrentDateTime(`${dayName}, ${day}/${month}/${year} - ${hours}:${minutes}:${seconds}`);
    };

    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);



  return (
    <header className="w-full bg-[#0B2545] text-white shadow-xl border-b-4 border-[#D4AF37]">
      {/* Top Banner Ribbon */}
      <div className="bg-[#07192F] py-1.5 px-4 text-xs border-b border-blue-900/40 text-slate-300">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span className="font-semibold text-amber-300 uppercase tracking-wider">{CONTEST_CONFIG.organizer}</span>
            <span className="hidden md:inline text-slate-400">|</span>
            <span className="hidden md:inline text-slate-300">Cổng thông tin thi trực tuyến chính thức</span>
          </div>
          <div className="flex items-center gap-2 text-slate-300 text-xs font-mono">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            <span>{currentDateTime || 'Đang cập nhật thời gian...'}</span>
          </div>
        </div>
      </div>

      {/* Main Brand & Emblem Banner */}
      <div className="max-w-7xl mx-auto px-4 py-4 md:py-6 flex flex-col md:flex-row items-center justify-between gap-4">
        {/* Emblem & Title */}
        <div className="flex flex-col sm:flex-row items-center gap-4 text-center md:text-left">
          {/* Lữ đoàn 162 Official Emblem */}
          <div className="relative shrink-0 flex items-center justify-center w-20 h-20 md:w-24 md:h-24 rounded-2xl bg-white p-1.5 shadow-lg ring-2 ring-[#D4AF37] overflow-hidden">
            <img
              src="/assets/aistudio/image_55100d75.png"
              alt="Logo Lữ đoàn 162 - Đơn vị Anh hùng Lực lượng vũ trang nhân dân"
              className="w-full h-full object-contain"
            />
          </div>

          <div>
            <div className="flex items-center gap-2 justify-center md:justify-start">
              <span className="bg-gradient-to-r from-red-700 to-amber-600 text-amber-100 text-[10px] md:text-xs font-black px-2.5 py-0.5 rounded uppercase tracking-wider border border-amber-400/60 shadow-sm">
                VÙNG 4 HẢI QUÂN • LỮ ĐOÀN 162
              </span>
              <span className="text-amber-300 text-xs font-bold font-mono">{CONTEST_CONFIG.edition}</span>
            </div>
            <h1 className="text-lg md:text-2xl font-black uppercase text-amber-300 tracking-wide mt-1 drop-shadow-sm font-['Playfair_Display',serif]">
              {CONTEST_CONFIG.title}
            </h1>
            <p className="text-xs md:text-sm text-slate-100 font-semibold mt-0.5 max-w-3xl leading-snug">
              {CONTEST_CONFIG.subTitle}
            </p>
          </div>
        </div>

        {/* Right side military badge */}
        <div className="hidden sm:flex items-center gap-3 bg-[#07192F]/80 border border-amber-400/40 px-4 py-2.5 rounded-xl shadow-inner max-w-xs lg:max-w-sm shrink-0">
          <div className="text-right">
            <div className="text-[10px] uppercase tracking-wider text-amber-400 font-extrabold">
              TRUYỀN THỐNG LỮ ĐOÀN 162
            </div>
            <div className="text-xs font-bold text-white italic leading-snug">
              “Sẵn sàng chiến đấu, chính quy tinh nhuệ, đoàn kết hiệp đồng, quyết chiến quyết thắng”
            </div>
          </div>
          <div className="w-8 h-8 rounded-full bg-amber-500/20 border border-amber-400/60 flex items-center justify-center text-amber-300 font-black text-xs shrink-0">
            ★
          </div>
        </div>
      </div>

      {/* Navigation Bar */}
      <nav className="bg-[#133E87] border-t border-blue-800/80 px-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between overflow-x-auto py-1 text-sm font-semibold">
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              onClick={() => !isExamInProgress && onSelectTab('exam')}
              disabled={isExamInProgress}
              className={`px-3.5 py-2 rounded-md transition-all flex items-center gap-2 text-xs sm:text-sm ${
                currentTab === 'exam'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow'
                  : 'text-slate-200 hover:bg-blue-800/60 hover:text-white'
              } ${isExamInProgress ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <FileCheck2 className="w-4 h-4" />
              <span>Vào Thi Trực Tuyến</span>
            </button>

            <button
              onClick={() => !isExamInProgress && onSelectTab('history')}
              disabled={isExamInProgress}
              className={`px-3.5 py-2 rounded-md transition-all flex items-center gap-2 text-xs sm:text-sm ${
                currentTab === 'history'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow'
                  : 'text-slate-200 hover:bg-blue-800/60 hover:text-white'
              } ${isExamInProgress ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Lịch Sử Bài Thi</span>
            </button>
          </div>

          <div className="hidden lg:flex items-center gap-3 text-xs text-amber-200/90 pr-2">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400"></span>
              Thời gian làm bài: 15 phút
            </span>
            <span>•</span>
            <span>Quy mô: 4 Tuần thi</span>
          </div>
        </div>
      </nav>
    </header>
  );
};
