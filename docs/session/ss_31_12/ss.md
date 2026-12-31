# Tổng hợp nội dung cuộc họp nghiệp vụ VietArgo (31/12/2026)

> **Nguồn:** Đã lọc sạch toàn bộ nội dung ngoài lề (nghe điện thoại chuyển khoản nội bộ, bàn phần cứng AI/LLM local, SEO cũ/Google Maps review, tán gẫu) từ bản ghi âm `docs/session/ss_31_12/audio.mp3` (~2h40p).  
> **Mục tiêu:** Chốt đầy đủ nghiệp vụ **Hợp đồng & Chứng từ (Nội địa / Xuất khẩu)**, **Chi phí & Thuế**, **Kho Bao bì & Chứng từ**, **Phân quyền Kế toán**, **Nhật ký đóng CONT thực tế**, **Xếp Pallet cho mảng trái cây**, và **Tracking / Ngôn ngữ**.

---

## 1. Phân loại Hợp đồng & Quy trình Bộ Chứng từ

Hệ thống tách làm **2 mảng chính**:

### A. Mảng Nội địa (Trong nước — ký hiệu mã `TN`)
- Chia thành **3 nhóm**:
  1. **Dịch vụ** (in ấn, thiết kế, vận chuyển, dịch vụ phụ trợ...).
  2. **Mua hàng hóa** (than, củi, bao bì, nguyên liệu từ lò/xưởng).
  3. **Bán hàng hóa nội địa**.
- **Bộ chứng từ đi kèm:** `Hợp đồng nguyên tắc` (không chốt số tiền cố định) + `Báo giá` + `Biên bản giao hàng` (tính tiền theo từng chuyến thực tế, không theo dõi công nợ chồng chéo).
- **Quy tắc form Hợp đồng nội địa:**
  - Dùng chung 1 form chuẩn, khác hệ mã số theo loại (`TN`...).
  - Khi chọn VietArgo là **Bên Bán** → tự fill thông tin VietArgo vào ô Bên Bán; chọn **Bên Mua** → tự fill vào ô Bên Mua; tự động kéo tên người đại diện xuống khu vực ký.
  - Giữ bố cục đơn giản, ít màu (không dùng header/footer quá đậm) để tiết kiệm mực in.

### B. Mảng Xuất khẩu / Ngoại thương (Tiếng Anh)
- **Trục chứng từ:** `Báo giá (Price Quotation)` → `Hợp đồng ngoại thương (Sales Contract)` → `Hóa đơn tạm tính (Proforma Invoice — PI)` → `Hóa đơn chính thức (Final Commercial Invoice — CI)`.
- **Logic Tiền cọc & Thực nhận (Cực kỳ quan trọng):**
  - `PI` tính theo sản lượng tạm tính (VD: `21.5 tấn` = `$20,000`), tỷ lệ cọc là **tham số linh hoạt** (`%` hoặc số tiền làm tròn) theo từng khách (VD cọc `$10,000`).
  - `CI` chốt theo sản lượng đóng Cont thực tế (VD thực tế đóng được `21.3 tấn` = `$19,000`).
  - **Trường "Tiền cọc thực nhận" trên CI:** Thực tế khách chuyển `$10,000` nhưng quên chịu phí ngân hàng nên về thực tế chỉ còn `$9,990` (thiếu `$10`). Mặc định hệ thống tính theo công thức nhận đủ, nhưng **bắt buộc có nút mở ô nhập tay "Thực nhận"** để tự cộng bù phần thiếu (`$10`) vào số tiền khách phải thanh toán đợt cuối.
- **Định dạng xuất file & Chữ ký:**
  - Xuất **Word (`.docx`)** khi cần chỉnh sửa thêm, và **PDF A4** khi đã chốt chuẩn để in ra ký sống.
  - **Không dùng dấu/chữ ký điện tử** — chừa trống khu vực ký & tự điền tên người đại diện từ danh mục; nhân viên in ra ký sống rồi scan tải ngược lên kho lưu trữ.
- **Hợp đồng Xuất khẩu (`Sales Contract`):**
  - Lấy dữ liệu tự động từ `PI` (cảng đi/đến, tiền cọc, phần còn lại, ngày làm hàng, số ngày thanh toán sau chứng từ). Ít khách đòi ký nhưng vẫn cần in kẹp hồ sơ báo cáo thuế. *(Ưu tiên làm sau khi hoàn thiện bộ Báo giá / PI / CI).*

---

## 2. Quy tắc chi tiết trên Form Báo giá / PI / CI

1. **Đọc số tiền bằng chữ Tiếng Anh (`Say in words`):** Tự động chuyển tổng tiền USD thành chữ (VD: `US Dollars one hundred only`).
2. **Giá trị mặc định khi chưa có thông tin:** Điền sẵn `TBA` (chữ thường, không in đậm); khi có thông tin thì gõ đè lên.
3. **Logic Incoterms 2020 ↔ Cảng đi / Cảng đến / Nơi giao hàng:**
   - **`FOB`:** Bắt buộc nhập `Port of Loading` (VD: `Ho Chi Minh Port`). Dòng điều kiện giá hiển thị `FOB Ho Chi Minh Port`. `Port of Discharge` và `Place of Delivery` để `TBA`.
   - **`CIF`** (có bảo hiểm) và nhóm **`CNF / C&F / CF`** (không bảo hiểm — gộp chung 1 nhóm chọn, tách riêng với `CIF`): Bắt buộc nhập `Port of Loading` + `Port of Discharge` (VD: `Tokyo Port`). Dòng giá hiển thị `CIF Tokyo Port` hoặc `CNF Tokyo Port`.
   - **`DP / DAP`** (giao tận kho khách, khách tự đóng thuế) và **`DDP`** (giao tận kho khách, VietArgo đóng thuế trọn gói): Bắt buộc nhập đủ 3 trường `Port of Loading` + `Port of Discharge` + `Place of Delivery` (VD: `Dookki Store`). Dòng giá hiển thị `DDP Dookki Store` / `DP Dookki Store`.
4. **Thông tin Tài khoản Ngân hàng (trên PI / CI):**
   - Khai báo sẵn nhiều tài khoản ngân hàng công ty (Techcombank, ACB, MB, Vietcombank...) 1 lần trong cấu hình; khi tạo PI/CI chỉ cần chọn dropdown tên ngân hàng là tự đổ đủ thông tin + SWIFT Code.
   - **Không đưa tài khoản cá nhân** vào form chứng từ xuất khẩu (tránh rủi ro thuế).
5. **Notify Party:** Điền sẵn mặc định, cho phép bấm sửa/xóa khi khách yêu cầu ghi công ty logistics của họ.
6. **Danh sách Chứng từ yêu cầu (`Required Documents`):**
   - Có sẵn 6 chứng từ mặc định (B/L, CI, Packing List, C/O, Phyto, Fumi...) + nút thêm nhiều mục **`Khác`** (VD: `Packing Declaration` cho thị trường Úc).
   - **Chỉ tick mục nào mới in mục đó lên file xuất** (ẩn hoàn toàn các mục không chọn để tránh khách đòi thêm).
   - Trình bày gọn dạng **3 cột × 2 hàng** (đánh số `1..6`) để không bị kéo dài đẩy tràn sang trang 2.
7. **Điều kiện thanh toán:** Hỗ trợ chọn **`T/T`** (chuyển khoản ngân hàng theo mốc cọc/sau B/L) hoặc **`L/C`** (tín dụng thư — lưu ý chứng từ L/C phải chuẩn xác tuyệt đối từng dấu chấm phẩy và thời hạn).

---

## 3. Danh mục Khách hàng, Kho đóng hàng & Trạm cân

1. **Bổ sung Danh mục Khách hàng (chung khu vực Danh mục với Nhà cung cấp):**
   - **4 trường bắt buộc (đánh dấu đỏ):** `Tên công ty`, `Địa chỉ`, `Người đại diện`, `Số điện thoại`.
   - **Trường tùy chọn (nhập thì hiện lên form, để trống thì ẩn):** `Email`, `Website`, `MST / Giấy phép kinh doanh / Mã nhập khẩu` (một số nước như Ấn Độ có 3–4 mã số, Úc có ABN — tra Google thủ công, không mua API chính phủ).
   - **Bảo mật dữ liệu khách hàng xuất khẩu:** Chỉ chủ hệ thống (`Super Admin`) được quyền xem tổng thể / xuất (export) danh sách khách hàng.
2. **Kho đóng hàng kèm 2 vị trí Google Maps & Nút Copy:**
   - Mỗi kho lưu **2 link Google Maps**: (1) **Vị trí kho đóng hàng** và (2) **Vị trí trạm cân** (rất cần cho ngành than gáo dừa để chỉ đường tài xế).
   - Thêm **nút Copy nhanh** (text + link) để dán trực tiếp qua Zalo gửi tài xế.

---

## 4. Chỉnh sửa Bảng Chi phí Nội địa & Giá vốn Tiền hàng

1. **Thuế ở Tab Giá vốn tiền hàng (Giá xưởng & Giá bao bì):**
   - Bắt buộc hỗ trợ **2 chế độ: nhập `%` HOẶC nhập số tiền tuyệt đối (VNĐ)** — vì thực tế giá mua thật (VD `21.000 đ/kg`) khác với giá xuất hóa đơn (VD `15.000 đ/kg`), nên tiền thuế tính trên giá hóa đơn sẽ là một con số tuyệt đối.
2. **Sắp xếp lại & Phân nhóm màu Bảng Chi phí Nội địa:**
   - Đưa **`Insurance` (CIF)** lên ngay dưới **`O.F` (Ocean Freight)** và tô **cùng 1 nhóm màu** (nhóm cước biển & bảo hiểm).
   - Toàn bộ **`THC → Fumi + DHL Waybill`** gom thành **1 nhóm màu FOB**.
   - Khi bấm thêm dòng phí mới, chọn nhóm `FOB` hay `CIF` thì tự động gom vào đúng khu vực nhóm đó để tránh nhập trùng và dễ nhìn; có bước Review tổng hợp cuối cùng.
3. **Chỉnh sửa câu chữ nhỏ:**
   - Sửa chính tả `"Sì ke"` → **`"Xì ke"`** (chữ X).
   - Đổi tên Tab 1 `"Tổng quan & Vòng đời"` → **`"Thông tin tổng quan"`**.

---

## 5. Quản lý Tồn kho Bao bì & Kho Chứng từ số hóa (Lưu trên VPS)

1. **Quản lý Tồn kho Bao bì (Thùng carton / Bao PP):**
   - Giải quyết bài toán đặt in bao bì theo **MOQ 5.000 cái** gửi lại xưởng rồi xuất dần theo từng Cont (xưởng thường đếm nhầm).
   - Cần chức năng **Nhập kho – Xuất theo từng Cont – Theo dõi tồn kho** cho bao bì.
2. **Kho Chứng từ số hóa (lưu tập trung trên VPS):**
   - Lưu bản scan Hợp đồng, Báo giá, PI, CI, B/L, Tờ khai, C/O... ngay trên **VPS của công ty** (thay vì để rời rạc trên ổ cứng kế toán).
   - Tìm kiếm nhanh theo: **Tên khách hàng / Nhà cung cấp** (nhanh nhất), **Ngày**, **Số hợp đồng**, **Loại chứng từ**; có nút copy tên/mã từ Danh mục để tìm nhanh.

---

## 6. Phân quyền Kế toán & Cơ chế Duyệt Xóa

- Mở tài khoản cho **Kế toán** (người trực tiếp nhập liệu chứng từ, chi phí, giá vốn):
  - Được quyền **Xem, Thêm và Sửa**.
  - **KHÔNG được xóa trực tiếp dữ liệu.** Muốn hủy/xóa phải **gửi yêu cầu duyệt xóa** để **Sếp (Super Admin) bấm duyệt** mới được xóa (tránh rủi ro nhân sự nghỉ việc phá/xóa dữ liệu).

---

## 7. Nhật ký Đóng hàng thực tế & Báo cáo Đóng Cont (2 trang A4)

1. **Tách biệt Báo cáo Đóng Cont và Báo cáo Chi phí:**
   - Không gộp bảng giá vốn / FOB / CFR vào tờ **Báo cáo Đóng Cont** (tách riêng 2 báo cáo).
   - Báo cáo gửi **Khách nước ngoài** bắt buộc **Tiếng Anh** và **không có giá**.
2. **Quy trình "Nhật ký điện tử đóng CONT" (thay sổ tay ghi từng hàng):**
   - Thông tin chuyến cần nhập ở Tab Đóng hàng: **Ngày giờ đóng, Địa điểm, Nhân viên phụ trách, Số Cont, Số Seal, Biển số xe đầu kéo, Tên & SĐT tài xế**.
   - Ghi nhận sản lượng thực tế **theo từng hàng xếp từ đầu cont (`Hàng 1`) ra đến cửa cont (`Hàng cuối`)**: đóng xong hàng nào, kiểm đếm với đội trưởng bốc xếp rồi nhập số & bấm **Lưu** giữ lại (như sổ cân lúa) để có bằng chứng đối chiếu khi khách nước ngoài khiếu nại thiếu bao.
   - Nhân viên giám sát đóng cont **chỉ thấy phần đóng hàng & chụp ảnh** (không thấy giá vốn), được chỉnh số lượng thực đóng theo từng hàng, không cho xóa ngang.
3. **Bộ ảnh chuẩn 2 giai đoạn — khung dọc `9:16` (chuẩn chụp điện thoại):**
   - **Trước khi đóng cont (4–6 tấm):** Cont trống, sàn cont, số cont, treo bạt (nếu có), seal/phiếu nhận cont.
   - **Sau khi đóng cont (6 tấm)** + ảnh từng loại hàng hóa đóng vào cont.
4. **Bố cục Báo cáo Đóng Cont (2 trang A4):**
   - **Trang 1:** Thông tin chuyến (Ngày giờ, Nhân viên phụ trách, Địa điểm, Loại Cont, Số Cont/Seal, Biển số xe) + Bảng sản lượng theo **Hàng 1 → Hàng N** (cột số lượng & trọng lượng theo từng loại hàng, phân biệt loại hàng bằng **màu sắc đồng bộ**, cột Ghi chú `Đầu cont` / `Cửa cont`, dòng tổng cộng).
   - **Trang 2:** Hình ảnh **Trước khi đóng cont** + **Sau khi đóng cont** (khung dọc `9:16`) + Hình 3D minh họa thứ tự xếp theo màu.

---

## 8. 3D Xếp Container, 3D Xếp Pallet, Ngôn ngữ & Tracking

1. **Xếp Container (hàng than bao):**
   - Do bao than tự nhiên (đước, bạch đàn, xà cừ...) chênh lệch thể tích & độ phình (thường ~`21.2–21.6 tấn` nếu có bạt, ~`26–27 tấn` nếu than vuông/thùng), công cụ 3D Container dùng để trực quan & tích lũy dần dữ liệu thực tế nhằm giảm sai số.
2. **Xếp Pallet (Trọng tâm cho mảng trái cây sấy dẻo / hàng lẻ sắp tới — PHẢI CHÍNH XÁC TUYỆT ĐỐI):**
   - Bổ sung tính năng **gợi ý mua thêm cho chẵn Pallet**: VD khách đặt `40 thùng`, 1 pallet chứa `50 thùng` → hệ thống báo ngay **"Còn thiếu 10 thùng để đủ 1 pallet chẵn"** để sales thương lượng khách chốt tròn pallet.
3. **Ngôn ngữ hệ thống:**
   - Phần công cụ public chỉ cần **Tiếng Việt + Tiếng Anh** (không làm 5–6 ngôn ngữ gây rối hệ thống).
   - Trang Quản trị nội bộ giữ **Tiếng Việt**; chứng từ ngoại thương xuất **Tiếng Anh**.
4. **Hãng tàu, Lịch tàu & Tracking:**
   - Đưa **3 hãng tàu hay đi nhất** lên đầu danh sách mặc định: **Maersk, MSC, Hapag-Lloyd** (ONE chủ yếu đi cont 20 tuyến Trung Quốc, Evergreen chủ yếu thủy sản).
   - **Lịch tàu:** Tạm thời gắn liên kết tham khảo sang **Phaata (`phaata.com`)**.
   - **Tracking trực tiếp từ hãng tàu:** Khách đồng ý mức phí API bên thứ 3 khoảng **`$20–30/tháng`** nếu gom được nhiều hãng và chạy ổn định (kỹ thuật kiểm tra & đề xuất đơn vị cụ thể).

---

## 9. Việc cần khách hàng gửi bổ sung sau cuộc họp

- [ ] Gửi bộ **file mẫu chuẩn** (Hợp đồng nội địa Mua/Bán + Báo giá + Biên bản giao hàng; Báo giá xuất khẩu + PI + CI + Hợp đồng ngoại thương), trong đó **tô vàng** các ô cần phần mềm tự điền và **tô đỏ** các trường bắt buộc.
- [ ] Cung cấp thông tin cố định của VietArgo (các số tài khoản ngân hàng công ty Techcombank/ACB/MB/VCB + SWIFT Code).
