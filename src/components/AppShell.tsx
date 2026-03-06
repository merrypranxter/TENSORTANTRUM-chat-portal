import React, { useMemo, useState, useEffect, useRef } from "react";
import { HeaderBar } from "./HeaderBar";
import { NeonDivider } from "./NeonDivider";
import { CrtPanel } from "./CrtPanel";
import { InputBay } from "./InputBay";
import { LiveSession } from "./LiveSession";
import { 
  Conversation, 
  Message, 
  Attachment, 
  ThreadMode, 
  VaultItem,
  cn
} from "../types";
import { makeId } from "../lib/ids";
import { 
  extractImageFeatures, 
  extractAudioFeatures, 
  extractVideoFeatures, 
  extractDocumentFeatures 
} from '../utils/extraction';
import { streamChatResponse } from '../services/gemini';
import { 
  exportToTxt, 
  exportToJson, 
  exportToPdf 
} from '../utils/export';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, 
  Copy, 
  Archive, 
  Download, 
  FileText, 
  Pin 
} from 'lucide-react';

import { BackgroundShader } from "./BackgroundShader";
import { LocalShader } from "./LocalShader";

export function AppShell() {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [replyMode, setReplyMode] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isProcessingFiles, setIsProcessingFiles] = useState(false);
  const [vault, setVault] = useState<VaultItem[]>([]);
  const [showVault, setShowVault] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(true);
  const [showLiveSession, setShowLiveSession] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const checkApiKey = async () => {
      if (window.aistudio) {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        setHasApiKey(hasKey);
      }
    };
    checkApiKey();
  }, []);

  const handleConnectKey = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setHasApiKey(true);
    }
  };
  const activeConversation = conversations.find(c => c.id === activeId);

  const startNewSession = () => {
    const newId = makeId("sess").slice(0, 14).toUpperCase();
    const newConv: Conversation = {
      id: newId,
      title: 'TENSOR TANTRUM',
      messages: [],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setConversations([newConv, ...conversations]);
    setActiveId(newId);
  };

  useEffect(() => {
    if (conversations.length === 0) startNewSession();
  }, []);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    
    setIsProcessingFiles(true);
    try {
      const newAttachments: Attachment[] = await Promise.all(files.map(async (file) => {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.readAsDataURL(file);
        });

        let features;
        try {
          if (file.type.startsWith('image/')) features = await extractImageFeatures(file);
          else if (file.type.startsWith('audio/')) features = await extractAudioFeatures(file);
          else if (file.type.startsWith('video/')) features = await extractVideoFeatures(file);
          else if (file.type.includes('pdf') || file.type.startsWith('text/')) features = await extractDocumentFeatures(file);
        } catch (err) {
          console.warn(`Feature extraction failed for ${file.name}:`, err);
        }

        return {
          id: makeId("a"),
          file,
          type: file.type,
          name: file.name,
          size: file.size,
          dataUrl,
          features,
        };
      }));
      setAttachments([...attachments, ...newAttachments]);
    } catch (err) {
      console.error("File upload failed:", err);
    } finally {
      setIsProcessingFiles(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const determineThreadMode = (content: string, atts: Attachment[]): ThreadMode => {
    if (atts.some(a => a.type.startsWith('image/') || a.type.startsWith('video/') || a.type.startsWith('audio/'))) {
      return 'CRITIC';
    }
    if (replyMode || content.toLowerCase().startsWith('reply to this:')) {
      return 'BOUNCER';
    }
    return 'SHAMAN';
  };

  const sendMessage = async () => {
    if (!input.trim() && attachments.length === 0) return;
    if (!activeId) return;

    const threadMode = determineThreadMode(input, attachments);
    const userMsg: Message = {
      id: makeId("m"),
      role: 'user',
      content: input,
      timestamp: Date.now(),
      threadMode,
      attachments: attachments.length > 0 ? [...attachments] : undefined,
    };

    const updatedConv = conversations.map(c => {
      if (c.id === activeId) {
        return { ...c, messages: [...c.messages, userMsg], updatedAt: Date.now() };
      }
      return c;
    });

    setConversations(updatedConv);
    setInput('');
    setAttachments([]);
    setIsStreaming(true);

    const assistantMsg: Message = {
      id: makeId("m"),
      role: 'assistant',
      content: '',
      timestamp: Date.now(),
      threadMode,
    };

    setConversations(prev => prev.map(c => {
      if (c.id === activeId) {
        return { ...c, messages: [...c.messages, assistantMsg] };
      }
      return c;
    }));

    try {
      const stream = streamChatResponse(updatedConv.find(c => c.id === activeId)?.messages || []);
      let fullContent = '';
      for await (const chunk of stream) {
        fullContent += chunk;
        setConversations(prev => prev.map(c => {
          if (c.id === activeId) {
            const msgs = [...c.messages];
            msgs[msgs.length - 1].content = fullContent;
            return { ...c, messages: msgs };
          }
          return c;
        }));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsStreaming(false);
    }
  };

  const saveToVault = (msg: Message) => {
    const item: VaultItem = {
      id: makeId("v"),
      text: msg.content,
      sourceMessageId: msg.id,
      timestamp: Date.now(),
      features: msg.metadata,
    };
    setVault([...vault, item]);
    setSelectedMessage(null);
  };

  const handleExport = (type: 'txt' | 'json' | 'pdf') => {
    if (!activeConversation) return;
    if (type === 'txt') exportToTxt(activeConversation.messages);
    if (type === 'json') exportToJson(activeConversation);
    if (type === 'pdf') exportToPdf(activeConversation.messages, `SESSION: ${activeConversation.id}`);
    setShowMenu(false);
  };

  const handleMessageExport = (msg: Message, type: 'txt' | 'pdf') => {
    if (type === 'txt') exportToTxt([msg]);
    if (type === 'pdf') exportToPdf([msg], `MESSAGE_ID: ${msg.id}`);
    setSelectedMessage(null);
  };

  const threadLabel = useMemo(() => {
    const hasMedia = attachments.some(a => a.type.startsWith('image/') || a.type.startsWith('video/') || a.type.startsWith('audio/'));
    if (hasMedia) return "THREAD // CRITIC";
    if (replyMode) return "THREAD // BOUNCER";
    return "THREAD // SHAMAN";
  }, [attachments, replyMode]);

  return (
    <div className="flex items-center justify-center min-h-screen w-full p-2 sm:p-4">
      <BackgroundShader />
      <div className="tt-device overflow-hidden">
        <LocalShader opacity={0.8} />
        <HeaderBar
        title="TENSOR TANTRUM"
        sessionId={activeId || "NULL"}
        online={true}
        hasApiKey={hasApiKey}
        onConnectKey={handleConnectKey}
        onMenu={() => setShowMenu(!showMenu)}
        onNewSession={startNewSession}
      />
      
      <AnimatePresence>
        {showMenu && (
          <motion.div 
            initial={{ opacity: 0, scale: 0.9, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: -10 }}
            className="absolute top-16 left-4 w-48 bg-[#1a1228] border border-tt-cyan/50 rounded-lg shadow-[0_0_20px_rgba(0,255,255,0.2)] z-50 overflow-hidden"
          >
            <div className="p-2 space-y-1">
              <button onClick={() => handleExport('txt')} className="w-full text-left px-3 py-2 text-[10px] font-bold text-tt-cyan hover:bg-tt-cyan/10 transition-colors">EXPORT_TRANSCRIPT (.TXT)</button>
              <button onClick={() => handleExport('json')} className="w-full text-left px-3 py-2 text-[10px] font-bold text-tt-cyan hover:bg-tt-cyan/10 transition-colors">EXPORT_DATA (.JSON)</button>
              <button onClick={() => handleExport('pdf')} className="w-full text-left px-3 py-2 text-[10px] font-bold text-tt-cyan hover:bg-tt-cyan/10 transition-colors">EXPORT_PRINTOUT (.PDF)</button>
              <button onClick={() => setShowVault(true)} className="w-full text-left px-3 py-2 text-[10px] font-bold text-tt-magenta hover:bg-tt-magenta/10 transition-colors">OPEN_VAULT</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <CrtPanel 
        messages={activeConversation?.messages || []} 
        isStreaming={isStreaming}
        onLongPress={setSelectedMessage}
      />

      <InputBay
        threadLabel={threadLabel}
        estimatesLabel="ESTIMATES: LOOSE"
        vaultCountLabel={`VAULT: ${vault.length}`}
        value={input}
        onChange={setInput}
        onSend={sendMessage}
        attachments={attachments}
        onAttachClick={() => fileInputRef.current?.click()}
        onRemoveAttachment={(id) => setAttachments(attachments.filter(a => a.id !== id))}
        replyMode={replyMode}
        onToggleReplyMode={() => setReplyMode(!replyMode)}
        isStreaming={isStreaming}
        isProcessingFiles={isProcessingFiles}
        onLiveClick={async () => {
          if (!hasApiKey && window.aistudio) {
            await window.aistudio.openSelectKey();
            setHasApiKey(true);
          }
          setShowLiveSession(true);
        }}
      />

      <LiveSession 
        isOpen={showLiveSession} 
        onClose={() => setShowLiveSession(false)} 
        apiKey={process.env.GEMINI_API_KEY || ""}
      />

      <input 
        type="file" 
        ref={fileInputRef} 
        className="hidden" 
        multiple 
        onChange={handleFileUpload}
      />

      {/* Action Sheet */}
      <AnimatePresence>
        {selectedMessage && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 z-50"
              onClick={() => setSelectedMessage(null)}
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              className="fixed bottom-0 left-0 right-0 bg-[#1a1228] border-t border-tt-cyan/50 z-50 p-6 rounded-t-2xl shadow-[0_-10px_40px_rgba(0,0,0,0.5)]"
            >
              <div className="w-12 h-1.5 bg-white/10 rounded-full mx-auto mb-6" />
              <div className="grid grid-cols-2 gap-4">
                <button 
                  className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-xl text-white hover:text-tt-cyan hover:border-tt-cyan transition-colors"
                  onClick={() => {
                    navigator.clipboard.writeText(selectedMessage.content);
                    setSelectedMessage(null);
                  }}
                >
                  <Copy className="w-5 h-5" />
                  <span className="text-xs font-bold">COPY_TEXT</span>
                </button>
                <button 
                  className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-xl text-white hover:text-tt-magenta hover:border-tt-magenta transition-colors"
                  onClick={() => saveToVault(selectedMessage)}
                >
                  <Archive className="w-5 h-5" />
                  <span className="text-xs font-bold">SAVE_VAULT</span>
                </button>
                <button 
                  className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-xl text-white hover:text-tt-yellow hover:border-tt-yellow transition-colors"
                  onClick={() => handleMessageExport(selectedMessage, 'txt')}
                >
                  <Download className="w-5 h-5" />
                  <span className="text-xs font-bold">EXPORT_TXT</span>
                </button>
                <button 
                  className="flex items-center gap-3 p-4 bg-white/5 border border-white/10 rounded-xl text-white hover:text-tt-orange hover:border-tt-orange transition-colors"
                  onClick={() => handleMessageExport(selectedMessage, 'pdf')}
                >
                  <FileText className="w-5 h-5" />
                  <span className="text-xs font-bold">EXPORT_PDF</span>
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Vault Overlay */}
      <AnimatePresence>
        {showVault && (
          <motion.div 
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            className="fixed inset-0 bg-[#0a0613] z-[60] p-6 overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-8">
              <h2 className="text-2xl font-black text-tt-cyan tracking-tighter shadow-[0_0_15px_rgba(0,255,255,0.5)]">VAULT</h2>
              <X className="w-8 h-8 text-tt-magenta cursor-pointer" onClick={() => setShowVault(false)} />
            </div>
            <div className="space-y-6">
              {vault.map(item => (
                <div 
                  key={item.id} 
                  className="p-4 border border-white/10 rounded-xl bg-white/5 cursor-pointer hover:border-tt-cyan transition-colors"
                  onClick={() => {
                    setInput(prev => prev + (prev ? '\n' : '') + item.text);
                    setShowVault(false);
                  }}
                >
                  <div className="text-[10px] text-white/40 mb-2">{new Date(item.timestamp).toLocaleString()}</div>
                  <div className="text-sm text-white/80 line-clamp-3">{item.text}</div>
                </div>
              ))}
              {vault.length === 0 && (
                <div className="text-center text-white/20 mt-20 font-bold">VAULT_EMPTY</div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    </div>
  );
}
