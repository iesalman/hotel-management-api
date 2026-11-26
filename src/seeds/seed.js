import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import Room, { ROOM_TYPES } from "../models/rooms.model.js";
import Booking from "../models/booking.model.js";
import { calculateNights } from "../utils/dateUtils.js";

const clientNames = [
  "James Wilson",
  "Emma Watson",
  "Liam Smith",
  "Olivia Johnson",
  "Noah Williams",
  "Sophia Brown",
  "Lucas Garcia",
  "Mia Martinez",
  "Mason Davis",
  "Isabella Rodriguez",
  "Ethan Miller",
  "Ava Taylor",
  "Alexander Anderson",
  "Charlotte Thomas",
  "Benjamin Jackson",
  "Amelia White",
  "Daniel Harris",
  "Harper Martin",
  "Henry Clark",
  "Evelyn Lewis",
  "Sebastian Lee",
  "Abigail Walker",
  "Jack Hall",
  "Emily Allen",
  "Owen Young",
  "Ella King",
  "Samuel Wright",
  "Scarlett Scott",
  "David Green",
  "Chloe Adams",
  "Joseph Baker",
  "Grace Gonzalez",
];

const seedDatabase = async () => {
  try {
    const mongoUri = process.env.MONGODB_CONNECTION;
    if (!mongoUri) {
      throw new Error("MONGODB_CONNECTION is missing in environment variables");
    }

    console.log("Connecting to MongoDB...");
    await mongoose.connect(mongoUri);
    console.log("Connected successfully.");

    // 1. Reset database
    console.log("Clearing existing bookings and rooms collections...");
    await Booking.deleteMany({});
    await Room.deleteMany({});
    console.log("Database cleared.");

    // 2. Seed 100 rooms (Room 101 to Room 200)
    console.log("Seeding exactly 100 rooms (101 - 200)...");
    const roomsToInsert = [];
    const maintenanceRoomNumbers = [105, 118, 142, 167, 195]; // ~5% maintenance

    for (let num = 101; num <= 200; num++) {
      let type = "STANDARD";
      let price = 60 + ((num - 101) % 5) * 8; // $60 - $92

      if (num >= 161 && num <= 185) {
        type = "DELUXE";
        price = 120 + ((num - 161) % 5) * 10; // $120 - $160
      } else if (num >= 186) {
        type = "SUITE";
        price = 190 + ((num - 186) % 5) * 15; // $190 - $250
      }

      roomsToInsert.push({
        roomNumber: num,
        price,
        type,
        isUnderMaintenance: maintenanceRoomNumbers.includes(num),
      });
    }

    const createdRooms = await Room.insertMany(roomsToInsert);
    await Room.createIndexes();
    console.log(`Seeded ${createdRooms.length} rooms successfully.`);

    // 3. Seed 25-30 realistic bookings
    console.log("Generating realistic bookings (past, current, future)...");

    const now = new Date();
    const todayUTC = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const addDays = (baseDate, days) => {
      const d = new Date(baseDate);
      d.setUTCDate(d.getUTCDate() + days);
      return d;
    };

    // Filter active (non-maintenance) rooms for bookings
    const activeRooms = createdRooms.filter((r) => !r.isUnderMaintenance);
    let roomIndex = 0;
    const bookingsToInsert = [];

    // Category A: Past Stays (Checked Out) - 8 bookings
    for (let i = 0; i < 8; i++) {
      const room = activeRooms[roomIndex++];
      const start = addDays(todayUTC, -14 + i);
      const end = addDays(start, 3 + (i % 3));
      const totalNights = calculateNights(start, end);
      const totalPrice = totalNights * room.price;

      bookingsToInsert.push({
        roomId: room._id,
        clientName: clientNames[i],
        clientPhone: `+1-555-010${i}`,
        startDate: start,
        endDate: end,
        totalNights,
        totalPrice,
        paidAmount: totalPrice, // fully paid
        remainingAmount: 0,
        paymentStatus: "PAID",
        bookingStatus: "CHECKED_OUT",
      });
    }

    // Category B: Current Stays (Occupied Today) - 8 bookings
    for (let i = 0; i < 8; i++) {
      const room = activeRooms[roomIndex++];
      const start = addDays(todayUTC, -2 - (i % 2));
      const end = addDays(todayUTC, 2 + (i % 3));
      const totalNights = calculateNights(start, end);
      const totalPrice = totalNights * room.price;
      const isPaid = i % 2 === 0;
      const paidAmount = isPaid ? totalPrice : Math.round(totalPrice * 0.5);

      bookingsToInsert.push({
        roomId: room._id,
        clientName: clientNames[8 + i],
        clientPhone: `+1-555-020${i}`,
        startDate: start,
        endDate: end,
        totalNights,
        totalPrice,
        paidAmount,
        remainingAmount: totalPrice - paidAmount,
        paymentStatus: isPaid ? "PAID" : "PARTIAL",
        bookingStatus: "CHECKED_IN",
      });
    }

    // Category C: Expected Check-Outs Today - 3 bookings
    for (let i = 0; i < 3; i++) {
      const room = activeRooms[roomIndex++];
      const start = addDays(todayUTC, -3 - i);
      const end = todayUTC; // Check out today
      const totalNights = calculateNights(start, end);
      const totalPrice = totalNights * room.price;

      bookingsToInsert.push({
        roomId: room._id,
        clientName: clientNames[16 + i],
        clientPhone: `+1-555-030${i}`,
        startDate: start,
        endDate: end,
        totalNights,
        totalPrice,
        paidAmount: totalPrice,
        remainingAmount: 0,
        paymentStatus: "PAID",
        bookingStatus: "CHECKED_IN",
      });
    }

    // Category D: Expected Check-Ins Today - 4 bookings
    for (let i = 0; i < 4; i++) {
      const room = activeRooms[roomIndex++];
      const start = todayUTC; // Check in today
      const end = addDays(todayUTC, 2 + i);
      const totalNights = calculateNights(start, end);
      const totalPrice = totalNights * room.price;
      const paidAmount = i % 2 === 0 ? Math.round(totalPrice * 0.4) : 0;

      bookingsToInsert.push({
        roomId: room._id,
        clientName: clientNames[19 + i],
        clientPhone: `+1-555-040${i}`,
        startDate: start,
        endDate: end,
        totalNights,
        totalPrice,
        paidAmount,
        remainingAmount: totalPrice - paidAmount,
        paymentStatus: paidAmount > 0 ? "PARTIAL" : "PENDING",
        bookingStatus: "CONFIRMED",
      });
    }

    // Category E: Future Reservations - 6 bookings
    for (let i = 0; i < 6; i++) {
      const room = activeRooms[roomIndex++];
      const start = addDays(todayUTC, 5 + i);
      const end = addDays(start, 3 + (i % 2));
      const totalNights = calculateNights(start, end);
      const totalPrice = totalNights * room.price;
      const paidAmount = i === 0 ? totalPrice : i === 1 ? Math.round(totalPrice * 0.5) : 0;

      bookingsToInsert.push({
        roomId: room._id,
        clientName: clientNames[23 + i],
        clientPhone: `+1-555-050${i}`,
        startDate: start,
        endDate: end,
        totalNights,
        totalPrice,
        paidAmount,
        remainingAmount: totalPrice - paidAmount,
        paymentStatus: paidAmount >= totalPrice ? "PAID" : paidAmount > 0 ? "PARTIAL" : "PENDING",
        bookingStatus: "CONFIRMED",
      });
    }

    // Category F: Cancelled Reservations - 2 bookings
    for (let i = 0; i < 2; i++) {
      const room = activeRooms[roomIndex++];
      const start = addDays(todayUTC, 8 + i);
      const end = addDays(start, 2);
      const totalNights = calculateNights(start, end);
      const totalPrice = totalNights * room.price;

      bookingsToInsert.push({
        roomId: room._id,
        clientName: clientNames[29 + i],
        clientPhone: `+1-555-060${i}`,
        startDate: start,
        endDate: end,
        totalNights,
        totalPrice,
        paidAmount: 0,
        remainingAmount: totalPrice,
        paymentStatus: "PENDING",
        bookingStatus: "CANCELLED",
      });
    }

    const createdBookings = await Booking.insertMany(bookingsToInsert);
    await Booking.createIndexes();
    console.log(`Seeded ${createdBookings.length} bookings successfully.`);

    console.log("\n================ SEEDING COMPLETE ================");
    console.log(`Total Rooms Seeded: ${createdRooms.length} (Room 101 to 200)`);
    console.log(`Rooms Under Maintenance: ${maintenanceRoomNumbers.length}`);
    console.log(`Total Bookings Seeded: ${createdBookings.length}`);
    console.log("Categories:");
    console.log("  - Past Stays (CHECKED_OUT): 8");
    console.log("  - Current Stays (CHECKED_IN): 8");
    console.log("  - Expected Check-Outs Today (CHECKED_IN ending today): 3");
    console.log("  - Expected Check-Ins Today (CONFIRMED starting today): 4");
    console.log("  - Future Reservations (CONFIRMED): 6");
    console.log("  - Cancelled Reservations (CANCELLED): 2");
    console.log("==================================================\n");

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error("Seeding error:", error);
    process.exit(1);
  }
};

seedDatabase();

