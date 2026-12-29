import { ApiError } from "@/lib/client";
import { errorText } from "@/lib/errors";
import type { T } from "@/lib/i18n";

export const feedError = (e: unknown, t: T, admin = false) =>
  e instanceof ApiError && e.code === "bad_file" && admin ? t("feed.err.bad_file_admin")
    : e instanceof ApiError && (e.code === "too_big" || e.code === "bad_file" || e.code === "closed" || e.code === "mfa_required") ? t(`feed.err.${e.code}`) : errorText(e, t);
