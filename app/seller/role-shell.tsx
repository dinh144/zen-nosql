import { TooltipProvider } from "@/components/ui/tooltip";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logout } from "../../lib/auth";
import { roleHome } from "../navigation";
import { RoleSidebar } from "./role-sidebar";
import "./role-shell.css";

type Props = {
  role: "seller" | "admin";
  path: string;
  query: Record<string, string>;
  filters?: Record<string, string>;
  children: React.ReactNode;
};

export async function RoleShell({ role, path, query, filters, children }: Props) {
  const open = (await cookies()).get("sidebar_state")?.value !== "false";
  async function signOut() {
    "use server";
    await logout();
    redirect(roleHome(undefined, query));
  }
  return <TooltipProvider><RoleSidebar role={role} path={path} query={query} filters={filters}
    defaultOpen={open} signOut={signOut}>{children}</RoleSidebar></TooltipProvider>;
}
