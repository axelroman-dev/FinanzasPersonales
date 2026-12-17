"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@finanzas/client/utils";

const Dialog = DialogPrimitive.Root;
const DialogTrigger = DialogPrimitive.Trigger;
const DialogPortal = DialogPrimitive.Portal;
const DialogClose = DialogPrimitive.Close;

const DialogOverlay = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
  />
));
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName;

/**
 * El nodo del modal abierto. Los popovers y selects de adentro se montan
 * dentro de él (ver PopoverContent y SelectContent) en lugar de en <body>:
 * así el foco nunca sale del modal y no hace falta apilar capas modales
 * (con ellas, a veces no se podía escribir en la búsqueda, no se resaltaba
 * la opción bajo el mouse o la página quedaba sin responder a los clics).
 */
const DialogContainerContext = React.createContext<HTMLElement | null>(null);

/** Dónde montar un popover: dentro del modal si lo hay, si no en <body> */
function useDialogContainer(): HTMLElement | undefined {
  return React.useContext(DialogContainerContext) ?? undefined;
}

const DialogContent = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content>
>(({ className, children, ...props }, ref) => {
  const [container, setContainer] = React.useState<HTMLDivElement | null>(null);
  const setRefs = React.useCallback(
    (node: HTMLDivElement | null) => {
      setContainer(node);
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [ref]
  );
  return (
    <DialogPortal>
      <DialogOverlay />
      {/* Anclado arriba, no centrado: si el contenido crece (p. ej. aparece un
          campo al elegir una opción) se extiende hacia abajo sin mover el resto.
          La altura usa dvh (viewport visible): en móvil 100vh incluye la zona
          de las barras del navegador y los botones del final quedaban tapados.
          Centrado con inset-x-0 + mx-auto, sin translate: un transform haría
          que los popovers de adentro (position: fixed) se ubiquen respecto al
          modal y queden recortados por su scroll */}
      <DialogPrimitive.Content
        ref={setRefs}
        className={cn(
          "fixed inset-x-0 top-[calc(0.75rem_+_var(--safe-top))] z-50 mx-auto grid max-h-[calc(100dvh_-_1.5rem_-_var(--safe-top)_-_var(--safe-bottom))] w-[calc(100%-1.5rem)] max-w-lg gap-4 overflow-y-auto overscroll-contain rounded-lg border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 sm:top-[8dvh] sm:max-h-[84dvh] sm:w-full has-[[data-dialog-actions]]:pb-0",
          className
        )}
        {...props}
      >
        <DialogContainerContext.Provider value={container}>
          {children}
        </DialogContainerContext.Provider>
        <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none">
          <X className="h-4 w-4" />
          <span className="sr-only">Cerrar</span>
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPortal>
  );
});
DialogContent.displayName = DialogPrimitive.Content.displayName;

const DialogHeader = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn("flex flex-col space-y-1.5 text-center sm:text-left", className)}
    {...props}
  />
);
DialogHeader.displayName = "DialogHeader";

const DialogFooter = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      // En móvil los botones van apilados a todo el ancho; en ambos casos separados
      "flex flex-col-reverse gap-3 sm:flex-row sm:justify-end",
      className
    )}
    {...props}
  />
);
DialogFooter.displayName = "DialogFooter";

/**
 * Botones al final de un formulario largo: quedan fijos abajo mientras se
 * hace scroll dentro del dialog, así siempre se pueden pulsar en móvil.
 * DialogContent quita su padding inferior para que queden pegados al borde.
 *
 * En móvil van apilados a todo el ancho y en orden inverso: el último (la
 * acción principal) arriba y el primero abajo. Un grupo de botones dentro
 * (DialogActionGroup) se apila igual. Un hijo vacío (relleno) no ocupa lugar.
 */
const DialogActions = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    data-dialog-actions=""
    className={cn(
      "sticky bottom-0 z-10 -mx-6 flex flex-col-reverse gap-3 border-t bg-background px-6 py-4 sm:flex-row sm:items-center",
      "[&>*:empty]:hidden [&>*]:w-full sm:[&>*]:w-auto",
      className
    )}
    {...props}
  />
);

/** Botones agrupados dentro de DialogActions (p. ej. Cancelar y Guardar) */
const DialogActionGroup = ({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      // ml-auto: a la derecha en escritorio, haya o no un botón a la izquierda
      "flex flex-col-reverse gap-3 sm:ml-auto sm:flex-row [&>*]:w-full sm:[&>*]:w-auto",
      className
    )}
    {...props}
  />
);
DialogActions.displayName = "DialogActions";

const DialogTitle = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props}
  />
));
DialogTitle.displayName = DialogPrimitive.Title.displayName;

const DialogDescription = React.forwardRef<
  React.ElementRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
));
DialogDescription.displayName = DialogPrimitive.Description.displayName;

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogActions,
  DialogActionGroup,
  DialogTitle,
  DialogDescription,
  useDialogContainer,
};