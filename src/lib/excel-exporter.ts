import ExcelJS from "exceljs";
import type { MonthlyReportResult } from "@/lib/payroll-engine";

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

function columnNumberToLetter(colNumber: number): string {
  let num = colNumber;
  let letter = "";
  while (num > 0) {
    const remainder = (num - 1) % 26;
    letter = String.fromCharCode(65 + remainder) + letter;
    num = Math.floor((num - 1) / 26);
  }
  return letter;
}

const STATUS_STYLE_MAP: Record<string, { fill: string; font: string }> = {
  X: { fill: "FFDCFCE7", font: "FF166534" },
  T: { fill: "FFFEF3C7", font: "FF92400E" },
  "X/2": { fill: "FFE0F2FE", font: "FF075985" },
  P: { fill: "FFEDE9FE", font: "FF5B21B6" },
  KL: { fill: "FFFEE2E2", font: "FF991B1B" },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFD1D5DB" } },
  left: { style: "thin", color: { argb: "FFD1D5DB" } },
  bottom: { style: "thin", color: { argb: "FFD1D5DB" } },
  right: { style: "thin", color: { argb: "FFD1D5DB" } },
};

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

  // =========================================================================
  // SHEET 1: Bang_Cham_Cong_Tong_Hop
  // =========================================================================
  const sheet1 = workbook.addWorksheet("Bang_Cham_Cong_Tong_Hop", {
    views: [{ state: "frozen", xSplit: 4, ySplit: 4 }],
  });

  const firstDayColIdx = 5; // E
  const lastDayColIdx = 4 + daysInMonth; // AI for 31-day month
  const firstDayCol = columnNumberToLetter(firstDayColIdx);
  const lastDayCol = columnNumberToLetter(lastDayColIdx);

  const workDaysColIdx = lastDayColIdx + 1; // AJ
  const paidLeaveColIdx = lastDayColIdx + 2; // AK
  const unpaidLeaveColIdx = lastDayColIdx + 3; // AL
  const lateDaysColIdx = lastDayColIdx + 4; // AM
  const payableDaysColIdx = lastDayColIdx + 5; // AN
  const otHoursColIdx = lastDayColIdx + 6; // AO
  const dailyWageColIdx = lastDayColIdx + 7; // AP
  const salaryColIdx = lastDayColIdx + 8; // AQ

  const workDaysCol = columnNumberToLetter(workDaysColIdx);
  const paidLeaveCol = columnNumberToLetter(paidLeaveColIdx);
  const unpaidLeaveCol = columnNumberToLetter(unpaidLeaveColIdx);
  const lateDaysCol = columnNumberToLetter(lateDaysColIdx);
  const payableDaysCol = columnNumberToLetter(payableDaysColIdx);
  const otHoursCol = columnNumberToLetter(otHoursColIdx);
  const dailyWageCol = columnNumberToLetter(dailyWageColIdx);
  const salaryCol = columnNumberToLetter(salaryColIdx);

  // Row 1-3: Title, Period, Legend
  sheet1.mergeCells(`A1:${salaryCol}1`);
  const titleCell = sheet1.getCell("A1");
  titleCell.value = "CÔNG TY ĐẤT LÀNH NÔNG THỊNH — BẢNG CHẤM CÔNG TỔNG HỢP";
  titleCell.font = { name: "Arial", size: 14, bold: true, color: { argb: "FFFFFFFF" } };
  titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF166534" } };
  titleCell.alignment = { vertical: "middle", horizontal: "center" };
  sheet1.getRow(1).height = 28;

  sheet1.mergeCells(`A2:${salaryCol}2`);
  const periodCell = sheet1.getCell("A2");
  periodCell.value = `Kỳ công: Tháng ${monthStr}/${yearStr}${
    branchFilterLabel ? ` • Chi nhánh: ${branchFilterLabel}` : " • Toàn công ty"
  }`;
  periodCell.font = { name: "Arial", size: 11, bold: true, color: { argb: "FF14532D" } };
  periodCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0FDF4" } };
  periodCell.alignment = { vertical: "middle", horizontal: "center" };
  sheet1.getRow(2).height = 22;

  sheet1.mergeCells(`A3:${salaryCol}3`);
  const legendCell = sheet1.getCell("A3");
  legendCell.value =
    "Ký hiệu: X = Đủ công (1.0) | T = Đi trễ (1.0) | X/2 = Nửa công (0.5) | P = Nghỉ phép có lương (1.0) | KL = Nghỉ không lương (0)";
  legendCell.font = { name: "Arial", size: 9, italic: true, color: { argb: "FF374151" } };
  legendCell.alignment = { vertical: "middle", horizontal: "left" };
  sheet1.getRow(3).height = 18;

  // Row 4: Header
  const dayHeaders = Array.from({ length: daysInMonth }, (_, i) =>
    String(i + 1).padStart(2, "0")
  );
  const headers = [
    "Mã NV",
    "Họ tên",
    "Bộ phận",
    "Chi nhánh",
    ...dayHeaders,
    "Công đi làm",
    "Nghỉ phép (P)",
    "Không lương (KL)",
    "Đi trễ (T)",
    "Tổng công tính lương",
    "Giờ OT",
    "Đơn giá ngày (VNĐ)",
    "Tạm tính lương (VNĐ)",
  ];

  const headerRow = sheet1.getRow(4);
  headerRow.values = headers;
  headerRow.height = 26;
  headerRow.eachCell((cell) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14532D" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = THIN_BORDER;
  });

  // Row 5+: Employee rows with REAL Excel formulas
  rows.forEach((empRow, idx) => {
    const rNum = 5 + idx;
    const row = sheet1.getRow(rNum);
    row.height = 20;

    row.getCell(1).value = empRow.empCode;
    row.getCell(2).value = empRow.fullName;
    row.getCell(3).value = empRow.department;
    row.getCell(4).value = empRow.branchName;

    for (let d = 1; d <= daysInMonth; d++) {
      const dayKey = String(d).padStart(2, "0");
      const dayData = empRow.days[dayKey];
      const cell = row.getCell(4 + d);
      cell.value = dayData?.statusCode ?? "";
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.font = { name: "Arial", size: 9, bold: Boolean(dayData?.statusCode) };

      if (dayData?.statusCode && STATUS_STYLE_MAP[dayData.statusCode]) {
        const style = STATUS_STYLE_MAP[dayData.statusCode];
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: style.fill } };
        cell.font = { name: "Arial", size: 9, bold: true, color: { argb: style.font } };
      }
      cell.border = THIN_BORDER;
    }

    const range = `${firstDayCol}${rNum}:${lastDayCol}${rNum}`;

    // Real Excel formulas (never static numbers for formula columns!)
    row.getCell(workDaysColIdx).value = {
      formula: `COUNTIF(${range},"X")+COUNTIF(${range},"T")+COUNTIF(${range},"X/2")*0.5`,
      result: empRow.workDays,
    };
    row.getCell(paidLeaveColIdx).value = {
      formula: `COUNTIF(${range},"P")`,
      result: empRow.paidLeaveDays,
    };
    row.getCell(unpaidLeaveColIdx).value = {
      formula: `COUNTIF(${range},"KL")`,
      result: empRow.unpaidLeaveDays,
    };
    row.getCell(lateDaysColIdx).value = {
      formula: `COUNTIF(${range},"T")`,
      result: empRow.lateDays,
    };
    row.getCell(payableDaysColIdx).value = {
      formula: `${workDaysCol}${rNum}+${paidLeaveCol}${rNum}`,
      result: empRow.payableDays,
    };
    row.getCell(otHoursColIdx).value = empRow.totalOtHours;
    row.getCell(dailyWageColIdx).value = empRow.dailyWage;
    row.getCell(salaryColIdx).value = {
      formula: `ROUND(${payableDaysCol}${rNum}*${dailyWageCol}${rNum}+${otHoursCol}${rNum}*(${dailyWageCol}${rNum}/8)*1.5,0)`,
      result: empRow.estimatedSalary,
    };

    // Style metadata & summary cells
    for (let c = 1; c <= 4; c++) {
      const cell = row.getCell(c);
      cell.font = { name: "Arial", size: 10, bold: c === 1 };
      cell.alignment = { vertical: "middle", horizontal: c === 1 ? "center" : "left" };
      cell.border = THIN_BORDER;
    }
    for (let c = workDaysColIdx; c <= salaryColIdx; c++) {
      const cell = row.getCell(c);
      cell.font = {
        name: "Arial",
        size: 10,
        bold: c === payableDaysColIdx || c === salaryColIdx,
      };
      cell.alignment = { vertical: "middle", horizontal: "right" };
      cell.border = THIN_BORDER;
      if (c === dailyWageColIdx || c === salaryColIdx) {
        cell.numFmt = "#,##0";
      } else {
        cell.numFmt = "0.##";
      }
    }
  });

  // Total Row with SUM formulas
  const totalRowNum = 5 + rows.length;
  const totalRow = sheet1.getRow(totalRowNum);
  totalRow.height = 24;
  totalRow.getCell(1).value = "TỔNG CỘNG";
  sheet1.mergeCells(`A${totalRowNum}:D${totalRowNum}`);

  const lastDataRowNum = Math.max(5, totalRowNum - 1);
  const sumCols = [
    { idx: workDaysColIdx, col: workDaysCol, val: report.totals.workDays, isMoney: false },
    { idx: paidLeaveColIdx, col: paidLeaveCol, val: report.totals.paidLeaveDays, isMoney: false },
    { idx: unpaidLeaveColIdx, col: unpaidLeaveCol, val: report.totals.unpaidLeaveDays, isMoney: false },
    { idx: lateDaysColIdx, col: lateDaysCol, val: report.totals.lateDays, isMoney: false },
    { idx: payableDaysColIdx, col: payableDaysCol, val: report.totals.payableDays, isMoney: false },
    { idx: otHoursColIdx, col: otHoursCol, val: report.totals.totalOtHours, isMoney: false },
    { idx: salaryColIdx, col: salaryCol, val: report.totals.estimatedSalary, isMoney: true },
  ];

  for (const sc of sumCols) {
    const cell = totalRow.getCell(sc.idx);
    cell.value =
      rows.length > 0
        ? { formula: `SUM(${sc.col}5:${sc.col}${lastDataRowNum})`, result: sc.val }
        : 0;
    cell.numFmt = sc.isMoney ? "#,##0" : "0.##";
  }

  for (let c = 1; c <= salaryColIdx; c++) {
    const cell = totalRow.getCell(c);
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FF14532D" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFDCFCE7" } };
    cell.alignment = {
      vertical: "middle",
      horizontal: c <= 4 ? "center" : "right",
    };
    cell.border = THIN_BORDER;
  }

  // Column widths for Sheet 1
  sheet1.getColumn(1).width = 11;
  sheet1.getColumn(2).width = 24;
  sheet1.getColumn(3).width = 19;
  sheet1.getColumn(4).width = 22;
  for (let d = firstDayColIdx; d <= lastDayColIdx; d++) {
    sheet1.getColumn(d).width = 5;
  }
  sheet1.getColumn(workDaysColIdx).width = 13;
  sheet1.getColumn(paidLeaveColIdx).width = 13;
  sheet1.getColumn(unpaidLeaveColIdx).width = 15;
  sheet1.getColumn(lateDaysColIdx).width = 11;
  sheet1.getColumn(payableDaysColIdx).width = 16;
  sheet1.getColumn(otHoursColIdx).width = 10;
  sheet1.getColumn(dailyWageColIdx).width = 17;
  sheet1.getColumn(salaryColIdx).width = 20;

  // =========================================================================
  // SHEET 2: Nhat_Ky_Chi_Tiet
  // =========================================================================
  const sheet2 = workbook.addWorksheet("Nhat_Ky_Chi_Tiet", {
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

  const s2Header = sheet2.getRow(1);
  s2Header.values = detailHeaders;
  s2Header.height = 24;
  s2Header.eachCell((cell) => {
    cell.font = { name: "Arial", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF166534" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = THIN_BORDER;
  });

  detailRows.forEach((rec, i) => {
    const row = sheet2.getRow(2 + i);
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

  const s2Widths = [6, 13, 11, 24, 18, 22, 10, 10, 10, 10, 26, 22, 28];
  s2Widths.forEach((w, idx) => {
    sheet2.getColumn(idx + 1).width = w;
  });

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}
