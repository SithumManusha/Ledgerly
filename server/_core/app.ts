import express, { type Express } from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerStorageProxy } from "./storageProxy";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { handleSSESubscription } from "../realtimeEvents";

/**
 * Builds the Express API (security headers, auth rate limit, storage proxy,
 * SSE and tRPC). Shared by the long-running Node server (server/_core/index.ts)
 * and the Vercel serverless function (api/index.ts).
 */
const AUTH_LIMITED_PROCEDURES = new Set([
  "auth.login",
  "auth.register",
  "auth.forgotPassword",
  "auth.resetPassword",
]);

export function createApp(): Express {
  const app = express();

  // The hosting proxy is the first trusted hop. This keeps req.ip useful for
  // abuse controls without trusting arbitrary client-supplied proxy headers.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    if (process.env.NODE_ENV === "production") {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    next();
  });
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));

  const authAttempts = new Map<string, { count: number; resetAt: number }>();
  app.use("/api/trpc", (req, res, next) => {
    // tRPC batches calls as "/a,b,c", so check every procedure in the path;
    // otherwise "/auth.me,auth.login" would skip the limit.
    const limited = req.path
      .replace(/^\//, "")
      .split(",")
      .find(proc => AUTH_LIMITED_PROCEDURES.has(proc));
    if (!limited) {
      next();
      return;
    }
    const now = Date.now();
    if (authAttempts.size > 10_000) {
      authAttempts.forEach((v, k) => {
        if (v.resetAt <= now) authAttempts.delete(k);
      });
    }
    const key = `${req.ip}:${limited}`;
    const current = authAttempts.get(key);
    if (!current || current.resetAt <= now) {
      authAttempts.set(key, { count: 1, resetAt: now + 15 * 60 * 1000 });
      next();
      return;
    }
    current.count += 1;
    if (current.count > 10) {
      res.setHeader("Retry-After", Math.ceil((current.resetAt - now) / 1000));
      res.status(429).json({ error: "Too many authentication attempts. Try again later." });
      return;
    }
    next();
  });
  registerStorageProxy(app);

  // Real-time Server-Sent Events (SSE) route
  app.get("/api/events", handleSSESubscription);

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  return app;
}
