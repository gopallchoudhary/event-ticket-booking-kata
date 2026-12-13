import { useEffect, useId } from "react";
import { Button } from "./Button";
import { Card } from "./Card";

export type ConfirmActionPanelProps = {
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  pendingLabel?: string;
  isPending?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

/** Accessible Escape-dismissible confirmation panel adhering to DESIGN.md elevated white card styling. */
export function ConfirmActionPanel({
  title,
  description,
  confirmLabel,
  cancelLabel,
  pendingLabel,
  isPending = false,
  error,
  onConfirm,
  onCancel,
}: ConfirmActionPanelProps) {
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" && !isPending) {
        onCancel();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isPending, onCancel]);

  return (
    <Card
      surface="white"
      padding="compact"
      role="dialog"
      aria-labelledby={titleId}
      aria-describedby={descId}
      className="space-y-3 shadow-elevated"
    >
      <div className="space-y-1">
        <p id={titleId} className="text-title-sm">
          {title}
        </p>
        <p id={descId} className="text-[14px] text-body">
          {description}
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[13px] text-ink"
        >
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button variant="secondary" disabled={isPending} onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button variant="primary" disabled={isPending} onClick={onConfirm}>
          {isPending && pendingLabel ? pendingLabel : confirmLabel}
        </Button>
      </div>
    </Card>
  );
}
