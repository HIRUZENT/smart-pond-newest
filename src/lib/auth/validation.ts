
import { z } from "zod";

export const passwordSchema = z
  .string()
  .min(10, "Password minimal 10 karakter")
  .max(72, "Password maksimal 72 karakter")
  .refine((value) => /[a-z]/.test(value), {
    message: "Password harus memiliki huruf kecil",
  })
  .refine((value) => /[A-Z]/.test(value), {
    message: "Password harus memiliki huruf kapital",
  })
  .refine((value) => /[0-9]/.test(value), {
    message: "Password harus memiliki angka",
  })
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, {
    message: "Password terlalu panjang untuk bcrypt",
  });

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Format email tidak valid")
    .max(191)
    .transform((value) => value.toLowerCase()),

  password: z.string().min(1).max(128),
});

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),

  email: z
    .string()
    .trim()
    .email()
    .max(191)
    .transform((value) => value.toLowerCase()),

  phone: z.string().trim().max(30).nullable().optional(),

  password: passwordSchema,

  role: z.enum(["ADMIN", "PENGELOLA"]),

  isActive: z.boolean().default(true),
});

export const updateUserSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),

    email: z
      .string()
      .trim()
      .email()
      .max(191)
      .transform((value) => value.toLowerCase())
      .optional(),

    phone: z.string().trim().max(30).nullable().optional(),

    role: z.enum(["ADMIN", "PENGELOLA"]).optional(),

    isActive: z.boolean().optional(),

    newPassword: passwordSchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Minimal satu data harus diperbarui",
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1).max(128),
    logoutOthers: z.boolean().default(true),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: "Konfirmasi password tidak cocok",
    path: ["confirmPassword"],
  });
