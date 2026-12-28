import { useState } from "react";
import { AlertCircle } from "lucide-react";

import { DEFAULT_ANALYSIS_DEPTH_PRESET } from "@shared/constants/analysisPresets";

import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/Dialog";
import { Textarea } from "@/components/ui/Textarea";
import { useI18n } from "@/i18n";
import { AnalysisDepthSelector } from "./AnalysisDepthSelector";

import type { ChangeEvent, KeyboardEvent } from "react";
import type { AnalysisDepthPreset } from "@shared/types/analysis";

interface ImportGameDialogProps {
  onImport: (rawContent: string, depthPreset: AnalysisDepthPreset) => Promise<void> | void;
  open: boolean;
  onOpenChange?: (open: boolean) => void;
  isClosable?: boolean;
  hideOverlay?: boolean;
  modal?: boolean;
  initialDepthPreset?: AnalysisDepthPreset;
}

export function ImportGameDialog({
  onImport,
  open,
  onOpenChange,
  isClosable = true,
  hideOverlay = false,
  modal = true,
  initialDepthPreset = DEFAULT_ANALYSIS_DEPTH_PRESET,
}: ImportGameDialogProps) {
  const { t } = useI18n();
  const {
    textValue,
    selectedDepthPreset,
    errorMessage,
    isSubmitting,
    isImportDisabled,
    handleDepthPresetChange,
    handleOpenChange,
    handlePreventDismissWhenBlocked,
    handleTextChange,
    handleTextareaKeyDown,
    handleConfirmTextImport,
  } = useImportGameDialog({ onImport, onOpenChange, isClosable, initialDepthPreset });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange} modal={modal}>
      <DialogContent
        hideCloseButton={!isClosable}
        hideOverlay={hideOverlay}
        onOpenAutoFocus={preventInitialAutoFocus}
        onEscapeKeyDown={handlePreventDismissWhenBlocked}
        onPointerDownOutside={handlePreventDismissWhenBlocked}
        onFocusOutside={handlePreventDismissWhenBlocked}
        className="max-w-xl gap-5"
      >
        <DialogHeader>
          <DialogTitle>{t.importDialog.title}</DialogTitle>
          <DialogDescription>{t.importDialog.description}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-4">
          <Textarea
            value={textValue}
            disabled={isSubmitting}
            onChange={handleTextChange}
            onKeyDown={handleTextareaKeyDown}
            placeholder={t.importDialog.placeholder}
            aria-label={t.importDialog.textareaAriaLabel}
            className="h-48 resize-none font-mono text-xs leading-relaxed"
          />

          <AnalysisDepthSelector
            selectedPreset={selectedDepthPreset}
            disabled={isSubmitting}
            onSelectPreset={handleDepthPresetChange}
          />

          {errorMessage && (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="size-4" aria-hidden="true" />
              <span>{errorMessage}</span>
            </Alert>
          )}
        </div>

        <DialogFooter>
          <Button variant="default" disabled={isImportDisabled} onClick={() => void handleConfirmTextImport()}>
            {isSubmitting ? t.importDialog.loadingButton : t.importDialog.submitButton}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function useImportGameDialog({
  onImport,
  onOpenChange,
  isClosable,
  initialDepthPreset,
}: Pick<ImportGameDialogProps, "onImport" | "onOpenChange"> & {
  isClosable: boolean;
  initialDepthPreset: AnalysisDepthPreset;
}) {
  const { resolveErrorMessage } = useI18n();
  const [textValue, setTextValue] = useState("");
  const [selectedDepthPreset, setSelectedDepthPreset] = useState<AnalysisDepthPreset>(initialDepthPreset);
  const [importError, setImportError] = useState<unknown>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isImportDisabled = !textValue.trim() || isSubmitting;
  const errorMessage = importError !== null ? resolveErrorMessage(importError, "CHESS_INVALID_DATA") : null;

  const handleOpenChange = (nextOpen: boolean) => {
    const isDismissBlocked = (!isClosable || isSubmitting) && !nextOpen;
    if (isDismissBlocked) {
      return;
    }

    if (!nextOpen) {
      setImportError(null);
    }

    onOpenChange?.(nextOpen);
  };

  const handlePreventDismissWhenBlocked = (event: Event) => {
    if (!isClosable || isSubmitting) {
      event.preventDefault();
    }
  };

  const handleTextChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setTextValue(event.target.value);
    setImportError(null);
  };

  const handleConfirmTextImport = async () => {
    if (isSubmitting) {
      return;
    }

    setIsSubmitting(true);
    setImportError(null);

    try {
      await onImport(textValue, selectedDepthPreset);
      onOpenChange?.(false);
      setTextValue("");
    } catch (error) {
      setImportError(error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTextareaKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const isSubmitShortcut = (event.ctrlKey || event.metaKey) && event.key === "Enter";
    if (isSubmitShortcut && !isImportDisabled) {
      event.preventDefault();
      void handleConfirmTextImport();
    }
  };

  return {
    textValue,
    selectedDepthPreset,
    errorMessage,
    isSubmitting,
    isImportDisabled,
    handleDepthPresetChange: setSelectedDepthPreset,
    handleOpenChange,
    handlePreventDismissWhenBlocked,
    handleTextChange,
    handleTextareaKeyDown,
    handleConfirmTextImport,
  };
}

function preventInitialAutoFocus(event: Event): void {
  event.preventDefault();
}
