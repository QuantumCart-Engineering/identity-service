import express, { Application } from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";

import authRoutes from "./routes/auth.routes";
import adminUserRoutes from "./routes/admin-user.routes";
import healthRoutes from "./routes/health.routes";

import { errorMiddleware } from "./middlewares/error.middleware";

import { swaggerSpec } from "./config/swagger";

const app: Application = express();

// The API Gateway is the only proxy in front of this service. Trust exactly
// one hop so rate limiting and request logging use the client address that
// the gateway forwards via X-Forwarded-For, without trusting arbitrary
// client-supplied values further up the chain.
app.set("trust proxy", 1);

// --------------------------------------------------
// Security & General Middlewares
// --------------------------------------------------

app.use(helmet());

app.use(cors());

app.use(morgan("dev"));

app.use(express.json());

app.use(
    express.urlencoded({
        extended: true
    })
);

// --------------------------------------------------
// API Documentation
// --------------------------------------------------

app.use(
    "/api-docs",
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec)
);

// --------------------------------------------------
// Routes
// --------------------------------------------------

app.use(
    "/",
    healthRoutes
);

app.use(
    "/api/v1/auth",
    authRoutes
);

app.use(
    "/api/v1/admin/users",
    adminUserRoutes
);

// --------------------------------------------------
// Error Middleware
// Must be registered after all routes
// --------------------------------------------------

app.use(errorMiddleware);

export default app;