# Kiểm tra dữ liệu khi gửi đánh giá

Phạm vi: `POST /api/reviews` trên nhánh `winlt`. Giữ nguyên endpoint, xác thực, loại địa điểm, response thành công và các API đọc/xóa review. Không thay đổi schema, index, dữ liệu cũ hoặc cách tính rating trung bình.

## Dữ liệu đầu vào

```json
{
  "itemType": "Hotel",
  "itemId": "507f191e810c19729de860ea",
  "rating": 5,
  "comment": "  Khách sạn tốt!  "
}
```

- `rating`: số nguyên từ 1 đến 5. Chuỗi số nguyên như `"5"` hoặc `" 5 "` vẫn được nhận và chuẩn hóa thành number để giữ tương thích. Không ép boolean, object hoặc array thành sao. Từ chối số thập phân, số ngoài khoảng và giá trị không hữu hạn.
- `comment`: phải là string. Trim khoảng trắng hai đầu trước khi lưu; sau trim phải có nội dung và dài tối đa 2000 đơn vị UTF-16 (cách đếm `String.length` của JavaScript). Nội dung, dấu tiếng Việt, khoảng trắng và xuống dòng bên trong được giữ nguyên. Không tự cắt ngắn comment quá dài.
- `itemType/itemId`, quyền đăng nhập, kiểm tra địa điểm và chống trùng giữ nguyên luồng hiện tại.

## Response

Thành công giữ HTTP 201 và `{ message: 'Đã gửi đánh giá', review }`. Review ví dụ trên được lưu với `rating: 5`, `comment: 'Khách sạn tốt!'`.

HTTP 400 giữ format lỗi hiện có `{ message, code, stack }`:

- `MISSING_FIELDS`: thiếu trường bắt buộc. Giữ bước kiểm tra thiếu trường cũ của controller.
- `VALIDATION_ERROR`: sao/nội dung không hợp lệ, comment chỉ có khoảng trắng hoặc quá dài.
- `REVIEW_EXISTS`: người dùng đã đánh giá địa điểm, giữ hành vi cũ.

Validation mới chỉ chạy trong thao tác tạo review. Các client hiện gửi sao nguyên và nội dung hợp lệ không cần đổi URL hay cấu trúc payload. FE hiện đã gửi number và trim comment; nếu gửi hơn 2000 ký tự thì hiển thị thông báo lỗi từ BE theo cơ chế hiện có.

## Kiểm thử

Chạy `npm test` trong `backend`. Unit test kiểm tra sao, kiểu dữ liệu, Unicode whitespace và giới hạn độ dài. HTTP test chạy Express, router, middleware JWT và error handler thật trên localhost; truy cập database được mock, không gọi production hoặc ghi dữ liệu thật.
