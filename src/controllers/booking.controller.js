import Booking from "../models/booking.model.js";
import Room from "../models/rooms.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/apiError.js";
import { successResponse } from "../utils/apiResponse.js";
import { normalizeDate, calculateNights } from "../utils/dateUtils.js";
import { roomLock } from "../utils/concurrencyLock.js";

// @desc    List all bookings with filters and pagination
// @route   GET /api/v1/bookings
export const getAllBookings = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 20,
    status,
    paymentStatus,
    startDate,
    endDate,
    roomNumber,
    clientPhone,
  } = req.query;

  const filter = {};

  if (status) {
    filter.bookingStatus = status;
  }

  if (paymentStatus) {
    filter.paymentStatus = paymentStatus;
  }

  if (clientPhone) {
    filter.clientPhone = { $regex: clientPhone, $options: "i" };
  }

  if (startDate || endDate) {
    if (startDate && endDate) {
      const start = normalizeDate(startDate);
      const end = normalizeDate(endDate);
      filter.startDate = { $gte: start };
      filter.endDate = { $lte: end };
    } else if (startDate) {
      filter.startDate = { $gte: normalizeDate(startDate) };
    } else if (endDate) {
      filter.endDate = { $lte: normalizeDate(endDate) };
    }
  }

  if (roomNumber !== undefined && roomNumber !== "") {
    const targetRoom = await Room.findOne({ roomNumber: Number(roomNumber) });
    if (!targetRoom) {
      return successResponse(res, {
        message: "Bookings retrieved successfully",
        data: [],
        meta: { total: 0, page: Number(page), limit: Number(limit), totalPages: 0 },
      });
    }
    filter.roomId = targetRoom._id;
  }

  const skip = (Number(page) - 1) * Number(limit);
  const total = await Booking.countDocuments(filter);

  const bookings = await Booking.find(filter)
    .populate("roomId", "roomNumber type price isUnderMaintenance")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  return successResponse(res, {
    message: "Bookings retrieved successfully",
    data: bookings,
    meta: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)),
    },
  });
});

// @desc    Get detailed booking profile populated with room details
// @route   GET /api/v1/bookings/:id
export const getBookingById = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate(
    "roomId",
    "roomNumber type price isUnderMaintenance"
  );

  if (!booking) {
    throw ApiError.notFound(`Booking with ID ${req.params.id} not found`);
  }

  return successResponse(res, {
    message: "Booking retrieved successfully",
    data: booking,
  });
});

// @desc    Create new booking with atomic concurrency and overbooking prevention
// @route   POST /api/v1/bookings
export const createBooking = asyncHandler(async (req, res) => {
  const { roomId, clientName, clientPhone, startDate, endDate, paidAmount = 0 } = req.body;

  const start = normalizeDate(startDate);
  const end = normalizeDate(endDate);

  if (end <= start) {
    throw ApiError.badRequest("endDate must be strictly greater than startDate");
  }

  // Atomic lock on roomId to eliminate race conditions
  const newBooking = await roomLock.runExclusive(roomId, async () => {
    // 1. Check room existence and maintenance status
    const room = await Room.findById(roomId);
    if (!room) {
      throw ApiError.notFound(`Room with ID ${roomId} does not exist`);
    }

    if (room.isUnderMaintenance) {
      throw ApiError.badRequest(
        `Room ${room.roomNumber} is currently under maintenance and cannot be booked`
      );
    }

    // 2. Overbooking prevention (active booking overlap condition)
    const existingConflict = await Booking.findOne({
      roomId: room._id,
      bookingStatus: { $in: ["CONFIRMED", "CHECKED_IN"] },
      startDate: { $lt: end },
      endDate: { $gt: start },
    });

    if (existingConflict) {
      throw ApiError.conflict(
        `Room ${room.roomNumber} is already booked from ${
          existingConflict.startDate.toISOString().split("T")[0]
        } to ${existingConflict.endDate.toISOString().split("T")[0]}`
      );
    }

    // 3. Server-side computations
    const totalNights = calculateNights(start, end);
    const totalPrice = totalNights * room.price;
    const initialPaid = Number(paidAmount) || 0;

    const booking = new Booking({
      roomId: room._id,
      clientName,
      clientPhone,
      startDate: start,
      endDate: end,
      totalNights,
      totalPrice,
      paidAmount: initialPaid,
      bookingStatus: "CONFIRMED",
    });

    await booking.save();
    return booking.populate("roomId", "roomNumber type price isUnderMaintenance");
  });

  return successResponse(res, {
    statusCode: 201,
    message: "Booking created successfully",
    data: newBooking,
  });
});

// @desc    Update client info or booking dates (with overlap re-verification)
// @route   PUT /api/v1/bookings/:id
export const updateBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    throw ApiError.notFound(`Booking with ID ${req.params.id} not found`);
  }

  if (booking.bookingStatus === "CANCELLED" || booking.bookingStatus === "CHECKED_OUT") {
    throw ApiError.badRequest(
      `Cannot update a booking that has been ${booking.bookingStatus.toLowerCase()}`
    );
  }

  const { clientName, clientPhone, startDate, endDate } = req.body;

  if (clientName) booking.clientName = clientName;
  if (clientPhone) booking.clientPhone = clientPhone;

  // Handle date modification
  if (startDate || endDate) {
    const newStart = startDate ? normalizeDate(startDate) : booking.startDate;
    const newEnd = endDate ? normalizeDate(endDate) : booking.endDate;

    if (newEnd <= newStart) {
      throw ApiError.badRequest("endDate must be strictly greater than startDate");
    }

    // Lock and check for conflicts
    await roomLock.runExclusive(booking.roomId.toString(), async () => {
      const conflict = await Booking.findOne({
        _id: { $ne: booking._id },
        roomId: booking.roomId,
        bookingStatus: { $in: ["CONFIRMED", "CHECKED_IN"] },
        startDate: { $lt: newEnd },
        endDate: { $gt: newStart },
      });

      if (conflict) {
        throw ApiError.conflict(
          `Cannot reschedule: Room is already booked for the requested dates by another reservation`
        );
      }

      const room = await Room.findById(booking.roomId);
      const totalNights = calculateNights(newStart, newEnd);
      booking.startDate = newStart;
      booking.endDate = newEnd;
      booking.totalNights = totalNights;
      booking.totalPrice = totalNights * room.price;
    });
  }

  await booking.save();
  await booking.populate("roomId", "roomNumber type price isUnderMaintenance");

  return successResponse(res, {
    message: "Booking updated successfully",
    data: booking,
  });
});

// @desc    Register an incremental payment
// @route   PATCH /api/v1/bookings/:id/payment
export const registerPayment = asyncHandler(async (req, res) => {
  const { amount } = req.body;
  const paymentAmount = Number(amount);

  if (isNaN(paymentAmount) || paymentAmount <= 0) {
    throw ApiError.badRequest("Payment amount must be a positive number");
  }

  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    throw ApiError.notFound(`Booking with ID ${req.params.id} not found`);
  }

  if (booking.bookingStatus === "CANCELLED") {
    throw ApiError.badRequest("Cannot register payment for a cancelled booking");
  }

  booking.paidAmount += paymentAmount;
  await booking.save();
  await booking.populate("roomId", "roomNumber type price");

  return successResponse(res, {
    message: `Payment of $${paymentAmount} registered successfully`,
    data: booking,
  });
});

// @desc    Transition status from CONFIRMED to CHECKED_IN
// @route   PATCH /api/v1/bookings/:id/check-in
export const checkInBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    throw ApiError.notFound(`Booking with ID ${req.params.id} not found`);
  }

  if (booking.bookingStatus !== "CONFIRMED") {
    throw ApiError.badRequest(
      `Only CONFIRMED bookings can be checked in. Current status: ${booking.bookingStatus}`
    );
  }

  // Check if room is under maintenance
  const room = await Room.findById(booking.roomId);
  if (room && room.isUnderMaintenance) {
    throw ApiError.badRequest(
      `Cannot check in: Room ${room.roomNumber} is currently under maintenance.`
    );
  }

  booking.bookingStatus = "CHECKED_IN";
  await booking.save();
  await booking.populate("roomId", "roomNumber type price");

  return successResponse(res, {
    message: "Guest checked in successfully",
    data: booking,
  });
});

// @desc    Transition status from CHECKED_IN to CHECKED_OUT
// @route   PATCH /api/v1/bookings/:id/check-out
export const checkOutBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    throw ApiError.notFound(`Booking with ID ${req.params.id} not found`);
  }

  if (booking.bookingStatus !== "CHECKED_IN") {
    throw ApiError.badRequest(
      `Only CHECKED_IN bookings can be checked out. Current status: ${booking.bookingStatus}`
    );
  }

  booking.bookingStatus = "CHECKED_OUT";
  await booking.save();
  await booking.populate("roomId", "roomNumber type price");

  return successResponse(res, {
    message: "Guest checked out successfully",
    data: booking,
  });
});

// @desc    Cancel booking and release room dates
// @route   PATCH /api/v1/bookings/:id/cancel
export const cancelBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    throw ApiError.notFound(`Booking with ID ${req.params.id} not found`);
  }

  if (booking.bookingStatus === "CHECKED_OUT") {
    throw ApiError.badRequest("Cannot cancel a booking that has already completed/checked out");
  }

  if (booking.bookingStatus === "CANCELLED") {
    throw ApiError.badRequest("Booking is already cancelled");
  }

  booking.bookingStatus = "CANCELLED";
  await booking.save();
  await booking.populate("roomId", "roomNumber type price");

  return successResponse(res, {
    message: "Booking cancelled successfully. Room dates are now released.",
    data: booking,
  });
});

