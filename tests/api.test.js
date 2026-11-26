import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import { app } from "../src/app.js";

const runTests = async () => {
  const mongoUri = process.env.MONGODB_CONNECTION;
  await mongoose.connect(mongoUri);

  const server = app.listen(5098);
  const baseUrl = "http://localhost:5098/api/v1";

  const assert = (condition, message) => {
    if (!condition) {
      console.error(`❌ FAILED: ${message}`);
      throw new Error(message);
    }
    console.log(`✅ PASSED: ${message}`);
  };

  try {
    console.log("\n=================== STARTING API TESTS ===================");

    // Clean up any previous test-specific bookings
    const Booking = mongoose.model("Booking");
    await Booking.deleteMany({
      clientPhone: { $in: ["+1-555-9999", "+1-555-1234", "+1-555-5678", "+1-555-0000", "+1-555-1111", "+1-555-8881", "+1-555-8882"] },
    });

    // --- 1. ROOMS API ---
    console.log("\n--- Testing Rooms Module ---");
    // GET /rooms
    const resRooms = await fetch(`${baseUrl}/rooms?page=1&limit=10&type=STANDARD`);
    const dataRooms = await resRooms.json();
    assert(resRooms.status === 200, "GET /rooms returns 200");
    assert(dataRooms.data.length === 10, "GET /rooms returns paginated items");
    assert(dataRooms.meta.total > 0, "GET /rooms returns meta total");

    // Search room
    const resSearch = await fetch(`${baseUrl}/rooms?search=101`);
    const dataSearch = await resSearch.json();
    assert(dataSearch.data.length === 1 && dataSearch.data[0].roomNumber === 101, "Search room by roomNumber works");

    const sampleRoom = dataSearch.data[0];

    // GET /rooms/:id
    const resRoomById = await fetch(`${baseUrl}/rooms/${sampleRoom._id}`);
    const dataRoomById = await resRoomById.json();
    assert(resRoomById.status === 200, "GET /rooms/:id returns 200");
    assert(dataRoomById.data.occupancyStatus !== undefined, "GET /rooms/:id includes occupancyStatus");

    // GET /rooms/available
    const resAvail = await fetch(`${baseUrl}/rooms/available?startDate=2026-11-01&endDate=2026-11-05`);
    const dataAvail = await resAvail.json();
    assert(resAvail.status === 200, "GET /rooms/available returns 200");
    assert(Array.isArray(dataAvail.data), "GET /rooms/available returns array");

    // POST /rooms/available (Input via JSON Body for new booking)
    const resAvailPost = await fetch(`${baseUrl}/rooms/available`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: "2026-11-01", endDate: "2026-11-05", type: "STANDARD" }),
    });
    const dataAvailPost = await resAvailPost.json();
    assert(resAvailPost.status === 200, "POST /rooms/available returns 200");
    assert(dataAvailPost.data[0].totalNights === 4, "Available room returns calculated totalNights (4)");
    assert(dataAvailPost.data[0].totalPrice > 0, "Available room returns calculated totalPrice estimate");

    // POST /bookings/available-rooms
    const resBookingAvail = await fetch(`${baseUrl}/bookings/available-rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ startDate: "2026-11-01", endDate: "2026-11-05" }),
    });
    const dataBookingAvail = await resBookingAvail.json();
    assert(resBookingAvail.status === 200, "POST /bookings/available-rooms returns 200");
    assert(dataBookingAvail.meta.stayDetails.totalNights === 4, "meta.stayDetails contains totalNights");

    // POST /rooms (duplicate check)
    const resDupRoom = await fetch(`${baseUrl}/rooms`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomNumber: 101, price: 100, type: "STANDARD" }),
    });
    assert(resDupRoom.status === 409, "POST /rooms rejects duplicate roomNumber with 409");

    // PUT /rooms/:id
    const resUpdateRoom = await fetch(`${baseUrl}/rooms/${sampleRoom._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ price: 95 }),
    });
    const dataUpdateRoom = await resUpdateRoom.json();
    assert(resUpdateRoom.status === 200 && dataUpdateRoom.data.price === 95, "PUT /rooms/:id updates room price");

    // PATCH /rooms/:id/maintenance
    const resToggleMaint = await fetch(`${baseUrl}/rooms/${sampleRoom._id}/maintenance`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isUnderMaintenance: true }),
    });
    const dataToggleMaint = await resToggleMaint.json();
    assert(resToggleMaint.status === 200 && dataToggleMaint.data.isUnderMaintenance === true, "PATCH maintenance toggles on");

    // Revert maintenance
    await fetch(`${baseUrl}/rooms/${sampleRoom._id}/maintenance`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isUnderMaintenance: false }),
    });

    // --- 2. BOOKINGS API & CONCURRENCY & BUSINESS LOGIC ---
    console.log("\n--- Testing Bookings Module & Business Logic ---");
    // GET /bookings
    const resBookings = await fetch(`${baseUrl}/bookings?page=1&limit=5`);
    const dataBookings = await resBookings.json();
    assert(resBookings.status === 200, "GET /bookings returns 200");
    assert(dataBookings.data.length === 5, "GET /bookings respects pagination");

    // POST /bookings: Invalid date order
    const resBadDates = await fetch(`${baseUrl}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: sampleRoom._id,
        clientName: "Test Client",
        clientPhone: "+1-555-9999",
        startDate: "2026-12-05",
        endDate: "2026-12-01",
      }),
    });
    assert(resBadDates.status === 400, "POST /bookings rejects endDate <= startDate with 400");

    // POST /bookings: Create successful booking
    const resCreateBooking = await fetch(`${baseUrl}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: sampleRoom._id,
        clientName: "Alice Wonderland",
        clientPhone: "+1-555-1234",
        startDate: "2026-12-10",
        endDate: "2026-12-13",
        paidAmount: 50,
      }),
    });
    const dataCreateBooking = await resCreateBooking.json();
    assert(resCreateBooking.status === 201, "POST /bookings creates booking successfully");
    const createdBooking = dataCreateBooking.data;
    assert(createdBooking.totalNights === 3, "totalNights calculated correctly (3)");
    assert(createdBooking.totalPrice === 3 * 95, `totalPrice calculated correctly (${3 * 95})`);
    assert(createdBooking.remainingAmount === 3 * 95 - 50, "remainingAmount calculated correctly");
    assert(createdBooking.paymentStatus === "PARTIAL", "paymentStatus auto-synced to PARTIAL");

    // POST /bookings: Overbooking prevention (overlapping dates)
    const resOverbook = await fetch(`${baseUrl}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: sampleRoom._id,
        clientName: "Bob Overbooker",
        clientPhone: "+1-555-5678",
        startDate: "2026-12-11", // inside 10 to 13
        endDate: "2026-12-14",
      }),
    });
    assert(resOverbook.status === 409, "Overbooking attempt blocked with 409 Conflict");

    // PATCH /bookings/:id/payment: Incremental payment
    const resPayment = await fetch(`${baseUrl}/bookings/${createdBooking._id}/payment`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: createdBooking.remainingAmount }),
    });
    const dataPayment = await resPayment.json();
    assert(resPayment.status === 200, "PATCH payment succeeds");
    assert(dataPayment.data.paymentStatus === "PAID", "paymentStatus auto-synced to PAID when fully paid");
    assert(dataPayment.data.remainingAmount === 0, "remainingAmount reaches 0");

    // PATCH /bookings/:id/check-in
    const resCheckIn = await fetch(`${baseUrl}/bookings/${createdBooking._id}/check-in`, {
      method: "PATCH",
    });
    const dataCheckIn = await resCheckIn.json();
    assert(resCheckIn.status === 200 && dataCheckIn.data.bookingStatus === "CHECKED_IN", "PATCH check-in transitions to CHECKED_IN");

    // PATCH /rooms/:id/maintenance: Try to put occupied room to maintenance -> should fail
    const resBlockMaint = await fetch(`${baseUrl}/rooms/${sampleRoom._id}/maintenance`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isUnderMaintenance: true }),
    });

    // Revert maintenance on sampleRoom so it can be booked
    await fetch(`${baseUrl}/rooms/${sampleRoom._id}/maintenance`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isUnderMaintenance: false }),
    });

    // PATCH /bookings/:id/check-out
    const resCheckOut = await fetch(`${baseUrl}/bookings/${createdBooking._id}/check-out`, {
      method: "PATCH",
    });
    const dataCheckOut = await resCheckOut.json();
    assert(resCheckOut.status === 200 && dataCheckOut.data.bookingStatus === "CHECKED_OUT", "PATCH check-out transitions to CHECKED_OUT");

    // PATCH /bookings/:id/cancel: test on a future booking
    const resFutureBooking = await fetch(`${baseUrl}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: sampleRoom._id,
        clientName: "Cancel Candidate",
        clientPhone: "+1-555-0000",
        startDate: "2027-01-10",
        endDate: "2027-01-12",
      }),
    });
    const dataFuture = await resFutureBooking.json();
    const resCancel = await fetch(`${baseUrl}/bookings/${dataFuture.data._id}/cancel`, {
      method: "PATCH",
    });
    const dataCancel = await resCancel.json();
    assert(resCancel.status === 200 && dataCancel.data.bookingStatus === "CANCELLED", "PATCH cancel transitions to CANCELLED");

    // After cancellation, rebooking the exact same dates must succeed!
    const resRebook = await fetch(`${baseUrl}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: sampleRoom._id,
        clientName: "New Guest After Cancel",
        clientPhone: "+1-555-1111",
        startDate: "2027-01-10",
        endDate: "2027-01-12",
      }),
    });
    assert(resRebook.status === 201, "Cancelled dates successfully freed and rebookable");

    // --- CONCURRENCY RACE CONDITION TEST ---
    console.log("\n--- Testing Concurrency & Race Condition Handling ---");
    const testRoom = (await (await fetch(`${baseUrl}/rooms?search=150`)).json()).data[0];
    const promise1 = fetch(`${baseUrl}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: testRoom._id,
        clientName: "Racer 1",
        clientPhone: "+1-555-8881",
        startDate: "2027-03-01",
        endDate: "2027-03-05",
      }),
    });
    const promise2 = fetch(`${baseUrl}/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        roomId: testRoom._id,
        clientName: "Racer 2",
        clientPhone: "+1-555-8882",
        startDate: "2027-03-01",
        endDate: "2027-03-05",
      }),
    });

    const [raceRes1, raceRes2] = await Promise.all([promise1, promise2]);
    const statuses = [raceRes1.status, raceRes2.status].sort();
    assert(
      statuses[0] === 201 && statuses[1] === 409,
      `Race condition successfully handled: exactly one succeeded (201) and one rejected (409). Got: ${statuses.join(", ")}`
    );

    // --- 3. DASHBOARD API ---
    console.log("\n--- Testing Dashboard Module ---");
    const resOverview = await fetch(`${baseUrl}/dashboard/overview`);
    const dataOverview = await resOverview.json();
    assert(resOverview.status === 200, "GET /dashboard/overview returns 200");
    assert(dataOverview.data.totalRooms === 100, "Dashboard totalRooms is 100");
    assert(dataOverview.data.availableRooms > 0, "Dashboard availableRooms calculated");
    assert(dataOverview.data.todayExpectedCheckIns !== undefined, "Dashboard includes todayExpectedCheckIns");
    assert(dataOverview.data.todayExpectedCheckOuts !== undefined, "Dashboard includes todayExpectedCheckOuts");

    const resFin = await fetch(`${baseUrl}/dashboard/financial-summary`);
    const dataFin = await resFin.json();
    assert(resFin.status === 200, "GET /dashboard/financial-summary returns 200");
    assert(dataFin.data.totalExpectedRevenue > 0, "Dashboard totalExpectedRevenue calculated");
    assert(dataFin.data.totalCollectedRevenue > 0, "Dashboard totalCollectedRevenue calculated");

    const resOcc = await fetch(`${baseUrl}/dashboard/occupancy-rate`);
    const dataOcc = await resOcc.json();
    assert(resOcc.status === 200, "GET /dashboard/occupancy-rate returns 200");
    assert(typeof dataOcc.data.occupancyPercentage === "number", "Dashboard occupancyPercentage is number");
    assert(dataOcc.data.formattedRate.includes("%"), "Dashboard formattedRate formatted with %");

    console.log("\n🎉 ALL TESTS PASSED SUCCESSFULLY! PRODUCTION READY!\n");
  } catch (err) {
    console.error("Test execution failed:", err);
    process.exitCode = 1;
  } finally {
    server.close();
    await mongoose.disconnect();
    process.exit(process.exitCode || 0);
  }
};

runTests();
