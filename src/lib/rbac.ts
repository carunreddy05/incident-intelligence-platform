import { Role } from "@/types";

type Permission = "investigate" | "recommend_rollback" | "approve_rollback";

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  viewer: ["investigate"],
  developer: ["investigate", "recommend_rollback"],
  admin: ["investigate", "recommend_rollback", "approve_rollback"],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].includes(permission);
}

export function getRoleFromHeader(request: Request): Role {
  const raw = request.headers.get("x-role");
  if (raw === "developer" || raw === "admin" || raw === "viewer") return raw;
  return "viewer";
}
