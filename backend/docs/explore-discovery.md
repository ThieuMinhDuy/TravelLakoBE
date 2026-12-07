# Explore: danh sách có sắp xếp

Endpoint chỉ đọc riêng: `GET /api/explore/places/:type`, với `type` là `all`, `attraction`, `hotel`, `restaurant`, `cafe`.

- `page/limit`: mặc định 1/12, tối đa 100 bản ghi; response giữ envelope phân trang `{ total, places, page, limit, totalPages, hasNextPage, hasPreviousPage }`.
- `sort=recommended` (mặc định) hoặc `rating_desc`: rating giảm dần, rồi numReviews giảm dần, name và _id tăng dần. Đây là thứ tự dựa trên dữ liệu đánh giá, không phải cá nhân hóa hoặc đo mức phổ biến theo lượt đặt.
- `sort=reviews_desc`: nhiều review trước, cùng số review thì rating cao trước.
- `sort=price_asc/price_desc`: dùng trường giá theo loại; giá 0 hợp lệ, bản ghi thiếu giá nằm cuối. Với `all`, trả HTTP 400 để không so vé tham quan với giá phòng/đêm.
- Bộ lọc giống API phân trang địa điểm: city, search; hotel có stars và minPrice/maxPrice; attraction có minFee/maxFee; restaurant có cuisineType và minPrice/maxPrice; cafe có minPrice/maxPrice. Ở chế độ all, minPrice/maxPrice cũng dùng cho attraction nếu không có khoảng minFee/maxFee.
- Mỗi phần tử có kind, city dạng `{ _id, name }` hoặc null. Sort trước skip/limit trên toàn bộ tập kết quả, dùng _id/kind làm tiêu chí cuối để xác định thứ tự khi bằng điểm.

Ví dụ: `/api/explore/places/hotel?city=<id>&sort=price_asc&page=2&limit=12`.

API `/api/places`, `/api/places/search`, review, favorite, profile, trips và admin giữ nguyên. Không thêm schema/index hoặc thay dữ liệu database. Điểm tích hợp duy nhất ở server là mount router `/api/explore`.

Triển khai BE mới trước FE dùng namespace Explore. Swagger phải xuất hiện `/explore/places/{type}`. Chỉ chạy FE local với BE Render cũ sẽ chưa có endpoint này; không tự thay bằng việc sort một trang dữ liệu ở client vì sẽ sai kết quả toàn danh sách.

`npm test` chạy cả test Explore và kiểm tra tương thích API cũ; database được mock trong test HTTP.
