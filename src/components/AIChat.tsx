import { useState } from 'react';
import { Send } from 'lucide-react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { API_BASE_URL } from '@/lib/api';

export default function AIChat() {
  const [messages, setMessages] = useState<{role: 'user' | 'model', text: string}[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    
    const userText = input;
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ message: userText }),
      });

      if (response.ok) {
        const data = await response.json();
        setMessages(prev => [...prev, { role: 'model', text: data.response }]);
      } else {
        const data = await response.json().catch(() => null) as { response?: string } | null;
        setMessages(prev => [...prev, {
          role: 'model',
          text: data?.response || 'MamaCare AI is temporarily unavailable. Please try again shortly.',
        }]);
      }
    } catch (error) {
      console.error("AI Error:", error);
      setMessages(prev => [...prev, { role: 'model', text: 'MamaCare AI is temporarily unavailable. Please try again shortly.' }]);
    } finally { 
      setIsLoading(false); 
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`p-3 rounded-lg max-w-[80%] ${m.role === 'user' ? 'bg-mamacare-coral text-white' : 'bg-gray-100'}`}>
              {m.text}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="p-3 rounded-lg bg-gray-100 animate-pulse">
              Typing...
            </div>
          </div>
        )}
      </div>
      <div className="flex gap-2 border-t bg-white p-4">
        <Input 
          value={input} 
          onChange={(e) => setInput(e.target.value)} 
          placeholder="Ask anything..." 
          onKeyDown={(e) => e.key === 'Enter' && handleSend()} 
        />
        <Button onClick={handleSend} disabled={isLoading}>
          <Send size={18} />
        </Button>
      </div>
    </div>
  );
}