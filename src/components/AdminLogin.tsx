/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { Lock, User, Eye, EyeOff, ArrowLeft, AlertTriangle, ShieldCheck, Loader2 } from 'lucide-react';
import { verifyAdminPasswordRemote, setAdminAuthenticated } from '../services/gasApi';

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
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!username.trim()) {
      setError('Vui lòng nhập tên đăng nhập quản trị.');
      return;
    }

    if (!password.trim()) {
      setError('Vui lòng nhập mật khẩu quản trị.');
      return;
    }

    setError('');
    setIsVerifying(true);
    try {
      const check = await verifyAdminPasswordRemote(username, password.trim());
      if (!check.valid) {
        setError(check.warning || 'Tên đăng nhập hoặc mật khẩu quản trị không chính xác.');
        return;
      }

      setAdminAuthenticated(true);
      onLoginSuccess();
    } catch {
      setError('Không thể xác thực đăng nhập lúc này. Vui lòng thử lại.');
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto py-4 sm:py-6 md:py-10">
      <div className="mb-3 sm:mb-4">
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
        <div className="bg-[#0B2545] text-white px-4 sm:px-6 py-4 sm:py-5 border-b-2 border-amber-500 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h2 className="font-bold text-base md:text-lg uppercase tracking-wider text-amber-100">
              Đăng Nhập Quản Trị
            </h2>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 sm:space-y-5">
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
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Nhập tên tài khoản quản trị"
                className="w-full pl-9 pr-3 py-2.5 text-[16px] sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] focus:border-[#133E87] outline-none transition-all font-medium"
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
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Nhập mật khẩu quản trị"
                className="w-full pl-9 pr-10 py-2.5 text-[16px] sm:text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#133E87] focus:border-[#133E87] outline-none transition-all font-medium"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="pt-1">
            <button
              type="submit"
              disabled={isVerifying}
              className="w-full py-3 px-4 rounded-xl font-bold text-sm uppercase tracking-wider bg-[#0B2545] hover:bg-[#133E87] disabled:opacity-60 text-amber-300 transition-all shadow-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {isVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang kiểm tra...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Đăng nhập</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
