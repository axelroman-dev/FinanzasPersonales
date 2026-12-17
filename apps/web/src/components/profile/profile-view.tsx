"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProfileForm } from "@/components/profile/profile-form";
import { ChangePasswordForm } from "@/app/change-password/change-password-form";
import { UserImportExportPanel } from "@/components/profile/user-import-export-panel";
import { DangerZone } from "@/components/profile/danger-zone";
import { CurrencySettingsForm } from "@/components/profile/currency-settings-form";
import { PageError, PageSkeleton } from "@/components/shared/page-states";
import { useCurrencySettings, useMe } from "@/lib/api/queries";

/** Mi perfil: lee de la API (ver /api/me y /api/profile/currencies) */
export function ProfileView() {
  const me = useMe();
  const currencyForm = useCurrencySettings();

  const error = me.error ?? currencyForm.error;
  if (error) return <PageError what="tu perfil" error={error} width="max-w-3xl" />;
  if (!me.data || !currencyForm.data) return <PageSkeleton width="max-w-3xl" />;

  const isSystem = me.data.isSystem;

  return (
    <div className="p-4 sm:p-6 md:p-8 max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Mi perfil</h1>
        <p className="text-muted-foreground">
          Administra tu información personal, contraseña y datos
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Información personal</CardTitle>
          <CardDescription>
            Actualiza tu nombre. El email no se puede cambiar desde aquí.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ProfileForm
            initialName={me.data.name}
            initialEmail={me.data.email}
            role={me.data.role}
            isSystem={isSystem}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Monedas</CardTitle>
          <CardDescription>
            Tu moneda principal, las demás monedas en las que tienes cuentas y de
            dónde sale el tipo de cambio
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CurrencySettingsForm {...currencyForm.data} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cambiar contraseña</CardTitle>
          <CardDescription>
            {isSystem
              ? "La contraseña del administrador del sistema se configura en el servidor"
              : "Necesitarás tu contraseña actual para confirmar el cambio"}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isSystem ? (
            <p className="text-sm text-muted-foreground">
              Cambia <code>ADMIN_PASSWORD</code> en el <code>.env</code> y
              reinicia el servidor.
            </p>
          ) : (
            <ChangePasswordForm userName={me.data.name} userEmail={me.data.email} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mis datos</CardTitle>
          <CardDescription>
            Descarga una copia (.zip) de tus cuentas, movimientos,
            suscripciones, categorías y recibos adjuntos, o restáurala desde un
            archivo exportado antes.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <UserImportExportPanel />
        </CardContent>
      </Card>

      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-destructive">Zona de peligro</CardTitle>
          <CardDescription>
            Acciones irreversibles. Se confirman con tu contraseña.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DangerZone canDelete={!isSystem} />
        </CardContent>
      </Card>
    </div>
  );
}