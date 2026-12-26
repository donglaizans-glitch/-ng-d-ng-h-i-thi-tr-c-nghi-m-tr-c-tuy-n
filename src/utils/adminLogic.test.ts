import test from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyAdminCredentials,
  validateNewQuestionInput,
  getNextQuestionId,
  mergeWeekQuestions,
  canAddMoreChoiceQuestions,
  buildMonthlyWeeks,
  getDefaultSelectedWeekId,
  formatMonthYearLabel,
  getNextContestMonth,
  createEmptyMonthlyBank,
  findNearestPreviousMonthBank,
  cloneMonthlyBankForNewMonth,
  MAX_CHOICE_QUESTIONS_PER_WEEK,
  MAX_QUESTION_BANK_SIZE,
  pickRandomExamQuestions,
  buildAdminResultsList,
  filterAndSortAdminResults,
  computeAdminStats,
  generateResultsCsv,
  sortResultsByScoreAndTime,
  computeCorrectAnswerTiers,
  buildFiveSheetsTables,
  generateAllSheetsCsv,
  AdminResultRow,
  CustomQuestionRecord,
  MonthlyQuestionBank,
} from './adminLogic';
import { Question, SubmissionResult, LeaderboardEntry } from '../types';

test('verifyAdminCredentials validates default and custom passwords', () => {
  assert.equal(verifyAdminCredentials('admin', 'admin162'), true);
  assert.equal(verifyAdminCredentials('  ADMIN ', 'admin162'), true);
  assert.equal(verifyAdminCredentials('admin', 'wrong'), false);
  assert.equal(verifyAdminCredentials('user', 'admin162'), false);
  assert.equal(verifyAdminCredentials('admin', 'newpass99', 'newpass99'), true);
  assert.equal(verifyAdminCredentials('admin', 'admin162', 'newpass99'), false);
});

test('validateNewQuestionInput catches missing fields and accepts valid input', () => {
  assert.ok(
    validateNewQuestionInput({
      weekId: 'Tuan_1',
      question: '',
      optionA: 'A',
      optionB: 'B',
      optionC: 'C',
      optionD: 'D',
      correctOption: 'A',
      topic: '',
      explanation: '',
    })
  );

  assert.ok(
    validateNewQuestionInput({
      weekId: 'Tuan_1',
      question: 'Câu hỏi kiểm tra?',
      optionA: 'Đúng',
      optionB: '',
      optionC: 'C',
      optionD: 'D',
      correctOption: 'A',
      topic: 'Lịch sử',
      explanation: '',
    })
  );

  assert.equal(
    validateNewQuestionInput({
      weekId: 'Tuan_1',
      question: 'Lữ đoàn 162 trực thuộc Vùng nào?',
      optionA: 'Vùng 4 Hải quân',
      optionB: 'Vùng 1 Hải quân',
      optionC: 'Vùng 2 Hải quân',
      optionD: 'Vùng 5 Hải quân',
      correctOption: 'A',
      topic: 'Tổ chức',
      explanation: 'Thuộc Vùng 4 Hải quân',
    }),
    null
  );
});

test('mergeWeekQuestions preserves ongoing month defaults, supports in-place replacement, and blanks only new months', () => {
  const base: Question[] = [
    ...Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      type: 'choice' as const,
      question: `Old Base Q${i + 1}`,
      options: { A: '1', B: '2', C: '3', D: '4' },
      correctOption: 'A' as const,
    })),
    {
      id: 21,
      type: 'prediction',
      question: 'Prediction',
    },
  ];

  // 1. Ongoing month keeps all 20 base choice + 1 prediction intact
  const initialMerged = mergeWeekQuestions(base, []);
  assert.equal(initialMerged.length, 21);
  assert.equal(initialMerged[0].id, 1);
  assert.equal(initialMerged[20].type, 'prediction');

  // 2. Ongoing month: deleting 1 base question and adding 1 custom keeps other 19 intact (no accidental wipe!)
  const oneCustom: CustomQuestionRecord[] = [
    {
      id: 22,
      weekId: 'Tuan_1',
      type: 'choice',
      question: 'Supplemental Q20',
      options: { A: 'A1', B: 'B1', C: 'C1', D: 'D1' },
      correctOption: 'B',
      createdAt: '2026-12-14',
      isCustom: true,
    },
  ];
  const ongoingWithOneDeletedAndAdded = mergeWeekQuestions(base, oneCustom, [20], {
    replaceDefaultChoices: false,
  });
  assert.equal(ongoingWithOneDeletedAndAdded.length, 21);
  assert.equal(ongoingWithOneDeletedAndAdded[0].question, 'Old Base Q1');
  assert.equal(ongoingWithOneDeletedAndAdded[18].question, 'Old Base Q19');
  assert.equal(ongoingWithOneDeletedAndAdded[19].question, 'Supplemental Q20');
  assert.equal(ongoingWithOneDeletedAndAdded[20].type, 'prediction');

  // 3. Ongoing month: replacing Base Q2 in-place swaps ONLY slot 2 and keeps 20/20 + 1
  const replacedBaseQ2 = mergeWeekQuestions(base, [], [], {
    replaceDefaultChoices: false,
    replacedQuestionsMap: {
      2: {
        id: 2,
        weekId: 'Tuan_1',
        type: 'choice',
        question: 'Replaced Base Q2',
        options: { A: 'X1', B: 'X2', C: 'X3', D: 'X4' },
        correctOption: 'C',
        createdAt: '2026-12-14',
        isCustom: true,
      },
    },
  });
  assert.equal(replacedBaseQ2.length, 21);
  assert.equal(replacedBaseQ2[0].question, 'Old Base Q1');
  assert.equal(replacedBaseQ2[1].question, 'Replaced Base Q2');
  assert.equal(replacedBaseQ2[1].id, 2);
  assert.equal(replacedBaseQ2[2].question, 'Old Base Q3');

  // 4. New blank month (replaceDefaultChoices: true): starts with 0 old choices + 1 prediction
  const clearedForNewMonth = mergeWeekQuestions(base, [], [], { replaceDefaultChoices: true });
  assert.equal(clearedForNewMonth.length, 1);
  assert.equal(clearedForNewMonth[0].type, 'prediction');

  // 5. New blank month with 1 custom question -> strictly 1 choice + 1 prediction (0 old defaults)
  const newMonthOne = mergeWeekQuestions(base, oneCustom, [], { replaceDefaultChoices: true });
  assert.equal(newMonthOne.length, 2);
  assert.equal(newMonthOne[0].question, 'Supplemental Q20');
  assert.equal(newMonthOne[1].type, 'prediction');
  assert.equal(getNextQuestionId(newMonthOne), 23);

  // 6. New blank month with 22 custom choices -> capped at 20 + 1, and in-place replacement swaps slot 3
  const twentyTwoCustom: CustomQuestionRecord[] = Array.from({ length: 22 }, (_, i) => ({
    id: 30 + i,
    weekId: 'Tuan_1',
    type: 'choice',
    question: `New Q${i + 1}`,
    options: { A: 'A', B: 'B', C: 'C', D: 'D' },
    correctOption: 'A',
    createdAt: '2026-12-14',
    isCustom: true,
  }));
  const capped = mergeWeekQuestions(base, twentyTwoCustom, [], {
    replaceDefaultChoices: true,
    replacedQuestionsMap: {
      32: {
        id: 32,
        weekId: 'Tuan_1',
        type: 'choice',
        question: 'Swapped New Q3',
        options: { A: 'N1', B: 'N2', C: 'N3', D: 'N4' },
        correctOption: 'D',
        createdAt: '2026-12-14',
        isCustom: true,
      },
    },
  });
  assert.equal(capped.length, MAX_CHOICE_QUESTIONS_PER_WEEK + 1);
  assert.equal(capped.filter((q) => q.type !== 'prediction').length, 20);
  assert.equal(capped.filter((q) => q.type === 'prediction').length, 1);
  assert.equal(capped[2].question, 'Swapped New Q3');

  assert.equal(canAddMoreChoiceQuestions(19).allowed, true);
  assert.equal(canAddMoreChoiceQuestions(20).allowed, false);
});

test('buildMonthlyWeeks computes dynamic week dates and statuses relative to referenceDate', () => {
  assert.equal(formatMonthYearLabel({ month: 12, year: 2026 }), 'Tháng 12/2026');
  assert.deepEqual(getNextContestMonth({ month: 12, year: 2026 }), { month: 1, year: 2027 });

  const baseWeeks = [
    { id: 'Tuan_1' as const, weekNumber: 1, startDate: '01/11/2026', endDate: '07/11/2026', status: 'open' as const, totalQuestions: 21, bannerSubtitle: '' },
    { id: 'Tuan_2' as const, weekNumber: 2, startDate: '08/11/2026', endDate: '14/11/2026', status: 'open' as const, totalQuestions: 21, bannerSubtitle: '' },
    { id: 'Tuan_3' as const, weekNumber: 3, startDate: '15/11/2026', endDate: '21/11/2026', status: 'upcoming' as const, totalQuestions: 21, bannerSubtitle: '' },
    { id: 'Tuan_4' as const, weekNumber: 4, startDate: '22/11/2026', endDate: '28/11/2026', status: 'closed' as const, totalQuestions: 21, bannerSubtitle: '' },
  ];

  // On Dec 17, 2026: Week 1 & 2 are 'open', Week 3 is 'ongoing', Week 4 is 'upcoming'
  const dec17 = new Date(2026, 11, 17, 10, 0, 0);
  const decWeeks = buildMonthlyWeeks(baseWeeks, { month: 12, year: 2026 }, { Tuan_1: 21 }, dec17);
  assert.equal(decWeeks[0].startDate, '01/12/2026');
  assert.equal(decWeeks[0].endDate, '07/12/2026');
  assert.equal(decWeeks[0].status, 'open');
  assert.equal(decWeeks[1].startDate, '08/12/2026');
  assert.equal(decWeeks[1].endDate, '14/12/2026');
  assert.equal(decWeeks[1].status, 'open');
  assert.equal(decWeeks[2].startDate, '15/12/2026');
  assert.equal(decWeeks[2].endDate, '21/12/2026');
  assert.equal(decWeeks[2].status, 'ongoing');
  assert.equal(decWeeks[3].startDate, '22/12/2026');
  assert.equal(decWeeks[3].endDate, '31/12/2026');
  assert.equal(decWeeks[3].status, 'upcoming');
  assert.equal(getDefaultSelectedWeekId(decWeeks), 'Tuan_3');

  // On Dec 3, 2026: Week 1 is 'ongoing', Weeks 2-4 are 'upcoming'
  const dec3 = new Date(2026, 11, 3, 10, 0, 0);
  const earlyDecWeeks = buildMonthlyWeeks(baseWeeks, { month: 12, year: 2026 }, {}, dec3);
  assert.equal(earlyDecWeeks[0].status, 'ongoing');
  assert.equal(earlyDecWeeks[1].status, 'upcoming');
  assert.equal(earlyDecWeeks[2].status, 'upcoming');
  assert.equal(earlyDecWeeks[3].status, 'upcoming');
  assert.equal(getDefaultSelectedWeekId(earlyDecWeeks), 'Tuan_1');

  // Past month relative to Dec 17, 2026 is closed
  const pastNovWeeks = buildMonthlyWeeks(baseWeeks, { month: 11, year: 2026 }, { Tuan_1: 21 }, dec17);
  assert.equal(pastNovWeeks[0].startDate, '01/11/2026');
  assert.equal(pastNovWeeks[0].status, 'closed');
  assert.equal(pastNovWeeks[3].status, 'closed');

  // Future month relative to Dec 17, 2026 is upcoming
  const janWeeks = buildMonthlyWeeks(baseWeeks, { month: 1, year: 2027 }, { Tuan_1: 1, Tuan_2: 6 }, dec17);
  assert.equal(janWeeks[0].startDate, '01/01/2027');
  assert.equal(janWeeks[0].totalQuestions, 1);
  assert.equal(janWeeks[1].totalQuestions, 6);
  assert.equal(janWeeks[2].status, 'upcoming');
  assert.equal(janWeeks[3].endDate, '31/01/2027');
});

test('buildAdminResultsList, filterAndSortAdminResults, and computeAdminStats work accurately', () => {
  const localSubmissions: SubmissionResult[] = [
    {
      candidate: { fullName: 'Nguyễn Văn A', unit: 'Tàu 015', phoneOrId: '0901234567' },
      weekId: 'Tuan_1',
      weekTitle: 'Tuần 1',
      score: 95,
      maxScore: 100,
      correctCount: 19,
      totalQuestions: 21,
      timeTakenSeconds: 180,
      submittedAt: '14/12/2026 10:00:00',
      predictedCorrectAnswers: 120,
      syncedToGoogleSheet: false,
    },
  ];

  const mockLeaderboard: LeaderboardEntry[] = [
    {
      rank: 1,
      fullName: 'Trần Văn B',
      unit: 'Tàu 016',
      score: 60,
      correctCount: 12,
      totalQuestions: 21,
      timeTakenSeconds: 200,
      submittedAt: '13/12/2026 09:00:00',
      weekId: 'Tuan_2',
      predictedCorrectAnswers: 90,
    },
  ];

  const combined = buildAdminResultsList({
    localSubmissions,
    mockLeaderboard,
    weekTitleMap: { Tuan_1: 'Tuần 1', Tuan_2: 'Tuần 2' },
  });

  assert.equal(combined.length, 2);

  const stats = computeAdminStats(combined);
  assert.equal(stats.totalSubmissions, 2);
  assert.equal(stats.highestScore, 95);
  assert.equal(stats.averageScore, 77.5);
  assert.equal(stats.passCount, 1);
  assert.equal(stats.passRate, 50);

  const filtered = filterAndSortAdminResults(combined, {
    weekFilter: 'Tuan_1',
    searchQuery: '015',
    sortBy: 'score_desc',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].fullName, 'Nguyễn Văn A');

  const csv = generateResultsCsv(filtered);
  assert.ok(csv.includes('Nguyễn Văn A'));
  assert.ok(csv.includes('Tàu 015'));
});

test('sortResultsByScoreAndTime ranks highest score and shortest time first', () => {
  const rows: AdminResultRow[] = [
    {
      id: '1',
      fullName: 'Người A',
      unit: 'Tàu 011',
      phoneOrId: '',
      weekId: 'Tuan_1',
      weekTitle: 'Tuần 1',
      score: 100,
      correctCount: 20,
      choiceTotal: 20,
      totalQuestions: 21,
      timeTakenSeconds: 310,
      submittedAt: '01/11/2026',
      syncedToGoogleSheet: false,
      source: 'sample',
    },
    {
      id: '2',
      fullName: 'Người B',
      unit: 'Tàu 012',
      phoneOrId: '',
      weekId: 'Tuan_1',
      weekTitle: 'Tuần 1',
      score: 100,
      correctCount: 20,
      choiceTotal: 20,
      totalQuestions: 21,
      timeTakenSeconds: 180,
      submittedAt: '01/11/2026',
      syncedToGoogleSheet: false,
      source: 'sample',
    },
    {
      id: '3',
      fullName: 'Người C',
      unit: 'Tàu 015',
      phoneOrId: '',
      weekId: 'Tuan_1',
      weekTitle: 'Tuần 1',
      score: 80,
      correctCount: 16,
      choiceTotal: 20,
      totalQuestions: 21,
      timeTakenSeconds: 90,
      submittedAt: '01/11/2026',
      syncedToGoogleSheet: false,
      source: 'sample',
    },
  ];

  const ranked = sortResultsByScoreAndTime(rows);
  assert.equal(ranked[0].fullName, 'Người B');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].fullName, 'Người A');
  assert.equal(ranked[1].rank, 2);
  assert.equal(ranked[2].fullName, 'Người C');
  assert.equal(ranked[2].rank, 3);
});

test('computeCorrectAnswerTiers & buildFiveSheetsTables compute 5 tables with accurate 4-tier counts', () => {
  const mkRow = (id: string, weekId: 'Tuan_1' | 'Tuan_2', correctCount: number, timeTakenSeconds: number): AdminResultRow => ({
    id,
    fullName: `Thí sinh ${id}`,
    unit: 'Tàu 015',
    phoneOrId: '',
    weekId,
    weekTitle: weekId,
    score: correctCount * 5,
    correctCount,
    choiceTotal: 20,
    totalQuestions: 21,
    timeTakenSeconds,
    submittedAt: '14/12/2026 09:00:00',
    syncedToGoogleSheet: false,
    source: 'local',
  });

  const rows: AdminResultRow[] = [
    mkRow('1', 'Tuan_1', 20, 200),
    mkRow('2', 'Tuan_1', 19, 150),
    mkRow('3', 'Tuan_1', 15, 160),
    mkRow('4', 'Tuan_1', 14, 140),
    mkRow('5', 'Tuan_2', 10, 130),
    mkRow('6', 'Tuan_2', 9, 100),
    mkRow('7', 'Tuan_2', 0, 50),
  ];

  const tiers = computeCorrectAnswerTiers(rows);
  assert.deepEqual(tiers, {
    max20: 1,
    from15To19: 2,
    from10To14: 2,
    below10: 2,
    total: 7,
  });

  const tables = buildFiveSheetsTables(rows, [
    { id: 'Tuan_1', weekNumber: 1, title: 'Tuần 1' },
    { id: 'Tuan_2', weekNumber: 2, title: 'Tuần 2' },
    { id: 'Tuan_3', weekNumber: 3, title: 'Tuần 3' },
    { id: 'Tuan_4', weekNumber: 4, title: 'Tuần 4' },
  ]);

  assert.equal(tables.length, 5);
  assert.equal(tables[0].id, 'Tuan_1');
  assert.deepEqual(tables[0].tiers, { max20: 1, from15To19: 2, from10To14: 1, below10: 0, total: 4 });
  assert.equal(tables[1].id, 'Tuan_2');
  assert.deepEqual(tables[1].tiers, { max20: 0, from15To19: 0, from10To14: 1, below10: 2, total: 3 });
  assert.equal(tables[2].rows.length, 0);
  assert.equal(tables[3].rows.length, 0);
  assert.equal(tables[4].id, 'SUMMARY_ALL');
  assert.equal(tables[4].rows.length, 7);
  assert.equal(tables[4].rows[0].correctCount, 20);
  assert.deepEqual(tables[4].tiers, tiers);

  const allCsv = generateAllSheetsCsv(tables);
  assert.ok(allCsv.includes('Bảng 1: Kết quả Tuần 1'));
  assert.ok(allCsv.includes('Bảng 5: Bảng Tổng Hợp Kết Quả Cả 4 Tuần'));
  assert.ok(allCsv.includes('Đúng tối đa 20 câu: 1'));
});

test('findNearestPreviousMonthBank and cloneMonthlyBankForNewMonth inherit from closest prior month and keep mutations isolated per week and month', () => {
  const novBank: MonthlyQuestionBank = {
    ...createEmptyMonthlyBank({ month: 11, year: 2026 }, false),
    deletedIdsByWeek: { Tuan_2: [20] },
    customQuestions: [
      {
        id: 22,
        weekId: 'Tuan_2',
        type: 'choice',
        question: 'Nov Week 2 Added Q',
        options: { A: '1', B: '2', C: '3', D: '4' },
        correctOption: 'A',
        createdAt: '2026-11-15',
        isCustom: true,
      },
    ],
    replacedQuestionsByWeek: {
      Tuan_1: {
        1: {
          id: 1,
          weekId: 'Tuan_1',
          type: 'choice',
          question: 'Nov Week 1 Replaced Q1',
          options: { A: 'A', B: 'B', C: 'C', D: 'D' },
          correctOption: 'B',
          createdAt: '2026-11-15',
          isCustom: true,
        },
      },
    },
  };

  const febBank: MonthlyQuestionBank = {
    ...createEmptyMonthlyBank({ month: 2, year: 2027 }, false),
    customQuestions: [
      {
        id: 23,
        weekId: 'Tuan_3',
        type: 'choice',
        question: 'Feb Future Q',
        options: { A: 'A', B: 'B', C: 'C', D: 'D' },
        correctOption: 'A',
        createdAt: '2027-02-01',
        isCustom: true,
      },
    ],
  };

  const map: Record<string, MonthlyQuestionBank> = {
    '2026-11': novBank,
    '2027-02': febBank,
  };

  // Creating Oct 2026 (before Nov 2026) finds no prior bank
  assert.equal(findNearestPreviousMonthBank(map, { month: 10, year: 2026 }), null);

  // Creating Dec 2026 picks Nov 2026 (closest strictly before Dec 2026), ignoring Feb 2027
  const prevForDec = findNearestPreviousMonthBank(map, { month: 12, year: 2026 });
  assert.ok(prevForDec);
  assert.equal(prevForDec.month, 11);
  assert.equal(prevForDec.year, 2026);

  const decBank = cloneMonthlyBankForNewMonth({ month: 12, year: 2026 }, prevForDec);
  assert.equal(decBank.month, 12);
  assert.equal(decBank.year, 2026);
  assert.equal(decBank.isBlankNewMonth, false);
  assert.deepEqual(decBank.inheritedFromMonth, { month: 11, year: 2026 });
  assert.equal(decBank.customQuestions.length, 1);
  assert.equal(decBank.customQuestions[0].question, 'Nov Week 2 Added Q');
  assert.equal(decBank.replacedQuestionsByWeek.Tuan_1?.[1].question, 'Nov Week 1 Replaced Q1');

  // Mutating Dec 2026 Tuan_1 does NOT mutate Nov 2026 or Dec 2026 Tuan_2
  decBank.replacedQuestionsByWeek.Tuan_1![1].question = 'Dec Week 1 Edited Q1';
  decBank.customQuestions.push({
    id: 25,
    weekId: 'Tuan_3',
    type: 'choice',
    question: 'Dec Week 3 Added Q',
    options: { A: 'A', B: 'B', C: 'C', D: 'D' },
    correctOption: 'C',
    createdAt: '2026-12-01',
    isCustom: true,
  });

  assert.equal(novBank.replacedQuestionsByWeek.Tuan_1?.[1].question, 'Nov Week 1 Replaced Q1');
  assert.equal(novBank.customQuestions.length, 1);
  assert.equal(decBank.customQuestions.filter((q) => q.weekId === 'Tuan_2').length, 1);
  assert.equal(decBank.customQuestions.filter((q) => q.weekId === 'Tuan_3').length, 1);
  assert.equal(decBank.customQuestions.filter((q) => q.weekId === 'Tuan_4').length, 0);

  // Creating Jan 2027 picks Dec 2026 (closest prior month)
  map['2026-12'] = decBank;
  const prevForJan = findNearestPreviousMonthBank(map, { month: 1, year: 2027 });
  assert.ok(prevForJan);
  assert.equal(prevForJan.month, 12);
  assert.equal(prevForJan.year, 2026);

  const janBank = cloneMonthlyBankForNewMonth({ month: 1, year: 2027 }, prevForJan);
  assert.equal(janBank.replacedQuestionsByWeek.Tuan_1?.[1].question, 'Dec Week 1 Edited Q1');
  assert.equal(janBank.customQuestions.filter((q) => q.weekId === 'Tuan_3').length, 1);
});

test('mergeWeekQuestions with MAX_QUESTION_BANK_SIZE keeps full bank and pickRandomExamQuestions draws 20 unique random choices plus prediction', () => {
  const customBank: CustomQuestionRecord[] = Array.from({ length: 50 }, (_, i) => ({
    id: 100 + i,
    weekId: 'Tuan_1',
    type: 'choice',
    question: `Bank Q${i + 1}`,
    options: { A: 'A', B: 'B', C: 'C', D: 'D' },
    correctOption: 'A',
    createdAt: '2026-12-26',
    isCustom: true,
  }));
  const baseWithPred: Question[] = [{ id: 21, type: 'prediction', question: 'Dự đoán số người đúng?' }];

  const fullBank = mergeWeekQuestions(baseWithPred, customBank, [], {
    replaceDefaultChoices: true,
    maxChoiceQuestions: MAX_QUESTION_BANK_SIZE,
  });
  assert.equal(fullBank.length, 51);
  assert.equal(fullBank.filter((q) => q.type !== 'prediction').length, 50);

  // Deterministic pseudo-random generator
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const draw1 = pickRandomExamQuestions(fullBank, 20, rng);
  const draw2 = pickRandomExamQuestions(fullBank, 20, rng);

  assert.equal(draw1.length, 21);
  assert.equal(draw1[20].type, 'prediction');
  const draw1ChoiceIds = draw1.slice(0, 20).map((q) => q.id);
  assert.equal(new Set(draw1ChoiceIds).size, 20);
  const draw2ChoiceIds = draw2.slice(0, 20).map((q) => q.id);
  assert.equal(new Set(draw2ChoiceIds).size, 20);
  assert.notDeepEqual(draw1ChoiceIds, draw2ChoiceIds);

  // Smaller bank (< 20 choices) returns all choices + prediction
  const smallBank = fullBank.slice(0, 12).concat(baseWithPred);
  const smallDraw = pickRandomExamQuestions(smallBank, 20, rng);
  assert.equal(smallDraw.length, 13);
  assert.equal(smallDraw[12].type, 'prediction');
});

