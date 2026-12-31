import bodyParser from "body-parser";
import cookieParser from "cookie-parser";
import cors from "cors";
import express, {
  Application,
  NextFunction,
  Request,
  Response,
} from "express";
import mongoose from "mongoose";
import config from "./app/config";
import { connectDB, isDatabaseConfigured } from "./app/db";
import globalErrorHandler from "./app/middleware/glovalErrorHandalerMiddleware";
import router from "./app/routes";

const app: Application = express();

const allowedOrigins = [
  "https://getsavoria.vercel.app",
  "https://trysavoria.vercel.app",
  "https://savoria.vercel.app",
  "https://cook-storia-culinary-frontend.vercel.app",
  "http://localhost:3000",
  ...(config.client_url ? config.client_url.split(",").map((url) => url.trim()) : []),
];

app.use(
  cors({
    credentials: true,
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error("Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "Access-Control-Allow-Origin",
      "Access-Control-Allow-Credentials",
    ],
  }),
);

// Stripe webhook signature verification needs the exact raw body, so
// parse that one route as raw BEFORE the JSON parsers below. Every other
// route keeps the existing JSON/urlencoded parsing unchanged.
app.use(
  "/api/v1/marketplace/stripe-webhook",
  express.raw({ type: "application/json" })
);

app.use(express.json());
app.use(cookieParser());
app.use(bodyParser.json({ limit: "50mb" }));
app.use(bodyParser.urlencoded({ limit: "50mb", extended: true }));

const healthHandler = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "Savoria API is running",
    database: {
      configured: isDatabaseConfigured(),
      connected: mongoose.connection.readyState === 1,
    },
  });
};

app.get("/", healthHandler);
app.get("/health", healthHandler);
app.get("/api/v1/health", healthHandler);
app.get("/api/v1", healthHandler);

// Every API route needs MongoDB. Connect lazily (cached across warm
// serverless invocations) and fail with a clear 503 instead of crashing
// the whole function when the database is unavailable.
const databaseMiddleware = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("Database connection failed:", error);
    res.status(503).json({
      success: false,
      statusCode: 503,
      message: "Database is unavailable. Please try again later.",
    });
  }
};

app.use("/api/v1", databaseMiddleware, router);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    statusCode: 404,
    message: "Not Found This Route",
  });
});

app.use(globalErrorHandler);

export default app;
