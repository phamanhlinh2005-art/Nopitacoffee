import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MermaidViewer } from './MermaidViewer';
import { GitBranch, Activity, Layers, ArrowRightLeft, Maximize2, Minimize2 } from 'lucide-react';

export const DiagramsScreen: React.FC = () => {
  const [selectedDiagram, setSelectedDiagram] = useState<'state' | 'sequence' | 'activity' | 'class'>('state');
  const [isFullScreen, setIsFullScreen] = useState(false);

  // Diagram 1: State Machine
  const stateChart = `stateDiagram-v2
  direction LR
  [*] --> Mới: Gửi đơn hợp lệ (POS / Khách QR)\\nHệ thống Giữ nguyên liệu (GiuNguyenLieu)
  Mới --> ĐangPhaChế: Barista bấm "Bắt đầu pha"
  ĐangPhaChế --> SẵnSàng: Barista bấm "Xong"\\n(Tự động trừ kho FEFO & sinh phiếu XK)
  SẵnSàng --> HoànTất: Phục vụ bấm "Trả món"\\n(Bàn trở về Trống nếu đã TT)
  
  Mới --> ĐãHủy: Hủy đơn chưa pha (Giải phóng nguyên liệu giữ)
  ĐangPhaChế --> ĐãHủy: Hủy đơn đang pha (Ghi nhận hao hụt kho)
  SẵnSàng --> ĐãHủy: Cửa hàng trưởng duyệt hủy đơn đã pha
  
  HoànTất --> [*]
  ĐãHủy --> [*]`;

  // Diagram 2: Sequence Diagram for FEFO Inventory Deduction
  const sequenceChart = `sequenceDiagram
  autonumber
  actor Barista as 👨‍🍳 Pha chế (KDS)
  participant KDS as 🖥️ Màn hình KDS
  participant Store as ⚡ Zustand Store
  participant Giu as 📦 GiuNguyenLieu
  participant Lot as 🏷️ LoNguyenLieu (FEFO)
  participant Voucher as 📑 PhieuXuatKho (XK)
  actor Waiter as 🤵 Phục vụ bàn

  Barista->>KDS: Bấm nút "Xong" (Hoàn thành pha chế)
  KDS->>Store: completeBrewingOrder(orderId)
  Note over Store: Kiểm tra chống trừ đúp (1 Giao dịch duy nhất)
  Store->>Giu: Cập nhật 'Đang giữ' -> 'Đã trừ'
  Store->>Lot: Trừ kho thực tế theo hạn dùng (Lô hết hạn trước trừ trước)
  Store->>Voucher: Lập phiếu XK (Xuất theo công thức)
  Store->>Store: Cập nhật Order.status = 'Sẵn sàng'
  Store-->>KDS: Chuông báo Ding-dong & Đổi trạng thái thẻ đơn
  Store-->>Waiter: Thông báo "Bàn X – Món sẵn sàng trả" (Toast + Huy hiệu)`;

  // Diagram 3: Overall Activity Diagram
  const activityChart = `flowchart TD
  Start([Khách hàng đến quán / Quét mã QR]) --> SelectMenu[Chọn món, Size S/M/L, Đường/Đá, Topping]
  SelectMenu --> CheckStock{Kiểm tra tồn khả dụng\\ntheo công thức?}
  CheckStock -- Thiếu nguyên liệu --> DisableItem[Làm mờ món / Báo hết hàng cho khách]
  DisableItem --> SelectMenu
  CheckStock -- Đủ nguyên liệu --> SubmitOrder[Xác nhận gửi đơn]
  SubmitOrder --> HoldStock[Ghi nhận GiuNguyenLieu\\nTồn khả dụng giảm]
  HoldStock --> KDSReceive[Đơn đẩy tự động lên KDS Barista]
  KDSReceive --> BrewStart[Barista bấm 'Bắt đầu pha']
  BrewStart --> BrewDone[Barista bấm 'Xong']
  BrewDone --> AutoDeduct[Tự động trừ kho FEFO\\nSinh phiếu xuất XK]
  AutoDeduct --> ReadyNotify[Báo Phục vụ: Món sẵn sàng]
  ReadyNotify --> Deliver[Phục vụ bưng nước & bấm 'Trả món']
  Deliver --> PaymentCheck{Đã thanh toán?}
  PaymentCheck -- Chưa --> PayAtCashier[Thu ngân thu tiền mặt / QR / Thẻ]
  PayAtCashier --> CompleteOrder[Hoàn tất đơn & Trả bàn Trống]
  PaymentCheck -- Rồi --> CompleteOrder
  CompleteOrder --> End([Kết thúc phục vụ])`;

  // Diagram 4: Class Diagram (33 CRC Entity Classes)
  const classChart = `classDiagram
  direction TB
  class DonHang {
    +String maDon
    +Number soBan
    +String loaiDon
    +Number tongTien
    +OrderStatus trangThai
    +PaymentStatus trangThaiThanhToan
    +taoDon()
    +huyDon()
  }
  class ChiTietDonHang {
    +String maMon
    +CupSize size
    +Number duong
    +Number da
    +String[] toppings
    +Number donGia
    +Number soLuong
  }
  class Mon {
    +String maMon
    +String tenMon
    +String nhomMon
    +Object giaTheoSize
    +Boolean dangBan
  }
  class CongThuc {
    +String maMon
    +Map~Size, RecipeItem[]~ dinhMuc
  }
  class NguyenLieu {
    +String maNL
    +String tenNL
    +String donVi
    +Number tonThucTe
    +Number dinhMucToiThieu
    +Number giaVon
  }
  class LoNguyenLieu {
    +String maLo
    +String maNL
    +Number soLuongBanDau
    +Number soLuongConLai
    +Date ngayNhap
    +Date hanSuDung
  }
  class GiuNguyenLieu {
    +String maGiu
    +String maDon
    +String maNL
    +Number soLuong
    +String trangThai
  }
  class PhieuKho {
    +String maPhieu
    +String loaiPhieu
    +DateTime thoiGian
    +String nguoiThucHien
    +Number tongChiPhi
    +String lyDo
  }
  class CaLamViec {
    +Number maCa
    +DateTime gioMoCa
    +DateTime gioDongCa
    +Number tienDauCa
    +Number tienThucTe
    +Number chenhLech
  }
  class NhanVien {
    +String maNV
    +String tenDangNhap
    +Role vaiTro
    +Boolean biKhoa
  }
  class KhachHang {
    +String soDienThoai
    +String hoTen
    +String hangThanhVien
    +Number diemTichLuy
  }
  class KhuyenMai {
    +String maVoucher
    +String loaiGiam
    +Number giaTri
    +Number donToiThieu
  }
  class YeuCauPheDuyet {
    +String maYC
    +String loaiYC
    +String noiDung
    +String trangThai
  }

  DonHang "1" *-- "many" ChiTietDonHang : chứa
  ChiTietDonHang --> Mon : tham chiếu
  Mon "1" *-- "1" CongThuc : có
  CongThuc --> NguyenLieu : sử dụng
  NguyenLieu "1" *-- "many" LoNguyenLieu : lưu trữ theo lô
  DonHang ..> GiuNguyenLieu : giữ trước
  GiuNguyenLieu --> NguyenLieu : tham chiếu
  PhieuKho --> LoNguyenLieu : trừ theo FEFO
  DonHang ..> PhieuKho : sinh phiếu XK
  CaLamViec "1" o-- "many" DonHang : ghi nhận
  NhanVien --> CaLamViec : quản lý ca
  KhachHang --> DonHang : tích điểm / dùng điểm
  KhuyenMai --> DonHang : áp dụng mã
  DonHang ..> YeuCauPheDuyet : xin duyệt hủy/hoàn`;

  return (
    <div className={`space-y-6 ${isFullScreen ? 'fixed inset-0 z-50 bg-[#f2ebe4] dark:bg-stone-900 p-6 overflow-y-auto' : ''}`}>
      {/* Header */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl p-4 shadow-sm border border-stone-200 dark:border-stone-700 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#7d6254]/15 dark:bg-[#7d6254]/30 flex items-center justify-center text-[#7d6254] dark:text-[#c4a482]">
            <GitBranch size={22} />
          </div>
          <div>
            <h2 className="text-xl font-bold font-heading text-stone-900 dark:text-stone-100">
              Sơ đồ Nghiệp vụ & Kiến trúc Hệ thống
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Biểu đồ trạng thái đơn hàng, tuần tự trừ kho FEFO, hoạt động tổng thể và 33 lớp thực thể CRC
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Switch diagram buttons */}
          <div className="flex items-center bg-stone-100 dark:bg-stone-900/60 p-1 rounded-xl">
            <button
              onClick={() => setSelectedDiagram('state')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                selectedDiagram === 'state' ? 'bg-[#7d6254] text-white shadow' : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              Trạng thái đơn (State)
            </button>
            <button
              onClick={() => setSelectedDiagram('sequence')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                selectedDiagram === 'sequence' ? 'bg-[#7d6254] text-white shadow' : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              Trừ kho FEFO (Sequence)
            </button>
            <button
              onClick={() => setSelectedDiagram('activity')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                selectedDiagram === 'activity' ? 'bg-[#7d6254] text-white shadow' : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              Hoạt động (Activity)
            </button>
            <button
              onClick={() => setSelectedDiagram('class')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                selectedDiagram === 'class' ? 'bg-[#7d6254] text-white shadow' : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              33 Lớp CRC (Class)
            </button>
          </div>

          <button
            onClick={() => setIsFullScreen(!isFullScreen)}
            className="p-2 rounded-xl bg-stone-100 dark:bg-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-200"
            title={isFullScreen ? 'Thu nhỏ' : 'Toàn màn hình'}
          >
            {isFullScreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </div>

      {/* Main Diagram Viewer Box */}
      <div className="bg-white dark:bg-stone-800 rounded-2xl p-6 border border-stone-200 dark:border-stone-700 shadow-sm space-y-4">
        <div className="border-b border-stone-200 dark:border-stone-700 pb-3">
          <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base">
            {selectedDiagram === 'state' && '1. Sơ đồ trạng thái Đơn hàng (State Machine Diagram)'}
            {selectedDiagram === 'sequence' && '2. Sơ đồ tuần tự: Trừ kho tự động theo công thức FEFO khi Barista bấm "Xong"'}
            {selectedDiagram === 'activity' && '3. Sơ đồ hoạt động luồng nghiệp vụ chuỗi NOPITA Coffee (Activity Diagram)'}
            {selectedDiagram === 'class' && '4. Sơ đồ lớp miền nghiệp vụ (Class Diagram) - Kiến trúc 33 lớp thực thể CRC'}
          </h3>
          <p className="text-xs text-stone-500 mt-0.5">
            {selectedDiagram === 'state' &&
              'Đơn hàng chuyển mạch liên tục: Mới → Đang pha chế → Sẵn sàng → Hoàn tất. Quản lý giữ và hoàn trả nguyên liệu chặt chẽ.'}
            {selectedDiagram === 'sequence' &&
              'Giao dịch trừ kho duy nhất, sắp xếp các lô theo hạn sử dụng tăng dần (FEFO) và tự sinh phiếu xuất XK.'}
            {selectedDiagram === 'activity' &&
              'Quy trình từ khách gọi món tại bàn, kiểm tra tồn khả dụng, Barista pha chế đến phục vụ và đóng ca.'}
            {selectedDiagram === 'class' &&
              'Mô hình hóa toàn bộ các bảng dữ liệu, mối liên kết aggregation và dependency trong hệ thống.'}
          </p>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={selectedDiagram}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.98 }}
            transition={{ duration: 0.25, ease: 'easeInOut' }}
            className="overflow-x-auto py-4 flex justify-center bg-stone-50/50 dark:bg-stone-900/30 rounded-xl p-4 w-full"
          >
            {selectedDiagram === 'state' && <MermaidViewer chart={stateChart} />}
            {selectedDiagram === 'sequence' && <MermaidViewer chart={sequenceChart} />}
            {selectedDiagram === 'activity' && <MermaidViewer chart={activityChart} />}
            {selectedDiagram === 'class' && <MermaidViewer chart={classChart} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
};
