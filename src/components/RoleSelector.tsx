"use client";

import { Role } from "@/types";

const ROLE_CONFIG: Record<Role, { label: string; description: string; color: string }> = {
  viewer: {
    label: "Viewer",
    description: "Read-only — can investigate",
    color: "bg-slate-100 text-slate-700 border-slate-300",
  },
  developer: {
    label: "Developer",
    description: "Can investigate + see rollback options",
    color: "bg-blue-50 text-blue-700 border-blue-300",
  },
  admin: {
    label: "Admin",
    description: "Can investigate + approve rollback",
    color: "bg-purple-50 text-purple-700 border-purple-300",
  },
};

interface RoleSelectorProps {
  role: Role;
  onChange: (role: Role) => void;
  disabled?: boolean;
}

export function RoleSelector({ role, onChange, disabled }: RoleSelectorProps) {
  const config = ROLE_CONFIG[role];

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm font-medium text-slate-600">Acting as:</span>
      <div className="relative">
        <select
          value={role}
          onChange={(e) => onChange(e.target.value as Role)}
          disabled={disabled}
          className={`appearance-none pl-3 pr-8 py-1.5 rounded-full text-sm font-semibold border cursor-pointer
            focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-blue-400
            disabled:opacity-50 disabled:cursor-not-allowed
            ${config.color}`}
        >
          <option value="viewer">Viewer</option>
          <option value="developer">Developer</option>
          <option value="admin">Admin</option>
        </select>
        <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
          <svg className="w-3.5 h-3.5 opacity-60" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>
      </div>
      <span className="text-xs text-slate-400 hidden sm:block">{config.description}</span>
    </div>
  );
}
