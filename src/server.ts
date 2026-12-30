import { Server as HttpServer } from "http";
import app from "./app";
import config from "./app/config";
import { connectDB } from "./app/db";

let server: HttpServer | undefined;

async function main() {
  await connectDB();
  server = app.listen(config.port, () => {
    console.log(`Cookstoria Culinary server running on port ${config.port}`);
  });
}

// Only start a long-running server when executed directly (local / VPS).
// On Vercel, api/index.ts exports the Express app as a serverless function.
if (require.main === module) {
  main().catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });

  process.on("unhandledRejection", (reason) => {
    console.error("Unhandled Rejection:", reason);
    if (server) {
      server.close(() => process.exit(1));
    } else {
      process.exit(1);
    }
  });

  process.on("uncaughtException", (error) => {
    console.error("Uncaught Exception:", error);
    process.exit(1);
  });
}

export default app;
