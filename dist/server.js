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
const app_1 = __importDefault(require("./app"));
const config_1 = __importDefault(require("./app/config"));
const db_1 = require("./app/db");
let server;
function main() {
    return __awaiter(this, void 0, void 0, function* () {
        yield (0, db_1.connectDB)();
        server = app_1.default.listen(config_1.default.port, () => {
            console.log(`Cookstoria Culinary server running on port ${config_1.default.port}`);
        });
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
        }
        else {
            process.exit(1);
        }
    });
    process.on("uncaughtException", (error) => {
        console.error("Uncaught Exception:", error);
        process.exit(1);
    });
}
exports.default = app_1.default;
