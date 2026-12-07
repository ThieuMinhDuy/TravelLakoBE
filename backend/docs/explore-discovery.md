# Bàn giao API Explore cho FE của Lương Toàn Thắng

Toàn bộ code đợt này chỉ ở BE. Namespace `/api/explore` là API đọc riêng; FE tự tích hợp trong module Explore, không sửa service/API đang được Profile, Trips hoặc Admin sử dụng. Không có thay đổi schema, index, migration hay dữ liệu DB.

## Các endpoint

| Mục đích | Endpoint | Tham số |
| --- | --- | --- |
| Dữ liệu trang chủ | `GET /api/explore/home` | `city` tùy chọn; `limit` mặc định 6, tối đa 12 mỗi nhóm |
| Danh sách + lọc + sắp xếp | `GET /api/explore/places/:type` | `type=all/attraction/hotel/restaurant/cafe`; các bộ lọc, sort, page, limit |
| Chi tiết + đơn vị giá + điều hướng | `GET /api/explore/places/:type/:id` | `type` không nhận all; `id` là ID bản ghi thật |

Các endpoint công khai không cần đăng nhập. BE lấy dữ liệu qua kết nối MongoDB đang có; FE không cần giữ thông tin kết nối DB.

## Danh sách có sắp xếp

Endpoint chỉ đọc riêng: `GET /api/explore/places/:type`, với `type` là `all`, `attraction`, `hotel`, `restaurant`, `cafe`.

- `page/limit`: mặc định 1/12, tối đa 100 bản ghi; response giữ envelope phân trang `{ total, places, page, limit, totalPages, hasNextPage, hasPreviousPage }`.
- `sort=recommended` (mặc định) hoặc `rating_desc`: rating giảm dần, rồi numReviews giảm dần, name và _id tăng dần. Đây là thứ tự dựa trên dữ liệu đánh giá, không phải cá nhân hóa hoặc đo mức phổ biến theo lượt đặt.
- `sort=reviews_desc`: nhiều review trước, cùng số review thì rating cao trước.
- `sort=price_asc/price_desc`: dùng trường giá theo loại; giá 0 hợp lệ, bản ghi thiếu giá nằm cuối. Với `all`, trả HTTP 400 để không so vé tham quan với giá phòng/đêm.
- Bộ lọc giống API phân trang địa điểm: city, search; hotel có stars và minPrice/maxPrice; attraction có minFee/maxFee; restaurant có cuisineType và minPrice/maxPrice; cafe có minPrice/maxPrice. Ở chế độ all, minPrice/maxPrice cũng dùng cho attraction nếu không có khoảng minFee/maxFee.
- Mỗi phần tử có kind, city dạng `{ _id, name }` hoặc null. Sort trước skip/limit trên toàn bộ tập kết quả, dùng _id/kind làm tiêu chí cuối để xác định thứ tự khi bằng điểm.
- `minRating`: điểm đánh giá cộng đồng tối thiểu 0–5, nhận số thập phân như 4.5; khác `stars` là hạng sao khách sạn nguyên 1–5.
- Response thêm `sort`, `appliedFilters` và `availableSorts: [{ value, label }]`. Dùng availableSorts để render ô chọn; với all sẽ không có lựa chọn giá. appliedFilters chỉ chứa giá trị có hiệu lực, giữ cả giá 0. Tên tham số giá vé của attraction là minFee/maxFee.

Ví dụ: `/api/explore/places/hotel?city=<id>&sort=price_asc&page=2&limit=12`.

API `/api/places`, `/api/places/search`, review, favorite, profile, trips và admin giữ nguyên. Không thêm schema/index hoặc thay dữ liệu database. Điểm tích hợp duy nhất ở server là mount router `/api/explore`.

Triển khai BE mới trước FE dùng namespace Explore. Swagger phải xuất hiện `/explore/places/{type}`. Chỉ chạy FE local với BE Render cũ sẽ chưa có endpoint này; không tự thay bằng việc sort một trang dữ liệu ở client vì sẽ sai kết quả toàn danh sách.

`npm test` chạy cả test Explore và kiểm tra tương thích API cũ; database được mock trong test HTTP.

## 1. Trang chủ nhiều nhóm thông tin

Gọi `/api/explore/home?limit=6` hoặc `/api/explore/home?city=<id>&limit=6`.

Shape response, không phải dữ liệu fixture để đưa vào sản phẩm:

```ts
interface ExploreHome {
  selectedCity: { _id: string; name: string; image?: string; description?: string } | null;
  limit: number;
  totals: { places: number; reviewedPlaces: number };
  categories: Array<{
    kind: 'attraction' | 'hotel' | 'restaurant' | 'cafe';
    label: string;
    total: number;
    browsePath: string;
  }>;
  topRated: { total: number; places: ExplorePlace[]; browsePath: string };
  sections: Array<ExploreHome['categories'][number] & { places: ExplorePlace[] }>;
}
```

`ExplorePlace` là bản ghi địa điểm hiện có cộng thêm kind; city là `{ _id, name }` hoặc null. Hotel dùng pricePerNight, attraction dùng admissionFee, restaurant/cafe dùng price. Không thay các trường giá của bản ghi bằng một giá chung.

Gợi ý dựng màn hình:

1. Banner/tìm kiếm vẫn dùng thành phố từ `GET /api/cities`. Chọn thành phố thì gọi lại home với city; reset các nhóm loading theo context mới.
2. Render 4 danh mục từ categories, số lượng từ total và link xem danh sách từ browsePath. Không tự tạo số lượt đặt hoặc phần trăm khuyến mãi.
3. Render dải “Được đánh giá cao” từ topRated.places. Nếu mảng rỗng thì ẩn dải hoặc hiển thị trạng thái chưa có đánh giá; không gắn nhãn đánh giá cao cho các địa điểm rating 0.
4. Render sections thành các dải tham quan, khách sạn, nhà hàng, cà phê. Chỉ dùng ảnh của bản ghi; thiếu ảnh/giá thì hiển thị trạng thái thiếu thông tin.
5. Nút “Xem tất cả” dùng browsePath. Đường dẫn đã giữ thành phố và loại địa điểm, mặc định recommended.

`totals.places` là tổng địa điểm trong phạm vi city đã chọn, không phải số địa điểm mới tạo hoặc lượt đặt. `reviewedPlaces` đếm địa điểm có rating > 0 và numReviews > 0.

## 2. Nối bộ lọc và phân trang FE

Tạo service riêng trong `features/explore/services/`; dùng lại apiClient hiện có, không đổi Axios/auth interceptor hoặc các export trong service chung.

```ts
// apiClient đã có baseURL kết thúc bằng /api.
const getHome = (city?: string, signal?: AbortSignal) =>
  apiClient.get('/explore/home', { params: { city: city || undefined, limit: 6 }, signal });

const getPlaces = (type: string, params: object, signal?: AbortSignal) =>
  apiClient.get(`/explore/places/${type}`, { params, signal });

const getDetail = (type: string, id: string, signal?: AbortSignal) =>
  apiClient.get(`/explore/places/${type}/${encodeURIComponent(id)}`, { signal });
```

- Thêm sort/minRating vào URL và query key. Ví dụ query key danh sách `['places', 'explore', 'list', { type, city, search, sort, minRating, page, limit, ...prices }]`.
- Home dùng key `['places', 'explore', 'home', city, limit]`. Giữ prefix places để cơ chế invalidate hiện có sau review/admin cập nhật đúng dữ liệu. Không dùng chung cache chính xác với API danh sách cũ có shape khác.
- Debounce ô search như hiện tại. Thay filter/sort thì reset page=1; chuyển trang giữ nguyên toàn bộ filter/sort.
- Render places server trả; không slice hoặc sort lại một trang ở FE. Dùng total và totalPages từ server.
- Nhãn bộ lọc có thể lấy giá trị từ appliedFilters. Xóa nhãn thì xóa tham số URL tương ứng và reset page; không gửi minPrice/minFee rỗng.
- Chuyển type về all thì reset sort giá về recommended và bỏ bộ lọc riêng của loại trước. Chọn type=attraction thì map giá FE minPrice/maxPrice sang minFee/maxFee.
- URL có page vượt totalPages thì chuyển về `Math.max(1, totalPages)` và tải lại. Khi totals=0 hiển thị rỗng, không lặp request.

## 3. Chi tiết địa điểm và chia sẻ

Gọi `/api/explore/places/hotel/<id>` nhận:

```ts
interface ExploreDetail {
  place: ExplorePlace; // ảnh, mô tả, địa chỉ, rating, numReviews, các trường giá gốc
  presentation: {
    categoryLabel: string;
    price: {
      amount: number | null;
      currency: 'VND';
      unit: 'night' | 'ticket' | 'reference';
      unitLabel: string;
      label: string;
      isFree: boolean;
    };
    mapUrl: string | null;
    directionsUrl: string | null;
    sharePath: string;
    browsePath: string;
  };
}
```

- Format price.amount bằng Intl.NumberFormat vi-VN/VND, kèm unitLabel. amount=null hiển thị “Chưa có giá”; 0 hiển thị “Miễn phí”. Không dùng kiểm tra `if (!amount)` vì sẽ làm mất giá 0.
- Nút Google Maps dùng mapUrl, nút Chỉ đường dùng directionsUrl với target=_blank và rel=noopener noreferrer. Link dùng tọa độ hợp lệ nếu có; thiếu tọa độ thì dùng địa chỉ; thiếu cả hai thì null, FE ẩn nút.
- Link chia sẻ là `new URL(presentation.sharePath, window.location.origin).href`. Ghép origin FE, không ghép domain Render. Có thể dùng navigator.share; nếu không hỗ trợ thì navigator.clipboard.writeText và hiển thị kết quả/lỗi.
- Gallery, map Leaflet, FavoriteButton và ReviewSection hiện có vẫn dùng được với place. Các API review/favorite và auth giữ nguyên.

## Triển khai và kiểm chứng

Deploy BE trước. Sau deploy kiểm tra GET `/api-docs.json` có cả `/explore/home`, `/explore/places/{type}` và `/explore/places/{type}/{id}`; gọi thử home limit=1 và danh sách hotel sort=price_asc limit=1 bằng bản ghi thật. Không gửi POST để kiểm tra các API đọc này.

Đợt này không sửa file FE và không tự merge main/deploy. Test localhost dùng database mock; chưa xác nhận pipeline trên MongoDB thật. Namespace dùng MongoDB 4.4 trở lên (`$unionWith`).
