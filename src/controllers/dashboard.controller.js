import Room from "../models/rooms.model.js";
import Booking from "../models/booking.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import { successResponse } from "../utils/apiResponse.js";
import { getTodayRange } from "../utils/dateUtils.js";

// @desc    Get high-level operational metrics for today
// @route   GET /api/v1/dashboard/overview
export const getOverview = asyncHandler(async (req, res) => {
  const { start: todayStart, end: todayEnd, now } = getTodayRange();

  // Total rooms and rooms under maintenance
  const [totalRooms, maintenanceRooms] = await Promise.all([
    Room.countDocuments(),
    Room.countDocuments({ isUnderMaintenance: true }),
  ]);

  // Occupied rooms today: guests with status CHECKED_IN where today is within their stay
  const occupiedBookings = await Booking.find({
    bookingStatus: "CHECKED_IN",
    startDate: { $lte: todayEnd },
    endDate: { $gte: todayStart },
  }).distinct("roomId");

  const occupiedRoomsCount = occupiedBookings.length;

  // Available rooms today = total rooms - maintenance rooms - occupied rooms
  // To be precise: count rooms where isUnderMaintenance is false and not in occupiedBookings
  const availableRoomsCount = await Room.countDocuments({
    _id: { $nin: occupiedBookings },
    isUnderMaintenance: false,
  });

  // Today's expected check-ins (CONFIRMED bookings starting today)
  const todayExpectedCheckIns = await Booking.countDocuments({
    bookingStatus: "CONFIRMED",
    startDate: { $gte: todayStart, $lte: todayEnd },
  });

  // Today's expected check-outs (CHECKED_IN bookings ending today)
  const todayExpectedCheckOuts = await Booking.countDocuments({
    bookingStatus: "CHECKED_IN",
    endDate: { $gte: todayStart, $lte: todayEnd },
  });

  return successResponse(res, {
    message: "Today's dashboard overview retrieved successfully",
    data: {
      date: now.toISOString().split("T")[0],
      totalRooms,
      occupiedRooms: occupiedRoomsCount,
      availableRooms: availableRoomsCount,
      roomsUnderMaintenance: maintenanceRooms,
      todayExpectedCheckIns,
      todayExpectedCheckOuts,
    },
  });
});

// @desc    Get financial summary (revenue, collected, outstanding balances)
// @route   GET /api/v1/dashboard/financial-summary
export const getFinancialSummary = asyncHandler(async (req, res) => {
  const aggregation = await Booking.aggregate([
    {
      $match: {
        bookingStatus: { $ne: "CANCELLED" },
      },
    },
    {
      $group: {
        _id: null,
        totalExpectedRevenue: { $sum: "$totalPrice" },
        totalCollectedRevenue: { $sum: "$paidAmount" },
        totalOutstandingBalance: { $sum: "$remainingAmount" },
        totalBookings: { $sum: 1 },
      },
    },
  ]);

  // Breakdown by payment status
  const statusBreakdown = await Booking.aggregate([
    {
      $match: {
        bookingStatus: { $ne: "CANCELLED" },
      },
    },
    {
      $group: {
        _id: "$paymentStatus",
        count: { $sum: 1 },
        totalAmount: { $sum: "$totalPrice" },
        paidAmount: { $sum: "$paidAmount" },
        remainingAmount: { $sum: "$remainingAmount" },
      },
    },
  ]);

  const summary = aggregation[0] || {
    totalExpectedRevenue: 0,
    totalCollectedRevenue: 0,
    totalOutstandingBalance: 0,
    totalBookings: 0,
  };

  return successResponse(res, {
    message: "Financial summary retrieved successfully",
    data: {
      totalExpectedRevenue: summary.totalExpectedRevenue,
      totalCollectedRevenue: summary.totalCollectedRevenue,
      totalOutstandingBalance: summary.totalOutstandingBalance,
      totalActiveBookingsCount: summary.totalBookings,
      breakdownByPaymentStatus: statusBreakdown,
    },
  });
});

// @desc    Get current occupancy percentage
// @route   GET /api/v1/dashboard/occupancy-rate
export const getOccupancyRate = asyncHandler(async (req, res) => {
  const { start: todayStart, end: todayEnd } = getTodayRange();

  const [totalRooms, maintenanceRooms, occupiedRoomIds] = await Promise.all([
    Room.countDocuments(),
    Room.countDocuments({ isUnderMaintenance: true }),
    Booking.find({
      bookingStatus: "CHECKED_IN",
      startDate: { $lte: todayEnd },
      endDate: { $gte: todayStart },
    }).distinct("roomId"),
  ]);

  const occupiedRooms = occupiedRoomIds.length;
  const totalActiveRooms = totalRooms - maintenanceRooms;

  const occupancyRate =
    totalActiveRooms > 0
      ? Number(((occupiedRooms / totalActiveRooms) * 100).toFixed(2))
      : 0;

  return successResponse(res, {
    message: "Occupancy rate calculated successfully",
    data: {
      totalRooms,
      roomsUnderMaintenance: maintenanceRooms,
      totalActiveRooms,
      occupiedRooms,
      occupancyPercentage: occupancyRate,
      formattedRate: `${occupancyRate}%`,
    },
  });
});

