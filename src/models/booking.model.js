import mongoose from "mongoose";

export const PAYMENT_STATUSES = ["PENDING", "PARTIAL", "PAID"];
export const BOOKING_STATUSES = ["CONFIRMED", "CHECKED_IN", "CHECKED_OUT", "CANCELLED"];

const BookingSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Room",
      required: [true, "Room ID is required"],
      index: true,
    },
    clientName: {
      type: String,
      required: [true, "Client name is required"],
      trim: true,
    },
    clientPhone: {
      type: String,
      required: [true, "Client phone is required"],
      trim: true,
    },
    startDate: {
      type: Date,
      required: [true, "Start date is required"],
      index: true,
    },
    endDate: {
      type: Date,
      required: [true, "End date is required"],
      index: true,
      validate: {
        validator: function (value) {
          return !this.startDate || value > this.startDate;
        },
        message: "End date must be strictly greater than start date",
      },
    },
    totalNights: {
      type: Number,
      required: [true, "Total nights is required"],
      min: [1, "Total nights must be at least 1"],
    },
    totalPrice: {
      type: Number,
      required: [true, "Total price is required"],
      min: [0, "Total price cannot be negative"],
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: [0, "Paid amount cannot be negative"],
    },
    remainingAmount: {
      type: Number,
      default: 0,
      min: [0, "Remaining amount cannot be negative"],
    },
    paymentStatus: {
      type: String,
      enum: {
        values: PAYMENT_STATUSES,
        message: "Payment status must be PENDING, PARTIAL, or PAID",
      },
      default: "PENDING",
      index: true,
    },
    bookingStatus: {
      type: String,
      enum: {
        values: BOOKING_STATUSES,
        message: "Booking status must be CONFIRMED, CHECKED_IN, CHECKED_OUT, or CANCELLED",
      },
      default: "CONFIRMED",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Pre-save hook to ensure remainingAmount and paymentStatus are strictly in sync
BookingSchema.pre("validate", function () {
  if (this.totalPrice !== undefined && this.paidAmount !== undefined) {
    this.remainingAmount = Math.max(0, this.totalPrice - this.paidAmount);

    if (this.paidAmount >= this.totalPrice && this.totalPrice > 0) {
      this.paymentStatus = "PAID";
    } else if (this.paidAmount > 0 && this.paidAmount < this.totalPrice) {
      this.paymentStatus = "PARTIAL";
    } else {
      this.paymentStatus = "PENDING";
    }
  }
});

const Booking = mongoose.model("Booking", BookingSchema);
export default Booking;
