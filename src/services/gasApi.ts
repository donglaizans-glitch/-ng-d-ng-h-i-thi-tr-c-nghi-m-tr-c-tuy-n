/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Question, Candidate, AnswerRecord, SubmissionResult, LeaderboardEntry, WeekId } from '../types';
import { MOCK_QUESTIONS, MOCK_LEADERBOARD, WEEKS_DATA } from '../data/mockData';
import {
  CustomQuestionRecord,
  AdminResultRow,
  NewQuestionInput,
  ContestMonthConfig,
  MonthlyQuestionBank,
  DEFAULT_CONTEST_MONTH,
  getCurrentContestMonth,
  MAX_CHOICE_QUESTIONS_PER_WEEK,
  MAX_QUESTION_BANK_SIZE,
  buildAdminResultsList,
  canAddMoreChoiceQuestions,
  cloneMonthlyBankForNewMonth,
  createEmptyMonthlyBank,
  findNearestPreviousMonthBank,
  getMonthKey,
  getNextQuestionId,
  mergeWeekQuestions,
  pickRandomExamQuestions,
  verifyAdminCredentials,
} from '../utils/adminLogic';
import {
  CloudQuestionBank,
  CloudSheetConfig,
  changeAdminPasswordInCloud,
  fetchQuestionBankFromCloud,
  fetchSubmissionsFromCloud,
  saveSubmissionToCloud,
  verifyAdminPasswordInCloud,
} from './cloudSync';

export type { MonthlyQuestionBank };

const GAS_URL_STORAGE_KEY = 'ld162_gas_webapp_url';
const GOOGLE_SHEET_URL_KEY = 'ld162_google_sheet_url';
const LOCAL_RESULTS_KEY = 'ld162_local_submissions';
const MONTHLY_BANKS_KEY = 'ld162_monthly_question_banks_v2';
const ACTIVE_MONTH_KEY = 'ld162_active_contest_month_v3';
const ADMIN_SESSION_KEY = 'ld162_admin_authenticated';
const ADMIN_PASSWORD_KEY = 'ld162_admin_password';

/**
 * URL Google Apps Script Web App được gắn ngầm trực tiếp vào hệ thống.
 * Khi dán URL vào đây, hệ thống tự động ghi toàn bộ dữ liệu bài thi về Google Sheet
 * mà hoàn toàn không cần hiển thị bất kỳ nút cài đặt hay thông tin kỹ thuật nào trên web.
 */
export const DEFAULT_GAS_URL = '';

let cachedCloudGasUrl = '';
let cachedCloudSheetUrl = '';
let cachedCloudQuestions: Question[] | null = null;

export function applyCloudSheetConfig(config: CloudSheetConfig): void {
  cachedCloudGasUrl = config.gasWebAppUrl || '';
  cachedCloudSheetUrl = config.googleSheetUrl || '';
  try {
    if (cachedCloudGasUrl) {
      localStorage.setItem(GAS_URL_STORAGE_KEY, cachedCloudGasUrl);
    } else {
      localStorage.removeItem(GAS_URL_STORAGE_KEY);
    }
    if (cachedCloudSheetUrl) {
      localStorage.setItem(GOOGLE_SHEET_URL_KEY, cachedCloudSheetUrl);
    } else {
      localStorage.removeItem(GOOGLE_SHEET_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function applyCloudQuestionBank(bank: CloudQuestionBank): void {
  if (Array.isArray(bank.questions) && bank.questions.length > 0) {
    cachedCloudQuestions = bank.questions;
  } else if (bank.isDefault) {
    cachedCloudQuestions = null;
  }
}

export function getGasWebAppUrl(): string {
  return DEFAULT_GAS_URL || cachedCloudGasUrl || localStorage.getItem(GAS_URL_STORAGE_KEY) || localStorage.getItem('baocaovien_gas_webapp_url') || '';
}

export function setGasWebAppUrl(url: string): void {
  const trimmed = url.trim();
  cachedCloudGasUrl = trimmed;
  if (trimmed) {
    localStorage.setItem(GAS_URL_STORAGE_KEY, trimmed);
  } else {
    localStorage.removeItem(GAS_URL_STORAGE_KEY);
    localStorage.removeItem('baocaovien_gas_webapp_url');
  }
}

export function getGoogleSheetUrl(): string {
  if (cachedCloudSheetUrl) return cachedCloudSheetUrl;
  try {
    return localStorage.getItem(GOOGLE_SHEET_URL_KEY) || '';
  } catch {
    return '';
  }
}

export function setGoogleSheetUrl(url: string): void {
  const trimmed = url.trim();
  cachedCloudSheetUrl = trimmed;
  try {
    if (trimmed) {
      localStorage.setItem(GOOGLE_SHEET_URL_KEY, trimmed);
    } else {
      localStorage.removeItem(GOOGLE_SHEET_URL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function isAdminAuthenticated(): boolean {
  try {
    return sessionStorage.getItem(ADMIN_SESSION_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setAdminAuthenticated(authenticated: boolean): void {
  try {
    if (authenticated) {
      sessionStorage.setItem(ADMIN_SESSION_KEY, 'true');
    } else {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getStoredAdminPassword(): string | null {
  try {
    return localStorage.getItem(ADMIN_PASSWORD_KEY);
  } catch {
    return null;
  }
}

export function setStoredAdminPassword(newPassword: string): void {
  try {
    localStorage.setItem(ADMIN_PASSWORD_KEY, newPassword);
  } catch {
    // ignore storage errors
  }
}

export function clearStoredAdminPassword(): void {
  try {
    localStorage.removeItem(ADMIN_PASSWORD_KEY);
  } catch {
    // ignore storage errors
  }
}

let cachedCloudAuthUrl = '';

async function checkCloudPasswordSupport(gasUrl: string): Promise<'supported' | 'outdated' | 'unreachable'> {
  if (!gasUrl) return 'unreachable';
  if (cachedCloudAuthUrl === gasUrl) return 'supported';
  try {
    const pingUrl = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}action=ping&_t=${Date.now()}`;
    const response = await fetch(pingUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return 'unreachable';
    const data = await response.json();
    if (data && data.success && Number(data.scriptVersion) >= 6 && data.supportsCloudPassword === true) {
      cachedCloudAuthUrl = gasUrl;
      return 'supported';
    }
    return 'outdated';
  } catch {
    return 'unreachable';
  }
}

export async function verifyAdminPasswordRemote(
  username: string,
  password: string
): Promise<{
  valid: boolean;
  source: 'cloud' | 'local';
  warning?: string;
}> {
  const cleanUser = username.trim();
  const cleanPass = password.trim();

  // Ưu tiên xác thực trực tiếp qua cơ sở dữ liệu đám mây (tự động đồng bộ mọi thiết bị, không cần cài đặt thêm)
  const cloudCheck = await verifyAdminPasswordInCloud(cleanUser, cleanPass);
  if (cloudCheck.reachedCloud) {
    if (cloudCheck.valid) {
      clearStoredAdminPassword();
    }
    return { valid: cloudCheck.valid, source: 'cloud' };
  }

  // Dự phòng khi mất mạng: kiểm tra GAS (nếu đã cấu hình v6) hoặc local
  const gasUrl = getGasWebAppUrl();
  if (gasUrl) {
    const support = await checkCloudPasswordSupport(gasUrl);
    if (support === 'supported') {
      try {
        const response = await fetch(gasUrl, {
          method: 'POST',
          redirect: 'follow',
          headers: {
            'Content-Type': 'text/plain;charset=utf-8',
          },
          body: JSON.stringify({
            action: 'verifyAdmin',
            username: cleanUser,
            password: cleanPass,
          }),
        });
        if (response.ok) {
          const json = await response.json();
          if (json && json.success && json.authAction === 'verifyAdmin' && typeof json.valid === 'boolean') {
            if (json.valid) {
              clearStoredAdminPassword();
            }
            return { valid: json.valid, source: 'cloud' };
          }
        }
      } catch {
        // Fallback below
      }
    }
  }

  const localValid = verifyAdminCredentials(cleanUser, cleanPass, getStoredAdminPassword());
  return {
    valid: localValid,
    source: 'local',
    warning: localValid
      ? undefined
      : 'Không thể kết nối máy chủ để xác thực mật khẩu. Vui lòng kiểm tra kết nối mạng.',
  };
}

export async function changeAdminPasswordRemote(
  currentPassword: string,
  newPassword: string
): Promise<{
  success: boolean;
  syncedToCloud: boolean;
  message: string;
}> {
  const result = await changeAdminPasswordInCloud(currentPassword, newPassword);
  if (result.success) {
    clearStoredAdminPassword();
    return {
      success: true,
      syncedToCloud: true,
      message: result.message,
    };
  }
  return {
    success: false,
    syncedToCloud: false,
    message: result.message,
  };
}

function getAllMonthlyBanksMap(): Record<string, MonthlyQuestionBank> {
  const currentMonth = getCurrentContestMonth();
  const defaultKey = getMonthKey(currentMonth);
  try {
    const raw = localStorage.getItem(MONTHLY_BANKS_KEY);
    const parsed: Record<string, MonthlyQuestionBank> = raw ? JSON.parse(raw) : {};
    if (!parsed[defaultKey]) {
      parsed[defaultKey] = createEmptyMonthlyBank(currentMonth, false);
    }
    return parsed;
  } catch {
    return {
      [defaultKey]: createEmptyMonthlyBank(currentMonth, false),
    };
  }
}

function saveAllMonthlyBanksMap(map: Record<string, MonthlyQuestionBank>): void {
  try {
    localStorage.setItem(MONTHLY_BANKS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getActiveContestMonth(): ContestMonthConfig {
  const currentMonth = getCurrentContestMonth();
  try {
    const raw = localStorage.getItem(ACTIVE_MONTH_KEY);
    if (!raw) return currentMonth;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.month === 'number' &&
      parsed.month >= 1 &&
      parsed.month <= 12 &&
      typeof parsed.year === 'number'
    ) {
      return { month: parsed.month, year: parsed.year };
    }
    return currentMonth;
  } catch {
    return currentMonth;
  }
}

export function setActiveContestMonth(config: ContestMonthConfig | null): void {
  try {
    if (config) {
      localStorage.setItem(ACTIVE_MONTH_KEY, JSON.stringify(config));
    } else {
      localStorage.removeItem(ACTIVE_MONTH_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getAvailableContestMonths(): MonthlyQuestionBank[] {
  const map = getAllMonthlyBanksMap();
  return Object.values(map).sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    return a.month - b.month;
  });
}

export function switchActiveContestMonth(targetMonth: ContestMonthConfig): void {
  const map = getAllMonthlyBanksMap();
  const key = getMonthKey(targetMonth);
  if (!map[key]) {
    const nearestPrev = findNearestPreviousMonthBank(map, targetMonth);
    map[key] = cloneMonthlyBankForNewMonth(targetMonth, nearestPrev);
    saveAllMonthlyBanksMap(map);
  }
  setActiveContestMonth(targetMonth);
}

function getActiveMonthBank(): { key: string; bank: MonthlyQuestionBank; allMap: Record<string, MonthlyQuestionBank> } {
  const active = getActiveContestMonth();
  const key = getMonthKey(active);
  const allMap = getAllMonthlyBanksMap();
  if (!allMap[key]) {
    const nearestPrev = findNearestPreviousMonthBank(allMap, active);
    allMap[key] = cloneMonthlyBankForNewMonth(active, nearestPrev);
  }
  return { key, bank: allMap[key], allMap };
}

export function getActiveMonthBankMeta(): MonthlyQuestionBank {
  const { bank } = getActiveMonthBank();
  return bank;
}

export function isActiveMonthBlankNew(): boolean {
  const { bank } = getActiveMonthBank();
  return Boolean(bank.isBlankNewMonth);
}

export function getQuestionsForWeekSync(weekId: WeekId): Question[] {
  if (weekId === 'Tuan_1' && cachedCloudQuestions && cachedCloudQuestions.length > 0) {
    return cachedCloudQuestions;
  }
  const base = MOCK_QUESTIONS[weekId] || MOCK_QUESTIONS['Tuan_1'] || [];
  const { bank } = getActiveMonthBank();
  const custom = bank.customQuestions.filter((q) => q.weekId === weekId);
  const deletedIds = bank.deletedIdsByWeek[weekId] || [];
  const replacedMap = bank.replacedQuestionsByWeek[weekId] || {};
  const customPred = bank.customPredictionsByWeek[weekId] || null;

  return mergeWeekQuestions(base, custom, deletedIds, {
    replaceDefaultChoices: bank.isBlankNewMonth,
    replacedQuestionsMap: replacedMap,
    customPrediction: customPred,
    maxChoiceQuestions: MAX_QUESTION_BANK_SIZE,
  });
}

export function addCustomQuestion(input: NewQuestionInput): CustomQuestionRecord {
  const { key, bank, allMap } = getActiveMonthBank();
  const currentQuestions = getQuestionsForWeekSync(input.weekId);
  const currentChoiceCount = currentQuestions.filter((q) => q.type !== 'prediction').length;

  const limitCheck = canAddMoreChoiceQuestions(currentChoiceCount);
  if (!limitCheck.allowed) {
    throw new Error(limitCheck.reason || 'Đã đạt giới hạn 20 câu trắc nghiệm cho tuần này.');
  }

  const nextId = getNextQuestionId([...currentQuestions, ...bank.customQuestions]);

  const newRecord: CustomQuestionRecord = {
    id: nextId,
    weekId: input.weekId,
    type: 'choice',
    question: input.question.trim(),
    options: {
      A: input.optionA.trim(),
      B: input.optionB.trim(),
      C: input.optionC.trim(),
      D: input.optionD.trim(),
    },
    correctOption: input.correctOption,
    topic: input.topic.trim() || (bank.isBlankNewMonth ? 'Câu hỏi tháng mới' : 'Câu hỏi bổ sung'),
    explanation: input.explanation.trim() || undefined,
    createdAt: new Date().toLocaleString('vi-VN'),
    isCustom: true,
  };

  bank.customQuestions.push(newRecord);
  allMap[key] = bank;
  saveAllMonthlyBanksMap(allMap);

  return newRecord;
}

export function replaceQuestionInWeek(
  weekId: WeekId,
  targetQuestionId: number,
  input: NewQuestionInput
): CustomQuestionRecord {
  const { key, bank, allMap } = getActiveMonthBank();

  const updatedRecord: CustomQuestionRecord = {
    id: targetQuestionId,
    weekId,
    type: 'choice',
    question: input.question.trim(),
    options: {
      A: input.optionA.trim(),
      B: input.optionB.trim(),
      C: input.optionC.trim(),
      D: input.optionD.trim(),
    },
    correctOption: input.correctOption,
    topic: input.topic.trim() || 'Câu hỏi thay thế',
    explanation: input.explanation.trim() || undefined,
    createdAt: new Date().toLocaleString('vi-VN'),
    isCustom: true,
  };

  const customIndex = bank.customQuestions.findIndex(
    (q) => q.weekId === weekId && q.id === targetQuestionId
  );

  if (customIndex >= 0) {
    bank.customQuestions[customIndex] = updatedRecord;
  } else {
    if (!bank.replacedQuestionsByWeek[weekId]) {
      bank.replacedQuestionsByWeek[weekId] = {};
    }
    bank.replacedQuestionsByWeek[weekId]![targetQuestionId] = updatedRecord;
  }

  allMap[key] = bank;
  saveAllMonthlyBanksMap(allMap);
  return updatedRecord;
}

/**
 * Thay thế toàn bộ câu hỏi trắc nghiệm của 1 tuần thi bằng danh sách câu hỏi mới nhập từ file Excel
 * (chỉ áp dụng riêng cho đúng tuần và tháng đang chọn, tối đa 20 câu trắc nghiệm).
 */
export function replaceWeekQuestionsBatch(
  weekId: WeekId,
  inputs: NewQuestionInput[],
  predictionText?: string
): { savedCount: number; updatedPrediction: boolean } {
  const { key, bank, allMap } = getActiveMonthBank();
  const base = MOCK_QUESTIONS[weekId] || MOCK_QUESTIONS['Tuan_1'] || [];
  const baseChoiceIds = base.filter((q) => q.type !== 'prediction').map((q) => q.id);

  // Xóa danh sách câu hỏi cũ của tuần này (chỉ trong tháng đang chọn)
  bank.customQuestions = bank.customQuestions.filter((q) => q.weekId !== weekId);
  bank.replacedQuestionsByWeek[weekId] = {};
  bank.deletedIdsByWeek[weekId] = [...baseChoiceIds];

  const nowStr = new Date().toLocaleString('vi-VN');
  const maxBaseId = base.reduce((m, q) => (q.id > m ? q.id : m), 21);
  const idOffset = Math.max(100, maxBaseId + 1);
  const capped = inputs.slice(0, MAX_QUESTION_BANK_SIZE);
  const newRecords: CustomQuestionRecord[] = capped.map((input, idx) => ({
    id: idOffset + idx,
    weekId,
    type: 'choice',
    question: input.question.trim(),
    options: {
      A: input.optionA.trim(),
      B: input.optionB.trim(),
      C: input.optionC.trim(),
      D: input.optionD.trim(),
    },
    correctOption: input.correctOption,
    topic: input.topic.trim() || 'Câu hỏi từ Excel',
    explanation: input.explanation.trim() || undefined,
    createdAt: nowStr,
    isCustom: true,
  }));

  bank.customQuestions.push(...newRecords);

  let updatedPrediction = false;
  if (predictionText && predictionText.trim()) {
    const basePred = base.find((q) => q.type === 'prediction');
    bank.customPredictionsByWeek[weekId] = {
      id: basePred?.id || 21,
      type: 'prediction',
      question: predictionText.trim(),
      predictionPrompt: basePred?.predictionPrompt,
      topic: basePred?.topic || 'Dự đoán số người trả lời đúng',
      explanation: basePred?.explanation,
    };
    updatedPrediction = true;
  }

  allMap[key] = bank;
  saveAllMonthlyBanksMap(allMap);
  cachedCloudQuestions = null;
  if (weekId === 'Tuan_1') {
    cachedCloudQuestions = getQuestionsForWeekSync(weekId);
  }

  return { savedCount: newRecords.length, updatedPrediction };
}

export function updateWeekPredictionQuestion(
  weekId: WeekId,
  questionText: string,
  explanation?: string
): Question {
  const base = MOCK_QUESTIONS[weekId] || MOCK_QUESTIONS['Tuan_1'] || [];
  const basePred = base.find((q) => q.type === 'prediction');
  const updated: Question = {
    id: basePred?.id || 21,
    type: 'prediction',
    question: questionText.trim(),
    predictionPrompt: basePred?.predictionPrompt,
    topic: basePred?.topic || 'Dự đoán số người trả lời đúng',
    explanation: explanation?.trim() || basePred?.explanation,
  };

  const { key, bank, allMap } = getActiveMonthBank();
  bank.customPredictionsByWeek[weekId] = updated;
  allMap[key] = bank;
  saveAllMonthlyBanksMap(allMap);
  return updated;
}

export function getPreviewForNewMonth(targetMonth: ContestMonthConfig): {
  sourceMonth: ContestMonthConfig | null;
  alreadyExists: boolean;
} {
  const allMap = getAllMonthlyBanksMap();
  const key = getMonthKey(targetMonth);
  const nearestPrev = findNearestPreviousMonthBank(allMap, targetMonth);
  return {
    sourceMonth: nearestPrev ? { month: nearestPrev.month, year: nearestPrev.year } : null,
    alreadyExists: Boolean(allMap[key]),
  };
}

export function startNewMonthQuestionCycle(nextMonth: ContestMonthConfig): {
  createdBank: MonthlyQuestionBank;
  sourceMonth: ContestMonthConfig | null;
} {
  const allMap = getAllMonthlyBanksMap();
  const nextKey = getMonthKey(nextMonth);
  const nearestPrev = findNearestPreviousMonthBank(allMap, nextMonth);

  // Tháng tiếp theo lấy bộ câu hỏi của tháng trước gần nhất làm nền; bản sao độc lập cho từng tháng
  const createdBank = cloneMonthlyBankForNewMonth(nextMonth, nearestPrev);
  allMap[nextKey] = createdBank;
  saveAllMonthlyBanksMap(allMap);
  setActiveContestMonth(nextMonth);

  return {
    createdBank,
    sourceMonth: nearestPrev ? { month: nearestPrev.month, year: nearestPrev.year } : null,
  };
}

export function deleteQuestionForWeek(weekId: WeekId, questionId: number): void {
  const { key, bank, allMap } = getActiveMonthBank();
  const isCustom = bank.customQuestions.some(
    (q) => q.weekId === weekId && q.id === questionId
  );

  if (isCustom) {
    bank.customQuestions = bank.customQuestions.filter(
      (q) => !(q.weekId === weekId && q.id === questionId)
    );
  } else {
    const list = bank.deletedIdsByWeek[weekId] || [];
    if (!list.includes(questionId)) {
      bank.deletedIdsByWeek[weekId] = [...list, questionId];
    }
  }

  if (bank.replacedQuestionsByWeek[weekId]) {
    delete bank.replacedQuestionsByWeek[weekId]![questionId];
  }

  allMap[key] = bank;
  saveAllMonthlyBanksMap(allMap);
}

export function resetWeekQuestionsToDefault(weekId: WeekId): void {
  const { key, bank, allMap } = getActiveMonthBank();
  bank.customQuestions = bank.customQuestions.filter((q) => q.weekId !== weekId);
  delete bank.deletedIdsByWeek[weekId];
  delete bank.replacedQuestionsByWeek[weekId];
  delete bank.customPredictionsByWeek[weekId];

  // Khi khôi phục mặc định cho tuần, trả lại bộ 20 câu mặc định ban đầu
  if (bank.isBlankNewMonth) {
    const remainingWeeksHaveNoCustom = bank.customQuestions.length === 0;
    if (remainingWeeksHaveNoCustom && key === getMonthKey(getCurrentContestMonth())) {
      bank.isBlankNewMonth = false;
    }
  }

  allMap[key] = bank;
  saveAllMonthlyBanksMap(allMap);
  if (weekId === 'Tuan_1') {
    cachedCloudQuestions = null;
  }
}

/**
 * Kiểm tra kết nối tới GAS Web App
 */
export async function testGasConnection(url?: string): Promise<{ success: boolean; message: string; latencyMs?: number }> {
  const targetUrl = url || getGasWebAppUrl();
  if (!targetUrl) {
    return {
      success: false,
      message: 'Chưa cấu hình URL Google Apps Script Web App.'
    };
  }

  const start = Date.now();
  try {
    const pingUrl = `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}action=ping&_t=${Date.now()}`;
    const response = await fetch(pingUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json'
      }
    });

    const latencyMs = Date.now() - start;
    if (!response.ok) {
      return {
        success: false,
        message: `Máy chủ trả về mã lỗi HTTP ${response.status}`,
        latencyMs
      };
    }

    const data = await response.json();
    if (data.success) {
      if (!data.scriptVersion || data.scriptVersion < 5) {
        return {
          success: false,
          message: 'Đã kết nối nhưng Apps Script đang chạy BẢN CODE CŨ! Hãy sao chép tab "Mã nguồn Code.gs (v6)" dán đè vào Apps Script → Lưu → Triển khai → Quản lý triển khai → Sửa (bút chì) → Phiên bản mới → Triển khai.',
          latencyMs
        };
      }
      if (data.scriptVersion < 6 || data.supportsCloudPassword !== true) {
        return {
          success: true,
          message: 'Kết nối thành công (bản v5 — lưu kết quả tốt). Để đồng bộ mật khẩu quản trị giữa điện thoại và máy tính, hãy cập nhật thêm Code.gs (v6).',
          latencyMs
        };
      }
      cachedCloudAuthUrl = targetUrl;
      return {
        success: true,
        message: data.message || 'Kết nối Google Apps Script v6 (1 trang KetQua + đồng bộ mật khẩu quản trị) thành công!',
        latencyMs
      };
    } else {
      return {
        success: false,
        message: data.error || 'Google Apps Script trả về lỗi logic.',
        latencyMs
      };
    }
  } catch (error: any) {
    return {
      success: false,
      message: error.message?.includes('Failed to fetch')
        ? 'Không thể kết nối (CORS hoặc URL chưa bật quyền "Anyone / Bất kỳ ai"). Hãy kiểm tra lại phân quyền deploy!'
        : `Lỗi kết nối: ${error.message || 'Không xác định'}`
    };
  }
}

/**
 * Tự động yêu cầu GAS tạo bảng tính mẫu
 */
export async function requestInitSheets(url?: string): Promise<{ success: boolean; message: string }> {
  const targetUrl = url || getGasWebAppUrl();
  if (!targetUrl) {
    return { success: false, message: 'Vui lòng nhập URL Google Apps Script trước!' };
  }

  try {
    const initUrl = `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}action=initSheets&_t=${Date.now()}`;
    const response = await fetch(initUrl);
    const data = await response.json();
    return {
      success: data.success,
      message: data.message || data.details || 'Khởi tạo thành công!'
    };
  } catch (error: any) {
    return {
      success: false,
      message: `Lỗi khởi tạo sheet: ${error.message}`
    };
  }
}

/**
 * Lấy danh sách câu hỏi cho bài thi (tự động đồng bộ từ đám mây trên mọi thiết bị)
 */
export async function fetchQuestions(weekId: WeekId = 'Tuan_1'): Promise<{ questions: Question[]; fromLiveGas: boolean }> {
  if (weekId === 'Tuan_1') {
    const cloudBank = await fetchQuestionBankFromCloud();
    if (cloudBank && Array.isArray(cloudBank.questions) && cloudBank.questions.length > 0) {
      cachedCloudQuestions = cloudBank.questions;
      return {
        questions: pickRandomExamQuestions(cloudBank.questions, MAX_CHOICE_QUESTIONS_PER_WEEK),
        fromLiveGas: true,
      };
    }
  }
  const questions = getQuestionsForWeekSync(weekId);
  return {
    questions: pickRandomExamQuestions(questions, MAX_CHOICE_QUESTIONS_PER_WEEK),
    fromLiveGas: false
  };
}

/**
 * Nộp bài thi
 */
export async function submitQuizAnswers(params: {
  weekId: WeekId;
  candidate: Candidate;
  answers: AnswerRecord;
  timeTakenSeconds: number;
  questions: Question[];
}): Promise<SubmissionResult> {
  const { weekId, candidate, answers, timeTakenSeconds, questions } = params;
  const gasUrl = getGasWebAppUrl();
  const weekTitle = 'Cuộc thi tìm hiểu truyền thống Lữ đoàn 162';
  const predictionQuestion = questions.find(q => q.type === 'prediction');
  const rawPred = predictionQuestion ? answers[predictionQuestion.id] : (answers[21] !== undefined ? answers[21] : answers[20]);
  const predictedCorrectAnswers = rawPred ? parseInt(String(rawPred), 10) || 0 : undefined;

  // Chấm điểm cục bộ trước để gửi kèm fallbackResult (phòng trường hợp Sheet chưa tạo tab câu hỏi)
  let correctCount = 0;
  const choiceQuestions = questions.filter(q => q.type !== 'prediction');
  
  const reviews = questions.map(q => {
    if (q.type === 'prediction') {
      const predVal = answers[q.id] ? parseInt(String(answers[q.id]), 10) || 0 : 0;
      return {
        questionId: q.id,
        question: q.question,
        type: 'prediction' as const,
        userAnswer: `${predVal.toLocaleString('vi-VN')} người`,
        correctAnswer: 'Số lượng thực tế do BTC công bố',
        isCorrect: true,
        predictedValue: predVal,
        explanation: q.explanation || 'Câu dự đoán số người trả lời đúng các câu trắc nghiệm dùng để xếp hạng phân định giải thưởng.'
      };
    }

    const userAns = answers[q.id];
    const correctAns = q.correctOption || 'A';
    const isCorrect = userAns === correctAns;
    if (isCorrect) correctCount++;
    return {
      questionId: q.id,
      question: q.question,
      type: 'choice' as const,
      options: q.options,
      userAnswer: userAns,
      correctAnswer: correctAns,
      isCorrect,
      explanation: q.explanation || 'Đáp án chính xác theo tài liệu Lịch sử truyền thống Lữ đoàn 162 (Vùng 4 Hải quân).'
    };
  });

  const totalChoiceQuestions = choiceQuestions.length > 0 ? choiceQuestions.length : 20;
  const score = Math.round((correctCount / totalChoiceQuestions) * 100);
  const now = new Date();
  const submittedAt = `${now.toLocaleDateString('vi-VN')} ${now.toLocaleTimeString('vi-VN')}`;

  // Nếu có cấu hình GAS URL, gửi bài qua GAS để tự động ghi vào Google Sheet
  if (gasUrl) {
    try {
      const response = await fetch(gasUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify({
          week: weekId,
          candidate,
          answers,
          timeTakenSeconds,
          predictedCorrectAnswers,
          predictedParticipants: predictedCorrectAnswers,
          fallbackResult: {
            score,
            correctCount,
            choiceTotal: totalChoiceQuestions,
            totalQuestions: questions.length,
            predictedCorrectAnswers,
            reviews
          }
        })
      });

      if (response.ok) {
        const json = await response.json();
        if (json.success && json.result) {
          const res = json.result;
          const finalResult: SubmissionResult = {
            candidate,
            weekId,
            weekTitle,
            score: res.score,
            maxScore: res.maxScore || 100,
            correctCount: res.correctCount,
            totalQuestions: res.totalQuestions || questions.length,
            timeTakenSeconds: res.timeTakenSeconds,
            submittedAt: res.submittedAt || new Date().toLocaleString('vi-VN'),
            predictedCorrectAnswers: res.predictedCorrectAnswers || res.predictedParticipants || predictedCorrectAnswers,
            rank: res.rank,
            reviews: res.reviews && res.reviews.length > 0 ? res.reviews : reviews,
            syncedToGoogleSheet: true
          };
          saveLocalSubmission(finalResult);
          void saveSubmissionToCloud({
            fullName: candidate.fullName,
            unit: candidate.unit,
            weekId,
            score: finalResult.score,
            correctCount: finalResult.correctCount,
            choiceTotal: totalChoiceQuestions,
            totalQuestions: finalResult.totalQuestions,
            timeTakenSeconds: finalResult.timeTakenSeconds,
            predictedCorrectAnswers: finalResult.predictedCorrectAnswers,
            submittedAt: finalResult.submittedAt,
            syncedToGoogleSheet: true,
          }).catch(() => {});
          return finalResult;
        }
      }
    } catch (e) {
      console.warn('Không thể gửi bài lên GAS, chuyển sang lưu đám mây & cục bộ:', e);
    }
  }

  let syncedCloud = false;
  try {
    syncedCloud = await saveSubmissionToCloud({
      fullName: candidate.fullName,
      unit: candidate.unit,
      weekId,
      score,
      correctCount,
      choiceTotal: totalChoiceQuestions,
      totalQuestions: questions.length,
      timeTakenSeconds,
      predictedCorrectAnswers,
      submittedAt,
      syncedToGoogleSheet: false,
    });
  } catch (e) {
    console.warn('Không thể lưu bài lên đám mây, tạm lưu cục bộ:', e);
  }

  const localResult: SubmissionResult = {
    candidate,
    weekId,
    weekTitle,
    score,
    maxScore: 100,
    correctCount,
    totalQuestions: questions.length,
    timeTakenSeconds,
    submittedAt,
    predictedCorrectAnswers,
    reviews,
    rank: estimateRank(weekId, score, timeTakenSeconds),
    syncedToGoogleSheet: syncedCloud
  };

  saveLocalSubmission(localResult);
  return localResult;
}

/**
 * Tự động đồng bộ toàn bộ danh sách kết quả hiện có lên Google Sheet qua GAS Web App URL
 */
export async function syncAllResultsToGas(
  rows: AdminResultRow[]
): Promise<{ success: boolean; message: string; syncedCount?: number }> {
  const gasUrl = getGasWebAppUrl();
  if (!gasUrl) {
    return {
      success: false,
      message: 'Chưa gắn URL Web App của Google Apps Script (kết thúc bằng /exec).'
    };
  }

  try {
    const response = await fetch(gasUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action: 'syncResults',
        rows: rows.map((r) => ({
          fullName: r.fullName,
          unit: r.unit,
          phoneOrId: r.phoneOrId,
          weekId: r.weekId,
          score: r.score,
          correctCount: r.correctCount,
          choiceTotal: r.choiceTotal,
          totalQuestions: r.totalQuestions,
          timeTakenSeconds: r.timeTakenSeconds,
          predictedCorrectAnswers: r.predictedCorrectAnswers ?? '',
          submittedAt: r.submittedAt
        }))
      })
    });

    if (!response.ok) {
      return {
        success: false,
        message: `Google Apps Script trả về lỗi HTTP ${response.status}.`
      };
    }

    const json = await response.json();
    if (json.success && (json.syncedAction === 'syncResults' || typeof json.syncedCount === 'number')) {
      return {
        success: true,
        message: json.message || 'Đã tự động đồng bộ toàn bộ kết quả lên Google Sheet!',
        syncedCount: json.syncedCount
      };
    }

    if (json.success) {
      return {
        success: false,
        message: 'Apps Script đang chạy BẢN CODE.GS CŨ nên chưa làm đẹp được bảng KetQua! Hãy dán lại tab "Mã nguồn Code.gs (v6)" → Lưu → Triển khai → Quản lý triển khai → Sửa (bút chì) → Phiên bản mới → Triển khai.'
      };
    }

    return {
      success: false,
      message: json.error || 'Chưa cập nhật được dữ liệu — hãy cập nhật lại mã Code.gs mới nhất.'
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message?.includes('Failed to fetch')
        ? 'Không thể gửi dữ liệu tới Google Apps Script (kiểm tra quyền "Bất kỳ ai / Anyone" khi triển khai).'
        : `Lỗi đồng bộ: ${err?.message || 'Không xác định'}`
    };
  }
}

/**
 * Tự động đồng bộ bộ câu hỏi của 1 tuần (sau khi nhập Excel) lên đúng tab Tuan_1..4 của Google Sheet
 */
export async function syncWeekQuestionsToGas(
  weekId: WeekId,
  questions: Question[]
): Promise<{ success: boolean; message: string; count?: number }> {
  const gasUrl = getGasWebAppUrl();
  if (!gasUrl) {
    return {
      success: false,
      message: 'Chưa gắn URL Web App của Google Apps Script.'
    };
  }

  const choiceQuestions = questions.filter((q) => q.type !== 'prediction').slice(0, 20);
  const predictionQ = questions.find((q) => q.type === 'prediction');

  try {
    const response = await fetch(gasUrl, {
      method: 'POST',
      redirect: 'follow',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8'
      },
      body: JSON.stringify({
        action: 'syncQuestions',
        week: weekId,
        questions: choiceQuestions.map((q) => ({
          question: q.question,
          options: q.options || { A: '', B: '', C: '', D: '' },
          correctOption: q.correctOption || 'A',
          explanation: q.explanation || ''
        })),
        predictionText: predictionQ?.question || ''
      })
    });

    if (!response.ok) {
      return {
        success: false,
        message: `Google Apps Script trả về lỗi HTTP ${response.status}.`
      };
    }

    const json = await response.json();
    if (json.success && (json.syncedAction === 'syncQuestions' || typeof json.count === 'number')) {
      return {
        success: true,
        message: json.message || `Đã tự động cập nhật ${choiceQuestions.length} câu hỏi lên sheet ${weekId}!`,
        count: json.count
      };
    }

    if (json.success) {
      return {
        success: false,
        message: 'Apps Script đang chạy BẢN CODE.GS CŨ nên CHƯA CẬP NHẬT tab ' + weekId + '! Hãy mở Apps Script → dán đè mã mới ở tab "Mã nguồn Code.gs" → Lưu → Triển khai → Quản lý triển khai → Sửa (bút chì) → Phiên bản mới → Triển khai.'
      };
    }

    return {
      success: false,
      message: json.error || 'Hãy cập nhật lại mã Code.gs mới nhất và chọn Triển khai phiên bản mới trên Google Apps Script.'
    };
  } catch (err: any) {
    return {
      success: false,
      message: err?.message?.includes('Failed to fetch')
        ? 'Không gửi được câu hỏi tới Google Apps Script (kiểm tra quyền "Bất kỳ ai / Anyone").'
        : `Lỗi đồng bộ câu hỏi: ${err?.message || 'Không xác định'}`
    };
  }
}

/**
 * Lấy toàn bộ danh sách kết quả cho Quản trị viên (Đám mây + Google Sheet + Local)
 */
export async function fetchAllAdminResults(): Promise<{ rows: AdminResultRow[]; fromLiveGas: boolean }> {
  const gasUrl = getGasWebAppUrl();
  const unifiedTitle = 'Cuộc thi tìm hiểu truyền thống Lữ đoàn 162';
  const weekTitleMap: Record<string, string> = {
    Tuan_1: unifiedTitle,
    Tuan_2: unifiedTitle,
    Tuan_3: unifiedTitle,
    Tuan_4: unifiedTitle,
  };

  const localSubmissions = getLocalSubmissions();
  let remoteSubmissions: Array<Partial<LeaderboardEntry> & { phoneOrId?: string; weekId?: WeekId }> = [];
  let fromLiveGas = false;

  try {
    const cloudRecords = await fetchSubmissionsFromCloud();
    if (cloudRecords.length > 0) {
      remoteSubmissions = [...cloudRecords];
      fromLiveGas = true;
    }
  } catch (e) {
    console.warn('Không thể tải kết quả từ đám mây:', e);
  }

  if (gasUrl) {
    try {
      const url = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}action=getAllSubmissions&_t=${Date.now()}`;
      const res = await fetch(url);
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.submissions)) {
          remoteSubmissions = [...remoteSubmissions, ...json.submissions];
          fromLiveGas = true;
        }
      }
    } catch (e) {
      console.warn('Không thể tải kết quả từ GAS cho quản trị viên, dùng dữ liệu đám mây/cục bộ:', e);
    }
  }

  const rows = buildAdminResultsList({
    localSubmissions,
    remoteSubmissions,
    mockLeaderboard: [],
    weekTitleMap,
  });

  return { rows, fromLiveGas };
}

/**
 * Lấy bảng xếp hạng (kết hợp dữ liệu từ GAS nếu có + dữ liệu mẫu và nộp gần đây)
 */
export async function fetchLeaderboard(weekId: WeekId): Promise<LeaderboardEntry[]> {
  const gasUrl = getGasWebAppUrl();

  if (gasUrl) {
    try {
      const url = `${gasUrl}${gasUrl.includes('?') ? '&' : '?'}action=getLeaderboard&week=${weekId}&_t=${Date.now()}`;
      const response = await fetch(url);
      if (response.ok) {
        const json = await response.json();
        if (json.success && Array.isArray(json.leaderboard) && json.leaderboard.length > 0) {
          return json.leaderboard;
        }
      }
    } catch (e) {
      console.warn('Lỗi đọc bảng xếp hạng từ GAS, dùng dữ liệu mẫu:', e);
    }
  }

  // Kết hợp mock data và bài thi vừa nộp cục bộ
  const localList = getLocalSubmissions().filter(s => s.weekId === weekId);
  const localEntries: LeaderboardEntry[] = localList.map((s, idx) => ({
    rank: idx + 1,
    fullName: s.candidate.fullName,
    unit: s.candidate.unit,
    score: s.score,
    correctCount: s.correctCount,
    totalQuestions: s.totalQuestions,
    timeTakenSeconds: s.timeTakenSeconds,
    submittedAt: s.submittedAt,
    weekId: s.weekId,
    predictedCorrectAnswers: s.predictedCorrectAnswers || (s as any).predictedParticipants
  }));

  const mockFiltered = MOCK_LEADERBOARD.filter(m => m.weekId === weekId);
  const combined = [...localEntries, ...mockFiltered];

  // Sắp xếp điểm cao -> thấp, thời gian ít -> nhiều
  combined.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.timeTakenSeconds - b.timeTakenSeconds;
  });

  // Đánh lại rank 1..N
  return combined.map((entry, index) => ({
    ...entry,
    rank: index + 1
  }));
}

function saveLocalSubmission(result: SubmissionResult) {
  try {
    const list = getLocalSubmissions();
    list.unshift(result);
    localStorage.setItem(LOCAL_RESULTS_KEY, JSON.stringify(list.slice(0, 100)));
  } catch (e) {
    console.error('Không thể lưu kết quả vào localStorage:', e);
  }
}

export function getLocalSubmissions(): SubmissionResult[] {
  try {
    const raw = localStorage.getItem(LOCAL_RESULTS_KEY) || localStorage.getItem('baocaovien_local_submissions');
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

export function deleteLocalSubmissionByIndex(submittedAt: string, fullName: string): void {
  const list = getLocalSubmissions().filter(
    (item) => !(item.submittedAt === submittedAt && item.candidate.fullName === fullName)
  );
  localStorage.setItem(LOCAL_RESULTS_KEY, JSON.stringify(list));
}

export function clearLocalSubmissions(): void {
  localStorage.removeItem(LOCAL_RESULTS_KEY);
  localStorage.removeItem('baocaovien_local_submissions');
}

function estimateRank(weekId: WeekId, score: number, timeTakenSeconds: number): number {
  const mockEntries = MOCK_LEADERBOARD.filter(m => m.weekId === weekId);
  let countBetter = 0;
  for (const m of mockEntries) {
    if (m.score > score || (m.score === score && m.timeTakenSeconds < timeTakenSeconds)) {
      countBetter++;
    }
  }
  return countBetter + 1;
}
