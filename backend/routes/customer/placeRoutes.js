import express from 'express';
import { getPlaces, getAllPlaces, getPlaceById, globalSearch } from '../../controllers/customer/placeController.js';

const router = express.Router();

/**
 * @swagger
 * components:
 *   parameters:
 *     PlacePage:
 *       in: query
 *       name: page
 *       schema: { type: integer, minimum: 1, default: 1 }
 *       description: Trang cần lấy. Gửi page hoặc limit để bật phân trang cho API theo loại.
 *     PlaceLimit:
 *       in: query
 *       name: limit
 *       schema: { type: integer, minimum: 1, maximum: 100, default: 12 }
 *       description: Số địa điểm mỗi trang, tối đa 100.
 *   schemas:
 *     PaginatedPlaces:
 *       type: object
 *       required: [total, places, page, limit, totalPages, hasNextPage, hasPreviousPage]
 *       properties:
 *         total: { type: integer, minimum: 0, description: Tổng số địa điểm khớp bộ lọc trước khi chia trang }
 *         page: { type: integer, minimum: 1 }
 *         limit: { type: integer, minimum: 1, maximum: 100 }
 *         totalPages: { type: integer, minimum: 0 }
 *         hasNextPage: { type: boolean }
 *         hasPreviousPage: { type: boolean }
 *         places:
 *           type: array
 *           items: { type: object }
 *     Attraction:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         images:
 *           type: array
 *           items:
 *             type: string
 *         admissionFee:
 *           type: number
 *         address:
 *           type: string
 *         coordinates:
 *           type: object
 *           properties:
 *             lat:
 *               type: number
 *             lng:
 *               type: number
 *         rating:
 *           type: number
 *         numReviews:
 *           type: number
 *     Hotel:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         images:
 *           type: array
 *           items:
 *             type: string
 *         stars:
 *           type: number
 *         pricePerNight:
 *           type: number
 *         address:
 *           type: string
 *         coordinates:
 *           type: object
 *           properties:
 *             lat:
 *               type: number
 *             lng:
 *               type: number
 *         rating:
 *           type: number
 *         numReviews:
 *           type: number
 *     Restaurant:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         images:
 *           type: array
 *           items:
 *             type: string
 *         cuisineType:
 *           type: string
 *         price:
 *           type: number
 *         address:
 *           type: string
 *         coordinates:
 *           type: object
 *           properties:
 *             lat:
 *               type: number
 *             lng:
 *               type: number
 *         rating:
 *           type: number
 *         numReviews:
 *           type: number
 *     Cafe:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *         name:
 *           type: string
 *         description:
 *           type: string
 *         images:
 *           type: array
 *           items:
 *             type: string
 *         price:
 *           type: number
 *         address:
 *           type: string
 *         coordinates:
 *           type: object
 *           properties:
 *             lat:
 *               type: number
 *             lng:
 *               type: number
 *         rating:
 *           type: number
 *         numReviews:
 *           type: number
 */

/**
 * @swagger
 * /places/search:
 *   get:
 *     summary: Tìm kiếm tổng hợp trên tất cả loại địa điểm (Global Search)
 *     description: |
 *       Mỗi loại trả tối đa 10 kết quả (5 khi không có từ khóa và thành phố), xếp theo điểm đánh giá giảm dần,
 *       cùng điểm thì nhiều lượt đánh giá trước, rồi theo tên A → Z.
 *     tags: [Places]
 *     parameters:
 *       - in: query
 *         name: q
 *         schema:
 *           type: string
 *         description: Từ khóa tìm kiếm theo tên địa điểm
 *       - in: query
 *         name: city
 *         schema:
 *           type: string
 *         description: Lọc theo ID thành phố
 *     responses:
 *       200:
 *         description: Thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 attractions:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Attraction'
 *                 hotels:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Hotel'
 *                 restaurants:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Restaurant'
 *                 cafes:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Cafe'
 */
router.get('/search', globalSearch);

/**
 * @swagger
 * /places/all:
 *   get:
 *     summary: Phân trang chung trên cả 4 loại địa điểm
 *     description: |
 *       Luôn phân trang, mặc định page=1 và limit=12. Sắp xếp _id tăng dần, trùng _id thì kind tăng dần.
 *       Mỗi địa điểm có kind (attraction, hotel, restaurant, cafe) và city dạng { _id, name } hoặc null.
 *       minPrice/maxPrice áp dụng cho cả 4 loại; minFee/maxFee nếu có sẽ thay khoảng giá của attraction.
 *       stars chỉ lọc hotel; cuisineType chỉ lọc restaurant, các loại khác vẫn được giữ.
 *       Trang vượt totalPages trả places rỗng, không tự đổi page. Không có kết quả thì totalPages=0.
 *     tags: [Places]
 *     parameters:
 *       - $ref: '#/components/parameters/PlacePage'
 *       - $ref: '#/components/parameters/PlaceLimit'
 *       - in: query
 *         name: city
 *         schema: { type: string }
 *       - in: query
 *         name: search
 *         schema: { type: string, maxLength: 200 }
 *       - in: query
 *         name: minPrice
 *         schema: { type: number, minimum: 0 }
 *       - in: query
 *         name: maxPrice
 *         schema: { type: number, minimum: 0 }
 *       - in: query
 *         name: minFee
 *         schema: { type: number, minimum: 0 }
 *       - in: query
 *         name: maxFee
 *         schema: { type: number, minimum: 0 }
 *       - in: query
 *         name: stars
 *         schema: { type: integer, minimum: 1, maximum: 5 }
 *       - in: query
 *         name: cuisineType
 *         schema: { type: string, maxLength: 100 }
 *     responses:
 *       200:
 *         description: Danh sách được lọc và phân trang tại database, không chia riêng từng loại rồi gộp.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedPlaces'
 *       400:
 *         description: Tham số phân trang hoặc bộ lọc không hợp lệ (VALIDATION_ERROR).
 */
router.get('/all', getAllPlaces);

/**
 * @swagger
 * /places/{type}:
 *   get:
 *     summary: Lấy danh sách địa điểm theo phân loại (attraction, hotel, restaurant, cafe) kèm bộ lọc
 *     description: |
 *       Khi gửi page hoặc limit, trả PaginatedPlaces, sắp xếp _id tăng dần.
 *       Không gửi cả hai thì giữ response cũ { total, places } chứa toàn bộ kết quả đã lọc.
 *       Trang vượt totalPages trả places rỗng; không có kết quả thì totalPages=0.
 *     tags: [Places]
 *     parameters:
 *       - $ref: '#/components/parameters/PlacePage'
 *       - $ref: '#/components/parameters/PlaceLimit'
 *       - in: path
 *         name: type
 *         required: true
 *         schema:
 *           type: string
 *           enum: [attraction, hotel, restaurant, cafe]
 *         description: Loại địa điểm cần lấy
 *       - in: query
 *         name: city
 *         schema:
 *           type: string
 *         description: Lọc theo ID thành phố
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Tìm kiếm tên địa điểm
 *       - in: query
 *         name: stars
 *         schema:
 *           type: integer
 *         description: Lọc theo số sao (chỉ cho hotel)
 *       - in: query
 *         name: minPrice
 *         schema:
 *           type: number
 *         description: Giá thấp nhất (hotel, restaurant, cafe)
 *       - in: query
 *         name: maxPrice
 *         schema:
 *           type: number
 *         description: Giá cao nhất (hotel, restaurant, cafe)
 *       - in: query
 *         name: minFee
 *         schema:
 *           type: number
 *         description: Phí vào cửa thấp nhất (chỉ cho attraction)
 *       - in: query
 *         name: maxFee
 *         schema:
 *           type: number
 *         description: Phí vào cửa cao nhất (chỉ cho attraction)
 *       - in: query
 *         name: cuisineType
 *         schema:
 *           type: string
 *         description: Loại ẩm thực (chỉ cho restaurant)
 *     responses:
 *       200:
 *         description: Lấy danh sách thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 total:
 *                   type: integer
 *                   description: Tổng số địa điểm khớp bộ lọc trước khi chia trang
 *                 page: { type: integer, description: Chỉ có khi bật phân trang }
 *                 limit: { type: integer, description: Chỉ có khi bật phân trang }
 *                 totalPages: { type: integer, description: Chỉ có khi bật phân trang }
 *                 hasNextPage: { type: boolean }
 *                 hasPreviousPage: { type: boolean }
 *                 places:
 *                   type: array
 *                   items:
 *                     type: object
 *       400:
 *         description: Tham số phân trang hoặc bộ lọc không hợp lệ (VALIDATION_ERROR).
 */
router.get('/:type', getPlaces);

/**
 * @swagger
 * /places/{type}/{id}:
 *   get:
 *     summary: Xem thông tin chi tiết một địa điểm theo loại và ID
 *     tags: [Places]
 *     parameters:
 *       - in: path
 *         name: type
 *         required: true
 *         schema:
 *           type: string
 *           enum: [attraction, hotel, restaurant, cafe]
 *         description: Loại địa điểm
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ID của địa điểm
 *     responses:
 *       200:
 *         description: Thành công
 *       404:
 *         description: Không tìm thấy địa điểm
 */
router.get('/:type/:id', getPlaceById);

export default router;
