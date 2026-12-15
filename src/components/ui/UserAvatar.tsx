"use client";

interface UserAvatarProps {
  user?: { username?: string | null } | null;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZES: Record<NonNullable<UserAvatarProps["size"]>, string> = {
  xs: "h-[18px] w-[18px] text-[10px] rounded-[5px]",
  sm: "h-7 w-7 text-[13px]",
  md: "h-8 w-8 text-[15px]",
  lg: "h-12 w-12 text-[22px]",
};

/**
 * Ficha de usuario: el mismo lenguaje que los botones de acción (volt + tinta
 * negra + canto), no la inicial blanca sobre el color de avatar antiguo.
 */
export default function UserAvatar({ user, size = "md", className = "" }: UserAvatarProps) {
  const initial = (user?.username?.trim().slice(0, 1) || "A").toUpperCase();

  return (
    <span aria-hidden="true" className={`fx-avatar shrink-0 ${SIZES[size]} ${className}`}>
      {initial}
    </span>
  );
}
