import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MessageSquare, Send } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { MessageType } from '../../types/domain';
import { Modal } from './Modal';

interface WhatsAppPreviewModalProps {
  open: boolean;
  onClose: () => void;
  messageId: string | null;
  initialText: string;
  recipientLabel: string;
  recipientMaskedContact: string;
  orderRef?: string;
  messageType: MessageType;
  trackingUrl?: string;
}

export function WhatsAppPreviewModal({
  open,
  onClose,
  messageId,
  initialText,
  recipientLabel,
  recipientMaskedContact,
  orderRef,
  trackingUrl,
}: WhatsAppPreviewModalProps) {
  const markMessageSentAction = useAppStore((s) => s.markMessageSentAction);
  const [bodyText, setBodyText] = useState(initialText);
  const [copied, setCopied] = useState(false);
  const [sentDone, setSentDone] = useState(false);

  useEffect(() => {
    setBodyText(initialText);
    setCopied(false);
    setSentDone(false);
  }, [initialText, open]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(bodyText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleMarkSent = () => {
    if (!messageId) return;
    markMessageSentAction(messageId, bodyText);
    setSentDone(true);
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Manual WhatsApp Message Preview"
      subtitle="Demo Mode: Messages are NOT sent automatically. Copy text and record manual send confirmation."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
          <strong>Manual External Channel:</strong> Opening this preview logs an initiation event only. Click{' '}
          <strong>Mark as Sent</strong> after sending externally via WhatsApp or phone.
        </div>

        <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] p-3 text-xs">
          <div>
            <span className="text-[#60716D]">Recipient</span>
            <p className="font-semibold text-[#172C28]">{recipientLabel}</p>
          </div>
          <div>
            <span className="text-[#60716D]">Demo Contact (Masked)</span>
            <p className="font-mono font-medium text-[#172C28]">{recipientMaskedContact}</p>
          </div>
          {orderRef && (
            <div className="col-span-2">
              <span className="text-[#60716D]">Source Order: </span>
              <span className="font-semibold text-[#087A58]">{orderRef}</span>
            </div>
          )}
        </div>

        <div>
          <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#172C28]">
            <MessageSquare className="h-3.5 w-3.5 text-[#087A58]" />
            Editable Message Snapshot (Unicode Malayalam supported)
          </label>
          <textarea
            value={bodyText}
            onChange={(e) => setBodyText(e.target.value)}
            rows={8}
            className="w-full rounded-lg border border-[#DBE5E0] bg-white p-3 text-sm text-[#172C28] focus:border-[#087A58]"
          />
        </div>

        {trackingUrl && (
          <div className="flex items-center justify-between rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] px-3 py-2 text-xs">
            <span className="truncate text-[#60716D]">{trackingUrl}</span>
            <a
              href={trackingUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-2 inline-flex shrink-0 items-center gap-1 font-medium text-[#087A58] hover:underline"
            >
              Open Tracking <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DBE5E0]">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-3.5 py-2 text-sm font-medium text-[#172C28] hover:bg-[#F7F9F8]"
          >
            {copied ? <Check className="h-4 w-4 text-[#15803D]" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Copy Message'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#DBE5E0] px-3.5 py-2 text-sm font-medium text-[#60716D] hover:bg-[#F7F9F8]"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleMarkSent}
              disabled={!messageId || sentDone}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066247] disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {sentDone ? 'Marked as Sent' : 'Mark as Sent'}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}
