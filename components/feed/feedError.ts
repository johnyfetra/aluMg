import { ApiError } from "@/lib/client";
import { errorText } from "@/lib/errors";
import type { T } from "@/lib/i18n";

export const feedError = (e: unknown, t: T) =>
  e instanceof ApiError && (e.code === "too_big" || e.code === "bad_file" || e.code === "closed") ? t(`feed.err.${e.code}`) : errorText(e, t);
