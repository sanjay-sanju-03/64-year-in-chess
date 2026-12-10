import { z } from "zod";

// In the browser, skip Zod's JIT: its `new Function` probe trips our CSP (no 'unsafe-eval').
// Browser-side validation is tiny (usernames), so the interpreter is plenty fast.
if (typeof window !== "undefined") z.config({ jitless: true });

/** Chess.com usernames: letters, digits, underscore, hyphen. Max 25 chars. */
export const usernameSchema = z
  .string()
  .trim()
  .min(2, "Usernames have at least 2 characters.")
  .max(25, "Usernames have at most 25 characters.")
  .regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, underscores or hyphens only.");

/** Exactly four digits ("2024"); no whitespace, signs, decimals or hex. */
export const yearSchema = z
  .string()
  .regex(/^\d{4}$/, "Use a four-digit year.")
  .transform(Number)
  .pipe(z.number().int().min(2007).max(2100));

export const profileSchema = z.object({
  username: z.string(),
  player_id: z.number().optional(),
  url: z.string().optional(),
  name: z.string().optional(),
  avatar: z.string().optional(),
  title: z.string().optional(),
  country: z.string().optional(),
  joined: z.number().optional(),
  last_online: z.number().optional(),
  followers: z.number().optional(),
  status: z.string().optional(),
});
export type Profile = z.infer<typeof profileSchema>;

export const archivesSchema = z.object({ archives: z.array(z.string()) });

const sideSchema = z.object({
  username: z.string(),
  rating: z.number().optional(),
  result: z.string().optional(),
});

/** Lenient on purpose: one odd game must not reject a whole month. */
export const rawGameSchema = z.object({
  url: z.string().optional(),
  uuid: z.string().optional(),
  pgn: z.string().optional(),
  time_control: z.string().optional(),
  time_class: z.string().optional(),
  rules: z.string().optional(),
  rated: z.boolean().optional(),
  end_time: z.number().optional(),
  eco: z.string().optional(),
  accuracies: z
    .object({ white: z.number().optional(), black: z.number().optional() })
    .optional(),
  white: sideSchema.optional(),
  black: sideSchema.optional(),
  tournament: z.string().optional(),
  match: z.string().optional(),
});
export type RawGame = z.infer<typeof rawGameSchema>;

export const monthSchema = z.object({ games: z.array(z.unknown()) });
