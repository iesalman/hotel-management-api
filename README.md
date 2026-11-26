# Hotel Management Dashboard Backend (RESTful API)

A production-ready Node.js, Express, and MongoDB/Mongoose RESTful API backend engineered for a Hotel Management Dashboard (100 rooms, daily booking model).

---

## 🏗️ Architecture & Features

- **Architecture**: Domain-driven MVC with layered separation of concerns (Models, Views/Responses, Controllers, Routes, Middlewares, Validators, Utils).
- **Concurrency & Race Conditions**: Keyed in-process mutex lock preventing double-booking race conditions during simultaneous reservation requests.
- **Overbooking Prevention**: Rigorous overlap query `(existingStartDate < requestedEndDate) AND (existingEndDate > requestedStartDate)` with status checking (`CONFIRMED`, `CHECKED_IN`).
- **Server-Side Computations**: `totalNights`, `totalPrice`, `remainingAmount`, and `paymentStatus` are calculated server-side; client manipulation is blocked.
- **Request Validation**: Strict Joi schemas applied to query parameters, route parameters, and request payloads.
- **Centralized Error Handling**: Standardized error responses with operational `ApiError` classification and Mongoose error translation.

---

## 📁 Project Structure

```text
hotel/
├── src/
│   ├── config/
│   │   └── db.js                        # MongoDB connection setup
│   ├── controllers/
│   │   ├── rooms.controller.js          # Room inventory & maintenance handlers
│   │   ├── booking.controller.js        # Reservation lifecycle & payment handlers
│   │   └── dashboard.controller.js      # Executive metrics & analytics handlers
│   ├── middlewares/
│   │   ├── errorHandler.js              # Centralized JSON error & 404 handlers
│   │   └── validate.js                  # Joi schema validation middleware
│   ├── models/
│   │   ├── rooms.model.js               # Room schema & indexes
│   │   └── booking.model.js             # Booking schema, hooks & constraints
│   ├── routes/
│   │   ├── rooms.routes.js              # /api/v1/rooms endpoints
│   │   ├── booking.routes.js            # /api/v1/bookings endpoints
│   │   └── dashboard.routes.js          # /api/v1/dashboard endpoints
│   ├── seeds/
│   │   └── seed.js                      # Standalone database seeder (100 rooms, 31 bookings)
│   ├── utils/
│   │   ├── apiError.js                  # Custom operational ApiError class
│   │   ├── apiResponse.js               # Consistent response format helper
│   │   ├── asyncHandler.js              # Async controller wrapper
│   │   ├── concurrencyLock.js           # Per-room mutex lock for atomic booking
│   │   └── dateUtils.js                 # UTC date normalizer & night calculator
│   ├── app.js                           # Express application & route assembly
│   └── server.js                        # Server entry point
├── tests/
│   └── api.test.js                      # Automated E2E integration test suite
├── .env                                 # Environment configuration
├── package.json
└── README.md
```

---

## 🚀 Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Environment Configuration
Ensure `.env` contains:
```env
PORT=5000
NODE_ENV=development
MONGODB_CONNECTION=mongodb://localhost:27017/hotel
```

### 3. Seed Database
Resets database, creates 100 rooms (101 to 200), and seeds 31 realistic bookings:
```bash
npm run seed
```

### 4. Run Automated Integration Tests
Runs the test suite verifying all modules, domain validations, overbooking prevention, and concurrency locks:
```bash
npm test
```

### 5. Start Server
- **Development mode**:
  ```bash
  npm run dev
  ```
- **Production mode**:
  ```bash
  npm start
  ```

---

## 📡 API Endpoints Reference (`/api/v1`)

### 1. Rooms Module (`/api/v1/rooms`)

| Method | Endpoint | Description | Query / Body Params |
|---|---|---|---|
| `GET` | `/` | List all 100 rooms (paginated) | `?page=1&limit=20&search=101&type=STANDARD&isUnderMaintenance=false` |
| `GET` | `/available` | Query available rooms for dates | `?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD&type=DELUXE` |
| `GET` | `/:id` | Room details with occupancy status | Route param: `:id` (ObjectId) |
| `POST` | `/` | Add room (unique check) | `{ "roomNumber": 201, "price": 120, "type": "DELUXE" }` |
| `PUT` | `/:id` | Update room details / price | `{ "price": 135, "type": "SUITE" }` |
| `PATCH` | `/:id/maintenance` | Toggle maintenance status | `{ "isUnderMaintenance": true }` (blocks if occupied today) |

### 2. Bookings Module (`/api/v1/bookings`)

| Method | Endpoint | Description | Query / Body Params |
|---|---|---|---|
| `GET` | `/` | List bookings (filterable) | `?status=CONFIRMED&paymentStatus=PAID&roomNumber=105&clientPhone=555` |
| `GET` | `/:id` | Booking details with room info | Route param: `:id` (ObjectId) |
| `POST` | `/` | Create new reservation | `{ "roomId": "...", "clientName": "...", "clientPhone": "...", "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD", "paidAmount": 100 }` |
| `PUT` | `/:id` | Update client info or dates | `{ "clientName": "...", "startDate": "YYYY-MM-DD", "endDate": "YYYY-MM-DD" }` |
| `PATCH` | `/:id/payment` | Register incremental payment | `{ "amount": 150 }` |
| `PATCH` | `/:id/check-in` | Transition `CONFIRMED` $\rightarrow$ `CHECKED_IN` | Route param: `:id` |
| `PATCH` | `/:id/check-out` | Transition `CHECKED_IN` $\rightarrow$ `CHECKED_OUT` | Route param: `:id` |
| `PATCH` | `/:id/cancel` | Cancel booking & free room dates | Route param: `:id` |

### 3. Dashboard Analytics (`/api/v1/dashboard`)

| Method | Endpoint | Description | Returns |
|---|---|---|---|
| `GET` | `/overview` | Today's operational snapshot | `totalRooms`, `occupiedRooms`, `availableRooms`, `roomsUnderMaintenance`, `todayExpectedCheckIns`, `todayExpectedCheckOuts` |
| `GET` | `/financial-summary` | Financial performance metrics | `totalExpectedRevenue`, `totalCollectedRevenue`, `totalOutstandingBalance`, breakdown by payment status |
| `GET` | `/occupancy-rate` | Real-time occupancy percentage | `totalActiveRooms`, `occupiedRooms`, `occupancyPercentage`, `formattedRate` |
