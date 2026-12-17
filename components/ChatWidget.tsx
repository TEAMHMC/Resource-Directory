
import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom';
import { MessageSquare, X, Send } from 'lucide-react';
import { Message, Resource, ChatContext } from '../types';
import { getChatResponse } from '../services/chatService';
import { linkify } from '../services/linkify';
import { ALL_RESOURCES, HMC_PROGRAMS, FEATURED_PARTNERS } from '../constants';

const allDirectoryResources = [...HMC_PROGRAMS, ...FEATURED_PARTNERS, ...ALL_RESOURCES];

interface ChatWidgetProps {
  onResourceClick: (resource: Resource) => void;
  initialContext: ChatContext | null;
  onContextHandled: () => void;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  anyModalOpen?: boolean;
}

// When embedded in an iframe (e.g. inside the Webflow site), the parent page
// already loads the global Sunny Harper widget, so rendering our in-app chat
// would duplicate it. Hide ourselves and let the parent handle chat.
// Computed once at module load, stable across renders so it's safe to use
// in the post-hooks early return below.
const isEmbedded = typeof window !== 'undefined' && window.parent !== window;

const ChatWidget: React.FC<ChatWidgetProps> = ({ onResourceClick, initialContext, onContextHandled, isOpen, setIsOpen, anyModalOpen = false }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<null | HTMLDivElement>(null);
  const contextFiredRef = useRef<string | null>(null); // prevent duplicate fires in StrictMode
  const hmcLogoUrl = "https://cdn.prod.website-files.com/67359e6040140078962e8a54/6912e29e5710650a4f45f53f_Untitled%20(256%20x%20256%20px).png";

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(scrollToBottom, [messages, isLoading]);

  useEffect(() => {
    if (!initialContext) return;
    // Deduplicate: if this exact context was already fired, skip
    const contextKey = initialContext.needs.join(',') + '|' + initialContext.recommendations.join(',');
    if (contextFiredRef.current === contextKey) return;
    contextFiredRef.current = contextKey;

    setIsLoading(true);
    setMessages([]);

    const contextMessageContent = `INTERNAL_CONTEXT: The user has completed the Resource Navigator. Identified needs: ${initialContext.needs.join(', ')}. Recommended resource IDs: ${initialContext.recommendations.join(', ')}.`;
    const contextMessage: Message = { id: 'context', sender: 'user', content: contextMessageContent };

    getChatResponse([contextMessage]).then(botResponseContent => {
      const botMessage: Message = { id: `bot-context-${Date.now()}`, sender: 'bot', content: botResponseContent };
      setMessages([botMessage]);
    }).catch(() => {
      setMessages([{ id: `err-${Date.now()}`, sender: 'bot', content: "Sorry, I'm having trouble connecting. Please try again." }]);
    }).finally(() => {
      setIsLoading(false);
      onContextHandled();
    });
  }, [initialContext]);

  const handleToggle = () => {
    const newIsOpen = !isOpen;
    setIsOpen(newIsOpen);
    if (newIsOpen && messages.length === 0) {
      setIsLoading(true);
      setTimeout(() => {
        setMessages([
          { id: 'init', sender: 'bot', content: "Hi there! I'm Sunny, and I'm here to help you find the support and healing you need." }
        ]);
        setIsLoading(false);
      }, 500);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim() || isLoading) return;

    const userMessage: Message = { id: `user-${Date.now()}`, sender: 'user', content: inputValue.trim() };
    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    setInputValue('');
    setIsLoading(true);

    try {
      const botResponseContent = await getChatResponse(newMessages);
      const botMessage: Message = { id: `bot-${Date.now()}`, sender: 'bot', content: botResponseContent };
      setMessages(prev => [...prev, botMessage]);
    } catch (error) {
      const errorMessage: Message = { id: `err-${Date.now()}`, sender: 'bot', content: "Sorry, I'm having trouble connecting. Please try again." };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleResourceLinkClick = (resourceId: string) => {
    const resource = allDirectoryResources.find(r => r.id === resourceId);
    if (resource) {
      onResourceClick(resource);
    }
  };

  const renderMessageContent = (content: string): React.ReactNode => {
    const parseInlineFormatting = (text: string) => {
        const regex = /(\[([^\]]+)\]\(resource:\/\/([^\)]+)\))|((?:https?|ftp):\/\/[^\s/$.?#].[^\s]*)|(\*\*(.*?)\*\*)/g;
        const parts: React.ReactNode[] = [];
        let lastIndex = 0;
        let match;

        // Text between the matches below can still hold an address Sunny wrote the way a person says it,
        // such as eventfinder.healthmatters.clinic with no https://, or an email. Make those clickable too.
        const plain = (chunk: string, keyBase: string): React.ReactNode[] =>
            linkify(chunk).map((p, i) => p.href
                ? <a key={`${keyBase}-l${i}`} href={p.href} target={p.href.startsWith('mailto:') ? undefined : '_blank'} rel="noopener noreferrer" className="underline font-semibold break-all">{p.text}</a>
                : p.text);

        while ((match = regex.exec(text)) !== null) {
            if (match.index > lastIndex) {
                parts.push(...plain(text.substring(lastIndex, match.index), `p${lastIndex}`));
            }

            const key = `${match.index}-${lastIndex}`;
            if (match[1]) { // Resource link
                const [, , linkText, resourceId] = match;
                parts.push(
                    <button key={key} onClick={(e) => { e.preventDefault(); handleResourceLinkClick(resourceId); }} className="font-bold text-[#233dff] hover:underline bg-[#233dff]/10 px-1 py-0.5 rounded-md transition-colors inline-block">
                        {linkText}
                    </button>
                );
            } else if (match[4]) { // HTTP link
                // A URL at the end of a sentence or inside parentheses: the
                // closing punctuation belongs to the sentence, not the link.
                const url = match[4].replace(/[).,;:!?]+$/, '');
                const trailing = match[4].slice(url.length);
                parts.push(<a href={url} key={key} target="_blank" rel="noopener noreferrer" className="underline font-semibold break-all">{url}</a>);
                if (trailing) parts.push(trailing);
            } else if (match[5]) { // Bold text
                // Group 6 is the text between the asterisks. Parse it again so a
                // bolded resource link, **[Name](resource://id)**, stays a link.
                const boldText = match[6];
                parts.push(<strong key={key}>{parseInlineFormatting(boldText)}</strong>);
            }
            lastIndex = regex.lastIndex;
        }

        if (lastIndex < text.length) {
            parts.push(...plain(text.substring(lastIndex), `p${lastIndex}`));
        }
        return parts.map((part, i) => <React.Fragment key={i}>{part}</React.Fragment>);
    };

    const blocks = content.split('\n\n');
    
    return blocks.map((block, blockIndex) => {
        const lines = block.split('\n');
        const isList = lines.every(line => line.trim().startsWith('* '));

        if (isList && lines.length > 0) {
            return (
                <ul key={blockIndex} className="list-disc pl-5 space-y-1 my-2">
                    {lines.map((line, lineIndex) => (
                        <li key={lineIndex}>{parseInlineFormatting(line.trim().substring(2))}</li>
                    ))}
                </ul>
            );
        }

        return (
            <p key={blockIndex} className="my-1">
                {lines.map((line, lineIndex) => (
                    <React.Fragment key={lineIndex}>
                        {parseInlineFormatting(line)}
                        {lineIndex < lines.length - 1 && <br />}
                    </React.Fragment>
                ))}
            </p>
        );
    });
  };

  // Hide the entire widget when:
  // 1. We're embedded in an iframe. The parent page (Webflow) already loads
  //    its own global Sunny Harper widget, so rendering ours would duplicate it.
  // 2. Any other modal is open. The chat is pinned bottom-right at a high
  //    z-index and would cover modal Close/Submit buttons.
  if (isEmbedded || anyModalOpen) {
    return null;
  }

  return ReactDOM.createPortal(
    <>
      {!isOpen && (
        <button
          onClick={handleToggle}
          className="fixed bottom-6 right-6 z-[80] w-16 h-16 rounded-full bg-[#233dff] text-white shadow-lg flex items-center justify-center transition-transform hover:scale-110 border border-[#0f0f0f]"
          aria-label="Open chat"
        >
          <MessageSquare size={28} />
        </button>
      )}

      {isOpen && (
        <div className="fixed z-[80] inset-3 bottom-20 md:inset-auto md:bottom-24 md:right-6 md:w-[380px] md:h-[600px] bg-white rounded-2xl border border-[#0f0f0f] shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">
          <header className="p-4 bg-[#233dff] text-white flex items-center gap-3">
            <div className="relative">
              <img src={hmcLogoUrl} alt="HMC Logo" className="w-12 h-12 rounded-full border-2 border-white ring-2 ring-black bg-white object-contain" />
              <span className="absolute bottom-0 right-0 w-3 h-3 bg-green-400 rounded-full border-2 border-white"></span>
            </div>
            <div className="flex-1">
              <h3 className="font-bold text-lg">Sunny Harper</h3>
              <p className="text-xs text-white/80">AI Resource Navigator</p>
            </div>
            <button onClick={handleToggle} className="p-2 hover:bg-white/20 rounded-full transition-colors" aria-label="Close chat">
              <X size={20} />
            </button>
          </header>

          <main className="flex-1 overflow-y-auto p-4 space-y-4 bg-white">
            {messages.map(msg => (
              <div key={msg.id} className={`flex items-end gap-2 ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.sender === 'bot' && <img src={hmcLogoUrl} alt="Sunny avatar" className="w-8 h-8 rounded-full border border-[#0f0f0f] bg-white object-contain flex-shrink-0" />}
                <div
                  className={`max-w-[85%] px-4 py-2.5 text-sm leading-relaxed font-normal rounded-[16px] break-words ${
                    msg.sender === 'user'
                      ? 'bg-[#233dff] text-white rounded-br-[4px]'
                      : 'bg-zinc-100 text-zinc-800 rounded-bl-[4px] prose prose-sm'
                  }`}
                >
                  {renderMessageContent(msg.content)}
                </div>
              </div>
            ))}
            {isLoading && (
              <div className="flex items-end gap-2 justify-start">
                 <img src={hmcLogoUrl} alt="Sunny avatar" className="w-8 h-8 rounded-full border border-[#0f0f0f] bg-white object-contain flex-shrink-0" />
                <div className="bg-zinc-100 rounded-[16px] rounded-bl-[4px] px-4 py-3">
                  <div className="flex items-center gap-1">
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"></span>
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                    <span className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                  </div>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </main>

          <footer className="p-3 bg-white border-t border-gray-200">
            <form onSubmit={handleSendMessage} className="flex items-center gap-2">
              <label htmlFor="sunny-chat-input" className="sr-only">Message Sunny</label>
              <input
                id="sunny-chat-input"
                type="text"
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                placeholder="Ask for help..."
                className="flex-1 h-11 bg-white border border-[#0f0f0f] rounded-2xl px-4 text-sm focus:outline-none focus:ring-2 focus:ring-[#233dff]/50 transition-all"
              />
              <button type="submit" aria-label="Send message" disabled={!inputValue.trim() || isLoading} className="w-11 h-11 rounded-2xl bg-[#233dff] text-white border border-[#0f0f0f] flex items-center justify-center disabled:opacity-50 transition-all">
                <Send size={20} aria-hidden="true" />
              </button>
            </form>
          </footer>
        </div>
      )}
    </>,
    document.body
  );
};

export default ChatWidget;
