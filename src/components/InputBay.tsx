import React from "react";
import { Attachment } from "../types";
import { Paperclip, Send, X, Mic } from 'lucide-react';
import { cn } from "../types";

type Props = {
  threadLabel: string;
  estimatesLabel: string;
  vaultCountLabel: string;

  value: string;
  onChange: (v: string) => void;
  onSend: () => void;

  attachments: Attachment[];
  onAttachClick: () => void;
  onRemoveAttachment: (id: string) => void;
  
  replyMode: boolean;
  onToggleReplyMode: () => void;
  isStreaming: boolean;
  isProcessingFiles?: boolean;
  onLiveClick?: () => void;
};

export function InputBay({
  threadLabel,
  estimatesLabel,
  vaultCountLabel,
  value,
  onChange,
  onSend,
  attachments,
  onAttachClick,
  onRemoveAttachment,
  replyMode,
  onToggleReplyMode,
  isStreaming,
  isProcessingFiles,
  onLiveClick
}: Props) {
  return (
    <section className="tt-inputbay relative overflow-hidden">
      <div className="tt-composer flex items-center gap-2">
        <input
          className="tt-input flex-1"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={isProcessingFiles ? "ingesting data..." : "type into the void..."}
          onKeyDown={(e) => {
            if (e.key === "Enter") onSend();
          }}
          disabled={isStreaming || isProcessingFiles}
        />
        <button 
          onClick={onLiveClick}
          className="p-2 text-tt-cyan hover:text-tt-magenta transition-colors"
          title="Start Live Voice Session"
        >
          <Mic className="w-5 h-5" />
        </button>
      </div>

      <div className="mt-3 flex items-center justify-between gap-4">
        <div className="flex gap-2">
          <button 
            className="tt-button" 
            onClick={onAttachClick} 
            type="button"
            disabled={isProcessingFiles}
          >
            {isProcessingFiles ? "INGESTING..." : "ATTACH"}
          </button>
          <button 
            className="tt-button tt-send" 
            onClick={onSend} 
            type="button"
            disabled={isStreaming || isProcessingFiles || (!value.trim() && attachments.length === 0)}
          >
            SEND
          </button>
        </div>

        <div className="flex items-center gap-2 cursor-pointer" onClick={onToggleReplyMode}>
          <div className={cn(
            "w-8 h-4 rounded-full relative transition-colors",
            replyMode ? "bg-tt-pink" : "bg-black/20"
          )}>
            <div className={cn(
              "absolute top-0.5 w-3 h-3 bg-white rounded-full transition-all",
              replyMode ? "left-4.5" : "left-0.5"
            )} />
          </div>
          <span className="text-[10px] font-bold text-black/50">REPLY</span>
        </div>
      </div>

      <div className="tt-etched-row">
        <span className="tt-etch">{threadLabel}</span>
        <span className="tt-etch">{estimatesLabel}</span>
        <span className="tt-etch">{vaultCountLabel}</span>
      </div>

      {attachments.length > 0 && (
        <div className="tt-chips">
          {attachments.map((a) => (
            <span key={a.id} className="tt-chip">
              {a.type.split('/')[1]?.toUpperCase() || 'FILE'} · {a.name}
              <button type="button" aria-label="Remove attachment" onClick={() => onRemoveAttachment(a.id)}>
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
