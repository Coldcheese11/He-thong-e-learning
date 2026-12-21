// =========================================================================
// BỘ XUẤT FILE EXCEL (.XLS CHUẨN TIẾNG VIỆT KHÔNG LỖI FONT) & CSV UTF-8 BOM
// Mở trực tiếp bằng Microsoft Excel / LibreOffice / Google Sheets
// =========================================================================

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function sanitizeFileName(name) {
  return String(name || 'OnlLearning_Export')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

/**
 * Xuất bảng dữ liệu sang file Excel (.xls) có định dạng màu Teal chuẩn Onl-Learning
 */
export function exportTableToExcel({
  filename = 'Bang_Diem_OnlLearning',
  sheetName = 'BangDiem',
  title = 'BẢNG ĐIỂM HỌC SINH - ONL-LEARNING',
  subtitle = '',
  headers = [],
  rows = [],
  summaryLines = [],
}) {
  if (!rows || rows.length === 0) {
    alert('Không có dữ liệu để xuất file Excel!');
    return;
  }

  const colSpan = Math.max(1, headers.length);
  const safeSheet = String(sheetName || 'BangDiem').replace(/[\\/?*[\]:]/g, '').slice(0, 31);

  const headerHtml = `<tr>${headers
    .map(
      (h) =>
        `<th style="background-color:#008B8B;color:#FFFFFF;font-weight:bold;padding:8px 10px;border:1px solid #255456;text-align:center;">${escapeHtml(
          h
        )}</th>`
    )
    .join('')}</tr>`;

  const rowsHtml = rows
    .map((row, idx) => {
      const bg = idx % 2 === 1 ? '#F4FAFA' : '#FFFFFF';
      return `<tr>${row
        .map((cell) => {
          const isNumeric = typeof cell === 'number' && !Number.isNaN(cell);
          const align = isNumeric ? 'center' : 'left';
          const numStyle = isNumeric ? 'mso-number-format:"0.##";font-weight:bold;color:#006D5B;' : '';
          return `<td style="background-color:${bg};padding:6px 10px;border:1px solid #B2DFDB;text-align:${align};${numStyle}">${escapeHtml(
            cell
          )}</td>`;
        })
        .join('')}</tr>`;
    })
    .join('');

  const summaryHtml =
    summaryLines.length > 0
      ? `<tr><td colspan="${colSpan}" style="height:10px;border:none;"></td></tr>` +
        summaryLines
          .map(
            (line) =>
              `<tr><td colspan="${colSpan}" style="background-color:#E0F7FA;color:#255456;font-weight:bold;padding:6px 10px;border:1px solid #48D1CC;">${escapeHtml(
                line
              )}</td></tr>`
          )
          .join('')
      : '';

  const workbookHtml = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="utf-8" />
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>${escapeHtml(safeSheet)}</x:Name>
          <x:WorksheetOptions>
            <x:DisplayGridlines/>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
  <style>
    body { font-family: Arial, Tahoma, sans-serif; font-size: 11pt; }
    table { border-collapse: collapse; width: 100%; }
  </style>
</head>
<body>
  <table>
    <tr>
      <td colspan="${colSpan}" style="background-color:#255456;color:#7FFFD4;font-size:14pt;font-weight:bold;padding:12px;text-align:center;border:1px solid #255456;">
        ${escapeHtml(title)}
      </td>
    </tr>
    ${
      subtitle
        ? `<tr><td colspan="${colSpan}" style="background-color:#F4FAFA;color:#367588;font-size:10pt;padding:8px;text-align:center;border:1px solid #B2DFDB;">${escapeHtml(
            subtitle
          )}</td></tr>`
        : ''
    }
    <tr><td colspan="${colSpan}" style="height:8px;border:none;"></td></tr>
    ${headerHtml}
    ${rowsHtml}
    ${summaryHtml}
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\uFEFF' + workbookHtml], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFileName(filename)}_${new Date().toISOString().slice(0, 10)}.xls`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Xuất bảng dữ liệu sang file CSV UTF-8 BOM (dùng khi muốn nhập lại vào Google Sheets / Python)
 */
export function exportTableToCsv({ filename = 'Bang_Diem_OnlLearning', headers = [], rows = [] }) {
  if (!rows || rows.length === 0) {
    alert('Không có dữ liệu để xuất CSV!');
    return;
  }
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const csvContent =
    '\uFEFF' +
    [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFileName(filename)}_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
