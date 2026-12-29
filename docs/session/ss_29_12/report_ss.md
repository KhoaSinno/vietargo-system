VIetargo System:
Thông tin khách hàng: là chủ của trang web <https://vietargo.com/>
Doanh nghiệp than xuất khẩu

Về phần này là tài liệu mà tôi họp và note lại. Cơ bản mục đích của cuộc hợp này sẽ nói về nhu cầu phần mềm và chuyển đổi số của khách. Về phiên họp này bàn về 2 vấn đề. 1 là cái hệ thống tính container có thể cho bản thân và mọi người dùng sử dụng. Thứ 2 là bên admin side để quản lý công và CMS về nghiệp vụ xuất khẩu logistic hàng hóa như tôi mô tả, có rất nhiều cái hỗn tạp. Tương lai cũng có thể tận dụng thêm hàng trái cây xuất khẩu.

Nên về kiến trúc thì chúng ta cứ build trong 1 project all in cả FE BE và thinking về kiến trúc cho gọn nhé. Có thể update lại AGENTS.md và docs\phase_imp\phase_1_core_foundation_db_storage_rbac.md để phù hợp với dự án này. 2 cái file đó là tôi copy từ dự án khác

Tôi sẽ cung cấp cho bạn hiểu nhiều thông tin hơn và bạn có thể yêu cầu:

Có thể đóng nhiều loại hàng, ví dụ 10kg/15kg, bao PP 5kg/10kg/20kg

Thành website luôn nha, có login tài khoản super admin, admin và nhân viên

về tên miền tôi đã có  web wordpress <https://vietargo.com/> . Có thể thêm subdomain và tăng SEO cho trang wordpress đấy

về UI thì lấy tone màu và css và y chang bên  web <https://vietargo.com/>

======================================

INFO:

- Option: than (- 20 cm) vs thường

===
3D cont:
Bổ sung phần xếp vào thì xếp được loại nào và chưa xếp được loại nào thì phải hiển thị: số lượng, kích thước, màu sắc gì đó cụ thể vào

Về container xếp hàng thì thùng để ở trong và bao để ở ngoài

Khi tính toán phải trừ hao trụ của cont: nghĩa là công có 2 cái trụ thẳng xuống ở góc nên sẽ bị hụt hàng khi nhét vào, thì phải tính chính xác khi dùng phần mềm 3D

===
ADMIN:
Bên admin thì có chức năng khởi tạo CONT, khi khởi tạo CONT rồi thì giống như có các thông số Xếp Container. Đây là giai đoạn 1 để chuẩn bị hàng. Sau tầm 2 tháng thì bắt đầu xuất hàng thì lúc này sẽ vào đúng cái công đã nhập để nhập thêm thông tin về hàng và các thông tin xuất. Đặc biệt là kèm theo report cho khách hàng (khách mua hàng trong CONT).
Các fields: Tên logo công ty, thông tin hàng (size, quantity), từng loại hàng

Tiếp theo là report cho sếp xem:
Report này bao gồm: 2 phần, đó là báo cáo bảng số và báo cáo 6 hình ảnh đóng CONT
Về bảng số liệu giống file excel tôi gửi

Về admin bổ sung các module bảng:
Module bảng: Giá vốn tiền hàng gồm fields sau:
Tab "Giá xưởng"

- Tên: ví dụ sản phẩm than đòn thì lại có biến thế đòng và cục. Than đòn có biến thể sì ke. Than cục biến thể pha trộn.
-Nhà cung cấp: cho chọn nhiều ncc (tên ncc, tên hàng)
- Danh mục sản phẩm
- Thuế nhập tay:

Tab "Giá bao bì" (tab này option nếu tick vào thì hiện mặc định là Free nên không hiện)

- Giá bao bì (cái option field, nếu tích vào thì hiển thị textbox để nhập giá)
- Loại: Thùng, bao pp, bao OPP,...
- Số lượng, Đơn giá, Thành tiền
- Thuế nhập tay:

Module bảng: Chi phí nội địa gồm fields sau:
*chú ý: trong excel này đối với các row có ô green thì đó là chi phí hồ sơ, nghĩa là 3 công vẫn phí đó, còn các ô màu còn lại thì nhân số lượng công vào để ra giá trị
các đơn vị sẽ dùng api để chuyển độ tỉ giá từ đô sang vnđ, nghiên cứu api nào dùng uy tín, khi chuyển đổi tỉ giá thì nghiên cứu làm sao cho nó chính xác khi tính và đóng hàng vào tháng sau. Khi tính hiện tại thì giá chỉ đúng với hiện tại mà thôi
Xem ảnh excel + thêm vài row sau:

- Số lượng cont
- Row OF là row hãng vận chuyển (Tên hãng, tên đại lý, giá),
- Địa điểm đóng hàng: Tracking khi chọn
- Giá pop bằng chí phí nội địa + giá tab giá xưởng bên Module bảng: Giá vốn tiền hàng

Làm thêm 1 trang tracking đơn hàng vận chuyển để phục vụ cho khách hàng, tích hợp vào web của chúng ta và hiển thị ở web chúng ta thay vì web của hãng.
===

Cung cấp 6 ảnh chụp CONT
Các danh sách tên hãng vận chuyển
