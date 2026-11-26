import express from "express";
import {
  getAllBookings,
  getBookingById,
  createBooking,
  updateBooking,
  registerPayment,
  checkInBooking,
  checkOutBooking,
  cancelBooking,
} from "../controllers/booking.controller.js";
import { getAvailableRooms } from "../controllers/rooms.controller.js";
import { validate } from "../middlewares/validate.js";
import {
  createBookingSchema,
  updateBookingSchema,
  registerPaymentSchema,
  queryBookingsSchema,
  mongoIdParamSchema,
} from "../validators/booking.validator.js";
import { queryAvailableRoomsSchema } from "../validators/room.validator.js";

const router = express.Router();

router
  .route("/")
  .get(validate(queryBookingsSchema, "query"), getAllBookings)
  .post(validate(createBookingSchema, "body"), createBooking);

router
  .route("/available-rooms")
  .get(validate(queryAvailableRoomsSchema, "query"), getAvailableRooms)
  .post(validate(queryAvailableRoomsSchema, "body"), getAvailableRooms);

router
  .route("/:id")
  .get(validate(mongoIdParamSchema, "params"), getBookingById)
  .put(
    validate(mongoIdParamSchema, "params"),
    validate(updateBookingSchema, "body"),
    updateBooking
  );

router
  .route("/:id/payment")
  .patch(
    validate(mongoIdParamSchema, "params"),
    validate(registerPaymentSchema, "body"),
    registerPayment
  );

router
  .route("/:id/check-in")
  .patch(validate(mongoIdParamSchema, "params"), checkInBooking);

router
  .route("/:id/check-out")
  .patch(validate(mongoIdParamSchema, "params"), checkOutBooking);

router
  .route("/:id/cancel")
  .patch(validate(mongoIdParamSchema, "params"), cancelBooking);

export default router;

