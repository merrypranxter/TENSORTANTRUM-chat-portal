import React from "react";
import ReactMarkdown from 'react-markdown';
import { Message } from "../types";
import { cn } from "../types";
import { Eye, Shield, Zap, Volume2, Loader2 } from 'lucide-react';
import { generateSpeech } from "../services/gemini";

type Props = {
  messages: Message[];
  isStreaming?: boolean;
  onLongPress?: (msg: Message) => void;
};

export function ChatFeed({ messages, isStreaming, onLongPress }: Props) {
  const [playingId, setPlayingId] = React.useState<string | null>(null);
  const audioContextRef = React.useRef<AudioContext | null>(null);
  const longPressTimerRef = React.useRef<NodeJS.Timeout | null>(null);
  const touchStartPosRef = React.useRef<{ x: number, y: number } | null>(null);

  const handleSpeak = async (msg: Message) => {
    if (playingId === msg.id) {
      setPlayingId(null);
      return;
    }

    setPlayingId(msg.id);
    try {
      const dataUrl = await generateSpeech(msg.content);
      if (dataUrl) {
        if (!audioContextRef.current) {
          audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
        }
        
        const ctx = audioContextRef.current;
        if (ctx.state === 'suspended') await ctx.resume();

        const base64 = dataUrl.split(',')[1];
        const binaryString = atob(base64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }
        
        const int16 = new Int16Array(bytes.buffer);
        const float32 = new Float32Array(int16.length);
        for (let i = 0; i < int16.length; i++) {
          float32[i] = int16[i] / 32768.0;
        }

        const buffer = ctx.createBuffer(1, float32.length, 24000);
        buffer.getChannelData(0).set(float32);

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.onended = () => setPlayingId(null);
        source.start();
      } else {
        setPlayingId(null);
      }
    } catch (err) {
      console.error("TTS failed:", err);
      setPlayingId(null);
    }
  };

  const startLongPress = (msg: Message, x: number, y: number) => {
    touchStartPosRef.current = { x, y };
    longPressTimerRef.current = setTimeout(() => {
      onLongPress?.(msg);
      longPressTimerRef.current = null;
    }, 800); // Increased to 800ms
  };

  const cancelLongPress = (x?: number, y?: number) => {
    if (x !== undefined && y !== undefined && touchStartPosRef.current) {
      const dx = Math.abs(x - touchStartPosRef.current.x);
      const dy = Math.abs(y - touchStartPosRef.current.y);
      if (dx > 10 || dy > 10) { // If moved more than 10px, cancel
        if (longPressTimerRef.current) {
          clearTimeout(longPressTimerRef.current);
          longPressTimerRef.current = null;
        }
      }
    } else {
      if (longPressTimerRef.current) {
        clearTimeout(longPressTimerRef.current);
        longPressTimerRef.current = null;
      }
    }
  };

  return (
    <div className="tt-chat">
      {messages.map((msg, i) => (
        <div 
          key={msg.id} 
          className={cn(
            "tt-msg group relative",
            msg.role === "user" ? "user" : "bot"
          )}
          onContextMenu={(e) => {
            e.preventDefault();
          }}
          onTouchStart={(e) => {
            const touch = e.touches[0];
            startLongPress(msg, touch.clientX, touch.clientY);
          }}
          onTouchMove={(e) => {
            const touch = e.touches[0];
            cancelLongPress(touch.clientX, touch.clientY);
          }}
          onTouchEnd={() => cancelLongPress()}
          onMouseDown={(e) => startLongPress(msg, e.clientX, e.clientY)}
          onMouseMove={(e) => cancelLongPress(e.clientX, e.clientY)}
          onMouseUp={() => cancelLongPress()}
          onMouseLeave={() => cancelLongPress()}
        >
          {/* Thread Badge */}
          <div className={cn(
            "inline-flex items-center gap-2 px-2 py-0.5 text-[10px] font-bold rounded border mb-2",
            msg.threadMode === 'CRITIC' ? "border-tt-pink text-tt-pink bg-tt-pink/10" :
            msg.threadMode === 'BOUNCER' ? "border-tt-yellow text-tt-yellow bg-tt-yellow/10" :
            "border-tt-cyan text-tt-cyan bg-tt-cyan/10"
          )}>
            {msg.threadMode === 'CRITIC' ? <Eye className="w-3 h-3" /> :
             msg.threadMode === 'BOUNCER' ? <Shield className="w-3 h-3" /> :
             <Zap className="w-3 h-3" />}
            {msg.threadMode}
          </div>

          {/* Ingestion Strip */}
          {msg.role === 'assistant' && messages[i-1]?.attachments && (
            <div className="mb-4 p-2 bg-white/5 border-l-2 border-tt-cyan rounded-r overflow-x-auto">
              <div className="flex gap-4 items-center">
                <span className="text-[10px] font-bold text-tt-cyan uppercase whitespace-nowrap">Ingestion Log:</span>
                {messages[i-1].attachments?.map(att => (
                  <div key={att.id} className="flex items-center gap-2 text-[10px] text-white/70 whitespace-nowrap">
                    <span className="font-bold">[{att.name.split('.').pop()?.toUpperCase()}]</span>
                    {att.features?.image && (
                      <div className="flex gap-1">
                        {att.features.image.palette.map(c => (
                          <div key={c} className="w-2 h-2 rounded-full" style={{ backgroundColor: c }} />
                        ))}
                      </div>
                    )}
                    {att.features?.audio && <span>{att.features.audio.bpm} BPM</span>}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="markdown-body">
            <ReactMarkdown>
              {msg.content}
            </ReactMarkdown>
          </div>

          {/* Speaker Button */}
          {msg.role === 'assistant' && msg.content && !isStreaming && (
            <button 
              onClick={() => handleSpeak(msg)}
              className={cn(
                "absolute top-2 right-2 p-1.5 rounded-full bg-white/10 border border-white/20 text-white/60 hover:text-tt-cyan hover:border-tt-cyan transition-all",
                "opacity-100 sm:opacity-0 sm:group-hover:opacity-100",
                playingId === msg.id && "opacity-100 text-tt-cyan border-tt-cyan animate-pulse"
              )}
              title="Speak reply"
            >
              {playingId === msg.id ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Volume2 className="w-3 h-3" />
              )}
            </button>
          )}

          {/* User Attachments */}
          {msg.attachments && (
            <div className="mt-2 flex flex-wrap gap-2">
              {msg.attachments.map(att => (
                <div key={att.id} className="p-1 border border-white/10 rounded bg-white/5 flex items-center gap-2">
                  {att.type.startsWith('image/') ? (
                    <img src={att.dataUrl} className="w-6 h-6 object-cover rounded" referrerPolicy="no-referrer" />
                  ) : att.type.startsWith('video/') && att.features?.video?.keyframes?.[0] ? (
                    <img src={att.features.video.keyframes[0]} className="w-6 h-6 object-cover rounded" referrerPolicy="no-referrer" />
                  ) : (
                    <Zap className="w-3 h-3 text-tt-cyan" />
                  )}
                  <span className="text-[9px] text-white/50">{att.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
      {isStreaming && (
        <div className="flex gap-1 items-center text-tt-pink">
          <div className="w-1 h-1 bg-current animate-bounce" />
          <div className="w-1 h-1 bg-current animate-bounce [animation-delay:0.2s]" />
          <div className="w-1 h-1 bg-current animate-bounce [animation-delay:0.4s]" />
        </div>
      )}
    </div>
  );
}
