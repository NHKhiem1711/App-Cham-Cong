import ExcelJS from "exceljs";
import { PAYROLL_RULES, type MonthlyReportResult } from "@/lib/payroll-engine";

export interface ExcelDetailRow {
  workDate: string;
  empCode: string;
  fullName: string;
  department: string;
  actualBranchName: string;
  checkInTime: string | null;
  checkOutTime: string | null;
  statusCode: string;
  otHours: number;
  source: string;
  recordedByName: string;
  note: string | null;
}

function colLetter(colNumber: number): string {
  let num = colNumber;
  let letter = "";
  while (num > 0) {
    const remainder = (num - 1) % 26;
    letter = String.fromCharCode(65 + remainder) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

const SYMBOL_STYLE_MAP: Record<string, { fill: string; font: string }> = {
  X: { fill: "FFDCFCE7", font: "FF166534" },
  X6: { fill: "FFBBF7D0", font: "FF14532D" },
  T: { fill: "FFFEF3C7", font: "FF92400E" },
  "X/2": { fill: "FFE0F2FE", font: "FF075985" },
  "X6/2": { fill: "FFBAE6FD", font: "FF0369A1" },
  PN: { fill: "FFEDE9FE", font: "FF5B21B6" },
  NL: { fill: "FFFEE2E2", font: "FF991B1B" },
  NL6: { fill: "FFFECACA", font: "FF7F1D1D" },
  L2: { fill: "FFFEF08A", font: "FF854D0E" },
  "L2/2": { fill: "FFFEF9C3", font: "FF854D0E" },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

export async function generateMonthlyExcelBuffer(
  report: MonthlyReportResult,
  detailRows: ExcelDetailRow[],
  branchFilterLabel?: string
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Nông Thịnh Attendance";
  workbook.created = new Date();

  const { month, daysInMonth, rows } = report;
  const [yearStr, monthStr] = month.split("-");
  const yearNum = Number(yearStr);
  const monthNum = Number(monthStr);

  // =========================================================================
  // SHEET 1: thanhtoanluong (BẢNG THANH TOÁN LƯƠNG — chuẩn mẫu công ty)
  // =========================================================================
  const paySheet = workbook.addWorksheet("thanhtoanluong", {
    views: [{ state: "frozen", xSplit: 2, ySplit: 6 }],
  });

  paySheet.mergeCells("A1:V1");
  const pTitle = paySheet.getCell("A1");
  pTitle.value = "CÔNG TY ĐẤT LÀNH NÔNG THỊNH — BẢNG THANH TOÁN LƯƠNG";
  pTitle.font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  pTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF166534" } };
  pTitle.alignment = { vertical: "middle", horizontal: "center" };
  paySheet.getRow(1).height = 28;

  paySheet.mergeCells("A2:V2");
  const pPeriod = paySheet.getCell("A2");
  pPeriod.value = `Tháng ${monthStr} Năm ${yearStr}${
    branchFilterLabel ? ` • Chi nhánh: ${branchFilterLabel}` : " • Toàn công ty"
  }`;
  pPeriod.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF14532D" } };
  pPeriod.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDF4" } };
  pPeriod.alignment = { vertical: "middle", horizontal: "center" };
  paySheet.getRow(2).height = 22;

  paySheet.mergeCells("A3:V3");
  const pRuleNote = paySheet.getCell("A3");
  pRuleNote.value =
    "Quy tắc: OT 60.000đ/h | Thưởng đi làm T2: +50.000đ/ngày | Phạt nghỉ T2: -100.000đ/ngày | Nghỉ quá 2 ngày/tháng: -60.000đ/ngày | Làm lễ: X2 | BHXH: 10.5% | Pass xe: 15.000đ/tua";
  pRuleNote.font = { name: "Arial", size: 9, italic: true, color: { argb: "FF374151" } };
  pRuleNote.alignment = { vertical: "middle", horizontal: "left" };
  paySheet.getRow(3).height = 18;

  // Group header Row 5
  paySheet.mergeCells("A5:A6");
  paySheet.mergeCells("B5:B6");
  paySheet.mergeCells("C5:C6");
  paySheet.mergeCells("D5:D6");
  paySheet.mergeCells("E5:E6");
  paySheet.mergeCells("F5:F6");
  paySheet.mergeCells("G5:H5");
  paySheet.mergeCells("I5:J5");
  paySheet.mergeCells("K5:O5");
  paySheet.mergeCells("P5:T5");
  paySheet.mergeCells("U5:U6");
  paySheet.mergeCells("V5:V6");

  paySheet.getCell("A5").value = "STT";
  paySheet.getCell("B5").value = "Họ và tên";
  paySheet.getCell("C5").value = "Mức đóng BHXH";
  paySheet.getCell("D5").value = "Lương cơ bản (ngày)";
  paySheet.getCell("E5").value = "Ngày công";
  paySheet.getCell("F5").value = "Thành tiền (1)";
  paySheet.getCell("G5").value = "Làm ngày lễ (2)";
  paySheet.getCell("I5").value = "Tăng ca (3)";
  paySheet.getCell("K5").value = "Các khoản phụ cấp (4)";
  paySheet.getCell("P5").value = "Các khoản trừ (5)";
  paySheet.getCell("U5").value = "Lương thực lãnh (1+2+3+4-5)";
  paySheet.getCell("V5").value = "Nợ CTY còn lại";

  // Sub-header Row 6
  const subHeaders: Record<string, string> = {
    G6: "Số ngày lễ (X2)",
    H6: "Thành tiền (2)",
    I6: "Số giờ OT (60k/h)",
    J6: "Tiền OT (3)",
    K6: "Tiền trách nhiệm",
    L6: "Điện thoại",
    M6: "Thứ 2 đi làm (50k/ngày)",
    N6: "Tăng ca chạy xe",
    O6: "Pass xe (15k/tua)",
    P6: "Lương tạm ứng",
    Q6: "Nghỉ T2 (100k/ngày)",
    R6: "Nghỉ >2 ngày (60k/ngày)",
    S6: "Đóng BHXH (10.5%)",
    T6: "Trừ nợ CTY",
  };
  for (const [addr, text] of Object.entries(subHeaders)) {
    paySheet.getCell(addr).value = text;
  }

  for (const r of [5, 6]) {
    const row = paySheet.getRow(r);
    row.height = 24;
    for (let c = 1; c <= 22; c++) {
      const cell = row.getCell(c);
      cell.font = { name: "Arial", size: 9, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: c >= 16 && c <= 20 ? "FF991B1B" : "FF14532D" },
      };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = THIN_BORDER;
    }
  }

  // Sheet 2 column index precomputation so Sheet 1 can link or mirror cleanly
  const firstDayColIdx = 6; // F (after A:STT, B:Mã NV, C:Họ tên, D:Mức BHXH, E:Lương ngày)
  const lastDayColIdx = firstDayColIdx + daysInMonth * 2 - 1;
  const firstDayCol = colLetter(firstDayColIdx);
  const lastDayCol = colLetter(lastDayColIdx);

  const s2WorkDaysColIdx = lastDayColIdx + 1;
  const s2HolidayColIdx = lastDayColIdx + 2;
  const s2UnpaidColIdx = lastDayColIdx + 3;
  const s2BasePayColIdx = lastDayColIdx + 4;
  const s2OtHoursColIdx = lastDayColIdx + 5;
  const s2OtPayColIdx = lastDayColIdx + 6;
  const s2MonBonusColIdx = lastDayColIdx + 7;
  const s2HolidayPayColIdx = lastDayColIdx + 8;
  const s2MonPenaltyColIdx = lastDayColIdx + 9;
  const s2ExcessPenaltyColIdx = lastDayColIdx + 10;
  const s2BhxhColIdx = lastDayColIdx + 11;
  const s2NetSalaryColIdx = lastDayColIdx + 12;

  // Populate Sheet 1 rows (Row 7+)
  rows.forEach((empRow, idx) => {
    const r = 7 + idx;
    const row = paySheet.getRow(r);
    row.height = 20;

    row.getCell(1).value = idx + 1;
    row.getCell(2).value = `${empRow.fullName} (${empRow.empCode})`;
    row.getCell(3).value = empRow.insuranceSalary;
    row.getCell(4).value = empRow.dailyWage;
    row.getCell(5).value = empRow.payableDays;
    row.getCell(6).value = { formula: `ROUND(E${r}*D${r},0)`, result: empRow.basePay };
    row.getCell(7).value = empRow.holidayWorkDays;
    row.getCell(8).value = {
      formula: `ROUND(G${r}*${PAYROLL_RULES.HOLIDAY_WORK_MULTIPLIER}*D${r},0)`,
      result: empRow.holidayPay,
    };
    row.getCell(9).value = empRow.totalOtHours;
    row.getCell(10).value = {
      formula: `ROUND(I${r}*${PAYROLL_RULES.OT_HOURLY_RATE},0)`,
      result: empRow.otPay,
    };
    row.getCell(11).value = empRow.responsibilityAllowance;
    row.getCell(12).value = empRow.phoneAllowance;
    row.getCell(13).value = empRow.mondayBonus;
    row.getCell(14).value = empRow.truckOtAllowance;
    row.getCell(15).value = empRow.passTripAllowance;
    row.getCell(16).value = empRow.salaryAdvance;
    row.getCell(17).value = empRow.mondayAbsencePenalty;
    row.getCell(18).value = empRow.excessAbsencePenalty;
    row.getCell(19).value = {
      formula: `ROUND(C${r}*${PAYROLL_RULES.INSURANCE_RATE},0)`,
      result: empRow.insuranceDeduction,
    };
    row.getCell(20).value = empRow.debtDeduction;
    row.getCell(21).value = {
      formula: `F${r}+H${r}+J${r}+SUM(K${r}:O${r})-SUM(P${r}:T${r})`,
      result: empRow.netSalary,
    };
    row.getCell(22).value = empRow.remainingDebt;

    for (let c = 1; c <= 22; c++) {
      const cell = row.getCell(c);
      cell.font = {
        name: "Arial",
        size: 10,
        bold: c === 21 || c === 1,
        color: c === 21 ? { argb: "FF14532D" } : undefined,
      };
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: "middle",
        horizontal: c === 1 ? "center" : c === 2 ? "left" : "right",
      };
      if (c === 5 || c === 7 || c === 9) {
        cell.numFmt = "0.##";
      } else if (c >= 3) {
        cell.numFmt = "#,##0";
      }
      if (c === 21) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDF4" } };
      }
    }
  });

  // Total Row for Sheet 1
  const pTotalRowNum = 7 + rows.length;
  const pTotalRow = paySheet.getRow(pTotalRowNum);
  pTotalRow.height = 24;
  pTotalRow.getCell(1).value = "TỔNG CỘNG";
  paySheet.mergeCells(`A${pTotalRowNum}:B${pTotalRowNum}`);
  const lastPayDataRow = Math.max(7, pTotalRowNum - 1);

  for (let c = 3; c <= 22; c++) {
    if (c === 4) continue; // Don't sum unit daily wage
    const col = colLetter(c);
    const cell = pTotalRow.getCell(c);
    cell.value = rows.length > 0 ? { formula: `SUM(${col}7:${col}${lastPayDataRow})` } : 0;
    cell.numFmt = c === 5 || c === 7 || c === 9 ? "0.##" : "#,##0";
  }

  for (let c = 1; c <= 22; c++) {
    const cell = pTotalRow.getCell(c);
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF14532D" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
    cell.alignment = { vertical: "middle", horizontal: c <= 2 ? "center" : "right" };
    cell.border = THIN_BORDER;
  }

  const pWidths = [6, 26, 15, 14, 10, 15, 11, 14, 11, 14, 14, 12, 14, 14, 14, 14, 14, 15, 14, 14, 18, 15];
  pWidths.forEach((w, i) => {
    paySheet.getColumn(i + 1).width = w;
  });

  // =========================================================================
  // SHEET 2: Bang_Cham_Cong_Tong_Hop (2 cột/ngày: LV thường + Tăng ca — chuẩn Cham cong NVKD)
  // =========================================================================
  const matrixSheet = workbook.addWorksheet("Bang_Cham_Cong_Tong_Hop", {
    views: [{ state: "frozen", xSplit: 5, ySplit: 6 }],
  });

  const lastSummaryCol = colLetter(s2NetSalaryColIdx);
  matrixSheet.mergeCells(`A1:${lastSummaryCol}1`);
  const mTitle = matrixSheet.getCell("A1");
  mTitle.value = `BẢNG CHẤM CÔNG THÁNG ${monthStr}/${yearStr} — ĐẤT LÀNH NÔNG THỊNH`;
  mTitle.font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  mTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF166534" } };
  mTitle.alignment = { vertical: "middle", horizontal: "center" };
  matrixSheet.getRow(1).height = 26;

  matrixSheet.mergeCells(`A2:${lastSummaryCol}2`);
  const mLegend = matrixSheet.getCell("A2");
  mLegend.value =
    "Ký hiệu: X = Đủ công | X6 = Đi làm Thứ 2 (+50k) | T = Đi trễ | X/2, X6/2 = Nửa công | PN = Nghỉ phép năm | NL = Nghỉ KL | NL6 = Nghỉ T2 (-100k) | L2, L2/2 = Làm ngày lễ (X2)";
  mLegend.font = { name: "Arial", size: 9, italic: true, color: { argb: "FF374151" } };
  mLegend.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDF4" } };
  mLegend.alignment = { vertical: "middle", horizontal: "left" };
  matrixSheet.getRow(2).height = 20;

  // Header Rows 5 & 6
  const fixedHeaders = ["STT", "Mã NV", "Họ và tên", "Mức đóng BHXH", "Lương ngày"];
  fixedHeaders.forEach((h, i) => {
    const col = colLetter(i + 1);
    matrixSheet.mergeCells(`${col}5:${col}6`);
    matrixSheet.getCell(`${col}5`).value = h;
  });

  for (let d = 1; d <= daysInMonth; d++) {
    const c1 = firstDayColIdx + (d - 1) * 2;
    const c2 = c1 + 1;
    const dow = new Date(Date.UTC(yearNum, monthNum - 1, d)).getUTCDay();
    const dayLabel = `${String(d).padStart(2, "0")}/${monthStr} (${WEEKDAY_SHORT[dow]})`;

    matrixSheet.mergeCells(`${colLetter(c1)}5:${colLetter(c2)}5`);
    matrixSheet.getCell(5, c1).value = dayLabel;
    matrixSheet.getCell(6, c1).value = "LV";
    matrixSheet.getCell(6, c2).value = "OT";
  }

  const summaryDefs = [
    { idx: s2WorkDaysColIdx, title: "Tổng ngày công" },
    { idx: s2HolidayColIdx, title: "Ngày lễ (X2)" },
    { idx: s2UnpaidColIdx, title: "Nghỉ KL" },
    { idx: s2BasePayColIdx, title: "Thành tiền công" },
    { idx: s2OtHoursColIdx, title: "Giờ OT" },
    { idx: s2OtPayColIdx, title: "Tiền OT (60k/h)" },
    { idx: s2MonBonusColIdx, title: "Thưởng T2 (+50k)" },
    { idx: s2HolidayPayColIdx, title: "Tiền lễ (X2)" },
    { idx: s2MonPenaltyColIdx, title: "Phạt nghỉ T2 (-100k)" },
    { idx: s2ExcessPenaltyColIdx, title: "Phạt >2 ngày (-60k)" },
    { idx: s2BhxhColIdx, title: "BHXH (10.5%)" },
    { idx: s2NetSalaryColIdx, title: "Lương thực lãnh" },
  ];
  for (const s of summaryDefs) {
    const col = colLetter(s.idx);
    matrixSheet.mergeCells(`${col}5:${col}6`);
    matrixSheet.getCell(`${col}5`).value = s.title;
  }

  for (const r of [5, 6]) {
    const row = matrixSheet.getRow(r);
    row.height = 22;
    for (let c = 1; c <= s2NetSalaryColIdx; c++) {
      const cell = row.getCell(c);
      cell.font = { name: "Arial", size: 9, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14532D" } };
      cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
      cell.border = THIN_BORDER;
    }
  }

  // Matrix data rows (Row 7+)
  const workCol = colLetter(s2WorkDaysColIdx);
  const holCol = colLetter(s2HolidayColIdx);
  const unpaidCol = colLetter(s2UnpaidColIdx);
  const baseCol = colLetter(s2BasePayColIdx);
  const otHCol = colLetter(s2OtHoursColIdx);
  const otPayCol = colLetter(s2OtPayColIdx);
  const monBonusCol = colLetter(s2MonBonusColIdx);
  const holPayCol = colLetter(s2HolidayPayColIdx);
  const monPenCol = colLetter(s2MonPenaltyColIdx);
  const excPenCol = colLetter(s2ExcessPenaltyColIdx);
  const bhxhCol = colLetter(s2BhxhColIdx);

  rows.forEach((empRow, idx) => {
    const r = 7 + idx;
    const row = matrixSheet.getRow(r);
    row.height = 20;

    row.getCell(1).value = idx + 1;
    row.getCell(2).value = empRow.empCode;
    row.getCell(3).value = empRow.fullName;
    row.getCell(4).value = empRow.insuranceSalary;
    row.getCell(5).value = empRow.dailyWage;

    for (let d = 1; d <= daysInMonth; d++) {
      const dayKey = String(d).padStart(2, "0");
      const dayData = empRow.days[dayKey];
      const c1 = firstDayColIdx + (d - 1) * 2;
      const c2 = c1 + 1;

      const lvCell = row.getCell(c1);
      const otCell = row.getCell(c2);

      const sym = dayData?.excelSymbol ?? "";
      lvCell.value = sym;
      lvCell.alignment = { vertical: "middle", horizontal: "center" };
      lvCell.font = { name: "Arial", size: 9, bold: Boolean(sym) };
      lvCell.border = THIN_BORDER;

      if (sym && SYMBOL_STYLE_MAP[sym]) {
        const st = SYMBOL_STYLE_MAP[sym];
        lvCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: st.fill } };
        lvCell.font = { name: "Arial", size: 9, bold: true, color: { argb: st.font } };
      }

      otCell.value = dayData && dayData.otHours > 0 ? dayData.otHours : null;
      otCell.alignment = { vertical: "middle", horizontal: "center" };
      otCell.font = { name: "Arial", size: 9, color: { argb: "FF0369A1" } };
      otCell.border = THIN_BORDER;
    }

    const range = `${firstDayCol}${r}:${lastDayCol}${r}`;

    // REAL Excel formulas mirroring BCC VÀ LƯƠNG THÁNG 11.xlsx!
    row.getCell(s2WorkDaysColIdx).value = {
      formula: `COUNTIF(${range},"X")+COUNTIF(${range},"X6")+COUNTIF(${range},"T")+COUNTIF(${range},"X/2")*0.5+COUNTIF(${range},"X6/2")*0.5+COUNTIF(${range},"PN")`,
      result: empRow.payableDays,
    };
    row.getCell(s2HolidayColIdx).value = {
      formula: `COUNTIF(${range},"L2")+COUNTIF(${range},"L2/2")*0.5`,
      result: empRow.holidayWorkDays,
    };
    row.getCell(s2UnpaidColIdx).value = {
      formula: `COUNTIF(${range},"NL")+COUNTIF(${range},"NL6")+COUNTIF(${range},"X/2")*0.5+COUNTIF(${range},"X6/2")*0.5`,
      result: empRow.unpaidLeaveDays,
    };
    row.getCell(s2BasePayColIdx).value = {
      formula: `ROUND(${workCol}${r}*E${r},0)`,
      result: empRow.basePay,
    };
    row.getCell(s2OtHoursColIdx).value = {
      formula: `SUM(${range})`,
      result: empRow.totalOtHours,
    };
    row.getCell(s2OtPayColIdx).value = {
      formula: `ROUND(${otHCol}${r}*${PAYROLL_RULES.OT_HOURLY_RATE},0)`,
      result: empRow.otPay,
    };
    row.getCell(s2MonBonusColIdx).value = {
      formula: `COUNTIF(${range},"X6")*${PAYROLL_RULES.MONDAY_WORK_BONUS}`,
      result: empRow.mondayBonus,
    };
    row.getCell(s2HolidayPayColIdx).value = {
      formula: `ROUND(${holCol}${r}*${PAYROLL_RULES.HOLIDAY_WORK_MULTIPLIER}*E${r},0)`,
      result: empRow.holidayPay,
    };
    row.getCell(s2MonPenaltyColIdx).value = {
      formula: `COUNTIF(${range},"NL6")*${PAYROLL_RULES.MONDAY_ABSENCE_PENALTY}`,
      result: empRow.mondayAbsencePenalty,
    };
    row.getCell(s2ExcessPenaltyColIdx).value = {
      formula: `IF(${unpaidCol}${r}-COUNTIF(${range},"NL6")-COUNTIF(${range},"X6/2")*0.5>${PAYROLL_RULES.EXCESS_ABSENCE_THRESHOLD},ROUND((${unpaidCol}${r}-COUNTIF(${range},"NL6")-COUNTIF(${range},"X6/2")*0.5-${PAYROLL_RULES.EXCESS_ABSENCE_THRESHOLD})*${PAYROLL_RULES.EXCESS_ABSENCE_PENALTY},0),0)`,
      result: empRow.excessAbsencePenalty,
    };
    row.getCell(s2BhxhColIdx).value = {
      formula: `ROUND(D${r}*${PAYROLL_RULES.INSURANCE_RATE},0)`,
      result: empRow.insuranceDeduction,
    };
    row.getCell(s2NetSalaryColIdx).value = {
      formula: `${baseCol}${r}+${otPayCol}${r}+${monBonusCol}${r}+${holPayCol}${r}-${monPenCol}${r}-${excPenCol}${r}-${bhxhCol}${r}`,
      result: empRow.netSalary,
    };

    for (let c = 1; c <= 5; c++) {
      const cell = row.getCell(c);
      cell.font = { name: "Arial", size: 10, bold: c <= 2 };
      cell.alignment = { vertical: "middle", horizontal: c <= 2 ? "center" : c === 3 ? "left" : "right" };
      cell.border = THIN_BORDER;
      if (c >= 4) cell.numFmt = "#,##0";
    }
    for (let c = s2WorkDaysColIdx; c <= s2NetSalaryColIdx; c++) {
      const cell = row.getCell(c);
      cell.font = { name: "Arial", size: 10, bold: c === s2NetSalaryColIdx };
      cell.alignment = { vertical: "middle", horizontal: "right" };
      cell.border = THIN_BORDER;
      cell.numFmt =
        c === s2WorkDaysColIdx || c === s2HolidayColIdx || c === s2UnpaidColIdx || c === s2OtHoursColIdx
          ? "0.##"
          : "#,##0";
    }
  });

  // Matrix Total Row
  const mTotalRowNum = 7 + rows.length;
  const mTotalRow = matrixSheet.getRow(mTotalRowNum);
  mTotalRow.height = 24;
  mTotalRow.getCell(1).value = "TỔNG CỘNG";
  matrixSheet.mergeCells(`A${mTotalRowNum}:E${mTotalRowNum}`);
  const lastMDataRow = Math.max(7, mTotalRowNum - 1);

  for (let c = s2WorkDaysColIdx; c <= s2NetSalaryColIdx; c++) {
    const col = colLetter(c);
    const cell = mTotalRow.getCell(c);
    cell.value = rows.length > 0 ? { formula: `SUM(${col}7:${col}${lastMDataRow})` } : 0;
    cell.numFmt =
      c === s2WorkDaysColIdx || c === s2HolidayColIdx || c === s2UnpaidColIdx || c === s2OtHoursColIdx
        ? "0.##"
        : "#,##0";
  }

  for (let c = 1; c <= s2NetSalaryColIdx; c++) {
    const cell = mTotalRow.getCell(c);
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF14532D" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
    cell.alignment = { vertical: "middle", horizontal: c <= 5 ? "center" : "right" };
    cell.border = THIN_BORDER;
  }

  matrixSheet.getColumn(1).width = 6;
  matrixSheet.getColumn(2).width = 11;
  matrixSheet.getColumn(3).width = 24;
  matrixSheet.getColumn(4).width = 14;
  matrixSheet.getColumn(5).width = 13;
  for (let c = firstDayColIdx; c <= lastDayColIdx; c++) {
    matrixSheet.getColumn(c).width = 5.5;
  }
  for (let c = s2WorkDaysColIdx; c <= s2NetSalaryColIdx; c++) {
    matrixSheet.getColumn(c).width = 15;
  }

  // =========================================================================
  // SHEET 3: Nhat_Ky_Chi_Tiet
  // =========================================================================
  const detailSheet = workbook.addWorksheet("Nhat_Ky_Chi_Tiet", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  const detailHeaders = [
    "STT",
    "Ngày",
    "Mã NV",
    "Họ tên",
    "Bộ phận",
    "Chi nhánh thực tế",
    "Giờ vào",
    "Giờ ra",
    "Ký hiệu",
    "Giờ OT",
    "Nguồn chấm (APP / ADMIN_MANUAL)",
    "Người thao tác",
    "Ghi chú",
  ];

  const s3Header = detailSheet.getRow(1);
  s3Header.values = detailHeaders;
  s3Header.height = 24;
  s3Header.eachCell((cell) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF166534" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = THIN_BORDER;
  });

  detailRows.forEach((rec, i) => {
    const row = detailSheet.getRow(2 + i);
    row.values = [
      i + 1,
      rec.workDate,
      rec.empCode,
      rec.fullName,
      rec.department,
      rec.actualBranchName,
      rec.checkInTime ?? "",
      rec.checkOutTime ?? "",
      rec.statusCode,
      rec.otHours,
      rec.source,
      rec.recordedByName,
      rec.note ?? "",
    ];
    row.height = 20;
    row.eachCell({ includeEmpty: true }, (cell, colIdx) => {
      cell.font = { name: "Arial", size: 10 };
      cell.border = THIN_BORDER;
      cell.alignment = {
        vertical: "middle",
        horizontal:
          colIdx === 1 || colIdx === 2 || colIdx === 3 || colIdx === 7 || colIdx === 8 || colIdx === 9
            ? "center"
            : colIdx === 10
              ? "right"
              : "left",
      };
      if (i % 2 === 1) {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF9FAFB" } };
      }
    });
  });

  [6, 13, 11, 24, 18, 22, 10, 10, 10, 10, 26, 22, 28].forEach((w, idx) => {
    detailSheet.getColumn(idx + 1).width = w;
  });

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}
