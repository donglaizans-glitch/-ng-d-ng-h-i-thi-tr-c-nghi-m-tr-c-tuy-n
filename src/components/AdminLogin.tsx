/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Lock, User, Eye, EyeOff, ArrowLeft, AlertTriangle, ShieldCheck } from 'lucide-react';
import { verifyAdminCredentials } from '../utils/adminLogic';
import { getStoredAdminPassword, setAdminAuthenticated } from '../services/gasApi';

interface AdminLoginProps {
  onLoginSuccess: () => void;
  onBackToExam: () => void;
}

export const AdminLogin: React.FC<AdminLoginProps> = ({
  onLoginSuccess,
  onBackToExam,
}) => {
  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!username.trim()) {
      setError('Vui lòng nhập tên đăng nhập quản trị.');
      return;
    }

    if (!password) {
      setError('Vui lòng nhập mật khẩu quản trị.');
      return;
    }

    const storedPassword = getStoredAdminPassword();
    if (!verifyAdminCredentials(username, password, storedPassword)) {
      setError('Tên đăng nhập hoặc mật khẩu quản trị không chính xác.');
      return;
    }

    setError('');
    setAdminAuthenticated(true);
    onLoginSuccess();
  };

  return (
    <div className="max-w-lg mx-auto py-6 md:py-10">
      <div className="mb-4">
        <button
          type="button"
          onClick={onBackToExam}
          className="inline-flex items-center gap-2 text-xs font-bold text-[#0B2545] hover:text-[#133E87] transition-colors cursor-pointer py-1.5"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Quay lại trang thi</span>
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-md overflow-hidden">
        <div className="bg-[#0B2545] text-white px-6 py-5 border-b-2 border-amber-500 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h2 className="font-bold text-base md:text-lg uppercase tracking-wider text-amber-100">
              Đăng Nhập Quyền Quản Trị
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Ban Tổ chức Hội thi tìm hiểu Lữ đoàn 162 - Vùng 4 Hải quân
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-300 text-red-800 text-xs rounded-lg p-3 flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="admin-username"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
            >
              Tên đăng nhập <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                id="admin-username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên tài khoản quản trị"
                className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] focus:border-[#133E87] outline-none transition-all font-medium"
                autoFocus
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-xs font-bold uppercase tracking-wider text-slate-700 mb-1.5"
            >
              Mật khẩu <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu quản trị"
                className="w-full pl-9 pr-10 py-2.5 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] focus:border-[#133E87] outline-none transition-all font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-1 space-y-2.5">
            <button
              type="submit"
              className="w-full py-3 px-4 rounded-xl font-bold text-sm uppercase tracking-wider bg-[#0B2545] hover:bg-[#133E87] text-amber-300 transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4" />
              <span>Đăng nhập Quản trị</span>
            </button>

            <button
              type="button"
              onClick={onBackToExam}
              className="w-full py-2.5 px-4 rounded-xl font-semibold text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 transition-all cursor-pointer"
            >
              Hủy và quay lại trang thi
            </button>
          </div>
        </form>

        <div className="bg-slate-50 px-6 py-3.5 border-t border-slate-200 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>
            Tài khoản mặc định: <strong className="font-mono text-slate-900">admin</strong>
          </span>
          <span>
            Mật khẩu mặc định: <strong className="font-mono text-slate-900">admin162</strong>
          </span>
        </div>
      </div>
    </div>
  );
};
