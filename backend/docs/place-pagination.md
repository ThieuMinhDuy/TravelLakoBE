# Phân trang danh sách địa điểm

## API theo loại

`GET /api/places/hotel?city=<cityId>&stars=4&minPrice=0&page=2&limit=12`

```json
{
  "total": 25,
  "page": 2,
  "limit": 12,
  "totalPages": 3,
  "hasNextPage": true,
  "hasPreviousPage": true,
  "places": []
}
```

`places` chứa các địa điểm của trang yêu cầu (mảng trên chỉ minh họa cấu trúc). `total` là tổng kết quả khớp bộ lọc, không phải số phần tử của trang. Sắp xếp `_id` tăng dần để thứ tự xác định khi chuyển trang.

Gửi `page` hoặc `limit` để bật phân trang; giá trị còn thiếu mặc định là `page=1`, `limit=12`. Không gửi cả hai thì API giữ nguyên `{ total, places }` chứa toàn bộ danh sách để các client cũ vẫn chạy. Chế độ tương thích này chưa giảm dữ liệu tải về của FE cũ.

Khi bật phân trang, `page/limit` phải là số nguyên dương, `limit <= 100`. Giá phải không âm, min <= max; sao khách sạn là số nguyên 1–5; city phải là ObjectId hợp lệ. Tham số sai trả HTTP 400 với `code: VALIDATION_ERROR`. Trang vượt số trang trả mảng rỗng và giữ `page` yêu cầu. Không có kết quả thì `totalPages=0`. Request không gửi page/limit giữ cả cách xử lý bộ lọc và response cũ.

## Chế độ tất cả loại hình

`GET /api/places/all?city=<cityId>&search=Hà&page=1&limit=12`

API này luôn phân trang. Database gộp 4 collection bằng `$unionWith`, sau đó đếm và chia một trang chung. Mỗi phần tử có thêm `kind`: `attraction`, `hotel`, `restaurant`, hoặc `cafe`. Sắp xếp `_id` tăng dần, cùng `_id` thì `kind` tăng dần. `city` có dạng `{ _id, name }` hoặc `null`.

- `city/search` áp dụng cho cả 4 loại.
- `minPrice/maxPrice` áp dụng tương ứng lên `admissionFee`, `pricePerNight`, hoặc `price`.
- Nếu có `minFee` hoặc `maxFee`, cả khoảng giá của attraction dùng các tham số fee thay cho khoảng price.
- `stars` chỉ lọc hotel; `cuisineType` chỉ lọc restaurant. Các loại còn lại vẫn được giữ, giống cách FE đang tổng hợp.
- `/api/places/search` vẫn trả nhóm kết quả gợi ý như trước, không dùng làm API phân trang danh sách.

Yêu cầu MongoDB 4.4 trở lên (`$unionWith`). Thay đổi này không sửa schema hoặc index của model dùng chung. Offset lớn vẫn có chi phí skip; cân nhắc cursor khi dữ liệu lớn và không cần nhảy đến trang bất kỳ.

## Tích hợp FE Explore

Code hiện tại ở `TravelLakoFE_WEB` vẫn chia trang ở client; thay đổi BE này chưa tự chuyển FE sang phân trang server.

1. Thêm `page`, `limit` vào `placeService` và query key React Query. Các bộ lọc hoặc từ khóa debounce thay đổi thì reset page về 1.
2. Chọn một loại: gọi `/places/:type?page=...&limit=12`, gắn `kind` theo loại đang chọn. Chọn tất cả: gọi `/places/all` một lần, dùng `kind` từ response, bỏ bước gọi riêng 4 API và gộp mảng.
3. Service/hook trả cả `{ places, total, page, limit, totalPages }`. `PlacesPage` hiển thị thẳng `places` của server; bỏ `slice`/hook chia trang cục bộ, dùng metadata server cho điều khiển trang.
4. Khi URL trỏ đến trang vượt giới hạn (ví dụ dữ liệu bị xóa), chuyển URL về `Math.max(1, totalPages)` và tải lại; không coi danh sách tổng là rỗng nếu `total > 0`.
5. `CityDetailPage` có thể gọi `/places/all?city=<id>&page=1&limit=6` cho phần xem trước và dùng `total` hiển thị số địa điểm. Tránh thay kiểu trả về của `usePlaces` mà bỏ sót trang này.

## Kiểm thử

Chạy `npm test` trong `backend`. Test chạy HTTP qua Express thật và dùng Mongoose Query thật; chỉ mock bước thực thi database. Không ghi dữ liệu hoặc gọi production. Pipeline `$unionWith` được kiểm tra cấu trúc, chưa thay thế kiểm thử tích hợp trên MongoDB thật.
