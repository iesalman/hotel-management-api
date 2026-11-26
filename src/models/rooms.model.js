import mongoose from "mongoose";

export const ROOM_TYPES = ["STANDARD", "DELUXE", "SUITE"];

const RoomSchema = new mongoose.Schema(
  {
    roomNumber: {
      type: Number,
      required: [true, "Room number is required"],
      unique: true,
      index: true,
      min: [1, "Room number must be at least 1"],
    },
    price: {
      type: Number,
      required: [true, "Price per night is required"],
      min: [1, "Price must be a positive number"],
    },
    isUnderMaintenance: {
      type: Boolean,
      default: false,
      index: true,
    },
    type: {
      type: String,
      enum: {
        values: ROOM_TYPES,
        message: "Room type must be STANDARD, DELUXE, or SUITE",
      },
      default: "STANDARD",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

const Room = mongoose.model("Room", RoomSchema);
export default Room;
