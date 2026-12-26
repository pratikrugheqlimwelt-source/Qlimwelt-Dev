"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { QlimAiChat } from "@/components/qlim-ai/qlim-ai-chat";
import { useLocale, useT } from "@/components/i18n/locale-provider";
import { QAI_OPEN_EVENT } from "@/lib/connected-systems/client-api";
import { cn } from "@/lib/utils";

type QlimAiFloatingChatProps = {
  className?: string;
};

/** Floating Qlimwelt mark launcher — expands into the interactive Qlim AI chat. */
export function QlimAiFloatingChat({ className }: QlimAiFloatingChatProps) {
  const t = useT();
  const { locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [draftPrompt, setDraftPrompt] = useState<string | undefined>();

  const welcomeMessages = useMemo(
    () => [
      {
        role: "assistant" as const,
        content: locale==="de"?"QAI fasst erfasste Einsparmöglichkeiten, Lieferantenqualität, Prüfhinweise, Energie und Emissionen zusammen. Keine Prognosen oder automatischen Änderungen.":"QAI summarizes recorded savings opportunities, supplier quality, review flags, energy and emissions. No forecasts or automatic changes.",
      },
    ],
    [locale]
  );

  useEffect(() => {
    const onOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ prompt?: string }>).detail;
      setDraftPrompt(detail?.prompt);
      setOpen(true);
    };
    window.addEventListener(QAI_OPEN_EVENT, onOpen);
    return () => window.removeEventListener(QAI_OPEN_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className={cn("pointer-events-none fixed bottom-5 right-5 z-[55] sm:bottom-6 sm:right-6", className)}>
      <AnimatePresence mode="wait">
        {open ? (
          <motion.div
            key="panel"
            role="dialog"
            aria-modal="true"
            aria-label={t("common.qaiChatTitle")}
            className="pointer-events-auto flex h-[min(72vh,560px)] w-[min(calc(100vw-1.5rem),400px)] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-[0_20px_60px_-12px_rgba(15,23,42,0.35)]"
            initial={{ opacity: 0, y: 16, scale: 0.94, originX: 1, originY: 1 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="h-1 w-full shrink-0 bg-brand" />
            <QlimAiChat
              messages={welcomeMessages}
              interactive
              fill
              draftPrompt={draftPrompt}
              onClose={() => {
                setOpen(false);
                setDraftPrompt(undefined);
              }}
              className="h-full rounded-none border-0 shadow-none"
              messagesClassName="max-h-none"
            />
          </motion.div>
        ) : (
          <motion.button
            key="fab"
            type="button"
            aria-label={t("common.openQaiChat")}
            title={t("common.openQaiChat")}
            onClick={() => setOpen(true)}
            className="pointer-events-auto group relative flex h-14 w-14 items-center justify-center focus-visible:outline-none"
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.25 }}
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.96 }}
          >
            <span
              className={cn(
                "flex h-14 w-14 items-center justify-center rounded-full bg-white",
                "shadow-[0_8px_28px_-6px_rgba(15,23,42,0.18),0_2px_8px_-2px_rgba(15,23,42,0.08)]",
                "ring-1 ring-slate-200/90",
                "transition-[box-shadow,ring-color] duration-300",
                "group-hover:shadow-[0_12px_32px_-8px_rgba(61,139,46,0.25)]",
                "group-hover:ring-[#82D153]/45",
                "group-focus-visible:ring-2 group-focus-visible:ring-[#82D153] group-focus-visible:ring-offset-2"
              )}
            >
              <Image
                src="/logo-mark.png"
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 object-contain transition-transform duration-300 group-hover:scale-110"
                aria-hidden
                priority
              />
            </span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
