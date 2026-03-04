# Identity Reconciliation Service

A backend service that identifies and links customer contacts across multiple purchases, even when different email addresses and phone numbers are used.

Built for the **Bitespeed Backend Task**.

---

## Tech Stack

- **Runtime:** Node.js + TypeScript
- **Framework:** Express.js
- **Database:** SQLite (via Prisma ORM + libSQL adapter)
- **ORM:** Prisma 7

---

## Getting Started

### Prerequisites

- Node.js >= 18

### Installation

```bash
git clone <your-repo-url>
cd identity-reconciliation
npm install
```

### Setup Database

```bash
npx prisma migrate dev --name init
npx prisma generate
```

### Build & Run

```bash
npm run build
npm start
```

Server starts on `http://localhost:3000` (or `PORT` env variable).

### Development

```bash
npm run dev
```

---

## API Endpoint

### `POST /identify`

Identifies and consolidates contact information for a customer.

#### Request Body (JSON)

```json
{
  "email": "string (optional)",
  "phoneNumber": "string (optional)"
}
```

At least one of `email` or `phoneNumber` must be provided.

#### Response (HTTP 200)

```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["primary@example.com", "secondary@example.com"],
    "phoneNumbers": ["123456", "789012"],
    "secondaryContactIds": [2, 3]
  }
}
```

---

## Example Usage

### 1. Create a new contact

```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "lorraine@hillvalley.edu", "phoneNumber": "123456"}'
```

**Response:**

```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["lorraine@hillvalley.edu"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": []
  }
}
```

### 2. Link a new email to existing contact (shared phone)

```bash
curl -X POST http://localhost:3000/identify \
  -H "Content-Type: application/json" \
  -d '{"email": "mcfly@hillvalley.edu", "phoneNumber": "123456"}'
```

**Response:**

```json
{
  "contact": {
    "primaryContatctId": 1,
    "emails": ["lorraine@hillvalley.edu", "mcfly@hillvalley.edu"],
    "phoneNumbers": ["123456"],
    "secondaryContactIds": [2]
  }
}
```

### 3. Merge two primary contacts

If two previously unrelated primary contacts are linked by a new request, the older one remains primary and the newer one becomes secondary.

---

## Project Structure

```
├── prisma/
│   ├── schema.prisma          # Database schema
│   └── migrations/            # Migration history
├── src/
│   ├── index.ts               # Entry point
│   ├── app.ts                 # Express app setup
│   ├── config/
│   │   └── database.ts        # Prisma client configuration
│   ├── routes/
│   │   └── identify.ts        # POST /identify route handler
│   └── services/
│       └── contactService.ts  # Core reconciliation logic
├── package.json
├── tsconfig.json
└── README.md
```

---

## Deployment

The service can be hosted on free platforms like [Render](https://render.com), [Railway](https://railway.app), or [Cyclic](https://cyclic.sh).

**Deployed endpoint:** `<YOUR_DEPLOYMENT_URL>/identify`
