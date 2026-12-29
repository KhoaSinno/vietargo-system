# Handoff: Bài toán Xây dựng Công cụ Xếp Container & Pallet Tự động 3D (Vietargo)

## 1. Tổng quan bài toán & Mục tiêu

### Bối cảnh
Khách hàng (Vietargo — doanh nghiệp xuất khẩu than) cần xây dựng một công cụ web **tính toán và mô phỏng 3D xếp hàng tự động vào Container và Pallet**, tham chiếu theo công cụ của XNK Academy (`https://xnkacademy.com/cong-cu/xep-container/` và `/cong-cu/xep-pallet/`), nhưng mở rộng để đáp ứng đặc thù hàng than: **đóng thùng carton, đóng bao than (mềm/biến dạng), đóng pallet và xếp rời trực tiếp lên sàn container**.

### Bài toán kinh tế cốt lõi
- **Đặc thù hàng than:** Thường là hàng nhẹ cồng kềnh (**cube-out trước weight-out** — đầy thể tích container trước khi chạm giới hạn tải trọng 26–28 tấn; trừ một số dòng than ép mật độ cao có thể chạm tải).
- Vì cước vận tải biển tính theo **nguyên container**, tối ưu thêm 1–2 tấn/cont giúp tiết kiệm đáng kể chi phí trên mỗi tấn hàng.
- **Vấn đề hiện tại:** Sales và kho thường ước lượng bằng kinh nghiệm hoặc chia thể tích thô trên Excel, dẫn đến 2 rủi ro:
  1. Báo vừa nhưng ra kho đóng bị **dư hàng** (không nhét hết, vỡ kế hoạch giao hàng).
  2. Báo quá an toàn gây **trống container nhiều**, lãng phí cước biển.

---

## 2. Đặc thù nghiệp vụ ngành Than (Thùng, Bao & Pallet)

Hệ thống cần xử lý 3 hình thức đóng gói/xếp hàng và các ràng buộc thực tế ngoài kho:

### A. Thùng carton (5–7 lớp)
- Hình hộp cứng, kích thước phủ bì cố định, dễ tính toán hình học 3D.
- **Ràng buộc chính:**
  - Quy tắc xoay: *Đứng thẳng* (chỉ xoay ngang 90°, giữ mặt trên *This Way Up*), *Lật được* (xoay 6 hướng), hoặc *Cố định* (1 chiều).
  - Giới hạn **số lớp chồng tối đa** để tránh móp/bẹp thùng tầng đáy (đặc biệt khi gặp độ ẩm cao ngoài biển).

### B. Bao than (Bao PP dệt, bao giấy Kraft 3–20 kg, hoặc bao Jumbo) — *Điểm khó cốt lõi*
Khác với thùng carton cứng, bao than là vật thể **biến dạng (deformable)**, gây sai số lớn nếu tính như hình hộp tĩnh:
1. **Xẹp / Thụng chiều cao (Vertical Compression & Settling):** Khi chồng nhiều lớp (10–15 lớp), các lớp dưới bị nén lại → chiều cao thực tế nhỏ hơn tổng chiều cao từng bao rời (thường giảm **5%–15%** tùy kích cỡ cục than và độ căng khi đóng bao).
2. **Phình chiều ngang (Lateral Bulging):** Khi bị đè xẹp xuống, bao bè ngang ra **1–3 cm**, ăn vào khe hở và ép vào vách container.
3. **Kiểu xếp thực tế:** Công nhân ngoài kho ít xếp bao thẳng cột (dễ đổ), mà thường xếp **so le khóa mạch (kiểu xây tường gạch / interlocking)** hoặc xếp gối đầu.

### C. Đóng Pallet & Xếp rời trực tiếp (Floor-loaded)
- Hỗ trợ cả 2 phương án cho cả thùng và bao:
  - **Xếp trực tiếp lên sàn container (floor-loaded)**.
  - **Xếp hàng lên Pallet trước**, sau đó xếp các kiện Pallet vào container (cần quan tâm kích thước chuẩn pallet, chiều cao tối đa mỗi pallet, có chồng 2 tầng pallet hay không, và hàng bao có được phình nhẹ ra ngoài mép pallet hay không).

### D. Kịch bản ghép hỗn hợp (Mixed Load: Thùng + Bao trong cùng 1 container)
- **Nguyên tắc chịu lực:** Không đặt thùng carton cứng lên trên lớp bao mềm (vì bao lún không đều gây nghiêng, đổ cột thùng).
- **Tận dụng khoảng trống:** Bao mềm có thể xếp ở lớp trên cùng sát trần container (nơi không đủ chiều cao nhét thêm 1 lớp thùng) hoặc tách thành từng khoang riêng (khoang trong / khoang ngoài).

### E. Ràng buộc an toàn hàng than & vận tải biển
- Chừa khoảng trống phía trần (thoát khí/ẩm) nếu có yêu cầu.
- Chừa khoảng trống phía cửa để chèn **túi khí (dunnage bag)** hoặc **thanh gỗ nẹp** chống đổ hàng khi mở cửa container.
- Giới hạn tải trọng tối đa (payload) theo vỏ container, hãng tàu hoặc quy định tải trọng trục/cảng đến.

---

## 3. Phân tích sản phẩm tham chiếu (`xnkacademy.com/cong-cu/xep-container/`)

Bản mẫu của XNK Academy là chuẩn rất tốt về UX và tư duy nghiệp vụ thực chiến (không chỉ xếp cho đẹp trên giấy mà còn kiểm tra theo chuẩn **CTU Code**).

### A. Chức năng đầu vào (Inputs)
- **Đơn vị đo:** `mm` / `cm` (tự quy đổi).
- **Danh sách mã hàng (đa SKU):** Tên mã, `Dài × Rộng × Cao` (phủ bì), Số lượng, Kg/kiện, Cách đặt (*Đứng thẳng / Lật được / Cố định*), Chồng tối đa (lớp).
- **Chọn Container:**
  - *Tự động*: Máy chọn tổ hợp ít cont nhất trong các loại được tick (`20' DC`, `40' DC`, `40' HC`, `45' HC`).
  - *Thủ công*: Người dùng tự nhập số lượng từng loại cont.
- **Cấu hình Nâng cao:**
  - Chiến lược chia hàng đa cont: *Nhồi đầy (ít cont nhất)* / *Cont đầu đủ mã* (nhập tay hoặc máy tự chia tỷ lệ) / *Cont nào cũng đủ bộ*.
  - Dung sai thực tế: Khe giữa 2 thùng ngang (mặc định `4 mm`), khe khi chồng lớp (`0 mm`), chừa trống phía cửa (`0 mm`), chồng tối đa chung, ngưỡng lấp đầy tin cậy (mặc định `85%`).
  - Ràng buộc hình học & tải trọng vỏ cont:
    - Kiểm tra tải trọng tối đa (payload).
    - **Chừa cục gù góc trên phía cửa (corner castings)**.
    - **Chừa khung cửa (door frame)** vì cửa cont hẹp và thấp hơn lòng cont.

### B. Chức năng đầu ra & Hệ thống cảnh báo (CTU Code)
1. **Kết luận tổng quan & Phương án an toàn:**
   - Hiển thị tỷ lệ lấp đầy (%), tổng trọng lượng (tấn), thể tích hàng (m³), sức chứa cont (m³), thể tích còn trống (m³).
   - Tự động đề xuất **"Phương án chắc ăn, nên chào khách"** nếu phương án tối ưu quá sát nút.
2. **Kiểm tra an toàn & Cảnh báo thực chiến ("Cần coi trước khi hứa với khách"):**
   - **Lệch trọng tâm (CoG):** Tỷ lệ phân bổ tải dọc (trước/sau) và ngang (trái/phải).
   - **Trọng tâm cao:** Cảnh báo nếu trọng tâm cao hơn 50% chiều cao lòng cont *(CTU Code, phụ lục 7, điều 1.11)*.
   - **Vượt ngưỡng lấp đầy thực tế (>85–90%):** Cảnh báo công nhân ngoài kho khó xếp khít như máy.
   - **Khoảng trống ngang/dọc lớn (Voids):** Kiểm tra tổng khe hở ngang *(CTU Code, phụ lục 7, điều 5.3 khuyến cáo ≤ 15 cm)* để nhắc chèn túi khí/gỗ.
   - **Khoảng hở sát cửa quá nhỏ:** Không đủ chỗ chèn thanh chắn, mở cửa dễ đổ hàng.
   - **Lỗi vật lý:** Kiện không qua nổi khung cửa, kiện treo lơ lửng không có đáy đỡ, vượt payload.
   - **Tối ưu cước:** Cảnh báo cont cuối trống nhiều m³, gợi ý nhét thêm hoặc đổi loại cont.
3. **Trực quan hóa 3D ("Nhìn thử trong cont"):**
   - Chuyển tab giữa các cont (`Cont 1`, `Cont 2`...).
   - Xoay/zoom tự do (`OrbitControls`) + 4 góc nhìn nhanh: *Nghiêng*, *Từ hông*, *Từ cửa vô*, *Từ trên*.
   - **Mô phỏng thứ tự xếp (Playback Animation):** Nút *Chạy* + thanh trượt tiến độ (`đã xếp X / Y kiện`) mô phỏng xếp từng vách từ trong ra cửa.
   - Nhãn cảnh báo trực tiếp trên khung 3D (vd: khoảng hở cửa quá sát).
4. **Sơ đồ 2D kỹ thuật & Phiếu xếp hàng (Loading Sheet):**
   - 3 hình chiếu 2D (*Từ trên xuống*, *Từ hông*, *Từ cửa vào* — có vẽ rõ 2 cục gù góc trên).
   - **Bảng "Phiếu xếp: khối nào nằm ở đâu":** Gom theo khối (block) để công nhân dễ thi công (mã hàng, hướng xoay, kích thước sau xoay, số kiện/cột, số cột, theo chiều dài, theo bề ngang, tổng kiện, khoảng cách từ vách trong).
5. **Hỗ trợ Sales:**
   - Bảng *"Cont cuối còn trống X m³, nhét thêm được gì?"* (tính riêng cho từng mã hàng).
   - Bảng *"Nếu chỉ đi một loại cont"* (so sánh `20' DC`, `40' DC`, `40' HC`, `45' HC`).

### C. Kiến trúc kỹ thuật của bản mẫu XNK Academy
- **100% Client-side:** Build bằng Astro, không cần server tính toán.
- **Web Worker (`may.worker.js`, ~35 KB pure JS):** Chạy thuật toán xếp hàng dạng **Block/Wall-building** (xếp theo khối/vách từ trong ra cửa để công nhân thực sự làm theo được) trên luồng nền, tránh treo UI.
- **Đồ họa 3D:** Three.js (`PerspectiveCamera`, `OrthographicCamera`, `OrbitControls`).
- **Đồ họa 2D:** SVG (nhẹ, sắc nét khi zoom/in).

### D. Thông số lòng Container tiêu chuẩn đang dùng

| Loại container | Lòng: Dài × Rộng × Cao (mm) | Cửa: Rộng × Cao (mm) | Tải hàng tối đa (kg) |
| --- | --- | --- | --- |
| 20' thường (20' DC) | 5.898 × 2.352 × 2.393 | 2.340 × 2.280 | 28.200 |
| 40' thường (40' DC) | 12.032 × 2.352 × 2.393 | 2.340 × 2.280 | 28.800 |
| 40' cao (40' HC) | 12.032 × 2.352 × 2.698 | 2.340 × 2.585 | 28.600 |
| 45' cao (45' HC) | 13.556 × 2.352 × 2.698 | 2.340 × 2.585 | 27.600 |

---

## 4. Hướng giải quyết kỹ thuật đề xuất cho Vietargo

### A. Cách xử lý bài toán "Bao than bị thụng / sai số" trong phần mềm
Không nên mô phỏng vật lý hạt (DEM/FEM) vì quá nặng và khó chính xác tuyệt đối theo từng lô than. Nên áp dụng **3 cơ chế thực dụng**:
1. **Mô hình hệ số nén & phình (Compression & Bulge Factor):**
   - Mỗi quy cách bao cho phép cấu hình thêm: **tỷ lệ nén chiều cao (%)** khi chồng lớp (hoặc chiều cao hiệu dụng theo số tầng) và **độ phình ngang (mm)**.
   - Hỗ trợ chế độ xếp **khóa mạch so le (interlocking)** bên cạnh xếp thẳng cột.
2. **Thư viện quy cách đã hiệu chuẩn (SKU Library / Calibration):**
   - Lưu sẵn các mã bao/thùng/pallet quen dùng của Vietargo (bao 5kg, 10kg, 15kg, 20kg, thùng 10kg...) kèm thông số nén đã đo thực tế tại kho để Sales chọn nhanh mà không phải nhập lại kích thước.
3. **Hiển thị biên độ an toàn (Min – Max):**
   - Với thùng carton: chốt số chính xác.
   - Với bao than: hiển thị 2 ngưỡng tham khảo (*Phương án chắc ăn / không ép* vs *Phương án ép khít có độ nén*) kèm sai số dự kiến (±3–5%).

### B. Kiến trúc hệ thống đề xuất
- **Solver (Engine xếp hàng):** Tách thành module độc lập chạy trong **Web Worker** (TypeScript; có thể cân nhắc Rust/WASM nếu sau này tối ưu đa ràng buộc phức tạp), gồm 2 tầng:
  1. *Pallet Packing Engine:* Xếp thùng/bao lên pallet (có tính nén bao, khóa mạch, giới hạn chiều cao & tải trọng pallet).
  2. *Container Packing Engine:* Xếp thùng, bao rời, và/hoặc pallet vào container (Block/Wall-building + quy tắc không đặt thùng cứng trên bao mềm + kiểm tra CTU Code, CoG, door frame, corner castings).
- **3D Visualization:** **Three.js** (hoặc `@react-three/fiber`), dùng `InstancedMesh` để render mượt hàng nghìn thùng/bao trên cả máy tính lẫn mobile/tablet, có animation từng bước và hiển thị tâm trọng lực (CoG).
- **2D & Xuất báo cáo:** Render hình chiếu 2D bằng **SVG** và hỗ trợ xuất **PDF Loading Plan** (sơ đồ 3D/2D + bảng kê từng khối) / Import Excel nếu khách yêu cầu.
- **Backend / Lưu trữ (Tùy theo scope chốt với khách):**
  - Nếu chỉ làm công cụ tính nhanh: 100% Client-side (lưu preset SKU ở `localStorage`).
  - Nếu cần lưu lịch sử đơn hàng, dùng chung thư viện SKU toàn công ty, phân quyền Sales/Kho: cần Backend + Database.

---

## 5. Các đầu mục cần chốt với khách hàng (Open Questions)

Trước khi chốt thiết kế chi tiết và ước lượng effort, cần làm rõ các nhóm câu hỏi sau với khách hàng:

1. **Quy trình đóng hàng thực tế tại kho:**
   - Các loại than hiện có đều đóng được cả thùng, bao, pallet và xếp trực tiếp lên cont hay có ngoại lệ?
   - Loại container hay đi nhất (`20' DC`, `40' DC`, `40' HC`)?
   - Cách tính hiện tại (Excel/kinh nghiệm) đang lệch khoảng bao nhiêu %?
2. **Quy cách Thùng, Bao & Pallet (chốt luật thuật toán):**
   - Số lượng quy cách thùng/bao phổ biến (5kg, 10kg, 15kg, 20kg...)?
   - Độ thụng/xẹp thực tế của bao than: chồng tối đa mấy lớp, một chồng 10 bao thực tế thấp đi bao nhiêu cm so với tổng chiều cao đo rời?
   - Kiểu xếp bao tại kho: thẳng cột, nằm ngang so le (khóa mạch), hay xếp đứng?
   - Quy định đè nặng/chồng lớp: thùng carton chồng tối đa mấy lớp? Bao có được đặt lên trên thùng carton hay bắt buộc tách riêng khu vực?
   - Quy cách Pallet (nếu đóng pallet): kích thước chuẩn (1100×1100, 1200×1000, Euro 1200×800...), chiều cao tối đa 1 pallet, có chồng 2 tầng pallet không, bao có được lòi mép pallet không?
3. **Kịch bản ghép hàng & Ràng buộc:**
   - Có thường ghép **vừa thùng vừa bao** trong cùng 1 cont không?
   - Có bắt buộc chừa khoảng trống trên trần (thoát khí/ẩm) hoặc phía cửa (chèn túi khí/thanh gỗ) không?
   - Giới hạn tải trọng tối đa (tấn/cont) theo hãng tàu hoặc cảng đến?
4. **Mục đích sử dụng, UX & Phạm vi hệ thống:**
   - Đối tượng chính: Sales báo giá nhanh, Kho dùng sơ đồ 3D để đóng hàng, hay cả hai?
   - Mức độ tương tác 3D: chỉ cần tự động tính + xoay xem + chạy mô phỏng từng bước, hay cần **kéo-thả chỉnh sửa thủ công** trên 3D?
   - Có cần: Import Excel, Xuất PDF Loading Plan, Lưu thư viện SKU, Lưu lịch sử đơn hàng + Đăng nhập?
   - Thiết bị sử dụng: chỉ máy tính văn phòng hay cần tối ưu cho điện thoại/iPad ngoài kho?
   - Tiến độ mong muốn cho bản MVP và thứ tự ưu tiên (Thùng + Pallet trước hay Bao than trước)?
5. **Dữ liệu kiểm chuẩn thực tế (Ground Truth):**
   - Xin **ảnh chụp thực tế** lúc kho đang đóng cont (xếp nửa cont & lúc đầy cửa) + **1–2 file Packing List** của các lô hàng cũ (thuần thùng, thuần bao, lô ghép) để đối chiếu và hiệu chuẩn thuật toán.
