# Flappy Bird (HTML5 Canvas)

Game Flappy Bird thuần HTML/CSS/JS, chạy trực tiếp trong trình duyệt, kèm API leaderboard đơn giản bằng Node.js.

## Chạy game nhanh
- Mở file `index.html` bằng trình duyệt (Chrome/Edge/Firefox).
- Không cần cài đặt gì thêm nếu chỉ chơi offline (không leaderboard).

## Bật bảng xếp hạng online (local)
1. Cài Node.js (nếu chưa có).
2. Tại thư mục `gpt5/`, cài phụ thuộc và chạy server:
   ```bash
   npm install
   npm start
   ```
3. Refresh trang game. Nếu thấy thông báo “Bảng xếp hạng: chạy server hoặc đặt API URL (⚙️)”, hãy mở cài đặt (nút ⚙️) để đặt API URL nếu server không chạy ở `http://localhost:3000`.

## Triển khai API online
- Bạn có thể deploy `server.js` (Express) lên Render hoặc Railway.
- Gợi ý Render (miễn phí cơ bản):
  1. Push thư mục `gpt5/` lên GitHub.
  2. Tạo service Web mới trên Render, chọn repo và thư mục gốc chứa `package.json`.
  3. Thiết lập Build Command: `npm install` và Start Command: `npm start`.
  4. Sau khi deploy xong, Render cấp URL dạng `https://your-app.onrender.com`. Vào game, bấm ⚙️ và đặt API URL này để dùng BXH online.
- Railway tương tự: tạo dự án Node.js, deploy repo và dùng URL public.
- Mặc định server bật CORS toàn cục.

## Cài đặt trong game (nút ⚙️, góc phải trên)
- Tên người chơi: điền trực tiếp tại menu, game sẽ tự lưu và tự nộp điểm khi thua.
- API URL: đặt URL của server online (hoặc `http://localhost:3000`).
- Skin: chọn skin có sẵn hoặc “Custom” để tự chọn màu thân/cánh/mỏ/mắt.

## Điều khiển
- Space/ArrowUp/W hoặc chạm/nhấp chuột: bay (flap)
- P: tạm dừng/tiếp tục
- R: chơi lại (khi thua)
- S: đổi skin
- [ và ]: giảm/tăng âm lượng
- M: bật/tắt âm

## Tính năng
- Vòng đời đầy đủ: màn hình bắt đầu, chơi, tạm dừng, kết thúc
- Điểm và lưu kỷ lục cục bộ qua `localStorage`
- Leaderboard online cục bộ/online: `GET/POST /api/score` (giữ top 100, hiển thị top 10)
- Nhiều skin chim + skin Custom (màu thân/cánh/mỏ/mắt)
- Âm thanh WebAudio có envelope (flap/score/hit/start/pause), lưu trạng thái âm lượng/mute

## Ghi chú
- Nếu trình duyệt chặn âm thanh, hãy tương tác (nhấn phím/chạm) một lần để kích hoạt âm thanh.
- Game sẽ tự nộp điểm khi thua nếu đã đặt tên trong cài đặt. Nếu chưa có tên, sẽ hỏi qua prompt. 