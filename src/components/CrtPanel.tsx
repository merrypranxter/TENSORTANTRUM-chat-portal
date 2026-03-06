import React, { useRef, useEffect } from "react";
import { Message } from "../types";
import { ChatFeed } from "./ChatFeed";

type Props = {
  messages: Message[];
  isStreaming?: boolean;
  onLongPress?: (msg: Message) => void;
};

export function CrtPanel({ messages, isStreaming, onLongPress }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreaming]);

  return (
    <section className="tt-crt-wrap relative overflow-hidden">
      <div className="tt-crt-screen">
        <div className="tt-scanlines" />
        <div className="tt-vignette" />
        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          <ChatFeed 
            messages={messages} 
            isStreaming={isStreaming} 
            onLongPress={onLongPress} 
          />
        </div>
      </div>
    </section>
  );
}
