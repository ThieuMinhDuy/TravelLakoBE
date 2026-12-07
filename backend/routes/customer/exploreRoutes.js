import express from 'express';
import { getExplorePlaces } from '../../controllers/customer/exploreController.js';

const router = express.Router();
router.get('/places/:type', getExplorePlaces);
export default router;
