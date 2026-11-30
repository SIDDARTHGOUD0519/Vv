import React, { useState } from 'react';
import {
  Check,
  MessageSquare,
  Mic,
  Send,
  Sparkles,
  Square,
  Volume2,
  X,
} from 'lucide-react';

interface VoiceAssistantBarProps {
  showFloatingMic: boolean;
  isListening: boolean;
  isProcessing: boolean;
  drawerOpen: boolean;
  lastTranscript: string;
  assistantMessage: string;
  pendingConfirmLabel: string | null;
  onToggleRecording: () => void;
  onOpenDrawer: () => void;
  onCloseDrawer: () => void;
  onSubmitTextCommand: (text: string) => Promise<void>;
  onConfirmAction: () => Promise<void>;
  onCancelAction: () => void;
}

export function VoiceAssistantBar({
  showFloatingMic,
  isListening,
  isProcessing,
  drawerOpen,
  lastTranscript,
  assistantMessage,
  pendingConfirmLabel,
  onToggleRecording,
  onOpenDrawer,
  onCloseDrawer,
  onSubmitTextCommand,
  onConfirmAction,
  onCancelAction,
}: VoiceAssistantBarProps) {
  const [textInput, setTextInput] = useState('');

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = textInput.trim();
    if (!cmd || isProcessing) return;
    setTextInput('');
    await onSubmitTextCommand(cmd);
  };

  return (
    <>
      {/* Persistent Floating Microphone Assistant Button above Bottom Nav */}
      {showFloatingMic && !drawerOpen && (
        <div className="fixed bottom-16 inset-x-0 z-30 pointer-events-none flex justify-center px-4">
          <div className="pointer-events-auto flex items-center gap-2 bg-white/95 backdrop-blur-md border border-emerald-200 rounded-full p-1.5 shadow-xl shadow-emerald-950/10">
            <button
              type="button"
              onClick={onToggleRecording}
              aria-label={isListening ? 'Stop recording' : 'Start voice command'}
              className={`w-12 h-12 rounded-full flex items-center justify-center text-white shadow-md transition active:scale-95 cursor-pointer ${
                isListening
                  ? 'bg-red-600 animate-pulse'
                  : 'bg-[#16A34A] hover:bg-[#15803D]'
              }`}
            >
              {isListening ? (
                <Square className="w-5 h-5 fill-white" />
              ) : (
                <Mic className="w-5 h-5" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenDrawer}
              className="pr-3.5 pl-1 py-1 text-left cursor-pointer"
            >
              <p className="text-xs font-extrabold text-emerald-900">
                {isListening
                  ? 'Listening... Tap mic to send'
                  : isProcessing
                  ? 'Thinking...'
                  : 'మాట్లాడండి · Voice AI'}
              </p>
              <p className="text-[10px] text-slate-500">Tap to speak or type command</p>
            </button>
          </div>
        </div>
      )}

      {/* Expandable Voice & Text Assistant Drawer */}
      {drawerOpen && (
        <div className="fixed inset-x-0 bottom-14 z-40 px-3 pb-3 sm:px-4">
          <div className="max-w-xl mx-auto bg-white border border-emerald-200 rounded-3xl shadow-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900">VAANIKHATA Voice AI</h3>
                  <p className="text-[11px] text-slate-500">Telugu · English · Hindi · Regional</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onCloseDrawer}
                aria-label="Close voice assistant"
                className="p-1.5 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Waveform & Mic Trigger */}
            <div className="bg-emerald-50/70 border border-emerald-100 rounded-2xl p-3.5 flex items-center gap-3.5">
              <button
                type="button"
                onClick={onToggleRecording}
                disabled={isProcessing}
                className={`w-14 h-14 rounded-full flex items-center justify-center text-white shadow-lg shrink-0 transition cursor-pointer ${
                  isListening
                    ? 'bg-red-600 animate-pulse ring-4 ring-red-200'
                    : 'bg-[#16A34A] hover:bg-[#15803D] ring-4 ring-emerald-100'
                }`}
              >
                {isListening ? (
                  <Square className="w-5 h-5 fill-white" />
                ) : (
                  <Mic className="w-6 h-6" />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1 h-5 mb-1">
                  {[0.4, 0.8, 1, 0.65, 0.9, 0.5, 0.75].map((h, i) => (
                    <span
                      key={i}
                      style={{
                        height: isListening ? `${Math.round(h * 18)}px` : '6px',
                        animationDelay: `${i * 0.09}s`,
                      }}
                      className={`w-1 rounded-full ${
                        isListening
                          ? 'bg-emerald-600 animate-voice-bar'
                          : isProcessing
                          ? 'bg-amber-500 animate-pulse'
                          : 'bg-emerald-300'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs font-bold text-emerald-950">
                  {isListening
                    ? 'మాట్లాడండి... Tap square to finish'
                    : isProcessing
                    ? 'Processing your command...'
                    : 'Tap microphone to speak'}
                </p>
                {lastTranscript && (
                  <p className="text-xs text-slate-600 mt-0.5 truncate">
                    Heard: &ldquo;{lastTranscript}&rdquo;
                  </p>
                )}
              </div>
            </div>

            {/* Assistant Response */}
            {assistantMessage && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex items-start gap-2.5 text-xs sm:text-sm text-slate-800">
                <Volume2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                <p className="leading-relaxed">{assistantMessage}</p>
              </div>
            )}

            {/* Confirmation Card for Destructive Commands */}
            {pendingConfirmLabel && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-2.5">
                <p className="text-xs font-semibold text-amber-950">{pendingConfirmLabel}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onCancelAction}
                    className="flex-1 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={onConfirmAction}
                    className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Confirm
                  </button>
                </div>
              </div>
            )}

            {/* Quick Text Command Input */}
            <form onSubmit={handleSend} className="flex items-center gap-2">
              <div className="relative flex-1">
                <MessageSquare className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="Type command in Telugu, English, Hindi..."
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-emerald-600"
                />
              </div>
              <button
                type="submit"
                disabled={isProcessing || !textInput.trim()}
                className="px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-1 cursor-pointer"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
