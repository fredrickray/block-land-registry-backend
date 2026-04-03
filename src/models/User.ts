import mongoose from "mongoose";

export type UserRole = "seller" | "buyer";

export interface User {
  name: string;
  email: string;
  role: UserRole;
  passwordHash: string;
}

const UserSchema = new mongoose.Schema<User>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    role: { type: String, required: true, enum: ["seller", "buyer"], index: true },
    passwordHash: { type: String, required: true },
  },
  { timestamps: true, versionKey: false },
);

export const UserModel = mongoose.model<User>("User", UserSchema);

