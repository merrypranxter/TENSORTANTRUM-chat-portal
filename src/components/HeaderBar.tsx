import React from "react";

type Props = {
  title: string;
  sessionId: string;
  online: boolean;
  hasApiKey?: boolean;
  onConnectKey?: () => void;
  onMenu?: () => void;
  onNewSession?: () => void;
};

export function HeaderBar({ title, sessionId, online, hasApiKey = true, onConnectKey, onMenu, onNewSession }: Props) {
  return (
    <header className="tt-header relative overflow-hidden">
      <button className="tt-icon" aria-label="Menu" onClick={onMenu}>
        ☰
      </button>

      <div className="tt-title">
        <div className="tt-title-main tt-jitter">&gt;_ {title}</div>
        <div className="tt-title-sub">SESSION: {sessionId}</div>
      </div>

      <div className="tt-header-right">
        {(!hasApiKey && window.aistudio) && (
          <button 
            className="px-2 py-1 bg-tt-magenta text-white text-[10px] font-bold rounded animate-pulse shadow-[0_0_10px_rgba(255,0,255,0.5)]"
            onClick={onConnectKey}
          >
            CONNECT_KEY
          </button>
        )}
        <button className="tt-icon" aria-label="New session" onClick={onNewSession}>
          ＋
        </button>
        <div className="tt-status" aria-label={online ? "Online" : "Offline"}>
          <span className="tt-power">⏻</span> {online ? "ONLINE" : "OFFLINE"}
        </div>
      </div>
    </header>
  );
}
