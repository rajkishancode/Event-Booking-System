'use strict';

const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const { authenticate, authorize } = require('../middleware/auth');
const { ROLES } = require('../data/store');
const eventController = require('../controllers/eventController');
const bookingController = require('../controllers/bookingController');

const router = express.Router();

// Everything below requires authentication.
router.use(authenticate);

// Browse / read — available to any authenticated user (organizers & customers).
router.get('/', asyncHandler(eventController.listEvents));
router.get('/:id', asyncHandler(eventController.getEvent));

// Write operations — organizers only (ownership enforced in controller).
router.post('/', authorize(ROLES.ORGANIZER), asyncHandler(eventController.createEvent));
router.put('/:id', authorize(ROLES.ORGANIZER), asyncHandler(eventController.updateEvent));
router.delete('/:id', authorize(ROLES.ORGANIZER), asyncHandler(eventController.deleteEvent));

// Organizer views the bookings for their own event.
router.get(
  '/:id/bookings',
  authorize(ROLES.ORGANIZER),
  asyncHandler(eventController.listEventBookings)
);

// Customer books tickets for an event (nested under the event resource).
router.post(
  '/:id/bookings',
  authorize(ROLES.CUSTOMER),
  asyncHandler(bookingController.createBooking)
);

module.exports = router;
