import {
  ArrowLeftRight,
  ChartPie,
  Heart,
  LayoutGrid,
  Repeat,
  Settings,
  Shield,
  Tag,
  UserPlus,
  Wallet,
} from "@lucide/svelte";

export type SidebarUser = { name: string; email: string; role: "USER" | "ADMIN" };

/** `exact`: activo solo en esa ruta, no en las que cuelgan de ella */
export type NavItem = { href: string; label: string; icon: typeof Wallet; exact?: boolean };

/** Secciones del menú lateral; las de la barra inferior y «Más» salen de aquí */
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Dashboard", icon: LayoutGrid, exact: true },
  { href: "/transactions", label: "Movimientos", icon: ArrowLeftRight },
  { href: "/accounts", label: "Cuentas", icon: Wallet },
  { href: "/subscriptions", label: "Suscripciones", icon: Repeat },
  { href: "/wishlist", label: "Wishlist", icon: Heart },
  { href: "/categories", label: "Categorías", icon: Tag },
  { href: "/reports", label: "Reportes", icon: ChartPie },
];

export const ADMIN_ITEMS: NavItem[] = [
  { href: "/admin", label: "Panel admin", icon: Shield, exact: true },
  { href: "/admin/users", label: "Usuarios", icon: UserPlus },
  { href: "/admin/settings", label: "Configuración", icon: Settings },
];

/** Las rutas llevan la barra final (trailingSlash: "always") */
export function isActive(item: Pick<NavItem, "href" | "exact">, pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return path === item.href || (!item.exact && path.startsWith(`${item.href}/`));
}

export function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}
