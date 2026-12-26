/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { Question, WeekId } from '../types';
import {
  DEFAULT_ADMIN_PASSWORD,
  DEFAULT_ADMIN_USERNAME,
  MAX_QUESTION_BANK_SIZE,
} from '../utils/adminLogic';

const HASH_ITERATIONS = 250;
const ADMIN_AUTH_PATH = 'app_config/admin_auth';
const SHEET_CONFIG_PATH = 'app_config/sheet_config';
const QUESTION_BANK_PATH = 'app_config/question_bank';
const SUBMISSIONS_COLLECTION = 'submissions';

export interface CloudSheetConfig {
  gasWebAppUrl: string;
  googleSheetUrl: string;
}

export interface CloudQuestionBank {
  weekId: WeekId;
  questions: Question[];
  isDefault: boolean;
}

export interface CloudSubmissionRecord {
  id: string;
  fullName: string;
  unit: string;
  weekId: WeekId;
  score: number;
  correctCount: number;
  choiceTotal: number;
  totalQuestions: number;
  timeTakenSeconds: number;
  predictedCorrectAnswers?: number;
  submittedAt: string;
  syncedToGoogleSheet: boolean;
}

function bytesToHex(bytes: Uint8Array): string {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, '0');
  }
  return hex;
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return bytesToHex(bytes);
}

async function sha256Hex(text: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

async function hashPasswordWithSalt(password: string, salt: string): Promise<string> {
  let hex = await sha256Hex(`${salt}|${password}`);
  for (let i = 1; i < HASH_ITERATIONS; i++) {
    hex = await sha256Hex(`${hex}|${salt}`);
  }
  return hex;
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isValidGasUrl(url: string): boolean {
  return url === '' || url.startsWith('https://script.google.com/');
}

function isValidGoogleSheetUrl(url: string): boolean {
  return url === '' || url.startsWith('https://docs.google.com/spreadsheets/');
}

function clampInt(value: number, min: number, max: number): number {
  const n = Math.round(Number(value) || 0);
  return Math.max(min, Math.min(max, n));
}

function sanitizeQuestion(q: Question): Record<string, unknown> {
  const clean: Record<string, unknown> = {
    id: clampInt(q.id, 1, 99999),
    type: q.type === 'prediction' ? 'prediction' : 'choice',
    question: String(q.question || '').trim().slice(0, 2000),
  };

  if (q.type !== 'prediction' && q.options) {
    clean.options = {
      A: String(q.options.A || '').trim().slice(0, 600),
      B: String(q.options.B || '').trim().slice(0, 600),
      C: String(q.options.C || '').trim().slice(0, 600),
      D: String(q.options.D || '').trim().slice(0, 600),
    };
  }
  if (q.correctOption && ['A', 'B', 'C', 'D'].includes(q.correctOption)) {
    clean.correctOption = q.correctOption;
  }
  if (q.topic) {
    clean.topic = String(q.topic).trim().slice(0, 200);
  }
  if (q.explanation) {
    clean.explanation = String(q.explanation).trim().slice(0, 1000);
  }
  if (q.predictionPrompt) {
    clean.predictionPrompt = String(q.predictionPrompt).trim().slice(0, 300);
  }
  return clean;
}

/**
 * Xác thực tài khoản quản trị trực tiếp qua cơ sở dữ liệu đám mây (tự động đồng bộ mọi thiết bị).
 */
export async function verifyAdminPasswordInCloud(
  username: string,
  password: string
): Promise<{ valid: boolean; reachedCloud: boolean }> {
  const cleanUser = username.trim().toLowerCase();
  const cleanPass = password.trim();

  if (cleanUser !== DEFAULT_ADMIN_USERNAME || !cleanPass) {
    return { valid: false, reachedCloud: true };
  }

  try {
    const snap = await getDoc(doc(db, 'app_config', 'admin_auth'));
    if (!snap.exists()) {
      return {
        valid: safeEqual(cleanPass, DEFAULT_ADMIN_PASSWORD),
        reachedCloud: true,
      };
    }

    const data = snap.data();
    const version = String(data.version || '');
    const salt = String(data.salt || '');
    const storedHash = String(data.passwordHash || '');

    if (version !== 'v1' || !/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(storedHash)) {
      return {
        valid: safeEqual(cleanPass, DEFAULT_ADMIN_PASSWORD),
        reachedCloud: true,
      };
    }

    const actualHash = await hashPasswordWithSalt(cleanPass, salt);
    return {
      valid: safeEqual(actualHash, storedHash),
      reachedCloud: true,
    };
  } catch (error) {
    console.warn('Không thể kiểm tra mật khẩu từ đám mây:', error);
    return { valid: false, reachedCloud: false };
  }
}

/**
 * Đổi mật khẩu quản trị trên đám mây — có hiệu lực ngay lập tức trên laptop, điện thoại và mọi máy khác.
 */
export async function changeAdminPasswordInCloud(
  currentPassword: string,
  newPassword: string
): Promise<{ success: boolean; message: string }> {
  const cleanCurrent = currentPassword.trim();
  const cleanNew = newPassword.trim();

  if (!cleanCurrent) {
    return { success: false, message: 'Vui lòng nhập mật khẩu hiện tại.' };
  }
  if (cleanNew.length < 4) {
    return { success: false, message: 'Mật khẩu mới cần tối thiểu 4 ký tự.' };
  }
  if (cleanNew.length > 128) {
    return { success: false, message: 'Mật khẩu mới quá dài (tối đa 128 ký tự).' };
  }

  const verify = await verifyAdminPasswordInCloud(DEFAULT_ADMIN_USERNAME, cleanCurrent);
  if (!verify.reachedCloud) {
    return {
      success: false,
      message: 'Không thể kết nối máy chủ để đổi mật khẩu. Vui lòng kiểm tra mạng và thử lại.',
    };
  }
  if (!verify.valid) {
    return { success: false, message: 'Mật khẩu hiện tại không chính xác.' };
  }

  let existingSalt = '';
  try {
    const existingSnap = await getDoc(doc(db, 'app_config', 'admin_auth'));
    if (existingSnap.exists()) {
      existingSalt = String(existingSnap.data().salt || '');
    }
  } catch {
    // ignore read error; proceed to fresh salt
  }

  let salt = generateSaltHex();
  while (salt === existingSalt) {
    salt = generateSaltHex();
  }
  const passwordHash = await hashPasswordWithSalt(cleanNew, salt);

  try {
    await setDoc(doc(db, 'app_config', 'admin_auth'), {
      version: 'v1',
      salt,
      passwordHash,
      updatedAt: serverTimestamp(),
    });
    return {
      success: true,
      message: 'Đã cập nhật mật khẩu! Tất cả máy tính và điện thoại đều tự động dùng mật khẩu mới ngay lập tức.',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, ADMIN_AUTH_PATH);
  }
}

/**
 * Tải và lắng nghe cấu hình Google Sheet chung từ đám mây.
 */
export async function fetchSheetConfigFromCloud(): Promise<CloudSheetConfig | null> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'sheet_config'));
    if (!snap.exists()) return null;
    const data = snap.data();
    const gasWebAppUrl = String(data.gasWebAppUrl || '').trim();
    const googleSheetUrl = String(data.googleSheetUrl || '').trim();
    return {
      gasWebAppUrl: isValidGasUrl(gasWebAppUrl) ? gasWebAppUrl : '',
      googleSheetUrl: isValidGoogleSheetUrl(googleSheetUrl) ? googleSheetUrl : '',
    };
  } catch (error) {
    console.warn('Không thể tải cấu hình Sheet từ đám mây:', error);
    return null;
  }
}

export async function saveSheetConfigToCloud(
  gasWebAppUrl: string,
  googleSheetUrl: string
): Promise<{ success: boolean; message?: string }> {
  const cleanGas = gasWebAppUrl.trim().slice(0, 500);
  const cleanSheet = googleSheetUrl.trim().slice(0, 500);

  if (!isValidGasUrl(cleanGas)) {
    return {
      success: false,
      message: 'URL Apps Script phải bắt đầu bằng https://script.google.com/',
    };
  }
  if (!isValidGoogleSheetUrl(cleanSheet)) {
    return {
      success: false,
      message: 'Link Google Sheet phải bắt đầu bằng https://docs.google.com/spreadsheets/',
    };
  }

  try {
    await setDoc(doc(db, 'app_config', 'sheet_config'), {
      gasWebAppUrl: cleanGas,
      googleSheetUrl: cleanSheet,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, SHEET_CONFIG_PATH);
  }
}

export function subscribeSheetConfigFromCloud(
  onUpdate: (config: CloudSheetConfig) => void
): () => void {
  return onSnapshot(
    doc(db, 'app_config', 'sheet_config'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      const gasWebAppUrl = String(data.gasWebAppUrl || '').trim();
      const googleSheetUrl = String(data.googleSheetUrl || '').trim();
      onUpdate({
        gasWebAppUrl: isValidGasUrl(gasWebAppUrl) ? gasWebAppUrl : '',
        googleSheetUrl: isValidGoogleSheetUrl(googleSheetUrl) ? googleSheetUrl : '',
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, SHEET_CONFIG_PATH);
    }
  );
}

/**
 * Tải, lưu và lắng nghe trực tiếp bộ câu hỏi từ đám mây để mọi thiết bị tự cập nhật theo laptop.
 */
export async function fetchQuestionBankFromCloud(): Promise<CloudQuestionBank | null> {
  try {
    const snap = await getDoc(doc(db, 'app_config', 'question_bank'));
    if (!snap.exists()) return null;
    const data = snap.data();
    if (!Array.isArray(data.questions)) return null;
    return {
      weekId: (String(data.weekId || 'Tuan_1') as WeekId),
      questions: data.questions as Question[],
      isDefault: Boolean(data.isDefault),
    };
  } catch (error) {
    console.warn('Không thể tải bộ câu hỏi từ đám mây:', error);
    return null;
  }
}

export async function saveQuestionBankToCloud(
  weekId: WeekId,
  questions: Question[],
  isDefault: boolean
): Promise<boolean> {
  const safeWeekId = /^[a-zA-Z0-9_-]{1,20}$/.test(weekId) ? weekId : 'Tuan_1';
  const sanitized = questions.slice(0, MAX_QUESTION_BANK_SIZE + 1).map(sanitizeQuestion);
  const estimatedBytes = new TextEncoder().encode(JSON.stringify(sanitized)).length;
  if (estimatedBytes > 900_000) {
    throw new Error('Bộ câu hỏi vượt quá dung lượng lưu trữ tối đa (khoảng 900KB). Vui lòng rút gọn bớt câu hỏi hoặc nội dung giải thích.');
  }

  try {
    await setDoc(doc(db, 'app_config', 'question_bank'), {
      weekId: safeWeekId,
      questions: sanitized,
      isDefault: Boolean(isDefault),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, QUESTION_BANK_PATH);
  }
}

export function subscribeQuestionBankFromCloud(
  onUpdate: (bank: CloudQuestionBank) => void
): () => void {
  return onSnapshot(
    doc(db, 'app_config', 'question_bank'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      if (!Array.isArray(data.questions)) return;
      onUpdate({
        weekId: (String(data.weekId || 'Tuan_1') as WeekId),
        questions: data.questions as Question[],
        isDefault: Boolean(data.isDefault),
      });
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, QUESTION_BANK_PATH);
    }
  );
}

/**
 * Lưu bài thi mới lên đám mây (không lưu SĐT/CCCD cá nhân để bảo vệ quyền riêng tư).
 */
export async function saveSubmissionToCloud(params: {
  fullName: string;
  unit: string;
  weekId: WeekId;
  score: number;
  correctCount: number;
  choiceTotal: number;
  totalQuestions: number;
  timeTakenSeconds: number;
  predictedCorrectAnswers?: number;
  submittedAt: string;
  syncedToGoogleSheet: boolean;
}): Promise<boolean> {
  const safeId = `sub_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const safeWeekId = /^[a-zA-Z0-9_-]{1,20}$/.test(params.weekId) ? params.weekId : 'Tuan_1';

  const payload: Record<string, unknown> = {
    fullName: String(params.fullName || 'Thí sinh').trim().slice(0, 120) || 'Thí sinh',
    unit: String(params.unit || 'Đơn vị').trim().slice(0, 160) || 'Đơn vị',
    weekId: safeWeekId,
    score: clampInt(params.score, 0, 100),
    correctCount: clampInt(params.correctCount, 0, 50),
    choiceTotal: clampInt(params.choiceTotal, 1, 50),
    totalQuestions: clampInt(params.totalQuestions, 1, 51),
    timeTakenSeconds: clampInt(params.timeTakenSeconds, 0, 86400),
    submittedAt: String(params.submittedAt || new Date().toLocaleString('vi-VN')).trim().slice(0, 40),
    syncedToGoogleSheet: Boolean(params.syncedToGoogleSheet),
    createdAt: serverTimestamp(),
  };

  if (
    params.predictedCorrectAnswers !== undefined &&
    Number.isFinite(params.predictedCorrectAnswers)
  ) {
    payload.predictedCorrectAnswers = clampInt(params.predictedCorrectAnswers, 0, 10000000);
  }

  try {
    await setDoc(doc(db, SUBMISSIONS_COLLECTION, safeId), payload);
    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${SUBMISSIONS_COLLECTION}/${safeId}`);
  }
}

export async function fetchSubmissionsFromCloud(): Promise<CloudSubmissionRecord[]> {
  try {
    const q = query(
      collection(db, SUBMISSIONS_COLLECTION),
      where('weekId', '==', 'Tuan_1'),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        fullName: String(d.fullName || 'Thí sinh'),
        unit: String(d.unit || ''),
        weekId: (String(d.weekId || 'Tuan_1') as WeekId),
        score: Number(d.score) || 0,
        correctCount: Number(d.correctCount) || 0,
        choiceTotal: Number(d.choiceTotal) || 20,
        totalQuestions: Number(d.totalQuestions) || 21,
        timeTakenSeconds: Number(d.timeTakenSeconds) || 0,
        predictedCorrectAnswers:
          typeof d.predictedCorrectAnswers === 'number' ? d.predictedCorrectAnswers : undefined,
        submittedAt: String(d.submittedAt || ''),
        syncedToGoogleSheet: Boolean(d.syncedToGoogleSheet),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SUBMISSIONS_COLLECTION);
  }
}

export function subscribeSubmissionsFromCloud(
  onUpdate: (records: CloudSubmissionRecord[]) => void
): () => void {
  const q = query(
    collection(db, SUBMISSIONS_COLLECTION),
    where('weekId', '==', 'Tuan_1'),
    limit(500)
  );
  return onSnapshot(
    q,
    (snap) => {
      const records: CloudSubmissionRecord[] = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          fullName: String(d.fullName || 'Thí sinh'),
          unit: String(d.unit || ''),
          weekId: (String(d.weekId || 'Tuan_1') as WeekId),
          score: Number(d.score) || 0,
          correctCount: Number(d.correctCount) || 0,
          choiceTotal: Number(d.choiceTotal) || 20,
          totalQuestions: Number(d.totalQuestions) || 21,
          timeTakenSeconds: Number(d.timeTakenSeconds) || 0,
          predictedCorrectAnswers:
            typeof d.predictedCorrectAnswers === 'number' ? d.predictedCorrectAnswers : undefined,
          submittedAt: String(d.submittedAt || ''),
          syncedToGoogleSheet: Boolean(d.syncedToGoogleSheet),
        };
      });
      onUpdate(records);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, SUBMISSIONS_COLLECTION);
    }
  );
}
