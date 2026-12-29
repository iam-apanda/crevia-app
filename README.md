# Crevia

Quản lý nguyên liệu, thành phẩm, hóa đơn và kế hoạch làm đồ handmade, có đăng nhập cho nhóm nhỏ.

**Địa chỉ:** https://crevia-app.vercel.app 

## Hướng dẫn sử dụng

### Trên điện thoại

1. **Mở app:** quét mã QR (bước 3), hoặc vào https://crevia-app.vercel.app bằng Safari (iPhone) hoặc Chrome (Android).
2. **Thêm vào màn hình chính** để mở như app thật, toàn màn hình:
   - iPhone: nút **Chia sẻ** → **Thêm vào MH chính**.
   - Android: menu **⋮** → **Cài đặt ứng dụng** (hoặc **Thêm vào màn hình chính**).
   - Nếu đã thêm từ địa chỉ cũ, hãy xóa biểu tượng cũ rồi thêm lại.
3. **Đăng nhập**, chọn một trong hai cách:
   - **Quét mã QR (nhanh nhất):** trên máy tính đã đăng nhập, vào **Giao diện → Đăng nhập trên điện thoại**. Mở camera điện thoại, quét mã, bấm **Đăng nhập trên thiết bị này**. Mã dùng được 1 lần, hết hạn sau 5 phút. Không gửi mã cho người khác vì ai quét được sẽ vào bằng tài khoản của bạn.
   - **Tên và PIN:** chọn tên của bạn, nhập mã PIN.

   App nhớ đăng nhập 30 ngày trên mỗi thiết bị.
4. **Thanh điều hướng dưới cùng:**
   - **Kho:** tồn kho từng nguyên liệu. Nút **＋** để thêm. Bấm vào một nguyên liệu để sửa, cộng/trừ nhanh, xem đã dùng ở thành phẩm nào.
   - **Thành phẩm:** khai báo nguyên liệu cần cho 1 sản phẩm và thời gian làm. Ghi **lô sản xuất** để app tự trừ kho. Thiếu nguyên liệu trong kho thì chọn **＋ Nguyên liệu mới…** (hoặc bấm **Tạo nguyên liệu mới**): một bảng mở chồng lên, lưu xong bạn quay lại thành phẩm với nguyên liệu đã chọn sẵn, không phải nhập lại gì.
   - **Hóa đơn:** **Chụp ảnh** (mở camera) hoặc **Thư viện** (chọn ảnh có sẵn), chọn nơi mua, nhập số lượng và đơn giá. Lưu hóa đơn thì kho tự cộng.
   - **Kế hoạch:** nhập số ngày và số giờ rảnh mỗi ngày, chọn kiểu ưu tiên, app gợi ý món nên làm và nguyên liệu cần mua thêm.
   - **Bảng tin:** ai trong nhóm vừa thêm, nhập, làm gì.
5. **Dùng ở đâu cũng được:** chỉ cần Wi-Fi hoặc 4G, không cần bật máy tính.

### Trên máy tính

- Mở https://crevia-app.vercel.app bằng Chrome, Edge hoặc Safari. Dữ liệu dùng chung với điện thoại.
- Muốn có biểu tượng riêng: Chrome/Edge bấm biểu tượng **Cài đặt** ở cuối thanh địa chỉ.
- Máy tính tiện cho các việc nhập nhiều:
  - **Nhập nguyên liệu từ file:** trong Excel chọn *File → Lưu dạng CSV UTF-8*, rồi **Nhập dữ liệu** trên trang chủ. Trùng tên thì cộng dồn.
  - **Xuất bản sao lưu (JSON):** màn **Giao diện**.
  - **Quản lý thành viên:** **Giao diện → Nhóm của bạn**.

### Khi gặp lỗi

| App báo | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| *Bạn chưa điền ô này*, *Hãy nhập số lượng*… (khung màu dưới ô) | Ô bắt buộc còn trống hoặc sai định dạng | Điền ô được đánh dấu, lời nhắn tự biến mất |
| *Không kết nối được máy chủ* | Mạng chập chờn, hoặc đang mở bản chạy trên máy mà server đã tắt | Kiểm tra Wi-Fi/4G rồi bấm lưu lại. Dữ liệu trong form vẫn còn |
| *Điện thoại đang mất mạng* | Không có Wi-Fi/4G | Bật lại mạng rồi thử lại |
| *Máy chủ đang bận* | Supabase vừa khởi động lại hoặc đang tạm dừng (gói miễn phí tạm dừng project khi lâu không dùng) | Đợi ít phút. Nếu vẫn lỗi: mở dashboard Supabase và bật lại project |
| *Ảnh hoặc dữ liệu gửi lên quá lớn* | Ảnh quá nặng | Chọn ảnh khác hoặc chụp lại |
| *Phiên đăng nhập đã hết* | Quá 30 ngày, hoặc PIN vừa được đổi/đặt lại | Đăng nhập lại |

## Cách chạy

Có 2 cách chạy:

| | Trên mạng (Vercel + Supabase) | Trên máy tính (localhost) |
|---|---|---|
| Mở ở đâu | Mọi nơi, cần internet | Máy tính + điện thoại cùng Wi-Fi |
| Database | Supabase (Postgres) | PGlite (Postgres nhúng) trong `data/pg` |
| Ảnh | Supabase Storage, bucket riêng tư | Thư mục `data/uploads` |
| Cần bật máy tính | Không | Có |

Hai cách dùng cùng một mã nguồn. App tự chọn theo biến môi trường: có `DATABASE_URL` (hoặc `POSTGRES_URL`) thì dùng Supabase, không có thì lưu trên máy.

Cần Node.js 22 trở lên.

### Triển khai lên Vercel + Supabase

1. **Tạo database Supabase.**
   - **Cách dễ nhất:** trong Vercel, mở project **crevia** → **Storage** → **Create Database** → **Supabase**, chọn vùng **Singapore**. Vercel tự thêm các biến `POSTGRES_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` vào project.
   - **Cách khác:** tạo project ở supabase.com (vùng Singapore), rồi tự thêm 3 biến dưới đây trong **Vercel → Settings → Environment Variables**.
2. **Triển khai lại** project (Deployments → Redeploy), hoặc đẩy code mới lên GitHub.
3. **Mở trang web** và tạo nhóm như lần đầu. Bảng và bucket ảnh được tạo tự động ở lần chạy đầu tiên.

| Biến | Lấy ở đâu (Supabase → Project Settings) |
|---|---|
| `DATABASE_URL` hoặc `POSTGRES_URL` | **Connect** → *Transaction pooler* (cổng 6543) |
| `SUPABASE_URL` | **Data API** → Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | **API Keys** → `service_role` (hoặc secret key `sb_secret_…`, đặt tên biến `SUPABASE_SECRET_KEY`) |

**Lưu ý:**
- **Khóa bí mật:** khóa `service_role`/secret chỉ đặt trong biến môi trường của Vercel. Không đưa vào code hay gửi qua chat.
- **Data API của Supabase:** các bảng đều bật Row Level Security mà không có policy nào, nên Data API (REST) của Supabase không đọc được dữ liệu. Chỉ server của app (kết nối thẳng vào database) mới đọc và ghi.
- **Ảnh:** ảnh nằm trong bucket riêng tư `kho-nha-lam` (tên đặt từ khi app còn tên cũ, giữ nguyên để không phải chuyển lại ảnh). Ai muốn xem ảnh phải đăng nhập app.
- **Vùng máy chủ:** hàm của Vercel chạy ở Singapore (`sin1`, khai báo trong `vercel.json`). Đặt Supabase cùng vùng để app nhanh.
- **Gói miễn phí của Supabase:** project có thể bị tạm dừng nếu lâu không dùng. Mở dashboard Supabase để bật lại.
- **Kích thước gửi lên:** mỗi lần gửi tối đa khoảng 4 MB, giới hạn của Vercel. Ảnh đã được thu nhỏ trên điện thoại trước khi gửi nên đủ dùng.

#### Bật Crevia Insight (tab Xu hướng)

Tab **Xu hướng** cần thêm 2 khóa trong **Vercel → Settings → Environment Variables**, rồi triển khai lại. Chưa có khóa thì tab vẫn mở được nhưng chưa quét được.

| Biến | Bắt buộc | Lấy ở đâu / ý nghĩa |
|---|---|---|
| `APIFY_TOKEN` | Có | apify.com → **Settings → API & Integrations** → Personal API token. Dùng để lấy bài đăng công khai trên TikTok, Instagram. |
| `ANTHROPIC_API_KEY` | Có | platform.claude.com → **API Keys**. Dùng để gợi ý từ khóa và phân tích. |
| `INSIGHT_MONTHLY_USD` | Không | Giới hạn chi phí Apify mỗi tháng (USD), mặc định `5`. App chặn lượt quét làm vượt mức này. |
| `INSIGHT_PUBLIC_URL` + `INSIGHT_HOOK_SECRET` | Không | Địa chỉ app (VD `https://crevia-app.vercel.app`) và một chuỗi ngẫu nhiên dài. Có 2 biến này thì Apify báo về ngay khi quét xong, kết quả chạy tiếp cả khi bạn đã đóng app. Không có thì kết quả chạy tiếp khi bạn mở lại trang lượt quét. |
| `INSIGHT_MODEL` | Không | Model Claude dùng để phân tích, mặc định `claude-opus-5-6`. |

**Lưu ý:**
- **Khóa bí mật:** giống khóa Supabase, chỉ đặt trong biến môi trường của Vercel. Không đưa vào code hay gửi qua chat.
- **Thời gian chạy:** `vercel.json` cho mỗi request tối đa 60 giây (bước phân tích cần khoảng 30–50 giây).
- **Lưu trữ dữ liệu bên Anthropic:** model mặc định `claude-opus-5-6` yêu cầu tài khoản API để chế độ lưu dữ liệu 30 ngày (mặc định của tài khoản thường). Nếu tài khoản bật "không lưu dữ liệu" (zero data retention), đặt `INSIGHT_MODEL=claude-opus-5-5`.
- **Chi phí ước tính (giá Apify gói Free, 12/2026):** một lượt quét "Nhanh" với 5 từ khóa trên TikTok + Instagram khoảng $0.5–1. App cho xem từ khóa và chi phí trước khi chạy. Phần phân tích bằng Claude tính phí riêng theo tài khoản Anthropic.

#### Chuyển dữ liệu từ bản cũ trên máy

Nếu đã dùng bản cũ (file `data/app.db`), chạy một lần để chuyển dữ liệu, ảnh và tài khoản (giữ nguyên PIN):

```powershell
vercel env pull .env.local
```

```powershell
node --env-file=.env.local scripts/import-sqlite.js
```

- **Không ghi đè:** script chỉ chạy khi database đích còn trống, tức là chưa ai tạo nhóm.
- **File chứa khóa bí mật:** `.env.local` có khóa bí mật và đã nằm trong `.gitignore`. Xóa file này khi chuyển xong.
- **Chuyển vào database trên máy:** bỏ `--env-file` đi (dùng `npm run import:sqlite`).

### Chạy trên máy

```powershell
npm install
```

```powershell
npm start
```

Dữ liệu lưu trong `data/`, không cần mạng. Muốn chạy trên máy nhưng dùng chung dữ liệu với bản trên Vercel: `npm run start:cloud` (cần `.env.local` như trên).

Màn hình sẽ in ra 2 địa chỉ:

- `http://localhost:5173`: mở trên máy tính.
- `http://192.168.x.x:5173`: mở trên điện thoại. Điện thoại phải dùng **cùng Wi-Fi** với máy tính. Nếu Windows hỏi về tường lửa, chọn **Cho phép**. Router có thể cấp địa chỉ khác sau khi khởi động lại, nên mỗi lần chạy hãy xem lại dòng này.

Các tùy chọn:

| Biến môi trường | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | `5173` | Cổng chạy |
| `HOST` | `0.0.0.0` | Đặt `127.0.0.1` nếu chỉ dùng trên máy tính, không cho điện thoại truy cập |
| `DATA_DIR` | `./data` | Thư mục lưu database và ảnh khi chạy trên máy |

## Ảnh trên điện thoại

- **Ảnh từ kho ảnh:** mọi ô ảnh đều chọn được ảnh có sẵn trong máy hoặc chụp mới. Ô ảnh hóa đơn có 2 nút riêng: **Chụp ảnh** (mở camera sau) và **Thư viện**. Ảnh được thu nhỏ trên điện thoại trước khi gửi lên.
- **Ảnh không mở được:** app báo lý do và cách khắc phục (file không phải ảnh, file hỏng, ảnh quá 40 MB, ảnh chưa tải xong từ iCloud/Google Photos, ảnh HEIC/HEIF trình duyệt không đọc được). Với ảnh HEIC trên iPhone: *Cài đặt › Camera › Định dạng › Tương thích nhất*.
- **Giới hạn:**
  - Mỗi lần chỉ chọn 1 ảnh.
  - App web chỉ đọc được ảnh bạn tự chọn, không tự đồng bộ cả thư viện ảnh.
  - Khi chạy trên máy (HTTP trong mạng nhà), Android chỉ tạo được lối tắt. Bản trên Vercel có HTTPS, nên Android cài được như app.

## Đăng nhập nhóm

### Lần đầu

Lần đầu mở app sẽ hiện màn **tạo nhóm**: nhập tên, tên thương hiệu (không bắt buộc) và mã PIN. Người tạo là **chủ xưởng**. Màn này chỉ xuất hiện một lần: khi đã có chủ xưởng, không ai tạo nhóm mới được nữa.

### Đăng nhập

Mỗi người chọn tên mình rồi nhập mã PIN. Nếu nhóm chỉ có 1 người, app vào thẳng bước nhập PIN.

- **Mã PIN:** từ 6 đến 32 ký tự, có thể là số hoặc chữ. PIN đặt trước khi đổi quy định (4–5 ký tự) vẫn đăng nhập được; khi đổi PIN thì cần đủ 6 ký tự.
- **Ghi nhớ đăng nhập:** 30 ngày trên mỗi thiết bị. Bấm **Đăng xuất** trong màn **Giao diện** để thoát sớm.
- **Sai PIN 5 lần liên tiếp:** khóa đăng nhập 5 phút cho tài khoản đó từ cùng địa chỉ mạng. Số lần sai được lưu trong database nên vẫn giữ khi server khởi động lại.

### Quyền

| Việc | Chủ xưởng | Thành viên |
|---|---|---|
| Xem và sửa kho, thành phẩm, hóa đơn, kế hoạch | ✓ | ✓ |
| Đổi giao diện chung (ảnh bìa, ảnh đại diện, tên thương hiệu, bảng màu, bật/tắt giao diện lễ hội) | ✓ | ✓ |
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
- **Ảnh hóa đơn, ảnh nguyên liệu, ảnh sản phẩm và ảnh bìa** chỉ người đã đăng nhập mới xem được. Riêng **ảnh đại diện shop** ai mở trang cũng thấy, vì nó hiện ở màn đăng nhập.
- **Bản trên Vercel:** chạy HTTPS, cookie đăng nhập có thêm cờ `Secure`. Ai có đường dẫn cũng thấy được màn đăng nhập và danh sách tên thành viên, nên mã PIN là lớp bảo vệ duy nhất: tránh PIN dễ đoán như 123456 hay ngày sinh, và nên đổi những PIN cũ ngắn hơn 6 ký tự.
- **Bản chạy trên máy:** chạy HTTP trong mạng nhà, nên chỉ dùng ở mạng nhà hoặc xưởng. Ở mạng công cộng, hãy đặt `HOST=127.0.0.1`.

## Bảng màu và giao diện lễ hội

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

### Giao diện lễ hội

Trong khoảng ngày lễ, app tự chuyển sang giao diện lễ hội. Hết dịp, app tự quay về bảng màu nhóm đã chọn. Bảng màu đã chọn không bị thay đổi: nếu đổi bảng màu trong dịp lễ, app lưu lại và dùng sau dịp lễ.

- **Tắt/bật:** màn **Giao diện → Giao diện lễ hội → Tự đổi giao diện vào dịp lễ**. Cài đặt này dùng chung cho cả nhóm.
- **Ngày tính theo:** giờ của điện thoại hoặc máy đang mở app.

Hiện có:

| Dịp | Thời gian | Mã màu |
|---|---|---|
| 🎄 Giáng sinh | 1/12 – 31/12 | Marshmallow #FFFBE9 · Ribbon #8F0500 · Garland #044529 · Sugar Cookie #FFECC5 · Hot Cacao #562400 |
| 🧧 Tết | 21 ngày trước mùng 1 đến rằm tháng Giêng (2027: 16/1 – 20/2) | Gạo Nếp #FFFAF5 · Phấn Đào #FDE6E0 · Hoa Đào #F7BFC0 · Vàng Mai #F5B52E · Đỏ Lì Xì #B3182B · Lá Dong #6F9150 · Vỏ Quế #5A2A20 |

Giao diện lễ hội là một bộ giao diện riêng, không chỉ đổi màu. Với Giáng sinh:

- **Nền và chữ:** nền Marshmallow thay trắng, chữ Hot Cacao thay đen và xám. Giao diện này chỉ dùng đúng 5 mã trên.
- **Cover vẽ riêng:** trời Garland có tuyết rơi, dây cờ đỏ trắng, trăng, đồi tuyết, cây thông.
- **Trang trí:** lời chúc "✦ Giáng sinh an lành", bông tuyết cạnh tên thương hiệu, viền kẹo gậy dưới thanh tab, nút có đường khâu như ruy băng.

Với Tết:

- **4 hình nền, tự đổi theo ngày:** *Vườn mai cuối năm* (đến 29 hoặc 28 Tết), *Đêm giao thừa* (ngày cuối năm), *Sớm mùng Một* (mùng 1 – 3), *Khéo tay đầu xuân* (từ mùng 4).
- **Trang trí:** nút đỏ viền vàng như phong bao, dải lụa 3 lớp dưới thanh tab, bông mai cạnh tên thương hiệu.
- **Ngày Tết:** nằm trong `TET_DAYS` ở [public/tet.js](public/tet.js), đã có đến năm 2036. Hết bảng thì thêm năm mới vào đó.

Ảnh bìa và ảnh đại diện nhóm đã tải lên vẫn giữ nguyên trong dịp lễ.

**Đổi ngày hoặc thêm dịp lễ mới:** sửa danh sách `FESTIVALS` ở đầu [public/app.js](public/app.js). Ví dụ:

```js
{id:'trungthu', name:'Trung thu', greet:'Trung thu đoàn viên', emoji:'🏮', from:[9,10], to:[9,20], mood:'...',
 colors:['#...', ...],            // mã màu gốc của bảng lễ hội
 cls:'fest-trungthu',             // class trang trí riêng (viết CSS trong styles.css)
 cover:()=>trungthuCover(),       // hàm vẽ cover riêng (không có thì dùng cover pattern thường)
 ink:'#...', p1:'#...', on1:'#...', p2:'#...', p3:'#...', p4:'#...',
 base:{bg:'#...', text:'#...', sub:'#...', muted:'#...', line:'#...', field:'#...'}},
```

- `from`/`to` là `[tháng, ngày]`. Khoảng ngày có thể vắt qua năm mới, ví dụ `from:[12,25], to:[1,5]`.
- Nếu một vai trò màu dùng mã không có trong `colors`, console trình duyệt sẽ báo `Theme …: … không có trong bảng màu`.
- Dịp lễ theo âm lịch đổi ngày mỗi năm: thêm hàm `when(ngày)` trả về đúng/sai, xem cách làm của `TET_FEST` trong `public/tet.js`.

## Dữ liệu và sao lưu

- **Nơi lưu:**
  - Bản trên Vercel: database Supabase, ảnh trong Supabase Storage.
  - Bản chạy trên máy: thư mục `data/`, gồm `pg/` (database: kho, tài khoản, phiên đăng nhập) và `uploads/` (ảnh hóa đơn, ảnh nguyên liệu, cover, avatar).
- **Sao lưu:**
  - Bản trên Vercel: dùng bản sao lưu của Supabase (Database → Backups; gói miễn phí không có sao lưu tự động theo ngày). Hoặc xuất bằng `pg_dump` qua chuỗi kết nối.
  - Bản chạy trên máy: tắt server rồi copy cả thư mục `data/`. Cách này giữ được cả tài khoản và mã PIN.
  - Nút **Giao diện → Xuất bản sao lưu (JSON)** chỉ xuất dữ liệu kho, không gồm tài khoản.
- **Dữ liệu mẫu:** lần đầu vào app, kho đang trống. Bấm **Dữ liệu mẫu** để xem thử. Nút này chỉ hoạt động khi kho còn trống.
- **Làm lại từ đầu (bản trên máy):** tắt server, xóa thư mục `data/`, rồi chạy lại. App sẽ hiện lại màn tạo nhóm.

## Chức năng

- **Kho nguyên liệu:**
  - Tồn kho, đơn vị, giá, mức tối thiểu (cảnh báo sắp hết), nơi mua, ảnh.
  - Nhập từ file CSV (trong Excel, lưu dạng CSV UTF-8). Trùng tên thì cộng dồn.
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
- **Giao diện và nhóm:** ảnh bìa, ảnh đại diện tròn, tên thương hiệu, 6 bảng màu, giao diện lễ hội, quản lý thành viên.
- **Xu hướng (Crevia Insight):**
  - Quét bài đăng công khai trên TikTok và Instagram theo 4 cách: theo sản phẩm (dùng hồ sơ dòng hàng, phong cách, từ khóa), theo mô tả tự do, theo shop đang theo dõi, theo dịp lễ sắp tới (Tết, Valentine, 8/3, 20/10…).
  - Trước khi quét: Claude gợi ý từ khóa, bạn sửa lại được, app báo chi phí ước tính và ngân sách còn lại trong tháng.
  - Sau khi quét: phát hiện có số liệu (mẫu mã, cách mở đầu, nhu cầu trong bình luận, tín hiệu quà tặng, khoảng trống), link bài làm ví dụ, shop đáng tham khảo được chấm điểm A/B/C.
  - Ý tưởng nội dung: lý do, hướng mở đầu, các ý chính theo cảnh, hướng viết caption. Đây là gợi ý để chủ shop tự hoàn thiện kịch bản.
  - Lịch đăng theo tuần: chọn ý tưởng, tự xếp 2–5 bài/tuần, theo dõi trạng thái Đã chọn → Đã quay → Đã đăng.
  - Quyền: chỉ chủ xưởng chạy được lượt quét (vì tốn phí). Thành viên xem kết quả và cập nhật ý tưởng.
  - Dữ liệu: chỉ lấy nội dung công khai. Bình luận chỉ lưu nội dung và lượt thích, không lưu tên người bình luận.
  - Threads, Facebook, Pinterest, Xiaohongshu sẽ làm ở giai đoạn sau.

## Cấu trúc

```
handler.js       định tuyến API, kiểm tra đăng nhập, phục vụ ảnh (dùng chung cho Vercel và bản trên máy)
api/index.js     lối vào trên Vercel (mọi /api/* đi qua đây, xem vercel.json)
server.js        lối vào khi chạy trên máy: handler.js + phục vụ public/
auth.js          tài khoản, mã PIN (scrypt), phiên đăng nhập, khóa khi sai PIN, quyền chủ xưởng
db.js            schema Postgres, kiểm tra dữ liệu, nghiệp vụ kho (transaction)
lib/sql.js       kết nối Postgres: Supabase (thư viện postgres) hoặc PGlite trên máy
lib/images.js    lưu ảnh: Supabase Storage hoặc thư mục data/uploads
lib/insight/     Crevia Insight, tách riêng khỏi phần kho để sau này dùng độc lập:
                   index.js (bảng, các bước quét, ý tưởng, lịch), platforms.js (TikTok/Instagram trên Apify, đơn giá),
                   apify.js, claude.js (gợi ý từ khóa + phân tích, trả JSON theo schema), metrics.js (chấm điểm shop), seasons.js (dịp lễ)
scripts/         import-sqlite.js: chuyển dữ liệu từ bản cũ (SQLite)
vercel.json      cấu hình Vercel: thư mục tĩnh public/, vùng Singapore, chuyển /api/* về api/index.js
public/          giao diện: index.html, styles.css, app.js (vanilla JS, không cần build), insight.js (tab Xu hướng), brand.js (logo CREVIA vẽ theo màu theme), tet.js (giao diện Tết), icon PNG/SVG
test/            test API và đăng nhập (npm test)
demo/            bản demo UI/UX ban đầu (chỉ để tham khảo, vẫn dùng bảng màu cũ)
```

## Test

```powershell
npm test
```

Test chạy trên Postgres trong bộ nhớ (PGlite), không cần mạng hay Supabase. Test của Crevia Insight dùng Apify và Claude giả, nên không tốn phí.
