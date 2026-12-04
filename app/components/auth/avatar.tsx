import type { User } from "./types";
import { AVATAR_COLOR, initials } from "./user-ui";

export function Avatar({ user, large = false }: { user: User; large?: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold text-white ${
        AVATAR_COLOR[user.role]
      } ${large ? "h-14 w-14 text-lg" : "h-8 w-8 text-[11px]"}`}
    >
      {initials(user.name)}
    </span>
  );
}
