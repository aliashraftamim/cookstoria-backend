"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const body_parser_1 = __importDefault(require("body-parser"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const cors_1 = __importDefault(require("cors"));
const express_1 = __importDefault(require("express"));
const mongoose_1 = __importDefault(require("mongoose"));
const config_1 = __importDefault(require("./app/config"));
const db_1 = require("./app/db");
const glovalErrorHandalerMiddleware_1 = __importDefault(require("./app/middleware/glovalErrorHandalerMiddleware"));
const routes_1 = __importDefault(require("./app/routes"));
const app = (0, express_1.default)();
const allowedOrigins = [
    "https://cook-storia-culinary-frontend.vercel.app",
    "http://localhost:3000",
    ...(config_1.default.client_url ? config_1.default.client_url.split(",").map((url) => url.trim()) : []),
];
app.use((0, cors_1.default)({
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
}));
app.use(express_1.default.json());
app.use((0, cookie_parser_1.default)());
app.use(body_parser_1.default.json({ limit: "50mb" }));
app.use(body_parser_1.default.urlencoded({ limit: "50mb", extended: true }));
const healthHandler = (_req, res) => {
    res.status(200).json({
        success: true,
        message: "Cookstoria Culinary API is running",
        database: {
            configured: (0, db_1.isDatabaseConfigured)(),
            connected: mongoose_1.default.connection.readyState === 1,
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
const databaseMiddleware = (_req, res, next) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        yield (0, db_1.connectDB)();
        next();
    }
    catch (error) {
        console.error("Database connection failed:", error);
        res.status(503).json({
            success: false,
            statusCode: 503,
            message: "Database is unavailable. Please try again later.",
        });
    }
});
app.use("/api/v1", databaseMiddleware, routes_1.default);
app.use((_req, res) => {
    res.status(404).json({
        success: false,
        statusCode: 404,
        message: "Not Found This Route",
    });
});
app.use(glovalErrorHandalerMiddleware_1.default);
exports.default = app;
