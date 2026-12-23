import { Order, StockVoucher, Shift, ChiNhanh } from '../types';

export interface FinancialReportPayload {
  branch: ChiNhanh | undefined;
  branchId: string;
  exporterName: string;
  exporterRole: string;
  shift: Shift;
  reportDate: string;
  totalRevenue: number;
  totalCost: number;
  grossProfit: number;
  grossProfitMargin: number;
  paidOrdersCount: number;
  averageOrderValue: number;
  orders: Order[];
  importVouchers: StockVoucher[];
  topProducts: { name: string; quantity: number; revenue: number }[];
  categorySales: { name: string; value: number }[];
  shiftTrend: {
    time: string;
    revenue: number;
    cumulativeRevenue: number;
    orderCount: number;
    note: string;
  }[];
}

const escapeXml = (unsafe: string | number | undefined | null): string => {
  if (unsafe === undefined || unsafe === null) return '';
  return String(unsafe)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

// Strip Vietnamese diacritics for standard PDF Type1 Helvetica text streams
const toAsciiVietnamese = (str: string): string => {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, ' ');
};

const escapePdfText = (str: string): string => {
  return toAsciiVietnamese(str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
};

/**
 * Xuất Báo cáo Doanh thu & Tài chính ra file Excel (.xls chuẩn SpreadsheetML nhiều Sheet có định dạng bảng biểu, màu sắc, tiếng Việt UTF-8)
 */
export function exportFinancialReportToExcel(data: FinancialReportPayload): void {
  const paidOrders = data.orders.filter(
    (o) => o.paymentStatus === 'Đã thanh toán' && o.status !== 'Đã hủy'
  );

  const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Title>Báo Cáo Doanh Thu và Tài Chính - NOPITA Coffee</Title>
  <Author>${escapeXml(data.exporterName)}</Author>
  <Created>${new Date().toISOString()}</Created>
 </DocumentProperties>
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Center"/>
   <Borders/>
   <Font ss:FontName="Arial" ss:Size="10" ss:Color="#1C1917"/>
  </Style>
  <Style ss:ID="Title">
   <Font ss:FontName="Arial" ss:Size="14" ss:Bold="1" ss:Color="#4A382D"/>
  </Style>
  <Style ss:ID="Subtitle">
   <Font ss:FontName="Arial" ss:Size="10" ss:Italic="1" ss:Color="#57534E"/>
  </Style>
  <Style ss:ID="SectionHeader">
   <Font ss:FontName="Arial" ss:Size="11" ss:Bold="1" ss:Color="#7D6254"/>
  </Style>
  <Style ss:ID="TableHeader">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
   </Borders>
   <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#7D6254" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="CellText">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
   </Borders>
  </Style>
  <Style ss:ID="CellCenter">
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
   </Borders>
  </Style>
  <Style ss:ID="CellCurrency">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#D6D3D1"/>
   </Borders>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="CellCurrencyBold">
   <Alignment ss:Horizontal="Right" ss:Vertical="Center"/>
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
   </Borders>
   <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#4A382D"/>
   <Interior ss:Color="#F5EBE1" ss:Pattern="Solid"/>
   <NumberFormat ss:Format="#,##0"/>
  </Style>
  <Style ss:ID="CellBoldLabel">
   <Borders>
    <Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Left" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
    <Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#7D6254"/>
   </Borders>
   <Font ss:FontName="Arial" ss:Size="10" ss:Bold="1" ss:Color="#4A382D"/>
   <Interior ss:Color="#F5EBE1" ss:Pattern="Solid"/>
  </Style>
 </Styles>

 <!-- SHEET 1: TỔNG HỢP TÀI CHÍNH & LỢI NHUẬN GỘP -->
 <Worksheet ss:Name="1_Tong_Hop_Tai_Chinh">
  <Table>
   <Column ss:Width="240"/>
   <Column ss:Width="150"/>
   <Column ss:Width="260"/>
   <Row ss:Height="24">
    <Cell ss:StyleID="Title"><Data ss:Type="String">NOPITA COFFEE - BÁO CÁO TÀI CHÍNH &amp; LỢI NHUẬN GỘP</Data></Cell>
   </Row>
   <Row ss:Height="18">
    <Cell ss:StyleID="Subtitle"><Data ss:Type="String">Chi nhánh: ${escapeXml(data.branch?.name || data.branchId)} (${escapeXml(data.branchId)}) | Ca làm việc: #${data.shift.id}</Data></Cell>
   </Row>
   <Row ss:Height="18">
    <Cell ss:StyleID="Subtitle"><Data ss:Type="String">Người lập báo cáo: ${escapeXml(data.exporterName)} (${escapeXml(data.exporterRole)}) | Thời điểm xuất: ${escapeXml(data.reportDate)}</Data></Cell>
   </Row>
   <Row ss:Height="12"/>
   <Row ss:Height="22">
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Chỉ tiêu Tài chính</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Giá trị (VND)</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Diễn giải / Nguồn dữ liệu</Data></Cell>
   </Row>
   <Row ss:Height="20">
    <Cell ss:StyleID="CellText"><Data ss:Type="String">1. Tổng doanh thu đã thu</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${data.totalRevenue}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">Tổng cộng từ ${data.paidOrdersCount} đơn hàng đã thanh toán</Data></Cell>
   </Row>
   <Row ss:Height="20">
    <Cell ss:StyleID="CellText"><Data ss:Type="String">2. Tổng chi phí nhập kho (PhieuNhapKho.tongChiPhi)</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${Math.round(data.totalCost)}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">Tổng hợp từ ${data.importVouchers.length} phiếu nhập kho (Số lượng × Giá nhập lô)</Data></Cell>
   </Row>
   <Row ss:Height="22">
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String">3. Lợi nhuận gộp thực tế (1 - 2)</Data></Cell>
    <Cell ss:StyleID="CellCurrencyBold"><Data ss:Type="Number">${Math.round(data.grossProfit)}</Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String">Tỷ suất lợi nhuận gộp: ${data.grossProfitMargin}%</Data></Cell>
   </Row>
   <Row ss:Height="20">
    <Cell ss:StyleID="CellText"><Data ss:Type="String">4. Giá trị trung bình mỗi đơn (AOV)</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${data.averageOrderValue}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">Doanh thu trung bình / đơn hàng đã thu</Data></Cell>
   </Row>
   <Row ss:Height="16"/>
   <Row ss:Height="22">
    <Cell ss:StyleID="SectionHeader"><Data ss:Type="String">CƠ CẤU DOANH THU THEO NHÓM SẢN PHẨM</Data></Cell>
   </Row>
   <Row ss:Height="22">
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Nhóm sản phẩm</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Doanh thu (VND)</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Tỷ trọng (%)</Data></Cell>
   </Row>
   ${data.categorySales
     .map((cat) => {
       const pct =
         data.totalRevenue > 0 ? Math.round((cat.value / data.totalRevenue) * 100) : 0;
       return `<Row ss:Height="20">
    <Cell ss:StyleID="CellText"><Data ss:Type="String">${escapeXml(cat.name)}</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${cat.value}</Data></Cell>
    <Cell ss:StyleID="CellCenter"><Data ss:Type="String">${pct}%</Data></Cell>
   </Row>`;
     })
     .join('\n   ')}
  </Table>
 </Worksheet>

 <!-- SHEET 2: DOANH THU THEO SẢN PHẨM -->
 <Worksheet ss:Name="2_Doanh_Thu_San_Pham">
  <Table>
   <Column ss:Width="50"/>
   <Column ss:Width="220"/>
   <Column ss:Width="110"/>
   <Column ss:Width="150"/>
   <Row ss:Height="24">
    <Cell ss:StyleID="Title"><Data ss:Type="String">THỐNG KÊ DOANH THU THEO MÓN (${escapeXml(data.branchId)})</Data></Cell>
   </Row>
   <Row ss:Height="12"/>
   <Row ss:Height="22">
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">STT</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Tên món</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Số lượng bán</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Doanh thu (VND)</Data></Cell>
   </Row>
   ${data.topProducts
     .map(
       (prod, idx) => `<Row ss:Height="20">
    <Cell ss:StyleID="CellCenter"><Data ss:Type="Number">${idx + 1}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">${escapeXml(prod.name)}</Data></Cell>
    <Cell ss:StyleID="CellCenter"><Data ss:Type="Number">${prod.quantity}</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${prod.revenue}</Data></Cell>
   </Row>`
     )
     .join('\n   ')}
  </Table>
 </Worksheet>

 <!-- SHEET 3: DANH SÁCH ĐƠN HÀNG ĐÃ THU -->
 <Worksheet ss:Name="3_Chi_Tiet_Don_Hang">
  <Table>
   <Column ss:Width="90"/>
   <Column ss:Width="90"/>
   <Column ss:Width="100"/>
   <Column ss:Width="260"/>
   <Column ss:Width="130"/>
   <Column ss:Width="120"/>
   <Column ss:Width="130"/>
   <Row ss:Height="24">
    <Cell ss:StyleID="Title"><Data ss:Type="String">BẢNG KÊ CHI TIẾT ĐƠN HÀNG ĐÃ THANH TOÁN (${escapeXml(data.branchId)})</Data></Cell>
   </Row>
   <Row ss:Height="12"/>
   <Row ss:Height="22">
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Mã Đơn</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Giờ tạo</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Hình thức</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Chi tiết món</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Phương thức TT</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Giảm giá (VND)</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Thực thu (VND)</Data></Cell>
   </Row>
   ${paidOrders
     .map((o) => {
       const itemsDesc = o.lines
         .map((l) => `${l.productName} (${l.size}) x${l.quantity}`)
         .join(', ');
       return `<Row ss:Height="20">
    <Cell ss:StyleID="CellCenter"><Data ss:Type="String">${escapeXml(o.id)}</Data></Cell>
    <Cell ss:StyleID="CellCenter"><Data ss:Type="String">${escapeXml(o.createdAt)}</Data></Cell>
    <Cell ss:StyleID="CellCenter"><Data ss:Type="String">${escapeXml(o.type)}${o.tableNumber ? ` (Bàn ${o.tableNumber})` : ''}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">${escapeXml(itemsDesc)}</Data></Cell>
    <Cell ss:StyleID="CellCenter"><Data ss:Type="String">${escapeXml(o.paymentMethod)}</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${o.discount || 0}</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${o.total}</Data></Cell>
   </Row>`;
     })
     .join('\n   ')}
   <Row ss:Height="22">
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String">TỔNG CỘNG</Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String">${paidOrders.length} đơn đã thanh toán</Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="CellCurrencyBold"><Data ss:Type="Number">${paidOrders.reduce((s, o) => s + (o.discount || 0), 0)}</Data></Cell>
    <Cell ss:StyleID="CellCurrencyBold"><Data ss:Type="Number">${data.totalRevenue}</Data></Cell>
   </Row>
  </Table>
 </Worksheet>

 <!-- SHEET 4: BẢNG KÊ PHIẾU NHẬP KHO -->
 <Worksheet ss:Name="4_Phieu_Nhap_Kho">
  <Table>
   <Column ss:Width="90"/>
   <Column ss:Width="120"/>
   <Column ss:Width="170"/>
   <Column ss:Width="130"/>
   <Column ss:Width="280"/>
   <Column ss:Width="150"/>
   <Row ss:Height="24">
    <Cell ss:StyleID="Title"><Data ss:Type="String">BẢNG KÊ CHI PHÍ PHIẾU NHẬP KHO (PhieuNhapKho.tongChiPhi)</Data></Cell>
   </Row>
   <Row ss:Height="12"/>
   <Row ss:Height="22">
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Mã Phiếu</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Ngày &amp; Giờ</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Nhà cung cấp</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Người thực hiện</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Diễn giải lô nhập</Data></Cell>
    <Cell ss:StyleID="TableHeader"><Data ss:Type="String">Tổng chi phí (VND)</Data></Cell>
   </Row>
   ${data.importVouchers
     .map(
       (v) => `<Row ss:Height="20">
    <Cell ss:StyleID="CellCenter"><Data ss:Type="String">${escapeXml(v.id)}</Data></Cell>
    <Cell ss:StyleID="CellCenter"><Data ss:Type="String">${escapeXml(`${v.date} ${v.timestamp}`)}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">${escapeXml(v.supplierName || 'Nhà cung cấp')}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">${escapeXml(v.performer)}</Data></Cell>
    <Cell ss:StyleID="CellText"><Data ss:Type="String">${escapeXml(v.reason || '')}</Data></Cell>
    <Cell ss:StyleID="CellCurrency"><Data ss:Type="Number">${Math.round(v.tongChiPhi ?? 0)}</Data></Cell>
   </Row>`
     )
     .join('\n   ')}
   <Row ss:Height="22">
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String">TỔNG CHI PHÍ</Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String"></Data></Cell>
    <Cell ss:StyleID="CellBoldLabel"><Data ss:Type="String">${data.importVouchers.length} phiếu nhập kho</Data></Cell>
    <Cell ss:StyleID="CellCurrencyBold"><Data ss:Type="Number">${Math.round(data.totalCost)}</Data></Cell>
   </Row>
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob(['\uFEFF', xmlContent], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateSlug = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `Bao_Cao_Tai_Chinh_Doanh_Thu_${data.branchId}_${dateSlug}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Tạo và tải xuống trực tiếp file PDF chuẩn (.pdf) chứa Báo cáo Doanh thu & Lợi nhuận gộp
 */
export function exportFinancialReportToPdfFile(data: FinancialReportPayload): void {
  const paidOrders = data.orders.filter(
    (o) => o.paymentStatus === 'Đã thanh toán' && o.status !== 'Đã hủy'
  );

  const lines: { text: string; size: number; bold?: boolean; indent?: number }[] = [
    { text: 'NOPITA COFFEE - BAO CAO DOANH THU & TAI CHINH CHI NHANH', size: 14, bold: true },
    {
      text: `Chi nhanh: ${data.branch?.name || data.branchId} (${data.branchId}) | Ca lam viec: #${data.shift.id}`,
      size: 10,
    },
    {
      text: `Nguoi xuat bao cao: ${data.exporterName} (${data.exporterRole}) | Ngay xuat: ${data.reportDate}`,
      size: 10,
    },
    { text: '--------------------------------------------------------------------------------', size: 10 },
    { text: 'I. TONG HOP KET QUA TAI CHINH & LOI NHUAN GOP', size: 12, bold: true },
    {
      text: `1. Tong doanh thu da thu (${data.paidOrdersCount} don): ${data.totalRevenue.toLocaleString('vi-VN')} VND`,
      size: 10,
      indent: 12,
    },
    {
      text: `2. Tong chi phi nhap kho PhieuNhapKho (${data.importVouchers.length} phieu): ${Math.round(data.totalCost).toLocaleString('vi-VN')} VND`,
      size: 10,
      indent: 12,
    },
    {
      text: `3. Loi nhuan gop thuc te (Doanh thu - Chi phi): ${Math.round(data.grossProfit).toLocaleString('vi-VN')} VND (${data.grossProfitMargin}%)`,
      size: 11,
      bold: true,
      indent: 12,
    },
    {
      text: `4. Gia tri trung binh moi don (AOV): ${data.averageOrderValue.toLocaleString('vi-VN')} VND/don`,
      size: 10,
      indent: 12,
    },
    { text: '--------------------------------------------------------------------------------', size: 10 },
    { text: 'II. TOP SAN PHAM BAN CHAY TRONG CA', size: 12, bold: true },
  ];

  if (data.topProducts.length === 0) {
    lines.push({ text: 'Chua phat sinh don hang ban ra trong ca.', size: 10, indent: 12 });
  } else {
    data.topProducts.forEach((p, idx) => {
      lines.push({
        text: `${idx + 1}. ${p.name} - SL: ${p.quantity} ly - Doanh thu: ${p.revenue.toLocaleString('vi-VN')} VND`,
        size: 10,
        indent: 12,
      });
    });
  }

  lines.push({
    text: '--------------------------------------------------------------------------------',
    size: 10,
  });
  lines.push({
    text: 'III. BANG KE PHIEU NHAP KHO (PhieuNhapKho.tongChiPhi)',
    size: 12,
    bold: true,
  });

  if (data.importVouchers.length === 0) {
    lines.push({ text: 'Chua phat sinh phieu nhap kho trong ky bao cao.', size: 10, indent: 12 });
  } else {
    data.importVouchers.slice(0, 10).forEach((v, idx) => {
      lines.push({
        text: `${idx + 1}. [${v.id}] ${v.date} ${v.timestamp} | NCC: ${v.supplierName || 'N/A'} | Chi phi: ${(v.tongChiPhi ?? 0).toLocaleString('vi-VN')} VND`,
        size: 9,
        indent: 12,
      });
    });
  }

  lines.push({
    text: '--------------------------------------------------------------------------------',
    size: 10,
  });
  lines.push({
    text: 'IV. DANH SACH DON HANG DA THANH TOAN GAN NHAT',
    size: 12,
    bold: true,
  });

  if (paidOrders.length === 0) {
    lines.push({ text: 'Chua co don hang da thanh toan.', size: 10, indent: 12 });
  } else {
    paidOrders.slice(0, 12).forEach((o, idx) => {
      lines.push({
        text: `${idx + 1}. Don #${o.id} (${o.createdAt}) - ${o.type}${o.tableNumber ? ` Ban ${o.tableNumber}` : ''} - ${o.paymentMethod}: ${o.total.toLocaleString('vi-VN')} VND`,
        size: 9,
        indent: 12,
      });
    });
  }

  lines.push({
    text: '--------------------------------------------------------------------------------',
    size: 10,
  });
  lines.push({
    text: 'Xac nhan cua Cua hang truong                           Lap bieu / Thu ngan',
    size: 10,
    bold: true,
    indent: 20,
  });

  // Build PDF content stream (A4 Portrait: 595 x 842 pt)
  let y = 795;
  const streamOps: string[] = ['BT'];

  for (const line of lines) {
    if (y < 55) break;
    const x = 45 + (line.indent || 0);
    const fontKey = line.bold ? '/F2' : '/F1';
    streamOps.push(`${fontKey} ${line.size} Tf`);
    streamOps.push(`1 0 0 1 ${x} ${y} Tm`);
    streamOps.push(`(${escapePdfText(line.text)}) Tj`);
    y -= line.size + 7;
  }
  streamOps.push('ET');
  const streamContent = streamOps.join('\n');

  const objects: string[] = [];
  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj');
  objects.push('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj');
  objects.push(
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj'
  );
  objects.push(
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>\nendobj'
  );
  objects.push(
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>\nendobj'
  );
  objects.push(
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj`
  );

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj + '\n';
  }
  const xrefStart = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const blob = new Blob([pdf], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateSlug = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `Bao_Cao_Tai_Chinh_Doanh_Thu_${data.branchId}_${dateSlug}.pdf`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
