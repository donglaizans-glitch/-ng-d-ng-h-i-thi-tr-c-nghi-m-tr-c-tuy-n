/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as XLSX from 'xlsx';
import { Question, WeekId } from '../types';
import { MAX_CHOICE_QUESTIONS_PER_WEEK, NewQuestionInput } from './adminLogic';

export interface ParsedExcelRow {
  rowNumber: number;
  question: string;
  optionA: string;
  optionB: string;
  optionC: string;
  optionD: string;
  correctOption: 'A' | 'B' | 'C' | 'D' | '';
  topic: string;
  explanation: string;
  error: string | null;
}

export interface ParsedExcelResult {
  sheetName: string;
  rows: ParsedExcelRow[];
  validInputs: NewQuestionInput[];
  invalidCount: number;
  predictionText?: string;
  truncatedFromCount?: number;
}

export interface LoadedWorkbook {
  fileName: string;
  workbook: XLSX.WorkBook;
  sheetNames: string[];
}

function normalizeHeaderText(val: unknown): string {
  return String(val ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeCorrectOption(raw: unknown): 'A' | 'B' | 'C' | 'D' | '' {
  const s = normalizeHeaderText(raw).toUpperCase();
  if (!s) return '';
  if (s === 'A' || s === 'DAP AN A' || s === 'PA A' || s === '1' || s.startsWith('A ')) return 'A';
  if (s === 'B' || s === 'DAP AN B' || s === 'PA B' || s === '2' || s.startsWith('B ')) return 'B';
  if (s === 'C' || s === 'DAP AN C' || s === 'PA C' || s === '3' || s.startsWith('C ')) return 'C';
  if (s === 'D' || s === 'DAP AN D' || s === 'PA D' || s === '4' || s.startsWith('D ')) return 'D';
  const exactLetter = String(raw ?? '').trim().toUpperCase().charAt(0);
  if (['A', 'B', 'C', 'D'].includes(exactLetter)) {
    const rest = String(raw ?? '').trim().slice(1);
    if (!rest || /^[.)\-:\s]/.test(rest)) {
      return exactLetter as 'A' | 'B' | 'C' | 'D';
    }
  }
  return '';
}

function cellText(row: unknown[], index: number): string {
  if (index < 0 || index >= row.length) return '';
  return String(row[index] ?? '').replace(/\r\n/g, '\n').trim();
}

interface ColumnMap {
  question: number;
  optionA: number;
  optionB: number;
  optionC: number;
  optionD: number;
  correctOption: number;
  explanation: number;
  topic: number;
  headerRowIndex: number;
}

function detectColumnMap(rawRows: unknown[][]): ColumnMap {
  const maxScan = Math.min(rawRows.length, 6);

  for (let r = 0; r < maxScan; r++) {
    const row = rawRows[r];
    if (!Array.isArray(row) || row.length < 5) continue;

    const normCells = row.map((c) => normalizeHeaderText(c));
    let qCol = -1;
    let aCol = -1;
    let bCol = -1;
    let cCol = -1;
    let dCol = -1;
    let ansCol = -1;
    let expCol = -1;
    let topicCol = -1;

    normCells.forEach((txt, idx) => {
      if (!txt) return;
      if (
        qCol === -1 &&
        (txt === 'cauhoi' ||
          txt === 'cau hoi' ||
          txt.includes('noi dung cau hoi') ||
          txt === 'noi dung' ||
          txt === 'question')
      ) {
        qCol = idx;
      } else if (
        aCol === -1 &&
        (txt === 'dapana' ||
          txt === 'dap an a' ||
          txt === 'phuong an a' ||
          txt === 'lua chon a' ||
          txt === 'option a' ||
          txt === 'a')
      ) {
        aCol = idx;
      } else if (
        bCol === -1 &&
        (txt === 'dapanb' ||
          txt === 'dap an b' ||
          txt === 'phuong an b' ||
          txt === 'lua chon b' ||
          txt === 'option b' ||
          txt === 'b')
      ) {
        bCol = idx;
      } else if (
        cCol === -1 &&
        (txt === 'dapanc' ||
          txt === 'dap an c' ||
          txt === 'phuong an c' ||
          txt === 'lua chon c' ||
          txt === 'option c' ||
          txt === 'c')
      ) {
        cCol = idx;
      } else if (
        dCol === -1 &&
        (txt === 'dapand' ||
          txt === 'dap an d' ||
          txt === 'phuong an d' ||
          txt === 'lua chon d' ||
          txt === 'option d' ||
          txt === 'd')
      ) {
        dCol = idx;
      } else if (
        ansCol === -1 &&
        (txt === 'dapandung' ||
          txt === 'dap an dung' ||
          txt === 'ket qua' ||
          txt === 'correct' ||
          txt === 'answer' ||
          txt === 'correct option')
      ) {
        ansCol = idx;
      } else if (
        expCol === -1 &&
        (txt === 'giaithich' ||
          txt === 'giai thich' ||
          txt === 'explanation' ||
          txt === 'ghi chu')
      ) {
        expCol = idx;
      } else if (
        topicCol === -1 &&
        (txt === 'chude' || txt === 'chu de' || txt === 'topic' || txt === 'muc')
      ) {
        topicCol = idx;
      }
    });

    if (qCol !== -1 && aCol !== -1 && bCol !== -1 && cCol !== -1 && dCol !== -1 && ansCol !== -1) {
      return {
        question: qCol,
        optionA: aCol,
        optionB: bCol,
        optionC: cCol,
        optionD: dCol,
        correctOption: ansCol,
        explanation: expCol,
        topic: topicCol,
        headerRowIndex: r,
      };
    }
  }

  // Fallback: detect whether column 0 is numeric ID/STT (standard 8-col form: ID, CauHoi, A, B, C, D, DapAnDung, GiaiThich)
  const firstNonEmpty = rawRows.find((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim() !== ''));
  const firstCell = firstNonEmpty ? String(firstNonEmpty[0] ?? '').trim() : '';
  const hasIdCol = /^\d+$/.test(firstCell);

  if (hasIdCol) {
    return {
      question: 1,
      optionA: 2,
      optionB: 3,
      optionC: 4,
      optionD: 5,
      correctOption: 6,
      explanation: 7,
      topic: 8,
      headerRowIndex: -1,
    };
  }

  return {
    question: 0,
    optionA: 1,
    optionB: 2,
    optionC: 3,
    optionD: 4,
    correctOption: 5,
    explanation: 6,
    topic: 7,
    headerRowIndex: -1,
  };
}

export function loadExcelWorkbook(fileName: string, buffer: ArrayBuffer): LoadedWorkbook {
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetNames = workbook.SheetNames || [];
  if (sheetNames.length === 0) {
    throw new Error('File Excel không có trang tính (sheet) nào.');
  }
  return { fileName, workbook, sheetNames };
}

export function findMatchingSheetName(sheetNames: string[], weekId: WeekId): string {
  const weekNum = weekId.replace('Tuan_', '');
  const exactTargets = [
    `tuan ${weekNum}`,
    `tuan${weekNum}`,
    `w${weekNum}`,
    `week ${weekNum}`,
    `week${weekNum}`,
  ];

  const found = sheetNames.find((name) => {
    const norm = normalizeHeaderText(name);
    return exactTargets.includes(norm) || norm.includes(`tuan ${weekNum}`);
  });

  return found || sheetNames[0];
}

export function parseQuestionsFromSheetRows(
  rawRows: unknown[][],
  weekId: WeekId,
  sheetName = ''
): ParsedExcelResult {
  const colMap = detectColumnMap(rawRows);
  const startIndex = colMap.headerRowIndex >= 0 ? colMap.headerRowIndex + 1 : 0;

  const parsedRows: ParsedExcelRow[] = [];
  const validInputs: NewQuestionInput[] = [];
  let predictionText: string | undefined;

  for (let i = startIndex; i < rawRows.length; i++) {
    const raw = rawRows[i];
    if (!Array.isArray(raw)) continue;

    const isAllEmpty = raw.every((c) => String(c ?? '').trim() === '');
    if (isAllEmpty) continue;

    const qText = cellText(raw, colMap.question);
    const optA = cellText(raw, colMap.optionA);
    const optB = cellText(raw, colMap.optionB);
    const optC = cellText(raw, colMap.optionC);
    const optD = cellText(raw, colMap.optionD);
    const rawCorrect = cellText(raw, colMap.correctOption);
    const correctOption = normalizeCorrectOption(rawCorrect);
    const explanation = cellText(raw, colMap.explanation);
    const topic = cellText(raw, colMap.topic);

    // Check if row is a prediction question (e.g. row 21 in the form)
    const normQ = normalizeHeaderText(qText);
    if (
      !optA &&
      !optB &&
      !optC &&
      !optD &&
      (normQ.includes('du doan') || normQ.includes('so nguoi tra loi dung'))
    ) {
      predictionText = qText;
      continue;
    }

    // Skip rows with no question content and no options
    if (!qText && !optA && !optB && !optC && !optD) continue;

    let error: string | null = null;
    if (!qText) {
      error = 'Thiếu nội dung câu hỏi';
    } else if (!optA || !optB || !optC || !optD) {
      error = 'Thiếu phương án trả lời (cần đủ A, B, C, D)';
    } else if (!correctOption) {
      error = rawCorrect
        ? `Đáp án đúng "${rawCorrect}" không hợp lệ (chỉ nhập A, B, C hoặc D)`
        : 'Thiếu đáp án đúng (A/B/C/D)';
    }

    parsedRows.push({
      rowNumber: i + 1,
      question: qText,
      optionA: optA,
      optionB: optB,
      optionC: optC,
      optionD: optD,
      correctOption,
      topic,
      explanation,
      error,
    });

    if (!error && correctOption) {
      validInputs.push({
        weekId,
        question: qText,
        optionA: optA,
        optionB: optB,
        optionC: optC,
        optionD: optD,
        correctOption,
        topic: topic || 'Câu hỏi từ Excel',
        explanation,
      });
    }
  }

  const invalidCount = parsedRows.filter((r) => r.error !== null).length;
  const truncatedFromCount =
    validInputs.length > MAX_CHOICE_QUESTIONS_PER_WEEK ? validInputs.length : undefined;

  return {
    sheetName,
    rows: parsedRows,
    validInputs: validInputs.slice(0, MAX_CHOICE_QUESTIONS_PER_WEEK),
    invalidCount,
    predictionText,
    truncatedFromCount,
  };
}

export function parseQuestionsFromWorkbookSheet(
  loaded: LoadedWorkbook,
  sheetName: string,
  weekId: WeekId
): ParsedExcelResult {
  const sheet = loaded.workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Không tìm thấy trang tính "${sheetName}".`);
  }
  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });
  return parseQuestionsFromSheetRows(rawRows, weekId, sheetName);
}

/**
 * Đọc trực tiếp dữ liệu người dùng copy từ Excel/Google Sheets (phân tách bằng Tab)
 * và dán vào ô nhập liệu trong trang Quản trị.
 */
export function parseQuestionsFromPastedText(
  rawText: string,
  weekId: WeekId = 'Tuan_1'
): ParsedExcelResult {
  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (!normalized) {
    return {
      sheetName: 'Dán từ Excel',
      rows: [],
      validInputs: [],
      invalidCount: 0,
    };
  }

  const lines = normalized.split('\n').filter((l) => l.trim() !== '');
  const rawRows: unknown[][] = lines.map((line) => {
    if (line.includes('\t')) {
      return line.split('\t').map((cell) => cell.trim());
    }
    return line.split(';').map((cell) => cell.trim());
  });

  return parseQuestionsFromSheetRows(rawRows, weekId, 'Dán từ Excel');
}

/**
 * Tải xuống file Excel mẫu (.xlsx) gồm 1 trang tính duy nhất (CauHoi)
 * đúng theo cấu trúc cột chuẩn của hệ thống: ID, CauHoi, DapAnA, DapAnB, DapAnC, DapAnD, DapAnDung, GiaiThich, ChuDe.
 */
export function downloadQuestionTemplateXlsx(existingQuestions: Question[]): void {
  const header = [
    'ID',
    'CauHoi',
    'DapAnA',
    'DapAnB',
    'DapAnC',
    'DapAnD',
    'DapAnDung',
    'GiaiThich',
    'ChuDe',
  ];

  const choiceQuestions = existingQuestions
    .filter((q) => q.type !== 'prediction')
    .slice(0, MAX_CHOICE_QUESTIONS_PER_WEEK);

  const dataRows = choiceQuestions.map((q, idx) => [
    idx + 1,
    q.question,
    q.options?.A || '',
    q.options?.B || '',
    q.options?.C || '',
    q.options?.D || '',
    q.correctOption || 'A',
    q.explanation || '',
    q.topic || '',
  ]);

  const ws = XLSX.utils.aoa_to_sheet([header, ...dataRows]);
  ws['!cols'] = [
    { wch: 6 },
    { wch: 48 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 12 },
    { wch: 36 },
    { wch: 20 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'CauHoi');
  XLSX.writeFile(wb, 'Mau_20_Cau_Hoi.xlsx');
}
