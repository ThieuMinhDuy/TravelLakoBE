import express from 'express';
import { getExplorePlaces, getExplorePlace } from '../../controllers/customer/exploreController.js';
import { getExploreHome } from '../../controllers/customer/exploreHomeController.js';

const router = express.Router();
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
 *         name: cuisineType
 *         schema: { type: string, maxLength: 100 }
 *     responses:
 *       200:
 *         description: Tổng số kết quả khớp bộ lọc và một trang đã sắp xếp tại database.
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/PaginatedPlaces'
 *       400:
 *         description: Bộ lọc, sort hoặc phân trang không hợp lệ.
 */
router.get('/places/:type', getExplorePlaces);
router.get('/places/:type/:id', getExplorePlace);
export default router;
