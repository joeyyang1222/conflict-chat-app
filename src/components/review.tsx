'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, ArrowRight, TrendingDown, TrendingUp, Minus, Loader2, Star } from 'lucide-react';
import type { ReviewReport, SceneAnalysis, RoundResult, ChatMessage } from '@/lib/types';

interface ReviewProps {
  report: ReviewReport;
  analysis: SceneAnalysis;
  sceneDescription: string;
  initialAngerLevel: number;
  onSave: () => void;
  onRestart: () => void;
  onBack: () => void;
}

const RESULT_CONFIG = {
  success: { label: '成功', color: 'bg-green-100 text-green-800', emoji: '🎉' },
  partial_success: { label: '部分成功', color: 'bg-yellow-100 text-yellow-800', emoji: '💪' },
  failure: { label: '需要继续练习', color: 'bg-orange-100 text-orange-800', emoji: '🌱' },
};

export function Review({ report, analysis, sceneDescription, initialAngerLevel, onSave, onRestart, onBack }: ReviewProps) {
  const [feedbackStep, setFeedbackStep] = useState(false);
  const [helpfulScore, setHelpfulScore] = useState(0);
  const [wouldAgain, setWouldAgain] = useState<string>('');
  const [realismScore, setRealismScore] = useState(0);
  const [reviewUsefulScore, setReviewUsefulScore] = useState(0);
  const [suggestion, setSuggestion] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const resultConfig = RESULT_CONFIG[report.result];

  const handleSubmitFeedback = async () => {
    setSubmitting(true);
    try {
      await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          helpfulScore,
          wouldPracticeAgain: wouldAgain,
          realismScore,
          reviewUsefulScore,
          improvementSuggestion: suggestion || undefined,
        }),
      });
    } catch {
      // 静默处理
    }
    setSubmitting(false);
    setSubmitted(true);
    onSave();
  };

  return (
    <div className="min-h-screen px-4 py-8">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* 返回按钮 */}
        <button
          onClick={onBack}
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          返回首页
        </button>

        {/* 最终结果 */}
        <Card className="text-center">
          <CardContent className="pt-8 pb-6 space-y-4">
            <div className="text-5xl">{resultConfig.emoji}</div>
            <div>
              <Badge className={`text-lg px-4 py-1 ${resultConfig.color}`}>
                {resultConfig.label}
              </Badge>
            </div>
            <div className="text-4xl font-bold">{report.finalScore} 分</div>
            <div className="text-sm text-muted-foreground">
              生气程度改善 {report.angerImprovementScore} 分 x 60% + 沟通质量 {report.communicationQualityScore} 分 x 40%
            </div>
          </CardContent>
        </Card>

        {/* 生气程度变化曲线 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">生气程度变化</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {/* 初始 */}
              <div className="flex items-center gap-3 text-sm">
                <span className="w-20 text-muted-foreground shrink-0">初始</span>
                <div className="flex-1">
                  <Progress value={initialAngerLevel} className="h-4 [&>div]:bg-red-400" />
                </div>
                <span className="w-12 text-right font-medium">{initialAngerLevel}%</span>
              </div>
              {/* 各轮 */}
              {report.angerCurve.map((point) => {
                const prevLevel = point.round === 1 ? initialAngerLevel : report.angerCurve[point.round - 2]?.angerLevel ?? initialAngerLevel;
                const diff = point.angerLevel - prevLevel;
                const trendIcon = diff > 5 ? <TrendingUp className="h-3 w-3 text-red-500" /> : diff < -5 ? <TrendingDown className="h-3 w-3 text-green-500" /> : <Minus className="h-3 w-3 text-gray-400" />;
                const barColor = point.angerLevel >= 80 ? '[&>div]:bg-red-500' : point.angerLevel >= 60 ? '[&>div]:bg-orange-500' : point.angerLevel >= 40 ? '[&>div]:bg-yellow-500' : '[&>div]:bg-green-500';
                return (
                  <div key={point.round} className="flex items-center gap-3 text-sm">
                    <span className="w-20 text-muted-foreground shrink-0">第 {point.round} 轮</span>
                    <div className="flex-1">
                      <Progress value={point.angerLevel} className={`h-4 ${barColor}`} />
                    </div>
                    <div className="flex items-center gap-1 w-12 justify-end">
                      {trendIcon}
                      <span className="font-medium">{point.angerLevel}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* 分维度评分 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">沟通能力评估</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {report.dimensionScores.map((ds) => (
              <div key={ds.dimension} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span>{ds.label}</span>
                  <span className="font-medium">{ds.score} 分</span>
                </div>
                <Progress value={ds.score} className="h-2" />
                <p className="text-xs text-muted-foreground">{ds.comment}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* 关键转折点 */}
        {report.turningPoints.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">关键转折点</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {report.turningPoints.map((tp, i) => (
                <div key={i} className="flex items-start gap-2">
                  <Badge variant={tp.type === 'positive' ? 'default' : 'destructive'} className="shrink-0 mt-0.5">
                    第{tp.round}轮
                  </Badge>
                  <div className="text-sm space-y-1">
                    <p className="text-muted-foreground italic">&ldquo;{tp.userMessage}&rdquo;</p>
                    <p>{tp.description}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        )}

        {/* 做得好的地方 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">做得好的地方</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {report.strengths.map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="text-green-500 shrink-0">&#10003;</span>
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* 需要改进的地方 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">可以改进的地方</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {report.improvements.map((imp, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <span className="text-orange-500 shrink-0">&#9650;</span>
                  <span>{imp}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* 下次练习建议 */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">下次练习建议</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {report.suggestions.map((s, i) => (
                <li key={i} className="flex items-start gap-2 text-sm">
                  <ArrowRight className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {/* 反馈区域 */}
        {!feedbackStep ? (
          <div className="flex flex-col items-center gap-3 py-4">
            <Button onClick={() => setFeedbackStep(true)} variant="outline">
              帮助我们改进产品
            </Button>
            <Button onClick={() => { onSave(); onRestart(); }}>
              再来一次
            </Button>
          </div>
        ) : !submitted ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">匿名反馈</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs text-muted-foreground">
                你的练习对话不会随反馈一起提交。请不要在反馈中填写真实姓名、联系方式或其他敏感信息。
              </p>

              {/* 这次练习有帮助吗？ */}
              <div className="space-y-1">
                <label className="text-sm font-medium">这次练习有帮助吗？</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      onClick={() => setHelpfulScore(s)}
                      className={`p-1 ${helpfulScore >= s ? 'text-yellow-500' : 'text-gray-300'}`}
                    >
                      <Star className="h-5 w-5 fill-current" />
                    </button>
                  ))}
                </div>
              </div>

              {/* 愿意再练一次吗？ */}
              <div className="space-y-1">
                <label className="text-sm font-medium">你愿意再练一次吗？</label>
                <div className="flex gap-2">
                  {['yes', 'maybe', 'no'].map((v) => (
                    <Button
                      key={v}
                      variant={wouldAgain === v ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => setWouldAgain(v)}
                    >
                      {v === 'yes' ? '愿意' : v === 'maybe' ? '不确定' : '不了'}
                    </Button>
                  ))}
                </div>
              </div>

              {/* 模拟真实度 */}
              <div className="space-y-1">
                <label className="text-sm font-medium">模拟是否像真实冲突？</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      onClick={() => setRealismScore(s)}
                      className={`p-1 ${realismScore >= s ? 'text-yellow-500' : 'text-gray-300'}`}
                    >
                      <Star className="h-5 w-5 fill-current" />
                    </button>
                  ))}
                </div>
              </div>

              {/* 复盘有用度 */}
              <div className="space-y-1">
                <label className="text-sm font-medium">复盘是否让你知道哪里需要改？</label>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      key={s}
                      onClick={() => setReviewUsefulScore(s)}
                      className={`p-1 ${reviewUsefulScore >= s ? 'text-yellow-500' : 'text-gray-300'}`}
                    >
                      <Star className="h-5 w-5 fill-current" />
                    </button>
                  ))}
                </div>
              </div>

              {/* 改进建议 */}
              <div className="space-y-1">
                <label className="text-sm font-medium">哪个地方最需要改进？</label>
                <Textarea
                  value={suggestion}
                  onChange={(e) => setSuggestion(e.target.value)}
                  placeholder="可以简短说说..."
                  className="resize-none"
                  rows={2}
                />
              </div>

              <div className="flex gap-2">
                <Button onClick={handleSubmitFeedback} disabled={submitting}>
                  {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  提交反馈
                </Button>
                <Button variant="ghost" onClick={() => setFeedbackStep(false)}>
                  跳过
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="text-center">
            <CardContent className="py-6">
              <p className="text-lg">感谢你的反馈！</p>
              <p className="text-sm text-muted-foreground mt-1">你的意见帮助我们改进产品</p>
              <Button className="mt-4" onClick={onRestart}>
                再来一次
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
