'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Send, Loader2, Mic, MicOff, Volume2, VolumeX, History } from 'lucide-react';
import type { SceneAnalysis, RoundResult, ChatMessage } from '@/lib/types';

interface ChatProps {
  sceneDescription: string;
  analysis: SceneAnalysis;
  onReview: (roundResults: RoundResult[], messages: ChatMessage[]) => void;
  onHistory: () => void;
}

export function Chat({ sceneDescription, analysis, onReview, onHistory }: ChatProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [roundResults, setRoundResults] = useState<RoundResult[]>([]);
  const [currentAngerLevel, setCurrentAngerLevel] = useState(analysis.initialAngerLevel);
  const [currentRound, setCurrentRound] = useState(0);
  const [userInput, setUserInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingText, setStreamingText] = useState('');
  const [changeHint, setChangeHint] = useState<string | null>(null);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [isRecording, setIsRecording] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [simulationEnded, setSimulationEnded] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // 进入对话时，生成初始消息
  useEffect(() => {
    const initialMessage = getInitialMessage(analysis, sceneDescription);
    const agentMsg: ChatMessage = {
      role: 'agent',
      content: initialMessage,
      timestamp: Date.now(),
    };
    setMessages([agentMsg]);

    // TTS 播放初始消息
    if (ttsEnabled) {
      playTTS(initialMessage);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 自动滚动到底部
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText]);

  // TTS 播放
  const playTTS = useCallback(async (text: string) => {
    if (!ttsEnabled) return;
    try {
      const res = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.audioUri) {
          const audio = new Audio(data.audioUri);
          audio.play().catch(() => {
            // 浏览器可能阻止自动播放，静默处理
          });
        }
      }
    } catch {
      // TTS 失败不影响核心流程
    }
  }, [ttsEnabled]);

  // 发送消息
  const handleSend = useCallback(async () => {
    if (!userInput.trim() || isLoading || simulationEnded) return;

    const userMessage = userInput.trim();
    setUserInput('');
    setIsLoading(true);
    setStreamingText('');

    // 添加用户消息
    const newRound = currentRound + 1;
    const userMsg: ChatMessage = {
      role: 'user',
      content: userMessage,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneDescription,
          analysis,
          currentAngerLevel,
          currentRound: newRound,
          userMessage,
          previousRounds: roundResults.map((r, i) => ({
            user: messages.filter((m) => m.role === 'user')[i]?.content || '',
            agent: messages.filter((m) => m.role === 'agent')[i + 1]?.content || '',
            angerLevel: r.anger_level,
          })),
        }),
      });

      if (!res.ok) {
        throw new Error('对话请求失败');
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error('无法读取流');

      const decoder = new TextDecoder();
      let fullAgentReply = '';
      let finalRoundResult: RoundResult | null = null;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const text = decoder.decode(value, { stream: true });
        const lines = text.split('\n');

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data) as
              | { type: 'text'; content: string }
              | { type: 'result'; data: RoundResult }
              | { type: 'error'; message: string };

            if (parsed.type === 'text') {
              setStreamingText((prev) => prev + parsed.content);
            } else if (parsed.type === 'result') {
              finalRoundResult = parsed.data;
            } else if (parsed.type === 'error') {
              throw new Error(parsed.message);
            }
          } catch (e) {
            // 如果是我们自己抛出的错误，重新抛出
            if (e instanceof Error && e.message !== '对话生成失败') {
              // 忽略无法解析的行
            }
          }
        }
      }

      if (finalRoundResult) {
        const agentReply = finalRoundResult.agent_reply;
        fullAgentReply = agentReply;

        const agentMsg: ChatMessage = {
          role: 'agent',
          content: agentReply,
          timestamp: Date.now(),
        };

        setMessages((prev) => [...prev, agentMsg]);
        setStreamingText('');
        setCurrentAngerLevel(finalRoundResult.anger_level);
        setChangeHint(finalRoundResult.change_hint);
        setCurrentRound(newRound);
        setRoundResults((prev) => [...prev, finalRoundResult!]);

        // TTS 播放
        playTTS(agentReply);

        // 检查结束条件
        if (finalRoundResult.should_end || finalRoundResult.is_success_condition_met || finalRoundResult.is_failure_condition_met) {
          setSimulationEnded(true);
          setTimeout(() => {
            setIsTransitioning(true);
            onReview([...roundResults, finalRoundResult!], [...messages, userMsg, agentMsg]);
          }, 2000);
        }
      } else {
        // 没有结构化结果，使用流式文本
        const agentMsg: ChatMessage = {
          role: 'agent',
          content: fullAgentReply || '...',
          timestamp: Date.now(),
        };
        setMessages((prev) => [...prev, agentMsg]);
        setStreamingText('');
        setCurrentRound(newRound);

        // 达到 10 轮强制结束
        if (newRound >= 10) {
          setSimulationEnded(true);
          setTimeout(() => {
            setIsTransitioning(true);
            onReview([...roundResults], [...messages, userMsg, agentMsg]);
          }, 2000);
        }
      }
    } catch (err) {
      console.error('对话失败:', err);
      setStreamingText('');
      const errorMsg: ChatMessage = {
        role: 'agent',
        content: '（她沉默了...请重试）',
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, errorMsg]);
    } finally {
      setIsLoading(false);
    }
  }, [userInput, isLoading, simulationEnded, currentRound, currentAngerLevel, sceneDescription, analysis, roundResults, messages, playTTS, onReview]);

  // 生气程度颜色
  const angerColor = currentAngerLevel >= 80
    ? 'text-red-500'
    : currentAngerLevel >= 60
      ? 'text-orange-500'
      : currentAngerLevel >= 40
        ? 'text-yellow-500'
        : 'text-green-500';

  const angerProgressColor = currentAngerLevel >= 80
    ? '[&>div]:bg-red-500'
    : currentAngerLevel >= 60
      ? '[&>div]:bg-orange-500'
      : currentAngerLevel >= 40
        ? '[&>div]:bg-yellow-500'
        : '[&>div]:bg-green-500';

  // 按住说话 - 开始录音
  const startRecording = useCallback(async () => {
    if (isRecording || isLoading || simulationEnded) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mediaRecorder = new MediaRecorder(stream);
      const audioChunks: Blob[] = [];

      mediaRecorder.ondataavailable = (e: BlobEvent) => {
        audioChunks.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        // 停止所有音轨
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;

        const audioBlob = new Blob(audioChunks, { type: 'audio/mp3' });
        const reader = new FileReader();
        reader.onloadend = async () => {
          const base64Data = (reader.result as string).split(',')[1];
          try {
            const res = await fetch('/api/asr', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ audioData: base64Data }),
            });
            if (res.ok) {
              const data = await res.json();
              if (data.text) {
                setUserInput(data.text);
              }
            }
          } catch {
            // 语音识别失败，静默处理
          }
        };
        reader.readAsDataURL(audioBlob);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
    } catch {
      // 麦克风权限获取失败
      setIsRecording(false);
    }
  }, [isRecording, isLoading, simulationEnded]);

  // 按住说话 - 停止录音
  const stopRecording = useCallback(() => {
    if (!isRecording) return;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, [isRecording]);

  // 清理录音资源
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  // 快捷键发送
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div className="flex h-screen flex-col">
      {/* 顶部状态栏 */}
      <div className="border-b bg-background/95 backdrop-blur px-4 py-3 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-full bg-gradient-to-br from-pink-200 to-purple-200 flex items-center justify-center text-sm">
              她
            </div>
            <div>
              <div className="text-sm font-medium">她</div>
              <div className="text-xs text-muted-foreground">{analysis.conflictLabel}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setTtsEnabled(!ttsEnabled)}
              title={ttsEnabled ? '关闭语音播报' : '开启语音播报'}
            >
              {ttsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={onHistory}
              title="历史记录"
            >
              <History className="h-4 w-4" />
            </Button>
          </div>
        </div>
        {/* 生气程度 */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">当前生气程度</span>
            <span className={`font-medium ${angerColor}`}>
              {currentAngerLevel}%
            </span>
          </div>
          <Progress value={currentAngerLevel} className={`h-2 ${angerProgressColor}`} />
          {changeHint && (
            <p className="text-xs text-muted-foreground italic">{changeHint}</p>
          )}
        </div>
      </div>

      {/* 消息区域 */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {/* 场景提示 */}
        <div className="text-center">
          <span className="inline-block rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
            场景：{sceneDescription.substring(0, 50)}{sceneDescription.length > 50 ? '...' : ''}
          </span>
        </div>

        {messages.map((msg, i) => (
          <div
            key={i}
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role === 'agent' && (
              <div className="h-7 w-7 rounded-full bg-gradient-to-br from-pink-200 to-purple-200 flex items-center justify-center text-xs mr-2 shrink-0 mt-1">
                她
              </div>
            )}
            <div
              className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted'
              }`}
            >
              {msg.content}
            </div>
          </div>
        ))}

        {/* 流式文本 */}
        {streamingText && (
          <div className="flex justify-start">
            <div className="h-7 w-7 rounded-full bg-gradient-to-br from-pink-200 to-purple-200 flex items-center justify-center text-xs mr-2 shrink-0 mt-1">
              她
            </div>
            <div className="max-w-[80%] rounded-2xl bg-muted px-4 py-2.5 text-sm leading-relaxed">
              {streamingText}
              <span className="inline-block w-1.5 h-4 ml-0.5 bg-foreground/30 animate-pulse" />
            </div>
          </div>
        )}

        {/* Loading 指示器 */}
        {isLoading && !streamingText && (
          <div className="flex justify-start">
            <div className="h-7 w-7 rounded-full bg-gradient-to-br from-pink-200 to-purple-200 flex items-center justify-center text-xs mr-2 shrink-0 mt-1">
              她
            </div>
            <div className="rounded-2xl bg-muted px-4 py-3 text-sm">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            </div>
          </div>
        )}

        {/* 模拟结束提示 */}
        {isTransitioning && (
          <div className="text-center text-sm text-muted-foreground">
            模拟结束，正在生成复盘报告...
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* 输入区域 */}
      <div className="border-t bg-background p-3 space-y-2">
        <div className="flex gap-2">
          {/* 按住说话按钮 */}
          <Button
            variant="outline"
            size="icon"
            onMouseDown={startRecording}
            onMouseUp={stopRecording}
            onMouseLeave={stopRecording}
            onTouchStart={(e) => { e.preventDefault(); startRecording(); }}
            onTouchEnd={(e) => { e.preventDefault(); stopRecording(); }}
            disabled={isLoading || simulationEnded}
            className={`shrink-0 select-none ${isRecording ? 'bg-red-100 border-red-300 animate-pulse' : ''}`}
            title="按住说话，松开停止"
          >
            {isRecording ? (
              <MicOff className="h-4 w-4 text-red-500" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </Button>
          <Textarea
            value={userInput}
            onChange={(e) => setUserInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={simulationEnded ? '模拟已结束' : isRecording ? '正在录音...' : '说点什么...'}
            className="min-h-[40px] max-h-[120px] resize-none text-sm"
            disabled={isLoading || simulationEnded}
            rows={1}
          />
          <Button
            onClick={handleSend}
            disabled={!userInput.trim() || isLoading || simulationEnded}
            size="icon"
            className="shrink-0"
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

/** 根据场景生成初始消息 */
function getInitialMessage(analysis: SceneAnalysis, sceneDescription: string): string {
  if (analysis.conflictType === 'neglect') {
    if (analysis.conflictLabel.includes('礼物') || analysis.conflictLabel.includes('日子')) {
      return '你知不知道今天是什么日子？我看你完全没当回事。';
    }
    if (analysis.conflictLabel.includes('手机')) {
      return '你到底是来跟我约会的，还是来玩手机的？';
    }
    return '你到底有没有在听我说话？我觉得你根本不在意我的感受。';
  }

  if (analysis.conflictType === 'trust') {
    if (analysis.conflictLabel.includes('答应') || analysis.conflictLabel.includes('没做到')) {
      return '你答应我的事，又一次没做到。你说的哪句话我还能信？';
    }
    if (analysis.conflictLabel.includes('异性') || analysis.conflictLabel.includes('聊天')) {
      return '你跟谁在聊天？为什么我从来不知道？你是不是在瞒我什么？';
    }
    return '我发现了一些事，你能不能给我一个解释？';
  }

  // 自定义场景
  return `我真的很生气。${sceneDescription.substring(0, 30)}...你到底怎么想的？`;
}
