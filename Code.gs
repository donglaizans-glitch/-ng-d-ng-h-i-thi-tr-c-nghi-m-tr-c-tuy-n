/**
 * =========================================================================================
 * GOOGLE APPS SCRIPT (GAS) - CUỘC THI TÌM HIỂU TRUYỀN THỐNG LỮ ĐOÀN 162 (VÙNG 4 HẢI QUÂN)
 * Phiên bản v6: 1 trang duy nhất "KetQua" gồm 6 cột có tô màu đẹp mắt + đồng bộ mật khẩu quản trị giữa mọi thiết bị:
 *   A: Thời gian nộp (giờ ở dòng trên, ngày ở dòng dưới)
 *   B: Họ và tên
 *   C: Đơn vị
 *   D: Số câu đúng (ví dụ: 18/20) - tự động tô màu theo mức điểm
 *   E: Dự đoán
 *   F: Thời gian làm (ví dụ: 02:15)
 *   (Mật khẩu quản trị lưu dưới dạng mã băm trong Script Properties, không tạo thêm trang tính nào khác)
 *
 * HƯỚNG DẪN CẬP NHẬT:
 * 1. Mở Google Sheet -> "Tiện ích mở rộng" -> "Apps Script".
 * 2. Nhấn Ctrl + A -> Delete -> dán toàn bộ mã này vào Code.gs -> Lưu (Ctrl + S).
 * 3. Triển khai -> Quản lý triển khai -> Sửa (bút chì) -> Phiên bản chọn "Phiên bản mới" -> Triển khai.
 *    (Nếu làm lần đầu: Triển khai -> Tùy chọn triển khai mới -> Ứng dụng web -> Thực thi: Tôi -> Truy cập: Bất kỳ ai).
 * =========================================================================================
 */

var CONFIG = {
  SHEET_RESULTS: 'KetQua',
  HEADERS: [
    'Thời gian nộp',
    'Họ và tên',
    'Đơn vị',
    'Số câu đúng',
    'Dự đoán',
    'Thời gian làm'
  ],
  COL_WIDTHS: [140, 230, 270, 130, 115, 135],
  HEADER_BG: '#0B2545',
  HEADER_FG: '#FFFFFF',
  HEADER_BORDER: '#D4AF37',
  ROW_EVEN_BG: '#FFFFFF',
  ROW_ODD_BG: '#F1F5F9',
  TIME_COL_BG: '#EFF6FF',
  PRED_COL_BG: '#FFFBEB',
  BORDER_COLOR: '#CBD5E1'
};

var ADMIN_AUTH = {
  USERNAME: 'admin',
  DEFAULT_PASSWORD: 'admin162',
  PROP_KEY: 'ADMIN_PASSWORD_HASH',
  HASH_ITERATIONS: 250
};

/**
 * Xử lý yêu cầu GET
 */
function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping';

    if (action === 'ping') {
      return createJsonResponse({
        success: true,
        scriptVersion: 6,
        supportsCloudPassword: true,
        singleSheet: true,
        sheetName: CONFIG.SHEET_RESULTS,
        message: 'Google Apps Script v6 (1 trang KetQua + đồng bộ mật khẩu quản trị) đang hoạt động tốt!',
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'initSheets') {
      var sheet = ensureSingleResultSheet(true);
      styleHeaderRow(sheet);
      return createJsonResponse({
        success: true,
        scriptVersion: 6,
        message: 'Đã khởi tạo & làm đẹp trang tính duy nhất "' + sheet.getName() + '"!'
      });
    }

    if (action === 'getAllSubmissions' || action === 'getLeaderboard') {
      var submissions = readAllSubmissionsFromSheet();
      if (action === 'getLeaderboard') {
        submissions.sort(function(a, b) {
          if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
          return a.timeTakenSeconds - b.timeTakenSeconds;
        });
        for (var i = 0; i < submissions.length; i++) {
          submissions[i].rank = i + 1;
        }
        return createJsonResponse({
          success: true,
          scriptVersion: 6,
          leaderboard: submissions
        });
      }
      return createJsonResponse({
        success: true,
        scriptVersion: 6,
        total: submissions.length,
        submissions: submissions
      });
    }

    return createJsonResponse({
      success: false,
      scriptVersion: 6,
      error: 'Hành động không hợp lệ: ' + action
    });
  } catch (error) {
    return createJsonResponse({
      success: false,
      error: error.toString()
    });
  }
}

/**
 * Xử lý yêu cầu POST:
 * - action === 'syncResults': Làm sạch trùng lặp, định dạng lại 6 cột tô màu đẹp cho toàn bộ trang KetQua
 * - Mặc định (nộp bài thi): Ghi thêm 1 dòng kết quả mới (giữ đủ mọi lượt thi lại) và tô màu dòng đó
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (ex) {
    return createJsonResponse({
      success: false,
      error: 'Hệ thống đang bận ghi dữ liệu, vui lòng thử lại sau vài giây!'
    });
  }

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return createJsonResponse({
        success: false,
        error: 'Dữ liệu gửi lên rỗng!'
      });
    }

    var payload = JSON.parse(e.postData.contents);

    if (payload.action === 'verifyAdmin') {
      var loginUser = String(payload.username || '').trim().toLowerCase();
      var loginPass = String(payload.password || '').trim();
      var isValidLogin = (loginUser === ADMIN_AUTH.USERNAME) && verifyStoredAdminPassword_(loginPass);
      if (!isValidLogin) {
        Utilities.sleep(350);
      }
      return createJsonResponse({
        success: true,
        scriptVersion: 6,
        authAction: 'verifyAdmin',
        valid: isValidLogin
      });
    }

    if (payload.action === 'changeAdminPassword') {
      var currentPass = String(payload.currentPassword || '').trim();
      var newPass = String(payload.newPassword || '').trim();
      if (!currentPass) {
        return createJsonResponse({
          success: false,
          scriptVersion: 6,
          authAction: 'changeAdminPassword',
          error: 'Vui lòng nhập mật khẩu hiện tại.'
        });
      }
      if (!verifyStoredAdminPassword_(currentPass)) {
        Utilities.sleep(350);
        return createJsonResponse({
          success: false,
          scriptVersion: 6,
          authAction: 'changeAdminPassword',
          error: 'Mật khẩu hiện tại không chính xác.'
        });
      }
      if (newPass.length < 4) {
        return createJsonResponse({
          success: false,
          scriptVersion: 6,
          authAction: 'changeAdminPassword',
          error: 'Mật khẩu mới cần tối thiểu 4 ký tự.'
        });
      }
      if (newPass.length > 128) {
        return createJsonResponse({
          success: false,
          scriptVersion: 6,
          authAction: 'changeAdminPassword',
          error: 'Mật khẩu mới quá dài (tối đa 128 ký tự).'
        });
      }
      saveStoredAdminPassword_(newPass);
      return createJsonResponse({
        success: true,
        scriptVersion: 6,
        authAction: 'changeAdminPassword',
        message: 'Đã cập nhật mật khẩu quản trị đồng bộ cho tất cả thiết bị!'
      });
    }

    if (payload.action === 'syncResults') {
      var syncedCount = syncAllResultsToSingleSheet(payload.rows || []);
      return createJsonResponse({
        success: true,
        scriptVersion: 6,
        syncedAction: 'syncResults',
        syncedCount: syncedCount,
        message: 'Đã làm sạch & cập nhật ' + syncedCount + ' lượt thi (6 cột có màu đẹp) vào trang "' + CONFIG.SHEET_RESULTS + '"!'
      });
    }

    if (payload.action && payload.action !== 'submitQuiz') {
      return createJsonResponse({
        success: false,
        scriptVersion: 6,
        error: 'Hành động không hợp lệ: ' + String(payload.action)
      });
    }

    // Ghi 1 lượt nộp bài mới (mỗi lượt 1 dòng, cho phép thi lại nhiều lần)
    var candidate = payload.candidate || {};
    var fullName = String(candidate.fullName || 'Thí sinh').trim();
    var unit = String(candidate.unit || '').trim();
    var phoneOrId = String(candidate.phoneOrId || '').trim();
    var timeTakenSeconds = Math.max(0, Number(payload.timeTakenSeconds) || 0);

    var fallback = payload.fallbackResult || {};
    var correctCount = Number(fallback.correctCount !== undefined ? fallback.correctCount : payload.correctCount) || 0;
    var totalQuestions = Number(fallback.totalQuestions !== undefined ? fallback.totalQuestions : payload.totalQuestions) || 20;
    var choiceTotal = Number(fallback.choiceTotal !== undefined ? fallback.choiceTotal : (totalQuestions > 1 ? totalQuestions - 1 : totalQuestions)) || 20;
    if (correctCount > choiceTotal) choiceTotal = correctCount;
    var score = Math.round((correctCount / Math.max(1, choiceTotal)) * 100);

    var rawPred = fallback.predictedCorrectAnswers !== undefined
      ? fallback.predictedCorrectAnswers
      : (payload.predictedCorrectAnswers !== undefined ? payload.predictedCorrectAnswers : '');
    var predictionVal = normalizePrediction(rawPred);

    var nowParts = formatDateTimeParts(new Date());
    var submittedAtText = nowParts.timeStr + '\n' + nowParts.dateStr;

    var sheet = ensureSingleResultSheet(false);
    var nextRow = sheet.getLastRow() + 1;
    if (nextRow < 2) {
      styleHeaderRow(sheet);
      nextRow = 2;
    }

    var rowValues = [[
      submittedAtText,
      fullName,
      unit,
      correctCount + '/' + choiceTotal,
      predictionVal,
      formatDuration(timeTakenSeconds)
    ]];

    var rowRange = sheet.getRange(nextRow, 1, 1, CONFIG.HEADERS.length);
    // Đặt định dạng văn bản thuần (@) trước khi ghi để Google Sheets không tự đổi ngày / giờ
    sheet.getRange(nextRow, 1).setNumberFormat('@');
    sheet.getRange(nextRow, 4).setNumberFormat('@');
    sheet.getRange(nextRow, 6).setNumberFormat('@');
    rowRange.setValues(rowValues);
    styleSingleDataRow(sheet, nextRow, correctCount, choiceTotal);

    return createJsonResponse({
      success: true,
      scriptVersion: 6,
      result: {
        score: score,
        maxScore: 100,
        correctCount: correctCount,
        totalQuestions: totalQuestions,
        timeTakenSeconds: timeTakenSeconds,
        submittedAt: nowParts.dateStr + ' ' + nowParts.timeStr,
        predictedCorrectAnswers: predictionVal !== '' ? Number(predictionVal) : undefined,
        phoneOrId: phoneOrId,
        reviews: Array.isArray(fallback.reviews) ? fallback.reviews : []
      }
    });
  } catch (error) {
    return createJsonResponse({
      success: false,
      error: error.toString()
    });
  } finally {
    lock.releaseLock();
  }
}

/**
 * Đảm bảo Google Sheet chỉ dùng duy nhất trang "KetQua".
 * Nếu Sheet đang chỉ có 1 tab mặc định trống thì đổi tên thành "KetQua".
 */
function ensureSingleResultSheet(cleanEmptyDefaults) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_RESULTS);

  if (!sheet) {
    var sheets = ss.getSheets();
    if (sheets.length === 1 && sheets[0].getLastRow() === 0) {
      sheet = sheets[0];
      sheet.setName(CONFIG.SHEET_RESULTS);
    } else {
      sheet = ss.insertSheet(CONFIG.SHEET_RESULTS, 0);
    }
  }

  try {
    ss.setActiveSheet(sheet);
    ss.moveActiveSheet(1);
  } catch (e) {}

  if (cleanEmptyDefaults) {
    var allSheets = ss.getSheets();
    for (var i = allSheets.length - 1; i >= 0; i--) {
      var sh = allSheets[i];
      var name = sh.getName();
      if (name === CONFIG.SHEET_RESULTS) continue;
      if ((name === 'Sheet1' || name === 'Trang tính1') && sh.getLastRow() === 0 && ss.getSheets().length > 1) {
        try {
          ss.deleteSheet(sh);
        } catch (e) {}
      }
    }
  }

  return sheet;
}

/**
 * Định dạng thanh tiêu đề 6 cột màu xanh hải quân đậm + viền vàng kim
 */
function styleHeaderRow(sheet) {
  var headerRange = sheet.getRange(1, 1, 1, CONFIG.HEADERS.length);
  headerRange.setValues([CONFIG.HEADERS]);
  headerRange.setBackground(CONFIG.HEADER_BG);
  headerRange.setFontColor(CONFIG.HEADER_FG);
  headerRange.setFontFamily('Arial');
  headerRange.setFontSize(11);
  headerRange.setFontWeight('bold');
  headerRange.setHorizontalAlignment('center');
  headerRange.setVerticalAlignment('middle');
  headerRange.setWrap(true);
  headerRange.setBorder(
    true, true, true, true, true, true,
    CONFIG.BORDER_COLOR, SpreadsheetApp.BorderStyle.SOLID
  );
  // Viền dưới màu vàng kim nổi bật
  headerRange.setBorder(
    null, null, true, null, null, null,
    CONFIG.HEADER_BORDER, SpreadsheetApp.BorderStyle.SOLID_THICK
  );

  sheet.setRowHeight(1, 38);
  sheet.setFrozenRows(1);

  for (var c = 0; c < CONFIG.COL_WIDTHS.length; c++) {
    try {
      sheet.setColumnWidth(c + 1, CONFIG.COL_WIDTHS[c]);
    } catch (e) {}
  }

  // Ẩn đường kẻ mặc định thừa hoặc giữ sắc nét gọn gàng
  try {
    sheet.setTabColor('#0B2545');
  } catch (e) {}
}

/**
 * Chọn màu ô "Số câu đúng" theo tỷ lệ đúng
 */
function getScoreColors(correctCount, choiceTotal) {
  var ratio = choiceTotal > 0 ? (correctCount / choiceTotal) : 0;
  if (ratio >= 1) {
    return { bg: '#DCFCE7', fg: '#166534' }; // Xanh lá đậm - Tuyệt đối
  }
  if (ratio >= 0.75) {
    return { bg: '#DBEAFE', fg: '#1E40AF' }; // Xanh dương - Tốt (15-19)
  }
  if (ratio >= 0.5) {
    return { bg: '#FEF3C7', fg: '#92400E' }; // Vàng cam - Khá (10-14)
  }
  return { bg: '#FEE2E2', fg: '#991B1B' }; // Đỏ nhạt - Dưới 10
}

/**
 * Tô màu đẹp cho 1 dòng dữ liệu mới ghi thêm
 */
function styleSingleDataRow(sheet, rowIndex, correctCount, choiceTotal) {
  var isOdd = rowIndex % 2 === 1;
  var baseBg = isOdd ? CONFIG.ROW_ODD_BG : CONFIG.ROW_EVEN_BG;
  var range = sheet.getRange(rowIndex, 1, 1, CONFIG.HEADERS.length);

  range.setBackground(baseBg);
  range.setFontFamily('Arial');
  range.setFontSize(10);
  range.setFontColor('#1E293B');
  range.setVerticalAlignment('middle');
  range.setBorder(
    true, true, true, true, true, true,
    CONFIG.BORDER_COLOR, SpreadsheetApp.BorderStyle.SOLID
  );

  // A: Thời gian nộp (2 dòng: giờ trên, ngày dưới)
  sheet.getRange(rowIndex, 1)
    .setBackground(CONFIG.TIME_COL_BG)
    .setFontColor('#0F172A')
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setWrap(true);

  // B: Họ và tên
  sheet.getRange(rowIndex, 2)
    .setFontColor('#0B2545')
    .setFontWeight('bold')
    .setHorizontalAlignment('left')
    .setWrap(true);

  // C: Đơn vị
  sheet.getRange(rowIndex, 3)
    .setFontColor('#334155')
    .setHorizontalAlignment('left')
    .setWrap(true);

  // D: Số câu đúng (tô màu nổi bật theo điểm)
  var sc = getScoreColors(correctCount, choiceTotal);
  sheet.getRange(rowIndex, 4)
    .setBackground(sc.bg)
    .setFontColor(sc.fg)
    .setFontWeight('bold')
    .setHorizontalAlignment('center');

  // E: Dự đoán
  sheet.getRange(rowIndex, 5)
    .setBackground(CONFIG.PRED_COL_BG)
    .setFontColor('#92400E')
    .setFontWeight('bold')
    .setHorizontalAlignment('center');

  // F: Thời gian làm
  sheet.getRange(rowIndex, 6)
    .setFontColor('#0F172A')
    .setFontWeight('bold')
    .setHorizontalAlignment('center');

  sheet.setRowHeight(rowIndex, 42);
}

/**
 * Đọc tất cả dòng hợp lệ hiện có trong "KetQua" (tự nhận diện format mới v5 6 cột và format cũ v4/v3, bỏ qua dòng rác 1900- / Chưa xác định / #NUM!)
 */
function readAllSubmissionsFromSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_RESULTS);
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var data = sheet.getDataRange().getValues();
  var header = data[0].map(function(h) { return String(h || '').trim().toLowerCase(); });

  var isV5 = header.length >= 6 && header[0].indexOf('thời gian') !== -1 && header[3].indexOf('số câu đúng') !== -1;
  var isV4 = header.length >= 10 && header[0] === 'stt';
  var isV3 = header.length >= 8 && header[1].indexOf('tuần') !== -1;

  var list = [];
  for (var i = 1; i < data.length; i++) {
    var row = data[i];
    if (!row || row.join('').trim() === '') continue;

    if (isV5) {
      var name5 = String(row[1] || '').trim();
      var unit5 = String(row[2] || '').trim();
      if (!name5 || isBadRow(name5, unit5)) continue;

      var parsedTs5 = parseNormalizedTimestamp(row[0]);
      if (!parsedTs5) continue;

      var frac = parseFraction(row[3]);
      var sec5 = parseDurationToSeconds(row[5]);
      var pred5 = normalizePrediction(row[4]);

      list.push({
        submittedAt: parsedTs5.dateStr + ' ' + parsedTs5.timeStr,
        fullName: name5,
        unit: unit5,
        phoneOrId: '',
        score: Math.round((frac.correct / Math.max(1, frac.total)) * 100),
        correctCount: frac.correct,
        choiceTotal: frac.total,
        totalQuestions: frac.total + 1,
        timeTakenSeconds: sec5,
        predictedCorrectAnswers: pred5 !== '' ? Number(pred5) : undefined,
        weekId: 'Tuan_1'
      });
    } else if (isV4) {
      var name4 = String(row[2] || '').trim();
      var unit4 = String(row[3] || '').trim();
      if (!name4 || isBadRow(name4, unit4)) continue;

      var parsedTs4 = parseNormalizedTimestamp(row[1]);
      if (!parsedTs4) continue;

      var correct4 = Number(row[6]) || 0;
      var total4 = Number(row[7]) || 21;
      var choice4 = total4 > 1 ? total4 - 1 : total4;
      if (correct4 > choice4) choice4 = correct4;
      var sec4 = Math.max(0, Number(row[8]) || 0);
      var pred4 = normalizePrediction(row[9]);

      list.push({
        submittedAt: parsedTs4.dateStr + ' ' + parsedTs4.timeStr,
        fullName: name4,
        unit: unit4,
        phoneOrId: String(row[4] || '').trim(),
        score: Number(row[5]) || Math.round((correct4 / Math.max(1, choice4)) * 100),
        correctCount: correct4,
        choiceTotal: choice4,
        totalQuestions: total4,
        timeTakenSeconds: sec4,
        predictedCorrectAnswers: pred4 !== '' ? Number(pred4) : undefined,
        weekId: 'Tuan_1'
      });
    } else if (isV3) {
      var name3 = String(row[2] || '').trim();
      var unit3 = String(row[3] || '').trim();
      if (!name3 || isBadRow(name3, unit3)) continue;

      var parsedTs3 = parseNormalizedTimestamp(row[0]);
      if (!parsedTs3) continue;

      var correct3 = Number(row[6]) || 0;
      var total3 = Number(row[7]) || 21;
      var choice3 = total3 > 1 ? total3 - 1 : total3;
      if (correct3 > choice3) choice3 = correct3;
      var sec3 = Math.max(0, Number(row[8]) || 0);
      var pred3 = normalizePrediction(row[9]);

      list.push({
        submittedAt: parsedTs3.dateStr + ' ' + parsedTs3.timeStr,
        fullName: name3,
        unit: unit3,
        phoneOrId: String(row[4] || '').trim(),
        score: Number(row[5]) || Math.round((correct3 / Math.max(1, choice3)) * 100),
        correctCount: correct3,
        choiceTotal: choice3,
        totalQuestions: total3,
        timeTakenSeconds: sec3,
        predictedCorrectAnswers: pred3 !== '' ? Number(pred3) : undefined,
        weekId: 'Tuan_1'
      });
    }
  }

  return list;
}

function isBadRow(fullName, unit) {
  var n = fullName.trim().toLowerCase();
  var u = unit.trim().toLowerCase();
  if (!n || n === 'ẩn danh' || n === 'an danh') return true;
  if (u === 'chưa xác định' || u === 'chua xac dinh') return true;
  if (n.indexOf('#num') !== -1 || n.indexOf('#ref') !== -1 || n.indexOf('#value') !== -1) return true;
  return false;
}

/**
 * Đồng bộ toàn bộ kết quả vào duy nhất trang "KetQua" (6 cột chuẩn, tô màu đẹp, bỏ dòng rác & trùng lặp)
 */
function syncAllResultsToSingleSheet(incomingRows) {
  var sheet = ensureSingleResultSheet(true);
  var existing = readAllSubmissionsFromSheet();

  var merged = [];
  var seen = {};

  function addUnique(item) {
    var fullName = String(item.fullName || '').trim();
    var unit = String(item.unit || '').trim();
    if (isBadRow(fullName, unit)) return;

    var ts = parseNormalizedTimestamp(item.submittedAt) || formatDateTimeParts(new Date());
    var correctCount = Math.max(0, Number(item.correctCount) || 0);
    var totalQ = Number(item.totalQuestions) || 21;
    var choiceTotal = Number(item.choiceTotal) || (totalQ > 1 ? totalQ - 1 : totalQ);
    if (choiceTotal < 1) choiceTotal = 20;
    if (correctCount > choiceTotal) choiceTotal = correctCount;

    var timeTaken = Math.max(0, Number(item.timeTakenSeconds) || 0);
    var pred = normalizePrediction(item.predictedCorrectAnswers);

    // Khóa chuẩn hóa theo ngày + giờ chuẩn dd/MM/yyyy HH:mm:ss để không bao giờ bị nhân đôi dòng
    var key = fullName.toLowerCase() + '|' + unit.toLowerCase() + '|' + ts.dateStr + ' ' + ts.timeStr + '|' + correctCount + '|' + timeTaken;
    if (seen[key]) return;
    seen[key] = true;

    merged.push({
      ts: ts,
      fullName: fullName,
      unit: unit,
      correctCount: correctCount,
      choiceTotal: choiceTotal,
      pred: pred,
      timeTakenSeconds: timeTaken
    });
  }

  for (var i = 0; i < existing.length; i++) {
    addUnique(existing[i]);
  }
  for (var j = 0; j < incomingRows.length; j++) {
    addUnique(incomingRows[j]);
  }

  // Sắp xếp điểm cao nhất trước, cùng điểm thì thời gian làm ngắn nhất trước
  merged.sort(function(a, b) {
    var ratioA = a.correctCount / Math.max(1, a.choiceTotal);
    var ratioB = b.correctCount / Math.max(1, b.choiceTotal);
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    if (ratioB !== ratioA) return ratioB - ratioA;
    return a.timeTakenSeconds - b.timeTakenSeconds;
  });

  // Xóa sạch định dạng & dữ liệu cũ rồi vẽ lại bảng mới 6 cột
  sheet.clear();
  styleHeaderRow(sheet);

  if (merged.length > 0) {
    var values = [];
    var bgs = [];
    var fgs = [];
    var weights = [];
    var aligns = [];
    var wraps = [];

    for (var k = 0; k < merged.length; k++) {
      var r = merged[k];
      var rowNum = k + 2;
      var baseBg = rowNum % 2 === 1 ? CONFIG.ROW_ODD_BG : CONFIG.ROW_EVEN_BG;
      var sc = getScoreColors(r.correctCount, r.choiceTotal);

      values.push([
        r.ts.timeStr + '\n' + r.ts.dateStr,
        r.fullName,
        r.unit,
        r.correctCount + '/' + r.choiceTotal,
        r.pred,
        formatDuration(r.timeTakenSeconds)
      ]);

      bgs.push([
        CONFIG.TIME_COL_BG,
        baseBg,
        baseBg,
        sc.bg,
        CONFIG.PRED_COL_BG,
        baseBg
      ]);

      fgs.push([
        '#0F172A',
        '#0B2545',
        '#334155',
        sc.fg,
        '#92400E',
        '#0F172A'
      ]);

      weights.push([
        'bold',
        'bold',
        'normal',
        'bold',
        'bold',
        'bold'
      ]);

      aligns.push([
        'center',
        'left',
        'left',
        'center',
        'center',
        'center'
      ]);

      wraps.push([
        true,
        true,
        true,
        false,
        false,
        false
      ]);
    }

    var dataRange = sheet.getRange(2, 1, values.length, CONFIG.HEADERS.length);
    // Đặt định dạng text thuần '@' trước cho cột Thời gian nộp, Số câu đúng, Thời gian làm
    sheet.getRange(2, 1, values.length, 1).setNumberFormat('@');
    sheet.getRange(2, 4, values.length, 1).setNumberFormat('@');
    sheet.getRange(2, 6, values.length, 1).setNumberFormat('@');

    dataRange.setValues(values);
    dataRange.setBackgrounds(bgs);
    dataRange.setFontColors(fgs);
    dataRange.setFontWeights(weights);
    dataRange.setHorizontalAlignments(aligns);
    dataRange.setVerticalAlignment('middle');
    dataRange.setWraps(wraps);
    dataRange.setFontFamily('Arial');
    dataRange.setFontSize(10);
    dataRange.setBorder(
      true, true, true, true, true, true,
      CONFIG.BORDER_COLOR, SpreadsheetApp.BorderStyle.SOLID
    );

    sheet.setRowHeights(2, values.length, 42);
  }

  return merged.length;
}

function normalizePrediction(val) {
  if (val === '' || val === null || val === undefined) return '';
  var s = String(val).trim();
  if (!s || s.indexOf('#') === 0) return '';
  var cleaned = s.replace(/[^\d]/g, '');
  if (!cleaned) return '';
  var n = parseInt(cleaned, 10);
  if (isNaN(n)) return '';
  return n;
}

function parseFraction(val) {
  var s = String(val || '').trim();
  if (s.indexOf('/') !== -1) {
    var parts = s.split('/');
    var c = Math.max(0, parseInt(parts[0], 10) || 0);
    var t = Math.max(1, parseInt(parts[1], 10) || 20);
    return { correct: c, total: Math.max(c, t) };
  }
  var num = Math.max(0, Number(s) || 0);
  return { correct: num, total: Math.max(20, num) };
}

function formatDuration(sec) {
  var total = Math.max(0, Math.round(Number(sec) || 0));
  var m = Math.floor(total / 60);
  var s = total % 60;
  var pad = function(n) { return (n < 10 ? '0' : '') + n; };
  return pad(m) + ':' + pad(s);
}

function parseDurationToSeconds(val) {
  if (typeof val === 'number' && !isNaN(val)) return Math.max(0, Math.round(val));
  var s = String(val || '').trim();
  if (!s) return 0;
  if (s.indexOf(':') !== -1) {
    var p = s.split(':');
    if (p.length >= 2) {
      var m = parseInt(p[0], 10) || 0;
      var sec = parseInt(p[1], 10) || 0;
      return Math.max(0, m * 60 + sec);
    }
  }
  var digits = parseInt(s.replace(/[^\d]/g, ''), 10);
  return isNaN(digits) ? 0 : digits;
}

function formatDateTimeParts(d) {
  var pad = function(n) { return (n < 10 ? '0' : '') + n; };
  return {
    timeStr: pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()),
    dateStr: pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear()
  };
}

/**
 * Chuyển mọi định dạng thời gian (Date object, "HH:mm:ss\ndd/MM/yyyy", "2026-12-25 15:22:23", "25/12/2026 15:22:23")
 * về cùng 1 chuẩn { timeStr: "HH:mm:ss", dateStr: "dd/MM/yyyy" }. Loại bỏ ngày rác năm 1900.
 */
function parseNormalizedTimestamp(val) {
  if (!val) return null;

  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    if (val.getFullYear() < 2020) return null;
    return formatDateTimeParts(val);
  }

  var s = String(val).trim();
  if (!s) return null;
  if (s.indexOf('1900-') === 0 || s.indexOf('1899-') === 0) return null;

  var pad = function(n) { return (n < 10 ? '0' : '') + n; };

  // Dạng "HH:mm:ss\ndd/MM/yyyy" hoặc "HH:mm:ss dd/MM/yyyy"
  var mTimeFirst = s.match(/(\d{1,2}:\d{2}(?::\d{2})?)[\s\n]+(\d{1,2}\/\d{1,2}\/\d{4})/);
  if (mTimeFirst) {
    var tf = mTimeFirst[1].split(':');
    var df = mTimeFirst[2].split('/');
    var yr1 = parseInt(df[2], 10);
    if (yr1 < 2020) return null;
    return {
      timeStr: pad(parseInt(tf[0], 10)) + ':' + pad(parseInt(tf[1], 10)) + ':' + pad(parseInt(tf[2] || '0', 10)),
      dateStr: pad(parseInt(df[0], 10)) + '/' + pad(parseInt(df[1], 10)) + '/' + yr1
    };
  }

  // Dạng "dd/MM/yyyy HH:mm:ss"
  var mDateFirst = s.match(/(\d{1,2}\/\d{1,2}\/\d{4})[\s\n]+(\d{1,2}:\d{2}(?::\d{2})?)/);
  if (mDateFirst) {
    var d1 = mDateFirst[1].split('/');
    var t1 = mDateFirst[2].split(':');
    var yr2 = parseInt(d1[2], 10);
    if (yr2 < 2020) return null;
    return {
      timeStr: pad(parseInt(t1[0], 10)) + ':' + pad(parseInt(t1[1], 10)) + ':' + pad(parseInt(t1[2] || '0', 10)),
      dateStr: pad(parseInt(d1[0], 10)) + '/' + pad(parseInt(d1[1], 10)) + '/' + yr2
    };
  }

  // Dạng ISO "yyyy-MM-dd HH:mm:ss"
  var mIso = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})[\sT]+(\d{1,2}:\d{2}(?::\d{2})?)/);
  if (mIso) {
    var yr3 = parseInt(mIso[1], 10);
    if (yr3 < 2020) return null;
    var t3 = mIso[4].split(':');
    return {
      timeStr: pad(parseInt(t3[0], 10)) + ':' + pad(parseInt(t3[1], 10)) + ':' + pad(parseInt(t3[2] || '0', 10)),
      dateStr: pad(parseInt(mIso[3], 10)) + '/' + pad(parseInt(mIso[2], 10)) + '/' + yr3
    };
  }

  return null;
}

function bytesToHex_(bytes) {
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] < 0 ? bytes[i] + 256 : bytes[i]);
    var h = b.toString(16);
    hex += (h.length === 1 ? '0' : '') + h;
  }
  return hex;
}

function hashAdminPassword_(password, salt) {
  var input = String(salt) + '|' + String(password);
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, input, Utilities.Charset.UTF_8);
  var iterations = ADMIN_AUTH.HASH_ITERATIONS;
  for (var i = 1; i < iterations; i++) {
    var iterInput = bytesToHex_(digest) + '|' + String(salt);
    digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, iterInput, Utilities.Charset.UTF_8);
  }
  return bytesToHex_(digest);
}

function safeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function verifyStoredAdminPassword_(password) {
  var candidate = String(password || '').trim();
  if (!candidate) return false;
  var props = PropertiesService.getScriptProperties();
  var stored = props.getProperty(ADMIN_AUTH.PROP_KEY);
  if (!stored) {
    return safeEqual_(candidate, ADMIN_AUTH.DEFAULT_PASSWORD);
  }
  var parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'v1') {
    return safeEqual_(candidate, ADMIN_AUTH.DEFAULT_PASSWORD);
  }
  var salt = parts[1];
  var expectedHash = parts[2];
  var actualHash = hashAdminPassword_(candidate, salt);
  return safeEqual_(actualHash, expectedHash);
}

function saveStoredAdminPassword_(newPassword) {
  var cleanPassword = String(newPassword || '').trim();
  var salt = Utilities.getUuid().replace(/-/g, '');
  var hash = hashAdminPassword_(cleanPassword, salt);
  var storedValue = 'v1$' + salt + '$' + hash;
  PropertiesService.getScriptProperties().setProperty(ADMIN_AUTH.PROP_KEY, storedValue);
}

function createJsonResponse(data) {
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
