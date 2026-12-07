import express from 'express';
import { getExplorePlaces, getExplorePlace } from '../../controllers/customer/exploreController.js';
import { getExploreHome } from '../../controllers/customer/exploreHomeController.js';

const router = express.Router();
/**
 * @swagger
 * components:
 *   schemas:
 *     ExplorePlace:
 *       type: object
 *       description: Bản ghi địa điểm từ DB kèm kind; giữ các trường giá gốc theo từng loại.
 *       properties:
 *         _id: { type: string }
 *         name: { type: string }
 *         kind: { type: string, enum: [attraction, hotel, restaurant, cafe] }
 *         city:
 *           type: object
 *           nullable: true
 *           properties:
 *             _id: { type: string }
 *             name: { type: string }
 *         images: { type: array, items: { type: string } }
 *         rating: { type: number }
 *         numReviews: { type: integer }
 *         admissionFee: { type: number, description: Giá vé attraction }
 *         pricePerNight: { type: number, description: Giá phòng hotel mỗi đêm }
 *         price: { type: number, description: Giá tham khảo restaurant/cafe }
 *     ExplorePlacePage:
 *       allOf:
 *         - $ref: '#/components/schemas/PaginatedPlaces'
 *         - type: object
 *           properties:
 *             places:
 *               type: array
 *               items: { $ref: '#/components/schemas/ExplorePlace' }
 *             sort: { type: string }
 *             appliedFilters: { type: object, description: Chỉ các bộ lọc đang có hiệu lực; giá và điểm là number }
 *             availableSorts:
 *               type: array
 *               items:
 *                 type: object
 *                 properties:
 *                   value: { type: string }
 *                   label: { type: string }
 *     ExploreSection:
 *       type: object
 *       properties:
 *         kind: { type: string }
 *         label: { type: string }
 *         total: { type: integer }
 *         browsePath: { type: string, description: Đường dẫn tương đối của FE để xem toàn bộ kết quả }
 *         places:
 *           type: array
 *           items: { $ref: '#/components/schemas/ExplorePlace' }
 *     ExplorePresentation:
 *       type: object
 *       properties:
 *         categoryLabel: { type: string }
 *         price:
 *           type: object
 *           properties:
 *             amount: { type: number, nullable: true, description: null là chưa có giá; 0 là miễn phí }
 *             currency: { type: string, enum: [VND] }
 *             unit: { type: string, enum: [night, ticket, reference] }
 *             unitLabel: { type: string }
 *             label: { type: string }
 *             isFree: { type: boolean }
 *         mapUrl: { type: string, nullable: true }
 *         directionsUrl: { type: string, nullable: true }
 *         sharePath: { type: string, description: Ghép với origin của FE để chia sẻ, không ghép với domain API }
 *         browsePath: { type: string }
 * /explore/home:
 *   get:
 *     summary: Dữ liệu trang chủ theo thành phố với 4 nhóm địa điểm và top đánh giá
 *     description: |
 *       Một request trả counts, danh mục, 4 sections và topRated. Không tạo dữ liệu giả.
 *       Mỗi nhóm tối đa limit phần tử. TopRated chỉ nhận địa điểm có rating > 0 và numReviews > 0.
 *     tags: [Explore]
 *     parameters:
 *       - in: query
 *         name: city
 *         schema: { type: string }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 12, default: 6 }
 *     responses:
 *       200:
 *         description: Dữ liệu trang chủ lấy trực tiếp từ các collection địa điểm.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 selectedCity: { type: object, nullable: true }
 *                 limit: { type: integer }
 *                 totals:
 *                   type: object
 *                   properties:
 *                     places: { type: integer }
 *                     reviewedPlaces: { type: integer }
 *                 categories:
 *                   type: array
 *                   description: kind, label, total và browsePath; không có places.
 *                   items: { type: object }
 *                 topRated:
 *                   type: object
 *                   properties:
 *                     total: { type: integer }
 *                     browsePath: { type: string }
 *                     places:
 *                       type: array
 *                       items: { $ref: '#/components/schemas/ExplorePlace' }
 *                 sections:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/ExploreSection' }
 *       400:
 *         description: City sai định dạng hoặc limit ngoài 1–12.
 *       404:
 *         description: Thành phố không tồn tại (CITY_NOT_FOUND).
 */
router.get('/home', getExploreHome);
/**
 * @swagger
 * /explore/places/{type}:
 *   get:
 *     summary: Khám phá địa điểm với bộ lọc, sắp xếp và phân trang độc lập
 *     description: |
 *       Luôn phân trang, mặc định 12 địa điểm. recommended/rating_desc ưu tiên rating rồi số review.
 *       reviews_desc ưu tiên số review. Giá chưa có luôn nằm cuối ở cả hai chiều sắp xếp.
 *       price_asc/price_desc chỉ dùng khi chọn một loại để so sánh cùng đơn vị, không nhận type=all.
 *       Mỗi phần tử có kind; city trả { _id, name } hoặc null. Các API /places hiện có giữ nguyên.
 *     tags: [Explore]
 *     parameters:
 *       - in: path
 *         name: type
 *         required: true
 *         schema: { type: string, enum: [all, attraction, hotel, restaurant, cafe] }
 *       - $ref: '#/components/parameters/PlacePage'
 *       - $ref: '#/components/parameters/PlaceLimit'
 *       - in: query
 *         name: sort
 *         schema: { type: string, default: recommended, enum: [recommended, rating_desc, reviews_desc, price_asc, price_desc] }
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
 *         name: minRating
 *         schema: { type: number, minimum: 0, maximum: 5 }
 *         description: Điểm đánh giá cộng đồng tối thiểu; khác hạng sao khách sạn.
 *       - in: query
 *         name: cuisineType
 *         schema: { type: string, maxLength: 100 }
 *     responses:
 *       200:
 *         description: Tổng số kết quả khớp bộ lọc và một trang đã sắp xếp tại database.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ExplorePlacePage'
 *       400:
 *         description: Bộ lọc, sort hoặc phân trang không hợp lệ.
 */
router.get('/places/:type', getExplorePlaces);
/**
 * @swagger
 * /explore/places/{type}/{id}:
 *   get:
 *     summary: Chi tiết địa điểm kèm dữ liệu trình bày giá và link bản đồ/chia sẻ
 *     description: Chỉ đọc; không thay dữ liệu địa điểm hoặc API chi tiết cũ.
 *     tags: [Explore]
 *     parameters:
 *       - in: path
 *         name: type
 *         required: true
 *         schema: { type: string, enum: [attraction, hotel, restaurant, cafe] }
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Bản ghi gốc có kind và presentation được suy ra lúc đọc.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 place: { $ref: '#/components/schemas/ExplorePlace' }
 *                 presentation: { $ref: '#/components/schemas/ExplorePresentation' }
 *       400:
 *         description: Loại địa điểm không hợp lệ.
 *       404:
 *         description: Không tìm thấy địa điểm (PLACE_NOT_FOUND).
 */
router.get('/places/:type/:id', getExplorePlace);
export default router;
