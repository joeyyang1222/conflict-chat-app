'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowLeft, Loader2, AlertTriangle, ArrowRight, SkipForward } from 'lucide-react';
import type { SceneAnalysis } from '@/lib/types';

interface SceneInputProps {
  initialDescription?: string;
  onAnalysisComplete: (description: string, analysis: SceneAnalysis) => void;
  onBack: () => void;
}

export function SceneInput({ initialDescription, onAnalysisComplete, onBack }: SceneInputProps) {
  const [description, setDescription] = useState(initialDescription ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clarification, setClarification] = useState<string | null>(null);
  const [currentAnalysis, setCurrentAnalysis] = useState<SceneAnalysis | null>(null);

  const handleAnalyze = async () => {
    if (!description.trim()) return;

    setLoading(true);
    setError(null);
    setClarification(null);
    setCurrentAnalysis(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: description.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || '分析失败，请重试');
        return;
      }

      const analysis: SceneAnalysis = data.analysis;

      // 安全检查：操控式目标
      if (analysis.isManipulativeGoal) {
        setError(
          analysis.manipulativeSuggestion ||
            '这个练习不支持让对方停止表达、产生内疚或被迫原谅的目标。你可以改成练习：如何说明事实、回应她的不安、承担自己的责任。'
        );
        return;
      }

      // 安全检查：严重风险
      if (analysis.isUnsafeInput) {
        setError(
          analysis.unsafeReason ||
            '这个情况可能已经超出沟通练习范围。请优先保证现实安全，避免升级冲突，并考虑寻求可信任的人或专业支持。'
        );
        return;
      }

      // 需要补充信息
      if (analysis.needsClarification && analysis.clarificationQuestion) {
        setClarification(analysis.clarificationQuestion);
        setCurrentAnalysis(analysis);
        return;
      }

      // 直接进入模拟
      onAnalysisComplete(description.trim(), analysis);
    } catch {
      setError('网络异常，请重试');
    } finally {
      setLoading(false);
    }
  };

  // 跳过补充，直接开始
  const handleSkipClarification = () => {
    if (currentAnalysis) {
      onAnalysisComplete(description.trim(), currentAnalysis);
    }
  };

  // 补充后重新分析
  const handleReanalyze = async () => {
    if (!description.trim()) return;
    setLoading(true);
    setClarification(null);
    setCurrentAnalysis(null);

    try {
      const res = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: description.trim() }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || '分析失败，请重试');
        return;
      }

      const analysis: SceneAnalysis = data.analysis;

      if (analysis.isManipulativeGoal) {
        setError(analysis.manipulativeSuggestion || '这个练习不支持操控式目标。');
        return;
      }

      if (analysis.isUnsafeInput) {
        setError(analysis.unsafeReason || '这个情况可能超出沟通练习范围。');
        return;
      }

      // 补充后仍然模糊，直接开始
      onAnalysisComplete(description.trim(), analysis);
    } catch {
      setError('网络异常，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-12">
      <div className="w-full max-w-xl space-y-6">
        {/* 返回按钮 */}
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          返回
        </button>

        {/* 引导语 */}
        <div className="space-y-2 text-center">
          <h2 className="text-2xl font-bold">她为什么生气？</h2>
          <p className="text-muted-foreground">
            你可以简单说说发生了什么，越具体越好。
          </p>
        </div>

        {/* 输入区域 */}
        <div className="space-y-3">
          <Textarea
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              // 编辑后清除追问状态
              if (clarification) {
                setClarification(null);
                setCurrentAnalysis(null);
              }
            }}
            placeholder="比如：今天是我们的纪念日，但我完全忘了准备礼物，她发现了之后很生气..."
            className="min-h-[120px] resize-none text-base"
            disabled={loading}
          />

          {/* 追问提示 */}
          {clarification && (
            <Card className="border-blue-200 bg-blue-50">
              <CardContent className="p-4 space-y-3">
                <p className="text-sm text-blue-800">{clarification}</p>
                <div className="flex items-center gap-2 text-xs text-blue-600">
                  <span>你可以补充一下，也可以直接开始</span>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    onClick={handleReanalyze}
                    disabled={loading}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                        分析中...
                      </>
                    ) : (
                      '补充后开始'
                    )}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleSkipClarification}
                  >
                    <SkipForward className="mr-1 h-3 w-3" />
                    不补充，直接开始
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {/* 错误提示 */}
          {error && (
            <Card className="border-amber-200 bg-amber-50">
              <CardContent className="flex items-start gap-2 p-3">
                <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-sm text-amber-800 space-y-2">
                  <p>{error}</p>
                  {error.includes('操控') || error.includes('不支持') ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setError(null);
                        setDescription('');
                      }}
                    >
                      重新输入
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          )}

          {/* 开始按钮（追问状态时隐藏） */}
          {!clarification && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                开始后将消耗 1 次练习机会
              </p>
              <Button
                onClick={handleAnalyze}
                disabled={!description.trim() || loading}
                size="lg"
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    分析中...
                  </>
                ) : (
                  <>
                    开始模拟
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
