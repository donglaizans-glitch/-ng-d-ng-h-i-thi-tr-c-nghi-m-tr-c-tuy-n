/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  LeaderboardEntry,
  Question,
  SubmissionResult,
  WeekId,
} from '../types';

export interface CustomQuestionRecord extends Question {
  weekId: WeekId;
  createdAt: string;
  isCustom: true;
}

export interface AdminResultRow {
  id: string;
  fullName: string;
  unit: string;
  phoneOrId: string;
  weekId: WeekId;
  weekTitle: string;
  score: number;
  correctCount: number;
  choiceTotal: number;
  totalQuestions: number;
  timeTakenSeconds: number;
  submittedAt: string;
  predictedCorrectAnswers?: number;
  syncedToGoogleSheet: boolean;
  source: 'local' | 'sheet' | 'sample';
  reviews?: SubmissionResult['reviews'];
}

export interface AdminStats {
  totalSubmissions: number;
  averageScore: number;
  highestScore: number;
  passCount: number;
  passRate: number;
}

export interface NewQuestionInput {
  weekId: WeekId;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: 'A' | 'B' | 'C' | 'D';
  topic: string;
  explanation: string;
}

export const DEFAULT_ADMIN_USERNAME = 'admin';
export const DEFAULT_ADMIN_PASSWORD = 'admin162';

export function verifyAdminCredentials(
  username: string,
  password: string,
  storedPassword?: string | null
): boolean {
  const cleanUser = username.trim().toLowerCase();
  const expectedPassword = storedPassword || DEFAULT_ADMIN_PASSWORD;
  return cleanUser === DEFAULT_ADMIN_USERNAME && password === expectedPassword;
}

export function validateNewQuestionInput(input: NewQuestionInput): string | null {
  if (!input.question.trim()) {
    return 'Vui lòng nhập nội dung câu hỏi.';
  }
  if (
    !input.optionA.trim() ||
    !input.optionB.trim() ||
    !input.optionC.trim() ||
    !input.optionD.trim()
  ) {
    return 'Vui lòng nhập đầy đủ cả 4 phương án trả lời A, B, C, D.';
  }
  if (!['A', 'B', 'C', 'D'].includes(input.correctOption)) {
    return 'Vui lòng chọn đáp án đúng hợp lệ (A, B, C hoặc D).';
  }
  return null;
}

export const MAX_CHOICE_QUESTIONS_PER_WEEK = 20;
export const MAX_QUESTION_BANK_SIZE = 500;
export const MAX_PREDICTION_QUESTIONS_PER_WEEK = 1;

export interface ContestMonthConfig {
  month: number;
  year: number;
}

export interface MonthlyQuestionBank {
  month: number;
  year: number;
  /** true chỉ nếu tạo trắng (không dùng mặc định); khi kế thừa tháng trước luôn là false */
  isBlankNewMonth: boolean;
  /** Tháng nguồn gần nhất đã lấy bộ câu hỏi sang tháng này (nếu có) */
  inheritedFromMonth?: ContestMonthConfig;
  customQuestions: CustomQuestionRecord[];
  deletedIdsByWeek: Partial<Record<WeekId, number[]>>;
  replacedQuestionsByWeek: Partial<Record<WeekId, Record<number, CustomQuestionRecord>>>;
  customPredictionsByWeek: Partial<Record<WeekId, Question>>;
}

export function getCurrentContestMonth(now: Date = new Date()): ContestMonthConfig {
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

export const DEFAULT_CONTEST_MONTH: ContestMonthConfig = getCurrentContestMonth();

export function getMonthKey(config: ContestMonthConfig): string {
  return `${config.year}-${String(config.month).padStart(2, '0')}`;
}

export function getMonthSerial(config: ContestMonthConfig): number {
  return config.year * 12 + config.month;
}

export function formatMonthYearLabel(config: ContestMonthConfig): string {
  const mm = String(config.month).padStart(2, '0');
  return `Tháng ${mm}/${config.year}`;
}

export function getNextContestMonth(config: ContestMonthConfig): ContestMonthConfig {
  if (config.month >= 12) {
    return { month: 1, year: config.year + 1 };
  }
  return { month: config.month + 1, year: config.year };
}

export function createEmptyMonthlyBank(
  month: ContestMonthConfig,
  isBlankNewMonth = false
): MonthlyQuestionBank {
  return {
    month: month.month,
    year: month.year,
    isBlankNewMonth,
    customQuestions: [],
    deletedIdsByWeek: {},
    replacedQuestionsByWeek: {},
    customPredictionsByWeek: {},
  };
}

/**
 * Tìm ngân hàng câu hỏi của tháng trước gần nhất (chronologically < targetMonth).
 */
export function findNearestPreviousMonthBank(
  allBanksMap: Record<string, MonthlyQuestionBank>,
  targetMonth: ContestMonthConfig
): MonthlyQuestionBank | null {
  const targetSerial = getMonthSerial(targetMonth);
  let bestBank: MonthlyQuestionBank | null = null;
  let bestSerial = -Infinity;

  for (const bank of Object.values(allBanksMap)) {
    const serial = getMonthSerial(bank);
    if (serial < targetSerial && serial > bestSerial) {
      bestSerial = serial;
      bestBank = bank;
    }
  }

  return bestBank;
}

/**
 * Tạo bản sao độc lập bộ câu hỏi cho tháng mới từ tháng trước gần nhất.
 * Mọi thay đổi (thêm, sửa, thay thế, xóa) về sau ở tháng nào, tuần nào sẽ chỉ áp dụng riêng cho tháng đó, tuần đó.
 */
export function cloneMonthlyBankForNewMonth(
  targetMonth: ContestMonthConfig,
  sourceBank: MonthlyQuestionBank | null
): MonthlyQuestionBank {
  if (!sourceBank) {
    return createEmptyMonthlyBank(targetMonth, false);
  }

  const clonedDeleted: Partial<Record<WeekId, number[]>> = {};
  (Object.keys(sourceBank.deletedIdsByWeek || {}) as WeekId[]).forEach((wId) => {
    const arr = sourceBank.deletedIdsByWeek[wId];
    if (arr) clonedDeleted[wId] = [...arr];
  });

  const clonedReplaced: Partial<Record<WeekId, Record<number, CustomQuestionRecord>>> = {};
  (Object.keys(sourceBank.replacedQuestionsByWeek || {}) as WeekId[]).forEach((wId) => {
    const weekMap = sourceBank.replacedQuestionsByWeek[wId];
    if (weekMap) {
      const nextWeekMap: Record<number, CustomQuestionRecord> = {};
      Object.entries(weekMap).forEach(([idStr, rec]) => {
        nextWeekMap[Number(idStr)] = {
          ...rec,
          options: rec.options ? { ...rec.options } : undefined,
        };
      });
      clonedReplaced[wId] = nextWeekMap;
    }
  });

  const clonedPredictions: Partial<Record<WeekId, Question>> = {};
  (Object.keys(sourceBank.customPredictionsByWeek || {}) as WeekId[]).forEach((wId) => {
    const pred = sourceBank.customPredictionsByWeek[wId];
    if (pred) {
      clonedPredictions[wId] = {
        ...pred,
        options: pred.options ? { ...pred.options } : undefined,
      };
    }
  });

  return {
    month: targetMonth.month,
    year: targetMonth.year,
    isBlankNewMonth: Boolean(sourceBank.isBlankNewMonth),
    inheritedFromMonth: { month: sourceBank.month, year: sourceBank.year },
    customQuestions: (sourceBank.customQuestions || []).map((q) => ({
      ...q,
      options: q.options ? { ...q.options } : undefined,
    })),
    deletedIdsByWeek: clonedDeleted,
    replacedQuestionsByWeek: clonedReplaced,
    customPredictionsByWeek: clonedPredictions,
  };
}

export function buildMonthlyWeeks<
  T extends {
    id: WeekId;
    weekNumber: number;
    startDate: string;
    endDate: string;
    status: 'ongoing' | 'open' | 'upcoming' | 'closed';
    totalQuestions: number;
    bannerSubtitle: string;
  }
>(
  baseWeeks: T[],
  activeMonth: ContestMonthConfig | null,
  questionCountByWeek: Partial<Record<WeekId, number>> = {},
  referenceDate: Date = new Date()
): T[] {
  const currentMonth = getCurrentContestMonth(referenceDate);
  const targetMonth = activeMonth || currentMonth;

  const mm = String(targetMonth.month).padStart(2, '0');
  const yyyy = targetMonth.year;
  const lastDay = new Date(yyyy, targetMonth.month, 0).getDate();

  const ranges: Array<[number, number]> = [
    [1, 7],
    [8, 14],
    [15, 21],
    [22, lastDay],
  ];

  const targetSerial = getMonthSerial(targetMonth);
  const currentSerial = getMonthSerial(currentMonth);
  const todayDay = referenceDate.getDate();

  return baseWeeks.map((w, idx) => {
    const [startDay, endDay] = ranges[idx] || [1, 7];
    const startDate = `${String(startDay).padStart(2, '0')}/${mm}/${yyyy}`;
    const endDate = `${String(endDay).padStart(2, '0')}/${mm}/${yyyy}`;

    let status: 'ongoing' | 'open' | 'upcoming' | 'closed';
    let bannerSubtitle: string;

    if (targetSerial < currentSerial) {
      status = 'closed';
      bannerSubtitle = `Đã kết thúc đợt thi Tháng ${mm}/${yyyy}`;
    } else if (targetSerial > currentSerial) {
      status = 'upcoming';
      bannerSubtitle = `Mở cổng thi vào 08:00 ngày ${startDate}`;
    } else if (todayDay >= startDay && todayDay <= endDay) {
      status = 'ongoing';
      bannerSubtitle = `Đang diễn ra từ ${startDate} đến ${endDate}`;
    } else if (todayDay > endDay) {
      status = 'open';
      bannerSubtitle = `Đang mở cổng dự thi Tháng ${mm}/${yyyy}`;
    } else {
      status = 'upcoming';
      bannerSubtitle = `Mở cổng thi vào 08:00 ngày ${startDate}`;
    }

    return {
      ...w,
      startDate,
      endDate,
      status,
      bannerSubtitle,
      totalQuestions: questionCountByWeek[w.id] ?? w.totalQuestions,
    };
  });
}

export function getDefaultSelectedWeekId(
  weeks: Array<{ id: WeekId; status: 'ongoing' | 'open' | 'upcoming' | 'closed' }>
): WeekId {
  const ongoing = weeks.find((w) => w.status === 'ongoing');
  if (ongoing) return ongoing.id;
  const open = weeks.find((w) => w.status === 'open');
  if (open) return open.id;
  return weeks[0]?.id || 'Tuan_1';
}

export function canAddMoreChoiceQuestions(
  currentChoiceCount: number
): { allowed: boolean; reason?: string } {
  if (currentChoiceCount >= MAX_CHOICE_QUESTIONS_PER_WEEK) {
    return {
      allowed: false,
      reason: `Mỗi tuần thi chỉ tối đa ${MAX_CHOICE_QUESTIONS_PER_WEEK} câu trắc nghiệm và ${MAX_PREDICTION_QUESTIONS_PER_WEEK} câu dự đoán. Hãy chọn câu cần thay thế để bổ sung câu mới.`,
    };
  }
  return { allowed: true };
}

export function getNextQuestionId(existingQuestions: Question[]): number {
  const maxId = existingQuestions.reduce((max, q) => (q.id > max ? q.id : max), 0);
  return Math.max(22, maxId + 1);
}

/**
 * Xây dựng bộ câu hỏi của tuần:
 * - Với tháng hiện tại/trước đó đang thi (replaceDefaultChoices = false): GIỮ NGUYÊN bộ câu hỏi sẵn có,
 *   cho phép thay thế từng câu cụ thể tại chỗ qua replacedQuestionsMap hoặc bổ sung thêm đến tối đa 20 câu.
 * - Chỉ với tháng mới tạo trắng (replaceDefaultChoices = true): xóa sạch các câu hỏi cũ ban đầu,
 *   chỉ dùng bộ câu hỏi mới nhập (tối đa 20 câu trắc nghiệm + 1 câu dự đoán).
 */
export function mergeWeekQuestions(
  baseQuestions: Question[],
  customQuestions: CustomQuestionRecord[],
  deletedIds: number[] = [],
  options: {
    replaceDefaultChoices?: boolean;
    replacedQuestionsMap?: Record<number, CustomQuestionRecord>;
    customPrediction?: Question | null;
    maxChoiceQuestions?: number;
  } = {}
): Question[] {
  const deletedSet = new Set(deletedIds);
  const replacedMap = options.replacedQuestionsMap || {};
  const maxChoices = options.maxChoiceQuestions ?? MAX_CHOICE_QUESTIONS_PER_WEEK;

  const filteredBase = baseQuestions.filter((q) => !deletedSet.has(q.id));
  const filteredCustom = customQuestions.filter((q) => !deletedSet.has(q.id));

  const customChoices = filteredCustom.filter((q) => q.type !== 'prediction');
  const customPredictions = filteredCustom.filter((q) => q.type === 'prediction');

  const isBlankNewMonth = Boolean(options.replaceDefaultChoices);

  let choiceQuestions: Question[];
  if (isBlankNewMonth) {
    choiceQuestions = customChoices
      .map((q) => (replacedMap[q.id] ? { ...replacedMap[q.id], id: q.id } : q))
      .slice(0, maxChoices);
  } else {
    const baseChoices = filteredBase
      .filter((q) => q.type !== 'prediction')
      .map((q) => (replacedMap[q.id] ? { ...replacedMap[q.id], id: q.id } : q));

    const existingIds = new Set(baseChoices.map((q) => q.id));
    const extraCustom = customChoices
      .filter((q) => !existingIds.has(q.id))
      .map((q) => (replacedMap[q.id] ? { ...replacedMap[q.id], id: q.id } : q));

    choiceQuestions = [...baseChoices, ...extraCustom].slice(0, maxChoices);
  }

  const basePrediction =
    filteredBase.find((q) => q.type === 'prediction') ||
    baseQuestions.find((q) => q.type === 'prediction');

  const chosenPrediction =
    options.customPrediction || customPredictions[0] || basePrediction;

  if (!chosenPrediction) {
    return choiceQuestions;
  }

  return [...choiceQuestions, chosenPrediction];
}

/**
 * Lấy ngẫu nhiên tối đa `maxChoiceCount` câu trắc nghiệm từ ngân hàng câu hỏi (Fisher-Yates)
 * và giữ nguyên câu dự đoán ở cuối bài thi (nếu có).
 */
export function pickRandomExamQuestions(
  bankQuestions: Question[],
  maxChoiceCount = MAX_CHOICE_QUESTIONS_PER_WEEK,
  rng: () => number = Math.random
): Question[] {
  const choices = bankQuestions.filter((q) => q.type !== 'prediction');
  const prediction = bankQuestions.find((q) => q.type === 'prediction');

  const pool = [...choices];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const selected = pool.slice(0, Math.max(0, maxChoiceCount));
  return prediction ? [...selected, prediction] : selected;
}

export function buildAdminResultsList(params: {
  localSubmissions: SubmissionResult[];
  remoteSubmissions?: Array<Partial<LeaderboardEntry> & { phoneOrId?: string; weekId?: WeekId }>;
  mockLeaderboard?: LeaderboardEntry[];
  weekTitleMap?: Record<string, string>;
}): AdminResultRow[] {
  const { localSubmissions, remoteSubmissions = [], mockLeaderboard = [], weekTitleMap = {} } = params;
  const rows: AdminResultRow[] = [];
  const seenKeys = new Set<string>();

  const makeKey = (name: string, weekId: string, submittedAt: string, score: number) =>
    `${name.trim().toLowerCase()}|${weekId}|${submittedAt}|${score}`;

  // 1. Remote submissions (từ Google Sheets nếu có)
  remoteSubmissions.forEach((item, idx) => {
    const weekId = (item.weekId || 'Tuan_1') as WeekId;
    const fullName = item.fullName || 'Thí sinh';
    const submittedAt = item.submittedAt || '';
    const score = Number(item.score) || 0;
    const key = makeKey(fullName, weekId, submittedAt, score);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const totalQ = Number(item.totalQuestions) || 21;
    rows.push({
      id: `sheet-${idx}-${key}`,
      fullName,
      unit: item.unit || 'Chưa xác định',
      phoneOrId: item.phoneOrId || '',
      weekId,
      weekTitle: weekTitleMap[weekId] || weekId,
      score,
      correctCount: Number(item.correctCount) || 0,
      choiceTotal: Math.max(1, totalQ - 1),
      totalQuestions: totalQ,
      timeTakenSeconds: Number(item.timeTakenSeconds) || 0,
      submittedAt,
      predictedCorrectAnswers: item.predictedCorrectAnswers ?? item.predictedParticipants,
      syncedToGoogleSheet: true,
      source: 'sheet',
    });
  });

  // 2. Local submissions (người thi trực tiếp trên trình duyệt)
  localSubmissions.forEach((sub, idx) => {
    const key = makeKey(sub.candidate.fullName, sub.weekId, sub.submittedAt, sub.score);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);

    const choiceReviews = sub.reviews?.filter((r) => r.type !== 'prediction');
    const choiceTotal =
      choiceReviews && choiceReviews.length > 0
        ? choiceReviews.length
        : Math.max(1, (sub.totalQuestions || 21) - 1);

    rows.push({
      id: `local-${idx}-${key}`,
      fullName: sub.candidate.fullName,
      unit: sub.candidate.unit,
      phoneOrId: sub.candidate.phoneOrId || '',
      weekId: sub.weekId,
      weekTitle: sub.weekTitle || weekTitleMap[sub.weekId] || sub.weekId,
      score: sub.score,
      correctCount: sub.correctCount,
      choiceTotal,
      totalQuestions: sub.totalQuestions,
      timeTakenSeconds: sub.timeTakenSeconds,
      submittedAt: sub.submittedAt,
      predictedCorrectAnswers: sub.predictedCorrectAnswers ?? sub.predictedParticipants,
      syncedToGoogleSheet: sub.syncedToGoogleSheet,
      source: 'local',
      reviews: sub.reviews,
    });
  });

  // 3. Mock/sample leaderboard entries (chỉ thêm nếu chưa có bản ghi từ Sheet để tránh trùng)
  if (remoteSubmissions.length === 0) {
    mockLeaderboard.forEach((entry, idx) => {
      const key = makeKey(entry.fullName, entry.weekId, entry.submittedAt, entry.score);
      if (seenKeys.has(key)) return;
      seenKeys.add(key);

      rows.push({
        id: `sample-${idx}-${key}`,
        fullName: entry.fullName,
        unit: entry.unit,
        phoneOrId: '',
        weekId: entry.weekId,
        weekTitle: weekTitleMap[entry.weekId] || entry.weekId,
        score: entry.score,
        correctCount: entry.correctCount,
        choiceTotal: Math.max(1, entry.totalQuestions - 1),
        totalQuestions: entry.totalQuestions,
        timeTakenSeconds: entry.timeTakenSeconds,
        submittedAt: entry.submittedAt,
        predictedCorrectAnswers: entry.predictedCorrectAnswers ?? entry.predictedParticipants,
        syncedToGoogleSheet: false,
        source: 'sample',
      });
    });
  }

  return rows;
}

export function filterAndSortAdminResults(
  rows: AdminResultRow[],
  options: {
    weekFilter: WeekId | 'ALL';
    searchQuery: string;
    sortBy: 'score_desc' | 'time_asc' | 'recent';
  }
): AdminResultRow[] {
  const query = options.searchQuery.trim().toLowerCase();

  const filtered = rows.filter((row) => {
    if (options.weekFilter !== 'ALL' && row.weekId !== options.weekFilter) {
      return false;
    }
    if (!query) return true;
    return (
      row.fullName.toLowerCase().includes(query) ||
      row.unit.toLowerCase().includes(query) ||
      row.phoneOrId.toLowerCase().includes(query)
    );
  });

  const sorted = [...filtered];
  if (options.sortBy === 'score_desc') {
    sorted.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.timeTakenSeconds - b.timeTakenSeconds;
    });
  } else if (options.sortBy === 'time_asc') {
    sorted.sort((a, b) => a.timeTakenSeconds - b.timeTakenSeconds);
  }
  // 'recent' preserves insertion order (local submissions are prepended newest-first)

  return sorted;
}

export function computeAdminStats(rows: AdminResultRow[]): AdminStats {
  if (rows.length === 0) {
    return {
      totalSubmissions: 0,
      averageScore: 0,
      highestScore: 0,
      passCount: 0,
      passRate: 0,
    };
  }

  let totalScore = 0;
  let highestScore = 0;
  let passCount = 0;

  for (const row of rows) {
    totalScore += row.score;
    if (row.score > highestScore) highestScore = row.score;
    if (row.score >= 70) passCount += 1;
  }

  return {
    totalSubmissions: rows.length,
    averageScore: Math.round((totalScore / rows.length) * 10) / 10,
    highestScore,
    passCount,
    passRate: Math.round((passCount / rows.length) * 100),
  };
}

export function escapeCsvCell(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateResultsCsv(rows: AdminResultRow[]): string {
  const headers = [
    'STT',
    'Tuần thi',
    'Họ và tên',
    'Đơn vị',
    'SĐT / Mã QN',
    'Điểm số',
    'Số câu đúng',
    'Tổng câu trắc nghiệm',
    'Thời gian làm bài (giây)',
    'Dự đoán số người đúng',
    'Thời gian nộp',
  ];

  const lines = [headers.map(escapeCsvCell).join(',')];

  rows.forEach((row, index) => {
    lines.push(
      [
        index + 1,
        row.weekId.replace('_', ' '),
        row.fullName,
        row.unit,
        row.phoneOrId,
        row.score,
        row.correctCount,
        row.choiceTotal,
        row.timeTakenSeconds,
        row.predictedCorrectAnswers ?? '',
        row.submittedAt,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  });

  // Prepend UTF-8 BOM for clean Excel Vietnamese rendering
  return '\uFEFF' + lines.join('\r\n');
}

export interface RankedSheetRow extends AdminResultRow {
  rank: number;
  tierKey: 'max20' | 'from15To19' | 'from10To14' | 'below10';
  tierLabel: string;
}

export interface CorrectAnswerTiers {
  max20: number;
  from15To19: number;
  from10To14: number;
  below10: number;
  total: number;
}

export interface SheetTableData {
  id: WeekId | 'SUMMARY_ALL';
  sheetNumber: number;
  sheetTabLabel: string;
  title: string;
  subtitle: string;
  rows: RankedSheetRow[];
  tiers: CorrectAnswerTiers;
}

export function getCorrectAnswerTierKey(
  correctCount: number
): 'max20' | 'from15To19' | 'from10To14' | 'below10' {
  if (correctCount >= 20) return 'max20';
  if (correctCount >= 15) return 'from15To19';
  if (correctCount >= 10) return 'from10To14';
  return 'below10';
}

export function getCorrectAnswerTierLabel(correctCount: number): string {
  const key = getCorrectAnswerTierKey(correctCount);
  if (key === 'max20') return 'Đúng tối đa 20 câu';
  if (key === 'from15To19') return 'Từ 15 đến 19 câu';
  if (key === 'from10To14') return 'Từ 10 đến 14 câu';
  return 'Dưới 10 câu';
}

export function computeCorrectAnswerTiers(rows: AdminResultRow[]): CorrectAnswerTiers {
  let max20 = 0;
  let from15To19 = 0;
  let from10To14 = 0;
  let below10 = 0;

  for (const row of rows) {
    const key = getCorrectAnswerTierKey(row.correctCount);
    if (key === 'max20') max20 += 1;
    else if (key === 'from15To19') from15To19 += 1;
    else if (key === 'from10To14') from10To14 += 1;
    else below10 += 1;
  }

  return {
    max20,
    from15To19,
    from10To14,
    below10,
    total: rows.length,
  };
}

/**
 * Sắp xếp: Điểm cao nhất trước -> số câu đúng nhiều hơn -> thời gian làm bài ngắn nhất trước.
 */
export function sortResultsByScoreAndTime(rows: AdminResultRow[]): RankedSheetRow[] {
  const sorted = [...rows].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (a.timeTakenSeconds !== b.timeTakenSeconds) {
      return a.timeTakenSeconds - b.timeTakenSeconds;
    }
    return a.fullName.localeCompare(b.fullName, 'vi');
  });

  return sorted.map((row, index) => ({
    ...row,
    rank: index + 1,
    tierKey: getCorrectAnswerTierKey(row.correctCount),
    tierLabel: getCorrectAnswerTierLabel(row.correctCount),
  }));
}

export function buildFiveSheetsTables(
  rows: AdminResultRow[],
  weeks: Array<{ id: WeekId; weekNumber: number; title: string }>
): SheetTableData[] {
  const weeklyTables: SheetTableData[] = weeks.map((w, idx) => {
    const weekRows = rows.filter((r) => r.weekId === w.id);
    const rankedRows = sortResultsByScoreAndTime(weekRows);
    return {
      id: w.id,
      sheetNumber: idx + 1,
      sheetTabLabel: `Tuần ${w.weekNumber}`,
      title: `Bảng ${idx + 1}: Kết quả Tuần ${w.weekNumber}`,
      subtitle: w.title,
      rows: rankedRows,
      tiers: computeCorrectAnswerTiers(weekRows),
    };
  });

  const summaryRanked = sortResultsByScoreAndTime(rows);
  const summaryTable: SheetTableData = {
    id: 'SUMMARY_ALL',
    sheetNumber: weeks.length + 1,
    sheetTabLabel: 'Tổng hợp 4 tuần',
    title: `Bảng ${weeks.length + 1}: Bảng Tổng Hợp Kết Quả Cả 4 Tuần`,
    subtitle: 'Tổng hợp toàn bộ thí sinh qua 4 tuần thi, xếp hạng từ điểm cao nhất và thời gian ngắn nhất',
    rows: summaryRanked,
    tiers: computeCorrectAnswerTiers(rows),
  };

  return [...weeklyTables, summaryTable];
}

export function generateAllSheetsCsv(tables: SheetTableData[]): string {
  const sections: string[] = [];

  tables.forEach((table) => {
    sections.push(escapeCsvCell(table.title));
    sections.push(
      [
        `Tổng lượt thi: ${table.tiers.total}`,
        `Đúng tối đa 20 câu: ${table.tiers.max20}`,
        `Từ 15 đến 19 câu: ${table.tiers.from15To19}`,
        `Từ 10 đến 14 câu: ${table.tiers.from10To14}`,
        `Dưới 10 câu: ${table.tiers.below10}`,
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    const headers = [
      'Hạng',
      'Họ và tên',
      'Đơn vị',
      'SĐT / Mã QN',
      'Tuần thi',
      'Điểm số',
      'Số câu đúng',
      'Tổng câu TN',
      'Phân loại mức đúng',
      'Thời gian làm bài (giây)',
      'Dự đoán số người đúng',
      'Thời điểm nộp',
    ];
    sections.push(headers.map(escapeCsvCell).join(','));

    if (table.rows.length === 0) {
      sections.push(escapeCsvCell('Chưa có dữ liệu thí sinh trong bảng này'));
    } else {
      table.rows.forEach((row) => {
        sections.push(
          [
            row.rank,
            row.fullName,
            row.unit,
            row.phoneOrId,
            row.weekId.replace('Tuan_', 'Tuần '),
            row.score,
            row.correctCount,
            row.choiceTotal,
            row.tierLabel,
            row.timeTakenSeconds,
            row.predictedCorrectAnswers ?? '',
            row.submittedAt,
          ]
            .map(escapeCsvCell)
            .join(',')
        );
      });
    }

    sections.push('');
  });

  return '\uFEFF' + sections.join('\r\n');
}

