import express from 'express';
import { getPlaceReviews, getMyReviews, createReview, deleteMyReview } from '../../controllers/customer/reviewController.js';
import { protect } from '../../middleware/authMiddleware.js';

const router = express.Router();

/**
 * @swagger
 * components:
 *   schemas:
 *     Review:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *         user:
 *           type: string
 *           description: ID của User viết review
 *         itemType:
 *           type: string
 *           enum: [Attraction, Hotel, Restaurant, Cafe]
 *         itemId:
 *           type: string
 *           description: ID của địa điểm
 *         rating:
 *           type: number
 *           minimum: 1
 *           maximum: 5
 *         comment:
 *           type: string
 *       example:
 *         _id: "60d0fe4f5311236168a109cb"
 *         user: "60d0fe4f5311236168a109ca"
 *         itemType: "Hotel"
 *         itemId: "60d0fe4f5311236168a109c9"
 *         rating: 5
 *         comment: "Khách sạn rất đẹp, phục vụ chu đáo!"
 *
 *     MyReview:
 *       type: object
 *       properties:
 *         _id:
 *           type: string
 *         rating:
 *           type: number
 *         comment:
 *           type: string
 *         itemType:
 *           type: string
 *           enum: [Attraction, Hotel, Restaurant, Cafe]
 *         createdAt:
 *           type: string
 *           format: date-time
 *         itemId:
 *           type: object
 *           description: Địa điểm được đánh giá (đã populate)
 *           properties:
 *             _id:
 *               type: string
 *             name:
 *               type: string
 *             images:
 *               type: array
 *               items:
 *                 type: string
 *             address:
 *               type: string
 *             rating:
 *               type: number
 *             city:
 *               type: object
 *               properties:
 *                 _id:
 *                   type: string
 *                 name:
 *                   type: string
 */

/**
 * @swagger
 * /reviews/me:
 *   get:
 *     summary: Lấy danh sách đánh giá của người dùng hiện tại (mới nhất trước)
 *     description: Bỏ qua các đánh giá mà địa điểm đã bị xóa; `total` bằng số phần tử trong `reviews`.
 *     tags: [Reviews]
 *     security:
 *       - cookieAuth: []
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 total:
 *                   type: integer
 *                 reviews:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/MyReview'
 *       401:
 *         description: Chưa đăng nhập
 */
// Khai báo trước '/:itemType/:itemId'
router.get('/me', protect, getMyReviews);

/**
 * @swagger
 * /reviews/{itemType}/{itemId}:
 *   get:
 *     summary: Lấy danh sách đánh giá của một địa điểm cụ thể
 *     tags: [Reviews]
 *     parameters:
 *       - in: path
 *         name: itemType
 *         required: true
 *         schema:
 *           type: string
 *           enum: [Attraction, Hotel, Restaurant, Cafe]
 *         description: Loại địa điểm
 *       - in: path
 *         name: itemId
 *         required: true
 *         schema:
 *           type: string
 *         description: ID của địa điểm
 *     responses:
 *       200:
 *         description: Thành công
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 total:
 *                   type: integer
 *                 reviews:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Review'
 */
router.get('/:itemType/:itemId', getPlaceReviews);

/**
 * @swagger
 * /reviews:
 *   post:
 *     summary: Viết đánh giá mới cho địa điểm (Yêu cầu Đăng nhập)
 *     description: |
 *       rating phải là sao nguyên 1–5; vẫn chấp nhận chuỗi số như "5" từ client cũ và lưu thành number.
 *       comment phải là chuỗi có nội dung, được trim hai đầu rồi kiểm tra độ dài tối đa 2000 ký tự.
 *       Không cắt ngắn nội dung quá dài. Dữ liệu sai được từ chối trước khi truy vấn địa điểm hoặc lưu review.
 *     tags: [Reviews]
 *     security:
 *       - cookieAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - itemType
 *               - itemId
 *               - rating
 *               - comment
 *             properties:
 *               itemType:
 *                 type: string
 *                 enum: [Attraction, Hotel, Restaurant, Cafe]
 *               itemId:
 *                 type: string
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *                 description: Sao nguyên 1–5. Chuỗi số nguyên như "5" vẫn được hỗ trợ để tương thích client cũ.
 *               comment:
 *                 type: string
 *                 minLength: 1
 *                 pattern: '\S'
 *                 description: Từ 1 đến 2000 ký tự sau khi trim khoảng trắng hai đầu; giữ nguyên xuống dòng bên trong.
 *                 example: "Địa điểm đẹp, phục vụ tốt."
 *     responses:
 *       201:
 *         description: Viết đánh giá thành công
 *       400:
 *         description: Thiếu trường (MISSING_FIELDS), sai sao/nội dung (VALIDATION_ERROR), hoặc đã đánh giá (REVIEW_EXISTS).
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: Chưa đăng nhập
 */
router.post('/', protect, createReview);

/**
 * @swagger
 * /reviews/{id}:
 *   delete:
 *     summary: Xóa đánh giá của chính mình (Yêu cầu Đăng nhập)
 *     tags: [Reviews]
 *     security:
 *       - cookieAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: ID của đánh giá cần xóa
 *     responses:
 *       200:
 *         description: Xóa thành công
 *       401:
 *         description: Chưa đăng nhập
 *       403:
 *         description: Không phải chủ sở hữu review
 *       404:
 *         description: Không tìm thấy đánh giá
 */
router.delete('/:id', protect, deleteMyReview);

export default router;
