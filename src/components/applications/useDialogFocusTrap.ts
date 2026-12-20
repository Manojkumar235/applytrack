"use client";

import { useEffect, useRef, type RefObject } from "react";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(
    container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
  );
  return candidates.filter((element) => {
    if (element.hasAttribute("disabled")) return false;
    if (element.getAttribute("aria-hidden") === "true") return false;
    if (element.closest('[hidden], [aria-hidden="true"]')) return false;
    if (window.getComputedStyle(element).visibility === "hidden") return false;
    return element.getClientRects().length > 0;
  });
}

function focusFallbackWorkspaceTarget(): void {
  const main = document.querySelector<HTMLElement>("main");
  if (!main) return;
  if (!main.hasAttribute("tabindex")) {
    main.setAttribute("tabindex", "-1");
  }
  main.focus();
}

export interface UseDialogFocusTrapOptions {
  isOpen: boolean;
  containerRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onClose: () => void;
  disableEscapeClose?: boolean;
}

export function useDialogFocusTrap({
  isOpen,
  containerRef,
  initialFocusRef,
  onClose,
  disableEscapeClose = false,
}: UseDialogFocusTrapOptions): void {
  const onCloseRef = useRef(onClose);
  const disableEscapeCloseRef = useRef(disableEscapeClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    disableEscapeCloseRef.current = disableEscapeClose;
  }, [disableEscapeClose]);

  useEffect(() => {
    if (!isOpen) return;

    const container = containerRef.current;
    if (!container) return;

    const previousActiveElement =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;

    const preferredInitial = initialFocusRef?.current;
    if (
      preferredInitial &&
      !preferredInitial.hasAttribute("disabled") &&
      container.contains(preferredInitial)
    ) {
      preferredInitial.focus();
    } else {
      const focusables = getFocusableElements(container);
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        if (!container.hasAttribute("tabindex")) {
          container.setAttribute("tabindex", "-1");
        }
        container.focus();
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (!disableEscapeCloseRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== "Tab") return;

      const activeContainer = containerRef.current;
      if (!activeContainer) return;

      const focusables = getFocusableElements(activeContainer);
      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const activeElement = document.activeElement;

      if (event.shiftKey) {
        if (
          activeElement === first ||
          !(activeElement instanceof Node && activeContainer.contains(activeElement))
        ) {
          event.preventDefault();
          last.focus();
        }
      } else {
        if (
          activeElement === last ||
          !(activeElement instanceof Node && activeContainer.contains(activeElement))
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      if (previousActiveElement && previousActiveElement.isConnected) {
        previousActiveElement.focus();
      } else {
        focusFallbackWorkspaceTarget();
      }
    };
  }, [isOpen, containerRef, initialFocusRef]);
}
