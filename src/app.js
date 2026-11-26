import express from "express";
import cors from "cors";
import dotenv from "dotenv";
dotenv.config();

import connectDB from "./config/db.js";
import roomRoutes from "./routes/rooms.routes.js";
import bookingRoutes from "./routes/booking.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import { notFoundHandler, errorHandler } from "./middlewares/errorHandler.js";

export const app = express();

// Standard Middlewares
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health / Welcome Route
app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Hotel Management Dashboard RESTful API (v1)",
    docs: {
      rooms: "/api/v1/rooms",
      availableRooms: "/api/v1/rooms/available?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD",
      bookings: "/api/v1/bookings",
      dashboardOverview: "/api/v1/dashboard/overview",
      financialSummary: "/api/v1/dashboard/financial-summary",
      occupancyRate: "/api/v1/dashboard/occupancy-rate",
    },
  });
});

// API Routes (v1)
app.use("/api/v1/rooms", roomRoutes);
app.use("/api/v1/bookings", bookingRoutes);
app.use("/api/v1/dashboard", dashboardRoutes);

// Error Handling Middlewares
app.use(notFoundHandler);
app.use(errorHandler);

export const bootstrap = async () => {
  await connectDB();

  const port = process.env.PORT || 5000;
  const server = app.listen(port, () => {
    console.log(`Server is running in ${process.env.NODE_ENV || "development"} mode on port ${port}`);
  });

  return server;
};

export default bootstrap;
