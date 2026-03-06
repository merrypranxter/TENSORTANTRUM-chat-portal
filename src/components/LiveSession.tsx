import React, { useEffect, useRef, useState, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { Mic, MicOff, X, Activity } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

type Props = {
  isOpen: boolean;
  onClose: () => void;
  apiKey: string;
};

export function LiveSession({ isOpen, onClose, apiKey }: Props) {
  const [isConnected, setIsConnected] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [transcript, setTranscript] = useState<{ role: 'user' | 'model', text: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sessionRef = useRef<any>(null);
  const audioQueueRef = useRef<Float32Array[]>([]);
  const isPlayingRef = useRef(false);
  const transcriptEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (transcriptEndRef.current) {
      transcriptEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [transcript]);

  const stopSession = useCallback(async () => {
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (sessionRef.current) {
      try {
        await sessionRef.current.close();
      } catch (e) {}
      sessionRef.current = null;
    }
    if (audioContextRef.current) {
      await audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setIsConnected(false);
    setIsRecording(false);
  }, []);

  const playNextInQueue = useCallback(() => {
    if (!audioContextRef.current || audioQueueRef.current.length === 0 || isPlayingRef.current) {
      return;
    }

    isPlayingRef.current = true;
    const chunk = audioQueueRef.current.shift()!;
    const buffer = audioContextRef.current.createBuffer(1, chunk.length, 24000);
    buffer.getChannelData(0).set(chunk);

    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);
    source.onended = () => {
      isPlayingRef.current = false;
      playNextInQueue();
    };
    source.start();
  }, []);

  const startSession = async () => {
    try {
      setError(null);
      const effectiveApiKey = apiKey || (process.env.API_KEY as string) || (process.env.GEMINI_API_KEY as string);
      
      if (!effectiveApiKey) {
        throw new Error("API key not found. Please connect your API key.");
      }

      const ai = new GoogleGenAI({ apiKey: effectiveApiKey });
      
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      
      const sessionPromise = ai.live.connect({
        model: "gemini-2.5-flash-native-audio-preview-09-2025",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: "You are a helpful, witty AI assistant named TENSOR. Keep responses concise and conversational. You are part of the TensorTantrum interface.",
          outputAudioTranscription: {},
          inputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setIsConnected(true);
            setIsRecording(true);
            console.log("Live session opened");
          },
          onmessage: async (message: LiveServerMessage) => {
            if (message.serverContent?.modelTurn?.parts) {
              for (const part of message.serverContent.modelTurn.parts) {
                if (part.inlineData?.data) {
                  // Decode base64 PCM to Float32
                  const binaryString = atob(part.inlineData.data);
                  const bytes = new Uint8Array(binaryString.length);
                  for (let i = 0; i < binaryString.length; i++) {
                    bytes[i] = binaryString.charCodeAt(i);
                  }
                  const int16 = new Int16Array(bytes.buffer);
                  const float32 = new Float32Array(int16.length);
                  for (let i = 0; i < int16.length; i++) {
                    float32[i] = int16[i] / 32768.0;
                  }
                  audioQueueRef.current.push(float32);
                  playNextInQueue();
                }
                
                if (part.text) {
                  setTranscript(prev => {
                    const last = prev[prev.length - 1];
                    if (last?.role === 'model') {
                      return [...prev.slice(0, -1), { role: 'model', text: last.text + part.text }];
                    }
                    return [...prev, { role: 'model', text: part.text }];
                  });
                }
              }
            }

            if (message.serverContent?.interrupted) {
              audioQueueRef.current = [];
              isPlayingRef.current = false;
            }

            // Handle user transcriptions
            const userTurn = (message.serverContent as any)?.userTurn;
            const userText = userTurn?.parts?.[0]?.text;
            if (userText) {
              setTranscript(prev => {
                const last = prev[prev.length - 1];
                if (last?.role === 'user') {
                  return [...prev.slice(0, -1), { role: 'user', text: last.text + userText }];
                }
                return [...prev, { role: 'user', text: userText }];
              });
            }
          },
          onclose: () => {
            console.log("Live session closed");
            stopSession();
          },
          onerror: (e) => {
            console.error("Live session error:", e);
            setError("Connection error. Check your API key and network.");
            stopSession();
          }
        }
      });

      sessionRef.current = await sessionPromise;

      // Setup microphone
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const source = audioContextRef.current.createMediaStreamSource(streamRef.current);
      processorRef.current = audioContextRef.current.createScriptProcessor(4096, 1, 1);

      processorRef.current.onaudioprocess = (e) => {
        if (!isConnected || !sessionRef.current) return;
        
        const inputData = e.inputBuffer.getChannelData(0);
        // Convert Float32 to Int16
        const int16 = new Int16Array(inputData.length);
        for (let i = 0; i < inputData.length; i++) {
          int16[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7FFF;
        }
        
        // Convert to base64
        const base64 = btoa(String.fromCharCode(...new Uint8Array(int16.buffer)));
        
        sessionRef.current.sendRealtimeInput({
          media: { data: base64, mimeType: 'audio/pcm;rate=16000' }
        });
      };

      source.connect(processorRef.current);
      processorRef.current.connect(audioContextRef.current.destination);

    } catch (err: any) {
      console.error("Failed to start live session:", err);
      setError(err.message || "Failed to access microphone or connect to API.");
      stopSession();
    }
  };

  useEffect(() => {
    if (isOpen && !isConnected) {
      startSession();
    }
    return () => {
      if (isConnected) stopSession();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="tt-device max-w-md w-full overflow-hidden flex flex-col h-[500px] border-2 border-tt-cyan shadow-[0_0_50px_rgba(0,255,255,0.3)]">
        <div className="tt-header flex justify-between items-center p-4 border-b border-tt-cyan/30">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-tt-magenta animate-pulse" />
            <span className="text-xs font-black tracking-widest text-tt-cyan">LIVE_LINK // TENSOR</span>
          </div>
          <button onClick={onClose} className="text-tt-magenta hover:scale-110 transition-transform">
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 flex flex-col items-center p-6 relative overflow-hidden">
          {/* Visualizer Placeholder */}
          <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
            <motion.div 
              animate={{ 
                scale: isConnected ? [1, 1.2, 1] : 1,
                rotate: isConnected ? [0, 90, 180, 270, 360] : 0
              }}
              transition={{ 
                scale: { repeat: Infinity, duration: 2 },
                rotate: { repeat: Infinity, duration: 10, ease: "linear" }
              }}
              className="absolute inset-0 border-4 border-dashed border-tt-cyan/20 rounded-full"
            />
            <motion.div 
              animate={{ 
                scale: isConnected ? [1, 1.1, 1] : 1,
                opacity: isConnected ? [0.3, 0.6, 0.3] : 0.3
              }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="absolute inset-4 bg-tt-cyan/10 rounded-full blur-xl"
            />
            <div className="relative z-10">
              {isConnected ? (
                <Mic className="w-12 h-12 text-tt-cyan drop-shadow-[0_0_10px_rgba(0,255,255,0.8)]" />
              ) : (
                <MicOff className="w-12 h-12 text-tt-magenta opacity-50" />
              )}
            </div>
          </div>

          <div className="mt-4 text-center shrink-0">
            <h3 className="text-sm font-black text-white tracking-tighter">
              {isConnected ? "LISTENING..." : "INITIALIZING..."}
            </h3>
            <p className="text-[8px] text-white/40 font-mono uppercase tracking-widest">
              {error ? "SYSTEM_ERROR" : "VOICE_ENCRYPTION_ACTIVE"}
            </p>
          </div>

          {/* Transcript Area */}
          <div className="mt-6 w-full flex-1 overflow-y-auto space-y-3 font-mono text-[10px] pr-2 custom-scrollbar">
            {transcript.map((t, i) => (
              <motion.div 
                key={i}
                initial={{ opacity: 0, x: t.role === 'user' ? 10 : -10 }}
                animate={{ opacity: 1, x: 0 }}
                className={`p-2 rounded border ${
                  t.role === 'user' 
                    ? 'bg-tt-cyan/5 border-tt-cyan/20 text-tt-cyan ml-4' 
                    : 'bg-tt-magenta/5 border-tt-magenta/20 text-tt-magenta mr-4'
                }`}
              >
                <div className="font-black mb-1 opacity-50">{t.role.toUpperCase()} //</div>
                <div className="leading-relaxed">{t.text}</div>
              </motion.div>
            ))}
            <div ref={transcriptEndRef} />
            {transcript.length === 0 && !error && (
              <div className="h-full flex items-center justify-center text-white/10 italic text-[9px]">
                WAITING_FOR_INPUT...
              </div>
            )}
            {error && (
              <div className="p-3 bg-tt-magenta/20 border border-tt-magenta/50 rounded text-[10px] text-tt-magenta font-bold animate-pulse">
                {error}
              </div>
            )}
          </div>
        </div>

        <div className="p-6 border-t border-tt-cyan/30 bg-black/40">
          <button 
            onClick={onClose}
            className="w-full py-3 bg-tt-magenta text-white font-black tracking-widest text-xs rounded-lg shadow-[0_0_20px_rgba(255,0,255,0.3)] hover:bg-tt-magenta/80 transition-colors"
          >
            DISCONNECT_SESSION
          </button>
        </div>
      </div>
    </motion.div>
  );
}
