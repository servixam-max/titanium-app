"use client";

import PrimaryButton from "@/components/ui/PrimaryButton";
import SectionTitle from "@/components/ui/SectionTitle";

interface ExitConfirmModalProps {
  open: boolean;
  onSave?: () => void;
  onCancel: () => void;
  onContinue: () => void;
  title?: string;
  description?: string;
  saveLabel?: string;
  cancelLabel?: string;
  /** En la home no hay progreso que guardar: solo cancelar o seguir. */
  showSave?: boolean;
}

export default function ExitConfirmModal({
  open,
  onSave,
  onCancel,
  onContinue,
  title = "¿Salir del entreno?",
  description = "Puedes guardar el progreso realizado o cancelar el entrenamiento.",
  saveLabel = "Guardar y salir",
  cancelLabel = "Cancelar entreno",
  showSave = true,
}: ExitConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="safe-top-pad safe-bottom-pad fixed inset-0 z-[70] flex flex-col items-center justify-center bg-background/95 px-6 backdrop-blur-sm"
    >
      <div className="w-full max-w-sm fx-card-raised rounded-3xl p-6 shadow-2xl">
        <SectionTitle align="center" className="mb-2">
          {title}
        </SectionTitle>
        <p className="text-zinc-400 text-center mb-6 text-sm">{description}</p>
        <div className="space-y-2.5">
          {showSave && onSave && (
            <PrimaryButton onClick={onSave}>{saveLabel}</PrimaryButton>
          )}
          <PrimaryButton variant="danger" onClick={onCancel}>
            {cancelLabel}
          </PrimaryButton>
          <button
            type="button"
            onClick={onContinue}
            className="fx-press flex h-12 w-full items-center justify-center rounded-xl text-[15px] font-bold text-[color:var(--text-secondary)] transition-colors hover:text-foreground"
          >
            Continuar entrenando
          </button>
        </div>
      </div>
    </div>
  );
}
