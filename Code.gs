/**
 * =========================================================================================
 * GOOGLE APPS SCRIPT (GAS) - HỘI THI TRỰC TUYẾN TÌM HIỂU LỮ ĐOÀN 162 (VÙNG 4 HẢI QUÂN)
 * Thiết kế 21 câu: 20 câu trắc nghiệm kiến thức + Câu 21 dự đoán số người trả lời đúng 20 câu
 * Tự động cập nhật kết quả thi vào Google Sheets (KetQua + 5 bảng KQ_Tuan_1..4 & KQ_TongHop)
 * =========================================================================================
 *
 * HƯỚNG DẪN TRIỂN KHAI NHANH:
 * 1. Mở trang tính Google Sheet của bạn.
 * 2. Vào menu "Tiện ích mở rộng" (Extensions) -> "Apps Script".
 * 3. Xóa hết mã mặc định, dán toàn bộ đoạn mã này vào file Code.gs -> Lưu (Ctrl + S).
 * 4. Nhấn "Triển khai" (Deploy) -> "Tùy chọn triển khai mới" (New deployment).
 * 5. Chọn loại "Ứng dụng web" (Web App):
 *    - Thực thi dưới dạng (Execute as): "Tôi" (Me)
 *    - Ai có quyền truy cập (Who has access): "Bất kỳ ai" (Anyone) -> RẤT QUAN TRỌNG!
 * 6. Nhấn "Triển khai" -> Cấp quyền cho Google Sheet nếu được hỏi.
 * 7. Sao chép "URL ứng dụng web" (dạng https://script.google.com/macros/s/.../exec) và dán vào mục "Liên kết Sheet" trên web thi!
 */

var CONFIG = {
  SHEET_WEEKS: ['Tuan_1', 'Tuan_2', 'Tuan_3', 'Tuan_4'],
  SHEET_RESULTS: 'KetQua',
  SHEET_SUMMARY_PREFIX: 'KQ_',
  SHEET_SUMMARY_ALL: 'KQ_TongHop',
  TOTAL_QUESTIONS: 21,
  CHOICE_QUESTIONS: 20,
  MAX_LEADERBOARD_ENTRIES: 100
};

/**
 * Xử lý yêu cầu GET
 */
function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'ping';
    var week = (e && e.parameter && e.parameter.week) ? e.parameter.week : 'Tuan_1';

    if (action === 'ping') {
      return createJsonResponse({
        success: true,
        scriptVersion: 3,
        message: 'Google Apps Script Lữ đoàn 162 (bản mới v3) đang hoạt động bình thường!',
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'initSheets') {
      var initResult = initializeContestSheets();
      return createJsonResponse({
        success: true,
        message: 'Đã khởi tạo thành công cấu trúc Google Sheets và các bảng kết quả!',
        details: initResult
      });
    }

    if (action === 'getQuestions') {
      var questions = getQuestionsFromSheet(week, false);
      return createJsonResponse({
        success: true,
        week: week,
        total: questions.length,
        questions: questions
      });
    }

    if (action === 'getLeaderboard') {
      var leaderboard = getLeaderboardFromSheet(week);
      return createJsonResponse({
        success: true,
        week: week,
        leaderboard: leaderboard
      });
    }

    if (action === 'getAllSubmissions') {
      var allSubmissions = getAllSubmissionsFromSheet(week);
      return createJsonResponse({
        success: true,
        week: week,
        total: allSubmissions.length,
        submissions: allSubmissions
      });
    }

    return createJsonResponse({
      success: false,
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
 * - action === 'syncResults': Tự động ghi toàn bộ danh sách kết quả + 5 bảng tổng hợp vào Google Sheet
 * - Mặc định (nộp bài thi): Ghi kết quả bài thi vào KetQua và tự cập nhật 5 bảng tổng hợp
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
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    // Chế độ 1: Đồng bộ toàn bộ kết quả & cập nhật 5 bảng báo cáo tự động
    if (payload.action === 'syncResults') {
      var syncRows = Array.isArray(payload.rows) ? payload.rows : [];
      var syncedCount = syncAllResultsToSheets(ss, syncRows);
      return createJsonResponse({
        success: true,
        scriptVersion: 3,
        syncedAction: 'syncResults',
        message: 'Đã tự động cập nhật ' + syncedCount + ' kết quả và 5 bảng báo cáo lên Google Sheet!',
        syncedCount: syncedCount
      });
    }

    // Chế độ 1b: Đồng bộ bộ câu hỏi (từ file Excel trên web) vào đúng tab Tuan_1..4
    if (payload.action === 'syncQuestions') {
      var qWeek = (payload.week || 'Tuan_1').toString().trim();
      var qList = Array.isArray(payload.questions) ? payload.questions : [];
      var predText = payload.predictionText ? payload.predictionText.toString().trim() : '';
      var updatedCount = syncWeekQuestionsToSheet(ss, qWeek, qList, predText);
      return createJsonResponse({
        success: true,
        scriptVersion: 3,
        syncedAction: 'syncQuestions',
        message: 'Đã tự động cập nhật ' + updatedCount + ' câu trắc nghiệm + 1 câu dự đoán vào sheet ' + qWeek + '!',
        count: updatedCount,
        week: qWeek
      });
    }

    // Chế độ 2: Thí sinh nộp bài thi
    var week = payload.week || 'Tuan_1';
    var candidate = payload.candidate || {};
    var userAnswers = payload.answers || {};
    var timeTakenSeconds = Number(payload.timeTakenSeconds) || 0;
    var predictedCorrectAnswers = Number(
      payload.predictedCorrectAnswers ||
      payload.predictedParticipants ||
      userAnswers['21'] ||
      userAnswers[21] ||
      0
    ) || 0;

    var fullQuestions = getQuestionsFromSheet(week, true);
    var score = 0;
    var correctCount = 0;
    var totalQuestions = CONFIG.TOTAL_QUESTIONS;
    var reviews = [];

    if (fullQuestions && fullQuestions.length > 0) {
      var choiceCount = 0;
      for (var i = 0; i < fullQuestions.length; i++) {
        var q = fullQuestions[i];
        var qId = q.id;

        if (qId === 21 || q.type === 'prediction') {
          reviews.push({
            questionId: 21,
            question: q.question,
            type: 'prediction',
            userAnswer: predictedCorrectAnswers ? predictedCorrectAnswers + ' người' : 'Chưa nhập',
            correctAnswer: 'Số lượng thực tế do BTC công bố',
            isCorrect: true,
            predictedValue: predictedCorrectAnswers,
            explanation: q.explanation || 'Câu dự đoán số người trả lời đúng 20 câu trắc nghiệm tuần thi dùng để phân định giải thưởng.'
          });
          continue;
        }

        choiceCount++;
        var userAns = (userAnswers[qId] || '').toString().trim().toUpperCase();
        var correctAns = (q.correctOption || '').toString().trim().toUpperCase();
        var isCorrect = (userAns === correctAns && correctAns !== '');
        if (isCorrect) correctCount++;

        reviews.push({
          questionId: qId,
          question: q.question,
          type: 'choice',
          options: q.options,
          userAnswer: userAns || null,
          correctAnswer: correctAns,
          isCorrect: isCorrect,
          explanation: q.explanation || ''
        });
      }
      var divisor = choiceCount > 0 ? choiceCount : CONFIG.CHOICE_QUESTIONS;
      score = Math.round((correctCount / divisor) * 100);
      totalQuestions = fullQuestions.length;
    } else if (payload.fallbackResult) {
      // Nếu Google Sheet đang trống (chưa có tab câu hỏi), vẫn tự động ghi nhận kết quả bài thi
      score = Number(payload.fallbackResult.score) || 0;
      correctCount = Number(payload.fallbackResult.correctCount) || 0;
      totalQuestions = Number(payload.fallbackResult.totalQuestions) || CONFIG.TOTAL_QUESTIONS;
      predictedCorrectAnswers = Number(payload.fallbackResult.predictedCorrectAnswers) || predictedCorrectAnswers;
      reviews = Array.isArray(payload.fallbackResult.reviews) ? payload.fallbackResult.reviews : [];
    } else {
      return createJsonResponse({
        success: false,
        error: 'Không tìm thấy câu hỏi của ' + week + ' trên Sheet và không có dữ liệu điểm dự phòng!'
      });
    }

    var resultSheet = ensureResultSheet(ss);
    var nowStr = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
    resultSheet.appendRow([
      nowStr,
      week,
      candidate.fullName || 'Ẩn danh',
      candidate.unit || 'Chưa xác định',
      candidate.phoneOrId || '',
      score,
      correctCount,
      totalQuestions,
      timeTakenSeconds,
      predictedCorrectAnswers,
      JSON.stringify(userAnswers)
    ]);

    // Tự động cập nhật lại 5 bảng tổng hợp ngay sau mỗi bài thi mới
    rebuildSummarySheetsFromKetQua(ss);

    var rank = calculateRank(resultSheet, week, score, timeTakenSeconds);

    return createJsonResponse({
      success: true,
      message: 'Nộp bài thành công và đã tự động cập nhật Google Sheets!',
      result: {
        week: week,
        score: score,
        maxScore: 100,
        correctCount: correctCount,
        totalQuestions: totalQuestions,
        timeTakenSeconds: timeTakenSeconds,
        predictedCorrectAnswers: predictedCorrectAnswers,
        predictedParticipants: predictedCorrectAnswers,
        submittedAt: nowStr,
        rank: rank,
        reviews: reviews
      }
    });

  } catch (err) {
    return createJsonResponse({
      success: false,
      error: 'Lỗi xử lý dữ liệu: ' + err.toString()
    });
  } finally {
    lock.releaseLock();
  }
}

function ensureResultSheet(ss) {
  var resultSheet = ss.getSheetByName(CONFIG.SHEET_RESULTS);
  if (!resultSheet) {
    resultSheet = ss.insertSheet(CONFIG.SHEET_RESULTS);
  }
  if (resultSheet.getLastRow() === 0) {
    var headers = [
      'Thời gian',
      'Tuần thi',
      'Họ và tên',
      'Tàu / Đơn vị',
      'SĐT/Mã QN',
      'Điểm số',
      'Số câu đúng (trên 20)',
      'Tổng số câu (21)',
      'Thời gian làm bài (giây)',
      'Dự đoán số người đúng 20 câu (Câu 21)',
      'Chi tiết nộp'
    ];
    resultSheet.appendRow(headers);
    resultSheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#133E87')
      .setFontColor('#FFFFFF');
    resultSheet.setFrozenRows(1);
  }
  return resultSheet;
}

function syncAllResultsToSheets(ss, incomingRows) {
  var resultSheet = ensureResultSheet(ss);

  // Đọc các bản ghi đã có trong KetQua để không bị trùng lặp
  var existingData = resultSheet.getDataRange().getValues();
  var seen = {};
  for (var r = 1; r < existingData.length; r++) {
    var ex = existingData[r];
    var exKey = makeSubmissionKey(ex[2], ex[1], ex[0], ex[5]);
    seen[exKey] = true;
  }

  var appended = 0;
  for (var i = 0; i < incomingRows.length; i++) {
    var item = incomingRows[i];
    if (!item || !item.fullName) continue;
    var wId = (item.weekId || 'Tuan_1').toString().trim();
    var subAt = (item.submittedAt || '').toString().trim();
    var scoreVal = Number(item.score) || 0;
    var key = makeSubmissionKey(item.fullName, wId, subAt, scoreVal);
    if (seen[key]) continue;
    seen[key] = true;

    resultSheet.appendRow([
      subAt || Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss'),
      wId,
      item.fullName.toString(),
      (item.unit || '').toString(),
      (item.phoneOrId || '').toString(),
      scoreVal,
      Number(item.correctCount) || 0,
      Number(item.totalQuestions) || 21,
      Number(item.timeTakenSeconds) || 0,
      item.predictedCorrectAnswers !== undefined ? Number(item.predictedCorrectAnswers) || 0 : '',
      'DongBoTuWeb'
    ]);
    appended++;
  }

  rebuildSummarySheetsFromKetQua(ss);
  return Math.max(appended, existingData.length > 1 ? existingData.length - 1 : incomingRows.length);
}

function syncWeekQuestionsToSheet(ss, weekName, choiceQuestions, predictionText) {
  var headers = ['ID', 'CauHoi', 'DapAnA', 'DapAnB', 'DapAnC', 'DapAnD', 'DapAnDung', 'GiaiThich'];
  var sheet = ss.getSheetByName(weekName);
  var existingPred = 'CÂU DỰ ĐOÁN (CÂU PHỤ PHÂN ĐỊNH GIẢI THƯỞNG): Theo đồng chí, có bao nhiêu người trả lời đúng tất cả câu hỏi trắc nghiệm trong tuần này?';
  var existingPredExp = 'Câu dự đoán số người trả lời đúng tất cả câu trắc nghiệm dùng để phân định giải thưởng khi đồng điểm và đồng thời gian.';

  if (sheet) {
    var oldData = sheet.getDataRange().getValues();
    for (var r = 1; r < oldData.length; r++) {
      var rowId = Number(oldData[r][0]) || 0;
      var rowText = (oldData[r][1] || '').toString().trim();
      if (rowId === 21 || rowText.toUpperCase().indexOf('DỰ ĐOÁN') !== -1) {
        if (rowText) existingPred = rowText;
        if (oldData[r][7]) existingPredExp = oldData[r][7].toString();
        break;
      }
    }
  } else {
    sheet = ss.insertSheet(weekName);
  }

  sheet.clear();

  var values = [headers];
  var count = 0;
  for (var i = 0; i < choiceQuestions.length && i < CONFIG.CHOICE_QUESTIONS; i++) {
    var q = choiceQuestions[i];
    if (!q || !q.question) continue;
    count++;
    var opts = q.options || {};
    values.push([
      count,
      q.question.toString().trim(),
      (opts.A || q.optionA || '').toString().trim(),
      (opts.B || q.optionB || '').toString().trim(),
      (opts.C || q.optionC || '').toString().trim(),
      (opts.D || q.optionD || '').toString().trim(),
      (q.correctOption || 'A').toString().trim().toUpperCase(),
      (q.explanation || '').toString().trim()
    ]);
  }

  values.push([
    21,
    predictionText || existingPred,
    '',
    '',
    '',
    '',
    '',
    existingPredExp
  ]);

  sheet.getRange(1, 1, values.length, headers.length).setValues(values);
  sheet.getRange(1, 1, 1, headers.length)
    .setFontWeight('bold')
    .setBackground('#0B2545')
    .setFontColor('#FFFFFF');
  sheet.setFrozenRows(1);

  return count;
}

function makeSubmissionKey(fullName, weekId, submittedAt, score) {
  return (
    (fullName || '').toString().trim().toLowerCase() + '|' +
    (weekId || '').toString().trim() + '|' +
    (submittedAt || '').toString().trim() + '|' +
    (Number(score) || 0)
  );
}

function rebuildSummarySheetsFromKetQua(ss) {
  var allRows = getAllSubmissionsFromSheet('');
  var headers = [
    'Hạng',
    'Họ và tên',
    'Tàu / Đơn vị',
    'SĐT / Mã QN',
    'Tuần thi',
    'Điểm số',
    'Số câu đúng',
    'Tổng câu',
    'Thời gian (giây)',
    'Dự đoán số người đúng',
    'Thời điểm nộp'
  ];

  for (var w = 0; w < CONFIG.SHEET_WEEKS.length; w++) {
    var weekId = CONFIG.SHEET_WEEKS[w];
    var weekRows = allRows.filter(function(r) { return r.weekId === weekId; });
    writeFormattedResultSheet(ss, CONFIG.SHEET_SUMMARY_PREFIX + weekId, 'KẾT QUẢ ' + weekId.replace('Tuan_', 'TUẦN '), headers, weekRows);
  }

  writeFormattedResultSheet(ss, CONFIG.SHEET_SUMMARY_ALL, 'TỔNG HỢP KẾT QUẢ CẢ 4 TUẦN', headers, allRows);
  var summarySheet = ss.getSheetByName(CONFIG.SHEET_SUMMARY_ALL);
  if (summarySheet && summarySheet.getIndex() !== 1) {
    ss.setActiveSheet(summarySheet);
    ss.moveActiveSheet(1);
  }
}

function writeFormattedResultSheet(ss, sheetName, title, headers, rows) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }
  sheet.clear();

  var sorted = rows.slice().sort(function(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return a.timeTakenSeconds - b.timeTakenSeconds;
  });

  var values = [[title + ' (Cập nhật: ' + Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'dd/MM/yyyy HH:mm') + ')']];
  values.push(headers);

  for (var i = 0; i < sorted.length; i++) {
    var item = sorted[i];
    values.push([
      i + 1,
      item.fullName,
      item.unit,
      item.phoneOrId,
      item.weekId.replace('Tuan_', 'Tuần '),
      item.score,
      item.correctCount,
      item.totalQuestions,
      item.timeTakenSeconds,
      item.predictedCorrectAnswers || '',
      item.submittedAt
    ]);
  }

  var maxCols = headers.length;
  for (var r = 0; r < values.length; r++) {
    while (values[r].length < maxCols) values[r].push('');
  }

  sheet.getRange(1, 1, values.length, maxCols).setValues(values);
  sheet.getRange(1, 1, 1, maxCols).merge()
    .setFontWeight('bold')
    .setFontSize(12)
    .setBackground('#0B2545')
    .setFontColor('#FDE68A');
  sheet.getRange(2, 1, 1, maxCols)
    .setFontWeight('bold')
    .setBackground('#137333')
    .setFontColor('#FFFFFF');
  sheet.setFrozenRows(2);
}

function getQuestionsFromSheet(week, includeCorrectAnswer) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(week);
  if (!sheet) return [];

  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];

  var questions = [];
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    var qId = Number(row[0]) || r;
    var questionText = (row[1] || '').toString().trim();
    if (!questionText) continue;

    var isPrediction = (qId === 21 || questionText.toUpperCase().indexOf('DỰ ĐOÁN') !== -1);

    if (isPrediction) {
      questions.push({
        id: qId,
        type: 'prediction',
        question: questionText,
        predictionPrompt: 'Nhập số người dự đoán trả lời đúng tất cả 20 câu trắc nghiệm (Ví dụ: 125)',
        explanation: (row[7] || row[6] || '').toString()
      });
      continue;
    }

    var qObj = {
      id: qId,
      type: 'choice',
      question: questionText,
      options: {
        A: (row[2] || '').toString(),
        B: (row[3] || '').toString(),
        C: (row[4] || '').toString(),
        D: (row[5] || '').toString()
      }
    };

    if (includeCorrectAnswer) {
      qObj.correctOption = (row[6] || 'A').toString().trim().toUpperCase();
      qObj.explanation = (row[7] || '').toString();
    }

    questions.push(qObj);
  }

  return questions;
}

function getLeaderboardFromSheet(week) {
  var rows = getAllSubmissionsFromSheet(week);

  rows.sort(function(a, b) {
    if (b.score !== a.score) return b.score - a.score;
    return a.timeTakenSeconds - b.timeTakenSeconds;
  });

  var leaderboard = [];
  for (var i = 0; i < Math.min(rows.length, CONFIG.MAX_LEADERBOARD_ENTRIES); i++) {
    rows[i].rank = i + 1;
    leaderboard.push(rows[i]);
  }

  return leaderboard;
}

function getAllSubmissionsFromSheet(week) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(CONFIG.SHEET_RESULTS);
  if (!sheet) return [];

  var data = sheet.getDataRange().getValues();
  if (data.length <= 1) return [];

  var rows = [];
  for (var r = 1; r < data.length; r++) {
    var row = data[r];
    var rowWeek = (row[1] || '').toString().trim();
    if (week && rowWeek !== week) continue;

    var predVal = Number(row[9]) || 0;
    rows.push({
      submittedAt: row[0] ? row[0].toString() : '',
      weekId: rowWeek,
      fullName: (row[2] || '').toString(),
      unit: (row[3] || '').toString(),
      phoneOrId: (row[4] || '').toString(),
      score: Number(row[5]) || 0,
      correctCount: Number(row[6]) || 0,
      totalQuestions: Number(row[7]) || 21,
      timeTakenSeconds: Number(row[8]) || 0,
      predictedCorrectAnswers: predVal,
      predictedParticipants: predVal
    });
  }

  return rows;
}

function calculateRank(resultSheet, week, score, timeTakenSeconds) {
  try {
    var data = resultSheet.getDataRange().getValues();
    var higherCount = 0;
    for (var r = 1; r < data.length; r++) {
      var row = data[r];
      if (row[1] !== week) continue;
      var otherScore = Number(row[5]) || 0;
      var otherTime = Number(row[8]) || 0;
      if (otherScore > score || (otherScore === score && otherTime < timeTakenSeconds)) {
        higherCount++;
      }
    }
    return higherCount + 1;
  } catch (e) {
    return 1;
  }
}

function initializeContestSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sampleHeaders = ['ID', 'CauHoi', 'DapAnA', 'DapAnB', 'DapAnC', 'DapAnD', 'DapAnDung', 'GiaiThich'];

  var sampleQuestions = [
    [1, 'Lữ đoàn 162 (Vùng 4 Hải quân) được thành lập vào ngày tháng năm nào?', 'Ngày 09 tháng 01 năm 2002', 'Ngày 22 tháng 12 năm 2000', 'Ngày 07 tháng 5 năm 2005', 'Ngày 19 tháng 5 năm 2003', 'A', 'Ngày 09/01/2002 là ngày truyền thống vẻ vang của Lữ đoàn 162 - Lữ đoàn Thép'],
    [2, 'Lữ đoàn 162 được cán bộ, chiến sĩ và nhân dân tin yêu gọi bằng danh xưng nào?', 'Lữ đoàn Thép của Quân chủng Hải quân', 'Đoàn tàu Không số thời kỳ mới', 'Cú đấm thép phòng không', 'Bức tường thép biên cương', 'A', 'Lữ đoàn 162 được mệnh danh là Lữ đoàn Thép - đơn vị tàu chiến đấu mặt nước hiện đại nhất'],
    [3, 'Cặp tàu hộ vệ tên lửa Gepard 3.9 đầu tiên gia nhập biên chế Lữ đoàn 162 mang số hiệu nào?', 'Tàu 011 Đinh Tiên Hoàng và Tàu 012 Lý Thái Tổ', 'Tàu 015 Trần Hưng Đạo và Tàu 016 Quang Trung', 'Tàu 375 và Tàu 376', 'Tàu 186 và Tàu 187', 'A', 'Cặp tàu Gepard 3.9 đầu tiên gia nhập biên chế năm 2011 mang số hiệu 011 và 012'],
    [4, 'Truyền thống vẻ vang của Lữ đoàn 162 được đúc kết trong 16 chữ vàng nào?', 'Sẵn sàng chiến đấu, kiên quyết tiến công, làm chủ vùng biển, quyết chiến quyết thắng', 'Đoàn kết, kỷ luật, bí mật, bất ngờ', 'Thần tốc, táo bạo, quyết thắng giặc thù', 'Vượt mọi khó khăn, bám biển kiên cường', 'A', 'Truyền thống vẻ vang 16 chữ vàng của Lữ đoàn 162'],
    [5, 'Căn cứ đóng quân chính của Lữ đoàn 162 (Vùng 4 Hải quân) đặt tại đâu?', 'Căn cứ Quân sự Cam Ranh, tỉnh Khánh Hòa', 'Bán đảo Sơn Trà, TP Đà Nẵng', 'Căn cứ Vũng Tàu', 'Căn cứ Phú Quốc', 'A', 'Lữ đoàn 162 đóng quân tại Căn cứ Quân sự Cam Ranh, tỉnh Khánh Hòa'],
    [21, 'CÂU DỰ ĐOÁN (CÂU PHỤ PHÂN ĐỊNH GIẢI THƯỞNG): Theo đồng chí, có bao nhiêu người trả lời đúng tất cả 20 câu hỏi trắc nghiệm trong tuần này?', '', '', '', '', '', 'Câu dự đoán số người trả lời đúng tất cả 20 câu trắc nghiệm dùng để phân định giải thưởng khi đồng điểm và đồng thời gian.']
  ];

  for (var w = 0; w < CONFIG.SHEET_WEEKS.length; w++) {
    var weekName = CONFIG.SHEET_WEEKS[w];
    var sheet = ss.getSheetByName(weekName);
    if (!sheet) sheet = ss.insertSheet(weekName);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(sampleHeaders);
      for (var q = 0; q < sampleQuestions.length; q++) {
        sheet.appendRow(sampleQuestions[q]);
      }
      sheet.getRange(1, 1, 1, sampleHeaders.length).setFontWeight('bold').setBackground('#0B2545').setFontColor('#FFFFFF');
    }
  }

  ensureResultSheet(ss);
  rebuildSummarySheetsFromKetQua(ss);

  return 'Đã thiết lập đầy đủ 4 sheet tuần, sheet KetQua và 5 bảng kết quả KQ_Tuan_1..4, KQ_TongHop!';
}

function createJsonResponse(data) {
  var output = ContentService.createTextOutput(JSON.stringify(data));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}
