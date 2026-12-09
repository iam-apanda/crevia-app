# Kho Nhà Làm

Quản lý nguyên liệu, thành phẩm, hóa đơn và kế hoạch làm đồ handmade. Chạy trên máy tính (localhost), dùng trên điện thoại qua Wi-Fi, có đăng nhập cho nhóm nhỏ.

**Không cần cài thư viện nào**, chỉ cần Node.js 22.13 trở lên (máy này đang có Node 26).

## Chạy

```powershell
npm start
```

Màn hình sẽ in ra 2 địa chỉ:

- `http://localhost:5173`: mở trên máy tính.
- `http://192.168.x.x:5173`: mở trên điện thoại. Điện thoại phải dùng **cùng Wi-Fi** với máy tính. Nếu Windows hỏi về tường lửa, chọn **Cho phép**. Router có thể cấp địa chỉ khác sau khi khởi động lại, nên mỗi lần chạy hãy xem lại dòng này.

Các tùy chọn:

| Biến môi trường | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `5173` | Cổng chạy |
| `HOST` | `0.0.0.0` | Đặt `127.0.0.1` nếu chỉ dùng trên máy tính, không cho điện thoại truy cập |
| `DATA_DIR` | `./data` | Thư mục lưu database và ảnh |

## Dùng trên điện thoại

- **Thêm vào màn hình chính:** Safari bấm nút Chia sẻ → *Thêm vào MH chính*. Chrome bấm menu ⋮ → *Thêm vào màn hình chính*. App mở toàn màn hình, có biểu tượng riêng. Nếu đã thêm từ trước khi có biểu tượng mới, hãy xóa và thêm lại.
- **Ảnh từ kho ảnh:** mọi ô ảnh đều chọn được ảnh có sẵn trong máy hoặc chụp mới. Ô ảnh hóa đơn có 2 nút riêng: **Chụp ảnh** (mở camera sau) và **Thư viện**. Ảnh được thu nhỏ trên điện thoại trước khi gửi lên.
- **Ảnh không mở được:** app báo lý do và cách khắc phục (file không phải ảnh, file hỏng, ảnh quá 40 MB, ảnh chưa tải xong từ iCloud/Google Photos, ảnh HEIC/HEIF trình duyệt không đọc được). Với ảnh HEIC trên iPhone: *Cài đặt › Camera › Định dạng › Tương thích nhất*.
- **Giới hạn:**
  - Mỗi lần chỉ chọn 1 ảnh.
  - App web chỉ đọc được ảnh bạn tự chọn, không tự đồng bộ cả thư viện ảnh.
  - Android chỉ tạo được lối tắt, không cài như app đầy đủ, vì trang chạy HTTP trong mạng nhà.
- **Dùng khi ra ngoài (4G, mạng khác):** chưa có sẵn. Nên dùng một mạng riêng như Tailscale (cài trên máy tính và điện thoại của cả nhóm). Không nên mở app ra internet công khai, vì lớp bảo vệ duy nhất là mã PIN.

## Đăng nhập nhóm

### Lần đầu

Lần đầu mở app sẽ hiện màn **tạo nhóm**: nhập tên, tên thương hiệu (không bắt buộc) và mã PIN. Người tạo là **chủ xưởng**. Màn này chỉ xuất hiện một lần: khi đã có chủ xưởng, không ai tạo nhóm mới được nữa.

### Đăng nhập

Mỗi người chọn tên mình rồi nhập mã PIN. Nếu nhóm chỉ có 1 người, app vào thẳng bước nhập PIN.

- **Mã PIN:** từ 4 đến 32 ký tự, có thể là số hoặc chữ.
- **Ghi nhớ đăng nhập:** 30 ngày trên mỗi thiết bị. Bấm **Đăng xuất** trong màn **Giao diện** để thoát sớm.
- **Sai PIN 5 lần liên tiếp:** khóa đăng nhập 5 phút cho tài khoản đó trên thiết bị đó. Khởi động lại server cũng xóa khóa này.

### Quyền

| Việc | Chủ xưởng | Thành viên |
|---|---|---|
| Xem và sửa kho, thành phẩm, hóa đơn, kế hoạch | ✓ | ✓ |
| Đổi giao diện chung (cover, avatar, tên thương hiệu, bảng màu, bật/tắt theme lễ hội) | ✓ | ✓ |
| Xuất bản sao lưu | ✓ | ✓ |
| Đổi mã PIN của chính mình | ✓ | ✓ |
| Thêm thành viên, đổi tên, đổi quyền, đặt lại PIN, xóa khỏi nhóm | ✓ | |

Quản lý thành viên ở màn **Giao diện → Nhóm của bạn**:

- **Thêm thành viên:** nhập tên (không trùng trong nhóm), mã PIN và quyền. Gửi tên và PIN cho người đó để họ đăng nhập trên điện thoại của mình.
- **Đặt lại PIN** cho thành viên: người đó bị đăng xuất khỏi mọi thiết bị.
- **Tự đổi PIN** (bấm **Đổi mã PIN**): cần nhập đúng PIN cũ. Các thiết bị khác đang đăng nhập tài khoản đó bị đăng xuất, thiết bị đang dùng thì vẫn giữ.
- **Xóa thành viên:** người đó mất quyền truy cập ngay. Hoạt động cũ của họ vẫn còn trên bảng tin nhưng không còn tên.
- **Giới hạn:** nhóm luôn phải còn ít nhất 1 chủ xưởng, và chủ xưởng không tự xóa chính mình được.

> **Quên PIN:** thành viên nhờ chủ xưởng đặt lại. App **chưa có cách khôi phục** khi chủ xưởng duy nhất quên PIN, vì vậy hãy cho thêm một người làm chủ xưởng.

### Bảng tin

Bảng tin ghi rõ ai đã thêm nguyên liệu, nhập hóa đơn hay làm hàng. Lượt thích được tính riêng cho từng người.

### Bảo mật

- **Mã PIN** được băm bằng scrypt, server không lưu PIN gốc.
- **Phiên đăng nhập** lưu trong cookie mà JavaScript trên trang không đọc được.
- **Ảnh hóa đơn và ảnh sản phẩm** chỉ người đã đăng nhập mới xem được.
- **Giới hạn của mã PIN:** app vẫn chạy HTTP trong mạng nhà, và PIN ngắn dễ bị đoán. Vì vậy chỉ nên chạy ở mạng nhà hoặc xưởng. Ở mạng công cộng, hãy đặt `HOST=127.0.0.1`.

## Bảng màu và theme lễ hội

### 6 bảng màu

Mỗi bảng màu chỉ dùng đúng các mã màu gốc của nó. Ngoài ra chỉ thêm nền trắng, chữ đen và vài tông xám cho đường kẻ và chữ phụ.

| Bảng màu | Mã màu |
|---|---|
| 🍓 Dâu Kem | #A85B67 #E29AA5 #F4C6CD #FBE3E6 #FFF6F7 |
| 🍠 Khoai Môn | #FEF3FF #EDE1F8 #D6C2EB #F3CDE2 |
| 🌅 Mây Chiều | #F2F0DC #F0E0B8 #FAE8D9 #F2C4B4 |
| 🍫 Mint Socola | #684F48 #D6E9ED #CCD6D6 #F9E7C7 |
| ⚓ Hạ Thủy Thủ | #02314B #679CBE #FFF1D6 #C21121 |
| 🍑 Trà Mơ | #A34848 #F2D48F #FDF5DA #8A9D72 |

Chọn bảng màu ở màn **Giao diện**. Ở mục **Tự phối màu**, có thể lấy màu chữ nhấn và màu pattern từ 2 bảng khác nhau.

Ghi chú về nguồn mã màu:

- **Dâu Kem:** lấy mẫu từ ảnh, vì ảnh không ghi mã.
- **Trà Mơ:** theo màu các hình tròn trong ảnh, vì mã in kèm ảnh không khớp với màu hiển thị.
- **Khoai Môn, Mây Chiều:** toàn tông nhạt, nên chữ nhấn dùng màu đen.

### Theme lễ hội

Trong khoảng ngày lễ, app tự chuyển sang theme lễ hội. Hết dịp, app tự quay về bảng màu nhóm đã chọn. Bảng màu đã chọn không bị thay đổi: nếu đổi bảng màu trong dịp lễ, app lưu lại và dùng sau dịp lễ.

- **Tắt/bật:** màn **Giao diện → Theme lễ hội → Tự đổi theme vào dịp lễ**. Cài đặt này dùng chung cho cả nhóm.
- **Ngày tính theo:** giờ của điện thoại hoặc máy đang mở app.

Hiện có:

| Dịp | Thời gian | Mã màu |
|---|---|---|
| 🎄 Giáng sinh | 1/12 – 31/12 | Marshmallow #FFFBE9 · Ribbon #8F0500 · Garland #044529 · Sugar Cookie #FFECC5 · Hot Cacao #562400 |

Theme lễ hội là một bộ giao diện riêng, không chỉ đổi màu. Với Giáng sinh:

- **Nền và chữ:** nền Marshmallow thay trắng, chữ Hot Cacao thay đen và xám. Theme chỉ dùng đúng 5 mã trên.
- **Cover vẽ riêng:** trời Garland có tuyết rơi, dây cờ đỏ trắng, trăng, đồi tuyết, cây thông.
- **Trang trí:** lời chúc "✦ Giáng sinh an lành", bông tuyết cạnh tên thương hiệu, viền kẹo gậy dưới thanh tab, nút có đường khâu như ruy băng.

Ảnh cover và avatar nhóm đã tải lên vẫn giữ nguyên trong dịp lễ.

**Đổi ngày hoặc thêm dịp lễ mới:** sửa danh sách `FESTIVALS` ở đầu [public/app.js](public/app.js). Ví dụ:

```js
{id:'tet', name:'Tết', greet:'Chúc mừng năm mới', emoji:'🧧', from:[1,20], to:[2,5], mood:'...',
 colors:['#...', ...],            // mã màu gốc của bảng lễ hội
 cls:'fest-tet',                  // class trang trí riêng (viết CSS trong styles.css)
 cover:()=>tetCover(),            // hàm vẽ cover riêng (không có thì dùng cover pattern thường)
 ink:'#...', p1:'#...', on1:'#...', p2:'#...', p3:'#...', p4:'#...',
 base:{bg:'#...', text:'#...', sub:'#...', muted:'#...', line:'#...', field:'#...'}},
```

- `from`/`to` là `[tháng, ngày]`. Khoảng ngày có thể vắt qua năm mới, ví dụ `from:[12,25], to:[1,5]`.
- Nếu một vai trò màu dùng mã không có trong `colors`, console trình duyệt sẽ báo `Theme …: … không có trong bảng màu`.
- Mã Tết ở ví dụ trên chỉ là minh họa; ngày Tết âm lịch đổi theo từng năm.

## Dữ liệu và sao lưu

- **Nơi lưu:** toàn bộ dữ liệu nằm trong `data/`, gồm `app.db` (SQLite: kho, tài khoản, phiên đăng nhập) và `uploads/` (ảnh hóa đơn, ảnh nguyên liệu, cover, avatar).
- **Sao lưu:** tắt server rồi copy cả thư mục `data/`. Cách này giữ được cả tài khoản và mã PIN. Nút **Giao diện → Xuất bản sao lưu (JSON)** chỉ xuất dữ liệu kho, không gồm tài khoản.
- **Dữ liệu mẫu:** lần đầu vào app, kho đang trống. Bấm **Dữ liệu mẫu** để xem thử. Nút này chỉ hoạt động khi kho còn trống.
- **Làm lại từ đầu:** tắt server, xóa thư mục `data/`, rồi chạy lại. App sẽ hiện lại màn tạo nhóm.

## Chức năng

- **Kho nguyên liệu:**
  - Tồn kho, đơn vị, giá, mức tối thiểu (cảnh báo sắp hết), nơi mua, ảnh.
  - Import từ CSV (trong Excel, lưu dạng CSV UTF-8). Trùng tên thì cộng dồn.
- **Thành phẩm:**
  - Định mức nguyên liệu cho 1 sản phẩm, thời gian làm, giá bán, giá vốn, lãi.
  - "Lô sản xuất" ghi nhận đã làm n sản phẩm và tự trừ kho. Nếu thiếu nguyên liệu thì không trừ gì.
- **Hóa đơn:**
  - Chụp hoặc chọn ảnh hóa đơn từ thư viện, lưu nơi mua và địa chỉ (có link bản đồ).
  - Lưu hóa đơn sẽ tự cộng kho và cập nhật giá mới. Xóa hóa đơn sẽ trừ lại kho.
- **Kế hoạch:**
  - Gợi ý món theo kho còn lại, thời gian rảnh (số ngày × giờ/ngày) và lịch sử làm.
  - 4 kiểu ưu tiên: Cân bằng, Lãi cao, Món quen tay, Dọn kho.
  - App chia lịch theo ngày, báo nguyên liệu nên mua thêm và món sắp làm được. Bấm "Xong 1" để trừ kho.
- **Giao diện và nhóm:** ảnh cover, avatar tròn, tên thương hiệu, 6 bảng màu, theme lễ hội, quản lý thành viên.

## Cấu trúc

```
server.js        server http + định tuyến API, kiểm tra đăng nhập, phục vụ public/ và ảnh
auth.js          tài khoản, mã PIN (scrypt), phiên đăng nhập, khóa khi sai PIN, quyền chủ xưởng
db.js            schema SQLite, kiểm tra dữ liệu, nghiệp vụ kho (transaction)
public/          giao diện: index.html, styles.css, app.js (vanilla JS, không cần build), biểu tượng PNG/SVG
test/            test API và đăng nhập (npm test)
demo/            bản demo UI/UX ban đầu (chỉ để tham khảo, vẫn dùng bảng màu cũ)
```

## Test

```powershell
npm test
```
