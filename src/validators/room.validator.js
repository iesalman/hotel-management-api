import Joi from "joi";
import { ROOM_TYPES } from "../models/rooms.model.js";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const mongoIdParamSchema = Joi.object({
  id: Joi.string().regex(objectIdRegex).required().messages({
    "string.pattern.base": "Invalid MongoDB ObjectId format",
    "any.required": "Resource ID is required",
  }),
});

export const createRoomSchema = Joi.object({
  roomNumber: Joi.number().integer().min(1).required().messages({
    "number.base": "roomNumber must be a number",
    "number.min": "roomNumber must be at least 1",
    "any.required": "roomNumber is required",
  }),
  price: Joi.number().positive().required().messages({
    "number.base": "price must be a positive number",
    "number.positive": "price must be greater than 0",
    "any.required": "price is required",
  }),
  isUnderMaintenance: Joi.boolean().default(false),
  type: Joi.string()
    .valid(...ROOM_TYPES)
    .default("STANDARD"),
});

export const updateRoomSchema = Joi.object({
  price: Joi.number().positive().messages({
    "number.positive": "price must be greater than 0",
  }),
  isUnderMaintenance: Joi.boolean(),
  type: Joi.string().valid(...ROOM_TYPES),
}).min(1).messages({
  "object.min": "At least one field must be provided to update",
});

export const queryRoomsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  search: Joi.alternatives().try(Joi.string(), Joi.number()),
  type: Joi.string().valid(...ROOM_TYPES),
  isUnderMaintenance: Joi.boolean(),
});

export const queryAvailableRoomsSchema = Joi.object({
  startDate: Joi.date().iso().required().messages({
    "date.base": "startDate must be a valid ISO date (YYYY-MM-DD)",
    "any.required": "startDate is required",
  }),
  endDate: Joi.date().iso().greater(Joi.ref("startDate")).required().messages({
    "date.base": "endDate must be a valid ISO date (YYYY-MM-DD)",
    "date.greater": "endDate must be strictly after startDate",
    "any.required": "endDate is required",
  }),
  type: Joi.string().valid(...ROOM_TYPES),
});

export const toggleMaintenanceSchema = Joi.object({
  isUnderMaintenance: Joi.boolean(),
});

