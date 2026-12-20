import type { SessionUser } from "@finanzas/api/lib/auth";
import { prisma } from "@finanzas/api/lib/db";
import { getRegistrationConfig } from "@finanzas/api/lib/admin";
import { getMailConfig, mailEnabled } from "@finanzas/api/lib/mail/config";
import { isSystemAdmin } from "@finanzas/api/lib/system-admin";

/** Conteos globales del panel de administración */
export async function getAdminStats() {
  const [users, activeUsers, invitedUsers, accounts, transactions, subscriptions, files] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isActive: true } }),
    prisma.user.count({ where: { passwordHash: null } }),
    prisma.account.count(),
    prisma.transaction.count(),
    prisma.subscription.count(),
    prisma.attachment.aggregate({ _count: true, _sum: { size: true } }),
  ]);
  return {
    users,
    activeUsers,
    invitedUsers,
    accounts,
    transactions,
    subscriptions,
    /** Recibos adjuntos: cuántos y cuántos bytes (sin cifrar) */
    attachments: { count: files._count, bytes: files._sum.size ?? 0 },
  };
}

export type AdminStatsDTO = Awaited<ReturnType<typeof getAdminStats>>;

export type AdminUserDTO = {
  id: string;
  name: string;
  email: string;
  role: "USER" | "ADMIN";
  isActive: boolean;
  createdAt: string;
  accounts: number;
  transactions: number;
  /** Aún no crea su contraseña (invitación por correo) */
  invitePending: boolean;
  mustChangePassword: boolean;
  /** Último inicio o renovación de sesión; null si nunca entró */
  lastAccessAt: string | null;
  isSystem: boolean;
  isSelf: boolean;
};

/** Todos los usuarios, los más nuevos primero */
export async function getAdminUsers(admin: SessionUser) {
  const [users, sessions] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { accounts: true, transactions: true } } },
    }),
    // Cada renovación de sesión crea un refresh token: el más nuevo es el último acceso
    prisma.refreshToken.groupBy({ by: ["userId"], _max: { createdAt: true } }),
  ]);
  const lastAccess = new Map(sessions.map((s) => [s.userId, s._max.createdAt]));
  return {
    users: users.map(
      (u): AdminUserDTO => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        isActive: u.isActive,
        createdAt: u.createdAt.toISOString(),
        accounts: u._count.accounts,
        transactions: u._count.transactions,
        invitePending: u.passwordHash === null,
        mustChangePassword: u.mustChangePassword,
        lastAccessAt: lastAccess.get(u.id)?.toISOString() ?? null,
        isSystem: isSystemAdmin(u),
        isSelf: u.id === admin.id,
      })
    ),
    /** Hay correo: se puede invitar en vez de dar contraseña temporal */
    canEmail: mailEnabled(),
  };
}

export type AdminUsersDTO = Awaited<ReturnType<typeof getAdminUsers>>;

/** Configuración del sistema. Del correo solo lo visible: nunca las credenciales */
export async function getAdminSettings(admin: SessionUser) {
  const mail = getMailConfig();
  const [allowRegistration, config] = await Promise.all([
    getRegistrationConfig(),
    prisma.appConfig.findUnique({
      where: { id: "singleton" },
      include: { updatedBy: { select: { name: true } } },
    }),
  ]);
  return {
    allowRegistration,
    updated: config?.updatedBy
      ? { at: config.updatedAt.toISOString(), byName: config.updatedBy.name }
      : null,
    mail: mail ? { host: mail.host, port: mail.port, secure: mail.secure, from: mail.from } : null,
    // El admin del sistema no tiene un correo real
    mailTestDefaultTo: isSystemAdmin(admin) ? "" : admin.email,
  };
}

export type AdminSettingsDTO = Awaited<ReturnType<typeof getAdminSettings>>;
