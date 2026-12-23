import { NextResponse, type NextRequest } from "next/server";
import type { User } from "@/generated/prisma/client";
import { currentUser } from "@/lib/auth/session";
import { env } from "./env";
import { describeError, logger } from "./logger";

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

type Handler<P> = (request: NextRequest, context: { user: User; params: P }) => Promise<Response>;

/** Authentication, same-origin check for writes, and a consistent error shape for every endpoint. */
export function withUser<P = Record<string, never>>(handler: Handler<P>) {
  return async (request: NextRequest, context: { params: Promise<P> }) => {
    try {
      if (request.method !== "GET" && request.headers.get("origin") !== new URL(env().APP_URL).origin) {
        return apiError(403, "bad_origin", "Cross-origin request rejected.");
      }
      const user = await currentUser();
      if (!user) return apiError(401, "unauthorized", "Sign in to continue.");
      const response = await handler(request, { user, params: await context.params });
      response.headers.set("Cache-Control", "private, no-store");
      return response;
    } catch (error) {
      logger.error("api.failed", { path: request.nextUrl.pathname, ...describeError(error) });
      return apiError(500, "internal_error", "Something went wrong. Please try again.");
    }
  };
}
