'use strict';

const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, authorize } = require('../middleware/auth');
const { ROLES } = require('../data/store');
const bookingController = require('../controllers/bookingController');

const router = express.Router();

// All booking-management routes are customer-only.
router.use(authenticate, authorize(ROLES.CUSTOMER));

router.get('/', asyncHandler(bookingController.listMyBookings));
router.get('/:id', asyncHandler(bookingController.getMyBooking));
router.post('/:id/cancel', asyncHandler(bookingController.cancelBooking));

module.exports = router;
