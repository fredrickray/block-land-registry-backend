import { Router } from "express";
import { z } from "zod";
import { UserModel } from "../models/User";
import { hashPassword, signAuthToken, verifyAuthToken, verifyPassword } from "../auth/security";

export const authRouter = Router();

const RegisterBody = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["seller", "buyer"]),
});

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

authRouter.post("/register", async (req, res, next) => {
  try {
    const body = RegisterBody.parse(req.body);
    const email = body.email.trim().toLowerCase();
    const existing = await UserModel.findOne({ email }).lean().exec();
    if (existing) {
      return res.status(409).json({ error: { message: "Email already exists." } });
    }

    const passwordHash = await hashPassword(body.password);
    const user = await UserModel.create({
      name: body.name.trim(),
      email,
      role: body.role,
      passwordHash,
    });

    const safeUser = { id: String(user._id), name: user.name, email: user.email, role: user.role };
    const token = signAuthToken({
      sub: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
      name: safeUser.name,
    });
    return res.status(201).json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/login", async (req, res, next) => {
  try {
    const body = LoginBody.parse(req.body);
    const email = body.email.trim().toLowerCase();
    const user = await UserModel.findOne({ email }).exec();
    if (!user) {
      return res.status(401).json({ error: { message: "Invalid email or password." } });
    }
    const ok = await verifyPassword(body.password, user.passwordHash);
    if (!ok) {
      return res.status(401).json({ error: { message: "Invalid email or password." } });
    }
    const safeUser = { id: String(user._id), name: user.name, email: user.email, role: user.role };
    const token = signAuthToken({
      sub: safeUser.id,
      email: safeUser.email,
      role: safeUser.role,
      name: safeUser.name,
    });
    return res.json({ token, user: safeUser });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!token) return res.status(401).json({ error: { message: "Missing bearer token." } });
    const payload = verifyAuthToken(token);
    const user = await UserModel.findById(payload.sub).lean().exec();
    if (!user) return res.status(401).json({ error: { message: "Invalid token." } });
    return res.json({
      user: { id: String(user._id), name: user.name, email: user.email, role: user.role },
    });
  } catch (err) {
    return next(err);
  }
});

