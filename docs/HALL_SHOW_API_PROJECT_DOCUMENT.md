# Real-Time Ticket Booking — Hall & Show API Project Documentation

> **Project:** Real-Time Ticket Booking App with Concurrency Control  
> **Backend:** Node.js + Express + MongoDB/Mongoose + Redis  
> **Primary Contribution:** Hall Management + Show Management + route-level authentication/authorization integration  
> **Working Branch:** `feature/hall-show`  
> **API Server:** `http://localhost:5001`  
> **Current Test Status:** **55 / 58 passed (94.8%)** — 3 Inventory tests remain because their current test requests omit authentication while the protected endpoints correctly return `401`.

---

## 1. Purpose

This document is a handoff/reference document for developers joining the project. It explains the backend API, with **deep focus on Hall and Show**, so another developer can understand:

- what Hall owns and validates,
- what Show owns and validates,
- how Hall depends on Venue,
- how Show depends on Event + Hall,
- which routes are public vs admin-only,
- where the relevant code lives,
- which production bugs were fixed,
- how to verify the complete Event → Hall → Show flow.

The other modules are documented only where they interact with Hall/Show.

---

# 2. System Overview

```text
Client / Postman
       │
       ▼
Express Routes
       │
       ▼
Middleware
 ├── Authentication
 ├── Role Authorization
 └── Request Validation
       │
       ▼
Controller
       │
       ▼
Service
       │
       ▼
Repository
       │
       ▼
MongoDB / Redis
```

### Core dependency chain

```text
Venue
  │
  └── Hall
       │
       └── Show
            │
            └── Inventory / Seats

Event ────────────────┘
```

A Show requires both an existing **Event** and an existing **Hall**.

---

# 3. Contribution Scope: Hall + Show

## Hall Management

The Hall module is responsible for:

- creating halls inside a venue,
- validating seating layout,
- automatically deriving capacity,
- validating premium rows,
- preventing duplicate hall names inside the same venue,
- updating hall metadata,
- enforcing admin-only management.

## Show Management

The Show module is responsible for:

- creating a show for an Event inside a Hall,
- validating event/hall references,
- validating start/end time,
- preventing overlapping shows in the same hall,
- validating ticket price,
- updating shows,
- public show reads,
- admin-only mutations,
- cancelling a show without physically deleting its record.

---

# 4. API Route Map

## 4.1 Authentication

| Method | Route | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register user |
| POST | `/api/auth/login` | Public | Login and receive tokens |
| POST | `/api/auth/refresh` | Public | Refresh access token |
| POST | `/api/auth/logout` | Bearer | Logout / revoke refresh token |
| GET | `/api/auth/profile` | Bearer | Get current user profile |
| PUT | `/api/auth/profile` | Bearer | Update profile |
| POST | `/api/auth/password/change` | Bearer | Change password |

## 4.2 Venue

| Method | Route | Auth | Role | Purpose |
|---|---|---|---|---|
| POST | `/api/createVenues` | Bearer | Admin | Create venue |
| GET | `/api/getVenues` | Bearer | Admin | List venues |
| PUT | `/api/updateVenues/:id` | Bearer | Admin | Update venue |
| DELETE | `/api/deleteVenues/:id` | Bearer | Admin | Delete venue |

## 4.3 Event

| Method | Route | Auth | Role | Purpose |
|---|---|---|---|---|
| POST | `/api/createEvents` | Bearer | Admin | Create Event |
| GET | `/api/getEvents` | Bearer | Admin | List Events / filters |
| GET | `/api/events/:id` | Bearer | Admin | Get Event |
| PUT | `/api/updateEvents/:id` | Bearer | Admin | Update Event |
| DELETE | `/api/deleteEvents/:id` | Bearer | Admin | Delete Event |

---

# 5. Hall Management — Deep Dive

## 5.1 What a Hall Represents

A Hall represents the physical seating layout inside a Venue.

Example:

```text
Venue: Cinema A

Hall: Screen 1
Rows: 10
Seats per row: 15
Premium rows: A, B
Capacity: 150
```

Hall is therefore the resource that defines **where seats exist and how the seating layout is structured**.

---

## 5.2 Hall Routes

### Create Hall

```http
POST /api/venues/:venueId/halls
```

**Access:** Bearer token + Admin role

Example request:

```json
{
  "name": "Screen 1",
  "totalRows": 10,
  "seatsPerRow": 15,
  "premiumRows": ["A", "B"]
}
```

Optional:

```json
{
  "capacity": 150
}
```

Expected success:

```text
201 Created
```

### Update Hall

```http
PUT /api/halls/:id
```

**Access:** Bearer token + Admin role

Example:

```json
{
  "name": "Screen 1 Updated"
}
```

Expected:

```text
200 OK
```

---

# 6. Hall Business Rules

## 6.1 Capacity

Capacity is derived from the layout:

```text
capacity = totalRows × seatsPerRow
```

Example:

```text
10 × 15 = 150
```

If a client explicitly provides `capacity`, it must match the calculated value.

Invalid example:

```json
{
  "name": "Screen 1",
  "totalRows": 5,
  "seatsPerRow": 10,
  "capacity": 999
}
```

Expected:

```text
400 Bad Request
```

## 6.2 Premium Rows

Premium rows must:

- use valid row labels,
- be within the configured number of rows,
- contain no duplicate labels.

Example:

```json
{
  "totalRows": 10,
  "premiumRows": ["A", "B"]
}
```

Valid.

Example:

```json
{
  "totalRows": 3,
  "premiumRows": ["Z"]
}
```

Invalid → `400 Bad Request`.

## 6.3 Unique Hall Name

A hall name must be unique **inside the same venue**.

```text
Venue A
 ├── Screen 1 ✅
 └── Screen 2 ✅

Venue B
 └── Screen 1 ✅
```

But:

```text
Venue A
 ├── Screen 1
 └── Screen 1 ❌
```

Expected:

```text
409 Conflict
```

## 6.4 Authorization

```text
No Token
   ↓
401 Unauthorized

Valid User Token
   ↓
403 Forbidden

Admin Token
   ↓
Allowed
```

---

# 7. Hall Request Flow

```mermaid
flowchart LR
    A[POST /venues/:venueId/halls] --> B[authenticate]
    B --> C[validateVenueId]
    C --> D[validateCreateHall]
    D --> E[requireAdmin]
    E --> F[HallController]
    F --> G[HallService]
    G --> H{Venue exists?}
    H -->|No| I[404 Venue Not Found]
    H -->|Yes| J[Validate premiumRows]
    J -->|Invalid| K[400 Bad Request]
    J -->|Valid| L[Validate capacity]
    L -->|Mismatch| M[400 Capacity Error]
    L -->|Valid| N[HallRepository.create]
    N -->|Duplicate| O[409 Conflict]
    N -->|Success| P[201 Hall Created]
```

---

# 8. Hall Code Structure

```text
server/src/modules/hall/
├── hall.controller.js
├── hall.service.js
├── hall.routes.js
├── hall.model.js
├── hall.repository.js
├── hall.validation.js
├── hall.errors.js
└── hall.authorization.js
```

| File | Responsibility |
|---|---|
| `hall.routes.js` | Route definitions + middleware |
| `hall.validation.js` | Request validation |
| `hall.authorization.js` | Hall-specific admin authorization |
| `hall.controller.js` | HTTP request/response layer |
| `hall.service.js` | Hall business logic |
| `hall.repository.js` | Database operations |
| `hall.model.js` | Mongoose schema/model |
| `hall.errors.js` | Hall-specific errors |

---

# 9. Hall Bugs Fixed

## Bug 1 — `next is not a function`

The Hall model used callback-style validation middleware:

```js
hallSchema.pre("validate", function deriveCapacity(next) {
  // ...
  next();
});
```

This caused:

```text
TypeError: next is not a function
```

and resulted in Hall creation returning `500`.

### Fix

The hook was converted to the installed Mongoose-compatible style:

```js
hallSchema.pre("validate", function deriveCapacity() {
  if (
    Number.isInteger(this.totalRows) &&
    Number.isInteger(this.seatsPerRow)
  ) {
    this.capacity = this.totalRows * this.seatsPerRow;
  }
});
```

This keeps automatic capacity calculation while removing the invalid callback usage.

## Bug 2 — Duplicate Hall Returned 500

Duplicate MongoDB key handling was updated so wrapped duplicate-key errors are recognized and converted to:

```text
409 Conflict
```

instead of `500 Internal Server Error`.

---

# 10. Show Management — Deep Dive

## 10.1 What a Show Represents

A Show is a scheduled occurrence of an Event in a particular Hall.

Conceptually:

```text
Event
  +
Hall
  +
Start Time
  +
End Time
  +
Price
  ↓
Show
```

Example:

```text
Event: A Concert
Hall: Screen 1
Start: 10:00
End: 13:00
Price: ₹250
```

Hall answers **where** the Show happens.

Event answers **what** is happening.

Show answers **when it happens and at what ticket price**.

---

# 11. Show Routes

| Method | Route | Access | Purpose |
|---|---|---|---|
| GET | `/api/events/:eventId/shows` | Public | List shows for an Event |
| POST | `/api/shows` | Admin | Create Show |
| GET | `/api/shows/:id` | Public | Get Show |
| PUT | `/api/shows/:id` | Admin | Update Show |
| DELETE | `/api/shows/:id` | Admin | Cancel Show |

### Route security design

```text
Public
 ├── GET /events/:eventId/shows
 └── GET /shows/:id

Admin
 ├── POST /shows
 ├── PUT /shows/:id
 └── DELETE /shows/:id
```

This separation is intentional. Public GET routes must not accidentally inherit admin authentication.

---

# 12. Create Show

```http
POST /api/shows
```

Authorization:

```text
Bearer <adminToken>
```

Request:

```json
{
  "eventId": "<eventId>",
  "hallId": "<hallId>",
  "startTime": "2026-09-30T10:00:00.000Z",
  "endTime": "2026-09-30T13:00:00.000Z",
  "price": 250
}
```

Expected:

```text
201 Created
```

---

# 13. Show Business Rules

## 13.1 Event Must Exist

`eventId` must reference an existing Event.

## 13.2 Hall Must Exist

`hallId` must reference an existing Hall.

## 13.3 Time Validation

Required relationship:

```text
endTime > startTime
```

Invalid schedule:

```text
startTime = 13:00
endTime   = 10:00
```

Expected:

```text
400 Bad Request
```

## 13.4 Price Validation

Price must be:

- numeric,
- finite,
- non-negative.

Invalid:

```json
{
  "price": -100
}
```

Expected:

```text
400 Bad Request
```

## 13.5 Overlap Protection

Two shows cannot overlap in the same Hall.

Example:

```text
Hall 1

Show A
10:00 ───────── 13:00

Show B
        12:00 ───────── 15:00
```

The time range overlaps, so the second show must be rejected.

## 13.6 Status

Allowed statuses:

```text
SCHEDULED
CANCELLED
```

Invalid status:

```json
{
  "status": "INVALID"
}
```

Expected:

```text
400 Bad Request
```

## 13.7 Cancellation

`DELETE /api/shows/:id` is a logical cancellation rather than a physical document deletion.

Conceptually:

```text
Existing Show
     ↓
status = CANCELLED
```

## 13.8 Schedule Lock

After inventory/seats are generated, schedule-sensitive values should not be freely changed:

```text
hallId
startTime
endTime
```

This protects the consistency of generated seat inventory.

---

# 14. Show Processing Flow

```mermaid
flowchart LR
    A[POST /shows] --> B[authenticate]
    B --> C[requireAdmin]
    C --> D[validateCreateShow]
    D --> E[ShowController]
    E --> F[ShowService]
    F --> G{Event exists?}
    G -->|No| H[Event Not Found]
    G -->|Yes| I{Hall exists?}
    I -->|No| J[Hall Not Found]
    I -->|Yes| K{Time valid?}
    K -->|No| L[400 Invalid Time]
    K -->|Yes| M{Price valid?}
    M -->|No| N[400 Invalid Price]
    M -->|Yes| O{Overlap?}
    O -->|Yes| P[Reject Overlap]
    O -->|No| Q[ShowRepository.create]
    Q --> R[201 Show Created]
```

---

# 15. Show Code Structure

```text
server/src/routes/showRoutes.js

server/src/modules/event/
├── controllers/showController.js
├── services/showService.js
├── repositories/showRepository.js
├── models/show.js
└── show.validation.js
```

| File | Responsibility |
|---|---|
| `showRoutes.js` | Public/admin route separation + middleware |
| `show.validation.js` | Input validation |
| `showController.js` | HTTP request/response |
| `showService.js` | Schedule and business rules |
| `showRepository.js` | MongoDB operations |
| `show.js` | Mongoose Show model |

---

# 16. Show Bugs Fixed

## Bug 1 — Mongoose validation hook

Show used the same callback-style validation-hook pattern that caused the Hall failure.

The hook was changed to the compatible style:

```js
showSchema.pre("validate", function validateSchedule() {
  // validation logic
});
```

This removed the runtime `next is not a function` error.

## Bug 2 — Public Show routes returning 401

Authentication was previously mounted too broadly at `/api` level, so public Show GET requests could be intercepted by authentication middleware.

### Correct behavior

```text
GET /api/shows/:id
    → Public

GET /api/events/:eventId/shows
    → Public

POST /api/shows
    → Authenticate → Admin

PUT /api/shows/:id
    → Authenticate → Admin

DELETE /api/shows/:id
    → Authenticate → Admin
```

Authentication is now applied deliberately to the operations that require it.

---

# 17. Route-Level Security Design

Avoid using broad global authentication mounts that unintentionally intercept unrelated public routes.

The intended structure is:

```text
/api
 ├── Public Auth routes
 ├── Public Show GET routes
 ├── Admin Show mutations
 ├── Admin Hall management
 ├── Admin Venue management
 ├── Admin Event management
 └── Protected Inventory mutations
```

The principle is:

> **Authenticate only where the API contract requires authentication.**

This keeps public read APIs public while protecting state-changing operations.

---

# 18. Inventory Integration

Inventory sits downstream of Show:

```text
Venue
 ↓
Hall
 ↓
Event
 ↓
Show
 ↓
Seats / Inventory
```

The Show must exist before the corresponding seat inventory can be accessed.

Current verified test:

```text
INV-01 ✅ Get show seats → 200
```

The Inventory hold/release mutation endpoints were also secured with authentication. The three remaining automated failures are currently caused by tests that invoke these protected endpoints without an Authorization token.

---

# 19. Current Test Status

Latest automated verification:

```text
Total: 58
Passed: 55
Failed: 3
Pass Rate: 94.8%
```

## Hall — All tests passing

```text
HALL-01 ✅ Create hall as admin
HALL-02 ✅ Create hall without auth
HALL-03 ✅ Create hall as regular user
HALL-04 ✅ Invalid venue ID
HALL-05 ✅ Missing name
HALL-06 ✅ Invalid capacity
HALL-07 ✅ Invalid premium rows
HALL-08 ✅ Update hall
HALL-09 ✅ Duplicate hall name → 409
```

## Show — All tests passing

```text
SHOW-01 ✅ Create show as admin
SHOW-02 ✅ Create show without auth
SHOW-03 ✅ Invalid time
SHOW-04 ✅ Negative price
SHOW-05 ✅ Overlapping show rejected
SHOW-06 ✅ Public get by ID
SHOW-07 ✅ Public get by Event
SHOW-08 ✅ Update price
SHOW-09 ✅ Cancel show
SHOW-10 ✅ Invalid ID
SHOW-11 ✅ Invalid status
```

The latest run recorded HALL-01 through HALL-09 and SHOW-01 through SHOW-11 as passing. fileciteturn7file0L87-L109

---

# 20. Remaining 3 Tests

Only these automated tests remain failed:

```text
INV-02 ❌ Hold seats with invalid showId → 401
INV-03 ❌ Release seats with invalid showId → 401
INV-04 ❌ Hold seats with empty seatIds → 401
```

Current implementation behavior:

```text
No authentication token
        ↓
401 Unauthorized
```

The test currently expects `400`, but it sends the request without a token. The more complete test design should separate authentication from validation:

```text
No token
   ↓
401 Unauthorized

Valid token + invalid payload
   ↓
400 Bad Request
```

The remaining failures therefore do not block the verified Hall/Show flow. The latest run shows 55/58 passing and all Hall/Show tests green. fileciteturn7file0L111-L128

---

# 21. End-to-End Developer Verification

A developer working on Hall/Show should verify the resources in this order:

```text
1. Login as Admin
        ↓
2. Create Venue
        ↓
3. Create Event
        ↓
4. Create Hall
        ↓
5. Create Show
        ↓
6. GET Show by ID (public)
        ↓
7. GET Shows by Event (public)
        ↓`
8. Update Show as Admin
        ↓
9. GET Show Seats
        ↓
10. Test Inventory authorization
        ↓
11. Cancel Show as Admin
```

### Why this order matters

```text
Venue
  │
  └── Hall
        │
Event ──┴── Show
              │
              └── Inventory
```

---

# 22. Postman Quick Reference

## Admin Login

```http
POST /api/auth/login
```

```json
{
  "email": "admin@example.com",
  "password": "AdminPass123"
}
```

Save the returned access token as `adminToken`.

## Create Hall

```http
POST /api/venues/{{venueId}}/halls
Authorization: Bearer {{adminToken}}
```

```json
{
  "name": "Screen 1",
  "totalRows": 10,
  "seatsPerRow": 15,
  "premiumRows": ["A", "B"]
}
```

## Create Show

```http
POST /api/shows
Authorization: Bearer {{adminToken}}
```

```json
{
  "eventId": "{{eventId}}",
  "hallId": "{{hallId}}",
  "startTime": "2026-09-30T10:00:00.000Z",
  "endTime": "2026-09-30T13:00:00.000Z",
  "price": 250
}
```

## Public Show

```http
GET /api/shows/{{showId}}
```

No token required.

## Shows for Event

```http
GET /api/events/{{eventId}}/shows
```

No token required.

## Update Show

```http
PUT /api/shows/{{showId}}
Authorization: Bearer {{adminToken}}
```

```json
{
  "price": 300
}
```

## Cancel Show

```http
DELETE /api/shows/{{showId}}
Authorization: Bearer {{adminToken}}
```

---

# 23. Developer Rules for Future Changes

When changing Hall or Show code:

1. Keep authorization route-specific.
2. Do not make public Show GET routes require an admin token.
3. Preserve automatic Hall capacity derivation.
4. Preserve `(venueId, name)` uniqueness for Hall.
5. Preserve Event + Hall existence checks for Show.
6. Preserve start/end time validation.
7. Preserve show overlap protection.
8. Preserve non-negative price validation.
9. Preserve Show cancellation semantics.
10. Keep Mongoose validation hooks compatible with the installed Mongoose version.
11. Run the complete API test suite after Hall/Show changes.
12. Verify the Event → Hall → Show flow manually in Postman for route-level regressions.

---

# 24. Relevant Project Files

```text
real-time-ticket-booking/
│
├── server/
│   └── src/
│       ├── app.js
│       │
│       ├── routes/
│       │   ├── venueRoutes.js
│       │   ├── eventRoutes.js
│       │   └── showRoutes.js
│       │
│       └── modules/
│           │
│           ├── event/
│           │   ├── controllers/
│           │   │   ├── eventController.js
│           │   │   └── showController.js
│           │   ├── services/
│           │   │   ├── eventService.js
│           │   │   └── showService.js
│           │   ├── repositories/
│           │   │   ├── eventRepository.js
│           │   │   └── showRepository.js
│           │   ├── models/
│           │   │   ├── eventModel.js
│           │   │   └── show.js
│           │   └── show.validation.js
│           │
│           ├── hall/
│           │   ├── hall.controller.js
│           │   ├── hall.service.js
│           │   ├── hall.routes.js
│           │   ├── hall.model.js
│           │   ├── hall.repository.js
│           │   ├── hall.validation.js
│           │   ├── hall.errors.js
│           │   └── hall.authorization.js
│           │
│           └── inventory/
│               ├── inventory.controller.js
│               ├── inventory.service.js
│               ├── inventory.routes.js
│               ├── inventory.validation.js
│               ├── seat.model.js
│               └── showInventory.model.js
│
└── client/
```

---

# 25. Final Handoff Summary

## Hall

**Status: ✅ Complete and tested**

- Create Hall
- Update Hall
- Capacity derivation
- Capacity validation
- Premium-row validation
- Duplicate Hall protection
- Admin authorization
- Mongoose validation-hook bug fixed

## Show

**Status: ✅ Complete and tested**

- Create Show
- Event/Hall dependency validation
- Time validation
- Price validation
- Overlap protection
- Public GET operations
- Admin update
- Admin cancellation
- Status validation
- Route-level authorization
- Mongoose validation-hook bug fixed

## Inventory

**Status: 🟡 Functionally integrated with Show; 3 automated test cases remain**

The remaining three tests currently fail because they send Inventory mutation requests without authentication. The implementation returns `401`, which is the protected-route behavior. The test suite should be expanded/adjusted to separately verify `401` for missing authentication and `400` for invalid authenticated payloads.

---

## Core Mental Model

```text
VENUE
  │
  ├── HALL
  │     │
  │     └── defines seating layout
  │
EVENT
  │
└── SHOW
      │
      ├── belongs to Event
      ├── happens inside Hall
      ├── has start/end time
      ├── has ticket price
      └── connects to Inventory
```

> **Hall controls where and how the audience sits.  
> Show controls when an Event happens in that Hall and at what price.  
> Inventory controls which seats are available for that Show.**
