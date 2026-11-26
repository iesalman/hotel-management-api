import Room from "../models/rooms.model.js";
import Booking from "../models/booking.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/apiError.js";
import { successResponse } from "../utils/apiResponse.js";
import { normalizeDate, getTodayRange, calculateNights } from "../utils/dateUtils.js";

// @desc    List all rooms with pagination, search, and filters
// @route   GET /api/v1/rooms
export const getAllRooms = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20, search, type, isUnderMaintenance } = req.query;

  const filter = {};

  if (type) {
    filter.type = type;
  }

  if (typeof isUnderMaintenance === "boolean") {
    filter.isUnderMaintenance = isUnderMaintenance;
  }

  if (search !== undefined && search !== "") {
    const searchNum = Number(search);
    if (!isNaN(searchNum)) {
      filter.roomNumber = searchNum;
    }
  }

  const skip = (Number(page) - 1) * Number(limit);
  const total = await Room.countDocuments(filter);

  const rooms = await Room.find(filter)
    .sort({ roomNumber: 1 })
    .skip(skip)
    .limit(Number(limit));

  return successResponse(res, {
    message: "Rooms retrieved successfully",
    data: rooms,
    meta: {
      total,
      page: Number(page),
      limit: Number(limit),
      totalPages: Math.ceil(total / Number(limit)),
    },
  });
});

// @desc    Query available rooms for a given date range (for a new booking)
// @route   GET /api/v1/rooms/available
// @route   POST /api/v1/rooms/available
// @route   GET /api/v1/bookings/available-rooms
// @route   POST /api/v1/bookings/available-rooms
export const getAvailableRooms = asyncHandler(async (req, res) => {
  const startDate = req.body?.startDate || req.query?.startDate;
  const endDate = req.body?.endDate || req.query?.endDate;
  const type = req.body?.type || req.query?.type;

  if (!startDate || !endDate) {
    throw ApiError.badRequest("startDate and endDate are required");
  }

  const start = normalizeDate(startDate);
  const end = normalizeDate(endDate);

  if (end <= start) {
    throw ApiError.badRequest("endDate must be strictly greater than startDate");
  }

  const totalNights = calculateNights(start, end);

  // Find all active bookings that overlap with requested range
  const overlappingBookings = await Booking.find({
    bookingStatus: { $in: ["CONFIRMED", "CHECKED_IN"] },
    startDate: { $lt: end },
    endDate: { $gt: start },
  }).select("roomId");

  const bookedRoomIds = overlappingBookings.map((b) => b.roomId);

  const roomFilter = {
    _id: { $nin: bookedRoomIds },
    isUnderMaintenance: false,
  };

  if (type) {
    roomFilter.type = type;
  }

  const availableRooms = await Room.find(roomFilter).sort({ roomNumber: 1 });

  // Enrich with booking cost estimates for the prospective stay
  const roomsWithEstimates = availableRooms.map((room) => ({
    _id: room._id,
    roomNumber: room.roomNumber,
    type: room.type,
    dailyRate: room.price,
    totalNights,
    totalPrice: room.price * totalNights,
    isUnderMaintenance: room.isUnderMaintenance,
  }));

  return successResponse(res, {
    message: `Found ${availableRooms.length} available room(s) for the selected dates`,
    data: roomsWithEstimates,
    meta: {
      count: availableRooms.length,
      stayDetails: {
        startDate: start.toISOString().split("T")[0],
        endDate: end.toISOString().split("T")[0],
        totalNights,
      },
    },
  });
});

// @desc    Get room details with active booking status
// @route   GET /api/v1/rooms/:id
export const getRoomById = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) {
    throw ApiError.notFound(`Room with ID ${req.params.id} not found`);
  }

  const { start: todayStart, end: todayEnd } = getTodayRange();

  // Find if there is an active booking today for this room
  const activeBooking = await Booking.findOne({
    roomId: room._id,
    bookingStatus: { $in: ["CONFIRMED", "CHECKED_IN"] },
    startDate: { $lte: todayEnd },
    endDate: { $gte: todayStart },
  }).select("clientName clientPhone startDate endDate bookingStatus paymentStatus");

  let occupancyStatus = "AVAILABLE";
  if (room.isUnderMaintenance) {
    occupancyStatus = "MAINTENANCE";
  } else if (activeBooking) {
    occupancyStatus = activeBooking.bookingStatus === "CHECKED_IN" ? "OCCUPIED" : "RESERVED_TODAY";
  }

  return successResponse(res, {
    message: "Room details retrieved successfully",
    data: {
      room,
      occupancyStatus,
      currentBooking: activeBooking || null,
    },
  });
});

// @desc    Add a new room
// @route   POST /api/v1/rooms
export const createRoom = asyncHandler(async (req, res) => {
  const { roomNumber, price, isUnderMaintenance, type } = req.body;

  const existingRoom = await Room.findOne({ roomNumber });
  if (existingRoom) {
    throw ApiError.conflict(`Room with number ${roomNumber} already exists`);
  }

  const room = await Room.create({
    roomNumber,
    price,
    isUnderMaintenance: Boolean(isUnderMaintenance),
    type: type || "STANDARD",
  });

  return successResponse(res, {
    statusCode: 201,
    message: "Room created successfully",
    data: room,
  });
});

// @desc    Update room details or price
// @route   PUT /api/v1/rooms/:id
export const updateRoom = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) {
    throw ApiError.notFound(`Room with ID ${req.params.id} not found`);
  }

  const { price, isUnderMaintenance, type } = req.body;

  if (price !== undefined) room.price = price;
  if (isUnderMaintenance !== undefined) room.isUnderMaintenance = isUnderMaintenance;
  if (type !== undefined) room.type = type;

  await room.save();

  return successResponse(res, {
    message: "Room updated successfully",
    data: room,
  });
});

// @desc    Toggle or update isUnderMaintenance status
// @route   PATCH /api/v1/rooms/:id/maintenance
export const toggleMaintenance = asyncHandler(async (req, res) => {
  const room = await Room.findById(req.params.id);
  if (!room) {
    throw ApiError.notFound(`Room with ID ${req.params.id} not found`);
  }

  const targetStatus =
    req.body.isUnderMaintenance !== undefined
      ? Boolean(req.body.isUnderMaintenance)
      : !room.isUnderMaintenance;

  // Domain rule: If enabling maintenance, check if room currently has an active guest (CHECKED_IN)
  if (targetStatus === true) {
    const { start: todayStart, end: todayEnd } = getTodayRange();
    const activeStay = await Booking.findOne({
      roomId: room._id,
      bookingStatus: "CHECKED_IN",
      startDate: { $lte: todayEnd },
      endDate: { $gte: todayStart },
    });

    if (activeStay) {
      throw ApiError.badRequest(
        `Cannot put room ${room.roomNumber} under maintenance while it is currently occupied (Guest: ${activeStay.clientName}). Please check out the guest first.`
      );
    }
  }

  room.isUnderMaintenance = targetStatus;
  await room.save();

  return successResponse(res, {
    message: `Room ${room.roomNumber} maintenance status set to ${targetStatus}`,
    data: room,
  });
});

