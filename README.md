# Cookstoria — Backend API

Backend API for the Cookstoria recipe-sharing platform: auth, recipes, premium membership and real-time features.

## Features

- Express API with modular app structure
- MongoDB via Mongoose
- JWT auth with bcrypt and cookies
- image uploads to Cloudinary (Multer)
- Socket.io real-time server
- Zod validation, ESLint + Prettier

## Tech Stack

- TypeScript
- Express
- MongoDB
- Mongoose
- Socket.io
- Cloudinary
- Zod

## Getting Started

```bash
npm install
# create a .env file with your own values
npm run dev
```

## Project Structure

```text
src/
  app/               # API modules
  app.ts             # Express app setup
  server.ts          # entry point
  socket.io.server.ts
```
