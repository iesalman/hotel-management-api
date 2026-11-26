import Joi from "joi";
import { BOOKING_STATUSES, PAYMENT_STATUSES } from "../models/booking.model.js";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const mongoIdParamSchema = Joi.object({
  id: Joi.string().regex(objectIdRegex).required().messages({
    "string.pattern.base": "Invalid MongoDB ObjectId format",
    "any.required": "Resource ID is required",
  }),
});

export const createBookingSchema = Joi.object({
  roomId: Joi.string().regex(objectIdRegex).required().messages({
    "string.pattern.base": "roomId must be a valid 24-character hexadecimal MongoDB ObjectId",
    "any.required": "roomId is required",
  }),
  clientName: Joi.string().trim().min(2).max(100).required().messages({
    "string.empty": "clientName cannot be empty",
    "string.min": "clientName must have at least 2 characters",
    "any.required": "clientName is required",
  }),
  clientPhone: Joi.string().trim().min(6).max(25).required().messages({
    "string.empty": "clientPhone cannot be empty",
    "any.required": "clientPhone is required",
  }),
  startDate: Joi.date().iso().required().messages({
    "date.base": "startDate must be a valid date (YYYY-MM-DD)",
    "any.required": "startDate is required",
  }),
  endDate: Joi.date().iso().greater(Joi.ref("startDate")).required().messages({
    "date.base": "endDate must be a valid date (YYYY-MM-DD)",
    "date.greater": "endDate must be strictly greater than startDate",
    "any.required": "endDate is required",
  }),
  paidAmount: Joi.number().min(0).default(0).messages({
    "number.min": "paidAmount cannot be negative",
  }),
});

export const updateBookingSchema = Joi.object({
  clientName: Joi.string().trim().min(2).max(100),
  clientPhone: Joi.string().trim().min(6).max(25),
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso(),
}).min(1).messages({
  "object.min": "At least one field must be provided to update",
});

export const registerPaymentSchema = Joi.object({
  amount: Joi.number().positive().required().messages({
    "number.base": "amount must be a number",
    "number.positive": "Payment amount must be greater than 0",
    "any.required": "Payment amount is required",
  }),
});

export const queryBookingsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  status: Joi.string().valid(...BOOKING_STATUSES),
  paymentStatus: Joi.string().valid(...PAYMENT_STATUSES),
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso(),
  roomNumber: Joi.number().integer(),
  clientPhone: Joi.string().trim(),
});

