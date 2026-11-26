import express from "express";
import {
  getAllRooms,
  getAvailableRooms,
  getRoomById,
  createRoom,
  updateRoom,
  toggleMaintenance,
} from "../controllers/rooms.controller.js";
import { validate } from "../middlewares/validate.js";
import {
  createRoomSchema,
  updateRoomSchema,
  queryRoomsSchema,
  queryAvailableRoomsSchema,
  toggleMaintenanceSchema,
  mongoIdParamSchema,
} from "../validators/room.validator.js";

const router = express.Router();

router
  .route("/")
  .get(validate(queryRoomsSchema, "query"), getAllRooms)
  .post(validate(createRoomSchema, "body"), createRoom);

router
  .route("/available")
  .get(validate(queryAvailableRoomsSchema, "query"), getAvailableRooms)
  .post(validate(queryAvailableRoomsSchema, "body"), getAvailableRooms);

router
  .route("/:id")
  .get(validate(mongoIdParamSchema, "params"), getRoomById)
  .put(
    validate(mongoIdParamSchema, "params"),
    validate(updateRoomSchema, "body"),
    updateRoom
  );

router
  .route("/:id/maintenance")
  .patch(
    validate(mongoIdParamSchema, "params"),
    validate(toggleMaintenanceSchema, "body"),
    toggleMaintenance
  );

export default router;

