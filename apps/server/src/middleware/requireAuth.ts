import type { NextFunction, Request, Response } from "express";
import { fromNodeHeaders } from "better-auth/node";
import { auth } from "../lib/auth.js";

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) {
    res.status(401).json({
      error: {
        code: "UNAUTHORIZED",
        message: "Please sign in to continue.",
      },
    });
    return;
  }

  res.locals.user = session.user;
  res.locals.session = session.session;
  next();
}
