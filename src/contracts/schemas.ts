import { z } from "zod";

export const strongPasswordSchema = z
  .string()
  .min(10, "Mật khẩu tối thiểu 10 ký tự")
  .max(128, "Mật khẩu tối đa 128 ký tự")
  .regex(/[A-Za-z]/, "Mật khẩu phải có ít nhất 1 chữ cái")
  .regex(/[0-9]/, "Mật khẩu phải có ít nhất 1 chữ số");

export const loginSchema = z.object({
  email: z.string().trim().email("Email không hợp lệ").toLowerCase(),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự").max(128),
});

export const createUserSchema = z.object({
  email: z.string().trim().email("Email không hợp lệ").toLowerCase(),
  fullName: z.string().trim().min(2, "Họ tên tối thiểu 2 ký tự").max(120),
  password: strongPasswordSchema,
  role: z.enum(["ADMIN", "ACCOUNTANT", "STAFF"]),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  role: z.enum(["ADMIN", "ACCOUNTANT", "STAFF"]).optional(),
  isActive: z.boolean().optional(),
  password: strongPasswordSchema.optional(),
});

export const presignPhotoSchema = z.object({
  shipmentId: z.string().trim().min(1).max(64),
  containerSeqNo: z.number().int().min(1).max(50),
  slotIndex: z.number().int().min(1).max(6),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  contentLength: z.number().int().min(1).max(10 * 1024 * 1024),
});
