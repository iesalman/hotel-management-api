import dotenv from "dotenv";
dotenv.config();

import mongoose from "mongoose";
import Room from "../models/rooms.model.js";

const generateRooms = () => {
  const rooms = [];

  for (let roomNumber = 1; roomNumber <= 100; roomNumber++) {
    // Realistic room price between $80 and $280
    const price = 80 + (roomNumber * 2);
    // Approximately 5% of rooms set to under maintenance
    const isUnderMaintenance = roomNumber % 20 === 0;

    rooms.push({
      roomNumber,
      price,
      isUnderMaintenance,
    });
  }

  return rooms;
};

const seedRooms = async () => {
  try {
    const mongoUri = process.env.MONGODB_CONNECTION;
    if (!mongoUri) {
      throw new Error("MONGODB_CONNECTION is not defined in .env file");
    }

    await mongoose.connect(mongoUri);
    console.log("Connected to MongoDB for seeding...");

    // Clear existing rooms
    const deleteResult = await Room.deleteMany({});
    console.log(`Cleared existing rooms (${deleteResult.deletedCount} deleted).`);

    // Insert 100 rooms
    const roomsData = generateRooms();
    const insertedRooms = await Room.insertMany(roomsData);

    console.log(`Successfully inserted ${insertedRooms.length} rooms!`);

    // Verification
    const count = await Room.countDocuments();
    const minRoom = await Room.findOne().sort({ roomNumber: 1 });
    const maxRoom = await Room.findOne().sort({ roomNumber: -1 });

    console.log(`\n--- Verification Summary ---`);
    console.log(`Total Rooms in Database: ${count}`);
    console.log(`Min roomNumber: ${minRoom.roomNumber}`);
    console.log(`Max roomNumber: ${maxRoom.roomNumber}`);
    console.log(`----------------------------\n`);

    await mongoose.disconnect();
    console.log("Disconnected from MongoDB.");
    process.exit(0);
  } catch (error) {
    console.error("Error seeding rooms:", error);
    process.exit(1);
  }
};

seedRooms();
