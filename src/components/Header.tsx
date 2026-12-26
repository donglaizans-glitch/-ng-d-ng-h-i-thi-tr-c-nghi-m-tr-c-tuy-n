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
      <div className="bg-[#07192F] py-1 sm:py-1.5 px-3 sm:px-4 text-[11px] sm:text-xs border-b border-blue-900/40 text-slate-300">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1 sm:gap-2 text-center">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 min-w-0 max-w-full">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
            <span className="font-semibold text-amber-300 uppercase tracking-wider leading-tight">{CONTEST_CONFIG.organizer}</span>
          </div>
          <div className="flex items-center gap-1.5 text-slate-300 text-[10px] sm:text-xs font-mono whitespace-nowrap">
            <Clock className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400 shrink-0" />
            <span>{currentDateTime || 'Đang cập nhật thời gian...'}</span>
          </div>
        </div>
      </div>

      {/* Main Brand & Emblem Banner */}
      <div className="relative w-full overflow-hidden">
        <img
          src="/assets/aistudio/image_5a6b8222.png"
          alt=""
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#07192F]/80 via-[#0B2545]/40 to-[#07192F]/75 pointer-events-none"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-3 sm:px-4 py-3 sm:py-4 md:py-6 flex flex-wrap lg:flex-nowrap items-center justify-center sm:justify-between gap-x-4 sm:gap-x-4 gap-y-2.5 sm:gap-y-3 lg:gap-4">
          {/* Lữ đoàn 162 Official Emblem (no background box) */}
          <div className="order-1 relative shrink-0 flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 md:w-28 md:h-28">
            <img
              src="/assets/aistudio/logo_162_transparent.png"
              alt="Logo Lữ đoàn 162 - Đơn vị Anh hùng Lực lượng vũ trang nhân dân"
              className="w-full h-full object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
            />
          </div>

          {/* Title & Taglines */}
          <div className="order-3 sm:order-2 basis-full sm:basis-0 sm:flex-1 min-w-0 text-center sm:text-left">
            <h1 className="text-[clamp(1rem,4.4vw,1.5rem)] leading-tight font-extrabold uppercase text-amber-300 tracking-wide drop-shadow-[0_2px_4px_rgba(0,0,0,0.85)] font-['Be_Vietnam_Pro',sans-serif] lining-nums">
              {CONTEST_CONFIG.title.includes('LỮ ĐOÀN 162') ? (
                <>
                  {CONTEST_CONFIG.title.replace('LỮ ĐOÀN 162', '').trim()}{' '}
                  <span className="block sm:inline whitespace-nowrap">LỮ ĐOÀN 162</span>
                </>
              ) : (
                CONTEST_CONFIG.title
              )}
            </h1>
            <p className="text-[11px] sm:text-xs md:text-sm text-white font-semibold mt-1 max-w-3xl leading-snug text-center sm:text-left drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
              CHÀO MỪNG KỶ NIỆM 25 NĂM NGÀY TRUYỀN THỐNG LỮ ĐOÀN
              <span className="block">(09/01/2002-09/01/2027)</span>
            </p>
            <p className="mt-1.5 text-[13px] sm:text-sm md:text-[15px] text-amber-200 leading-relaxed text-center sm:text-left drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] font-['UTM_Androgyne','Lobster',cursive]">
              <span className="block">“Chung một lý tưởng, Vững một niềm tin, Cùng một khát vọng,</span>
              <span className="block">Biến ý chí thành sức mạnh trên từng hải trình”</span>
            </p>
          </div>

          {/* Right side military motto (floating directly on water) */}
          <div className="order-4 lg:order-3 basis-full lg:basis-auto text-center lg:text-right shrink-0 mt-0.5 lg:mt-0">
            <div className="text-[clamp(0.5625rem,2.4vw,0.75rem)] md:text-[11px] lg:text-xs font-bold text-white italic leading-snug drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)]">
              {(() => {
                const splitMarker = 'CHÍNH QUY TINH NHUỆ,';
                const idx = CONTEST_CONFIG.traditionMotto.indexOf(splitMarker);
                if (idx !== -1) {
                  const firstLine = CONTEST_CONFIG.traditionMotto.slice(0, idx + splitMarker.length);
                  const secondLine = CONTEST_CONFIG.traditionMotto.slice(idx + splitMarker.length).trim();
                  return (
                    <>
                      <span className="block whitespace-nowrap">“{firstLine}</span>
                      <span className="block whitespace-nowrap">{secondLine}”</span>
                    </>
                  );
                }
                return <>“{CONTEST_CONFIG.traditionMotto}”</>;
              })()}
            </div>
          </div>

          {/* Right side AHLLVTND Medal Badge (height matches Logo 162) */}
          <div className="order-2 sm:order-3 lg:order-4 relative shrink-0 flex items-center justify-center h-16 sm:h-20 md:h-28">
            <img
              src="/assets/aistudio/AHLLVTND2__1__d3917a0f.png"
              alt="Huy hiệu Anh hùng Lực lượng vũ trang nhân dân"
              className="h-full w-auto object-contain drop-shadow-[0_4px_10px_rgba(0,0,0,0.65)]"
            />
          </div>
        </div>
      </div>

      {/* Navigation Bar */}
      <nav className="bg-[#133E87] border-t border-blue-800/80 px-2 sm:px-4">
        <div className="max-w-7xl mx-auto py-1 text-sm font-semibold">
          <div className="grid grid-cols-2 sm:flex sm:items-center gap-1.5 sm:gap-2">
            <button
              onClick={() => !isExamInProgress && onSelectTab('exam')}
              disabled={isExamInProgress}
              className={`w-full sm:w-auto px-2 sm:px-3.5 py-2 rounded-md transition-all flex items-center justify-center gap-1.5 sm:gap-2 text-[12px] sm:text-sm whitespace-nowrap ${
                currentTab === 'exam'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow'
                  : 'text-slate-200 hover:bg-blue-800/60 hover:text-white'
              } ${isExamInProgress ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <FileCheck2 className="w-4 h-4 shrink-0" />
              <span>Vào Thi Trực Tuyến</span>
            </button>

            <button
              onClick={() => !isExamInProgress && onSelectTab('history')}
              disabled={isExamInProgress}
              className={`w-full sm:w-auto px-2 sm:px-3.5 py-2 rounded-md transition-all flex items-center justify-center gap-1.5 sm:gap-2 text-[12px] sm:text-sm whitespace-nowrap ${
                currentTab === 'history'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow'
                  : 'text-slate-200 hover:bg-blue-800/60 hover:text-white'
              } ${isExamInProgress ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Lịch Sử Bài Thi</span>
            </button>
          </div>
        </div>
      </nav>
    </header>
  );
};
