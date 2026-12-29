import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Email không hợp lệ").toLowerCase(),
  password: z.string().min(6, "Mật khẩu tối thiểu 6 ký tự"),
});

export const createUserSchema = z.object({
  email: z.string().trim().email("Email không hợp lệ").toLowerCase(),
  fullName: z.string().trim().min(2, "Họ tên tối thiểu 2 ký tự").max(120),
  password: z.string().min(8, "Mật khẩu tối thiểu 8 ký tự").max(128),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "STAFF"]),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "STAFF"]).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).max(128).optional(),
});

export const presignPhotoSchema = z.object({
  shipmentId: z.string().trim().min(1),
  containerSeqNo: z.number().int().min(1).max(50),
  slotIndex: z.number().int().min(1).max(6),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  contentLength: z.number().int().min(1).max(10 * 1024 * 1024),
});
