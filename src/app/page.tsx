'use client';

import { useState, useEffect, useCallback } from 'react';
import { Landing } from '@/components/landing';
import { SceneInput } from '@/components/scene-input';
import { Chat } from '@/components/chat';
import { Review } from '@/components/review';
import { History } from '@/components/history';
import type { SceneAnalysis, RoundResult, ChatMessage, ReviewReport, PracticeRecord } from '@/lib/types';
import {
  getRemainingPracticesToday,
  incrementDailyUsage,
  saveRecord,
  generateId,
} from '@/lib/storage';
import { Loader2 } from 'lucide-react';

type AppPhase = 'landing' | 'input' | 'chat' | 'review' | 'history';

interface AuthUser {
  id: number;
  username: string;
}

export default function HomePage() {
  const [phase, setPhase] = useState<AppPhase>('landing');
  const [remainingToday, setRemainingToday] = useState(3);
  const [sceneDescription, setSceneDescription] = useState('');
  const [analysis, setAnalysis] = useState<SceneAnalysis | null>(null);
  const [reviewReport, setReviewReport] = useState<ReviewReport | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatRoundResults, setChatRoundResults] = useState<RoundResult[]>([]);
  const [initialAngerLevel, setInitialAngerLevel] = useState(0);
  const [isGeneratingReview, setIsGeneratingReview] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // 初始化时检查每日次数和登录状态
  useEffect(() => {
    setRemainingToday(getRemainingPracticesToday());
    fetch('/api/auth/me')
      .then((res) => res.json())
      .then((data) => {
        setAuthUser(data.user || null);
      })
      .catch(() => {})
      .finally(() => setAuthLoading(false));
  }, []);

  const handleLogout = useCallback(async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuthUser(null);
  }, []);

  // 从入口开始
  const handleStart = useCallback((presetDescription?: string) => {
    if (presetDescription) {
      setSceneDescription(presetDescription);
      // 如果有预设描述，直接跳到场景输入页并预填
      setPhase('input');
    } else {
      setSceneDescription('');
      setPhase('input');
    }
  }, []);

  // 场景分析完成，进入对话
  const handleAnalysisComplete = useCallback((description: string, analysisResult: SceneAnalysis) => {
    setSceneDescription(description);
    setAnalysis(analysisResult);
    setInitialAngerLevel(analysisResult.initialAngerLevel);
    incrementDailyUsage();
    setRemainingToday(getRemainingPracticesToday());
    setPhase('chat');
  }, []);

  // 对话结束，生成复盘
  const handleReview = useCallback(async (roundResults: RoundResult[], messages: ChatMessage[]) => {
    if (!analysis) return;

    setChatMessages(messages);
    setChatRoundResults(roundResults);
    setIsGeneratingReview(true);
    setPhase('review');

    try {
      const res = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneDescription,
          analysis,
          messages: messages.map((m) => ({ role: m.role, content: m.content })),
          roundResults: roundResults.map((r) => ({
            angerLevel: r.anger_level,
            angerDelta: r.anger_delta,
            hitPositivePoints: r.hit_positive_points,
            hitNegativePoints: r.hit_negative_points,
            changeReason: r.change_reason,
          })),
          initialAngerLevel,
          finalAngerLevel: roundResults.length > 0
            ? roundResults[roundResults.length - 1].anger_level
            : initialAngerLevel,
        }),
      });

      const data = await res.json();
      if (res.ok && data.review) {
        setReviewReport(data.review as ReviewReport);
      } else {
        // 复盘生成失败，创建一个默认报告
        setReviewReport(createDefaultReview(roundResults, initialAngerLevel));
      }
    } catch {
      setReviewReport(createDefaultReview(roundResults, initialAngerLevel));
    } finally {
      setIsGeneratingReview(false);
    }
  }, [analysis, sceneDescription, initialAngerLevel]);

  // 保存记录
  const handleSaveRecord = useCallback(() => {
    if (!analysis || !reviewReport) return;

    const record: PracticeRecord = {
      id: generateId(),
      createdAt: Date.now(),
      sceneDescription,
      conflictType: analysis.conflictType,
      conflictLabel: analysis.conflictLabel,
      initialAngerLevel,
      finalAngerLevel: chatRoundResults.length > 0
        ? chatRoundResults[chatRoundResults.length - 1].anger_level
        : initialAngerLevel,
      result: reviewReport.result,
      finalScore: reviewReport.finalScore,
      messages: chatMessages,
      roundResults: chatRoundResults,
      review: reviewReport,
    };

    saveRecord(record);
  }, [analysis, reviewReport, sceneDescription, initialAngerLevel, chatMessages, chatRoundResults]);

  // 重新开始
  const handleRestart = useCallback(() => {
    setSceneDescription('');
    setAnalysis(null);
    setReviewReport(null);
    setChatMessages([]);
    setChatRoundResults([]);
    setInitialAngerLevel(0);
    setPhase('landing');
  }, []);

  // 查看历史记录中的复盘
  const handleViewRecord = useCallback((record: PracticeRecord) => {
    setSceneDescription(record.sceneDescription);
    setAnalysis({
      conflictType: record.conflictType,
      conflictLabel: record.conflictLabel,
      severity: 'medium',
      initialAngerLevel: record.initialAngerLevel,
      trainingFocus: [],
      scoringWeights: {},
      needsClarification: false,
      isUnsafeInput: false,
      isManipulativeGoal: false,
    });
    setInitialAngerLevel(record.initialAngerLevel);
    setReviewReport(record.review);
    setChatMessages(record.messages);
    setChatRoundResults(record.roundResults);
    setPhase('review');
  }, []);

  return (
    <main className="min-h-screen bg-background">
      {phase === 'landing' && (
        <Landing
          onStart={handleStart}
          onHistory={() => setPhase('history')}
          remainingToday={remainingToday}
          authUser={authUser}
          authLoading={authLoading}
          onLogout={handleLogout}
        />
      )}

      {phase === 'input' && (
        <SceneInput
          initialDescription={sceneDescription || undefined}
          onAnalysisComplete={handleAnalysisComplete}
          onBack={() => setPhase('landing')}
        />
      )}

      {phase === 'chat' && analysis && (
        <Chat
          sceneDescription={sceneDescription}
          analysis={analysis}
          onReview={handleReview}
          onHistory={() => setPhase('history')}
        />
      )}

      {phase === 'review' && isGeneratingReview && (
        <div className="flex min-h-screen items-center justify-center">
          <div className="text-center space-y-4">
            <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
            <p className="text-muted-foreground">正在生成复盘报告...</p>
          </div>
        </div>
      )}

      {phase === 'review' && !isGeneratingReview && reviewReport && analysis && (
        <Review
          report={reviewReport}
          analysis={analysis}
          sceneDescription={sceneDescription}
          initialAngerLevel={initialAngerLevel}
          onSave={handleSaveRecord}
          onRestart={handleRestart}
          onBack={handleRestart}
        />
      )}

      {phase === 'history' && (
        <History
          onBack={handleRestart}
          onViewRecord={handleViewRecord}
        />
      )}
    </main>
  );
}

function createDefaultReview(roundResults: RoundResult[], initialAngerLevel: number): ReviewReport {
  const finalAngerLevel = roundResults.length > 0
    ? roundResults[roundResults.length - 1].anger_level
    : initialAngerLevel;
  const angerImprovement = initialAngerLevel - finalAngerLevel;
  const angerImprovementPercent = Math.max(0, (angerImprovement / initialAngerLevel) * 100);
  const angerImprovementScore = Math.min(100, Math.round((angerImprovementPercent / 60) * 100));
  const communicationQualityScore = 50;
  const finalScore = Math.round(angerImprovementScore * 0.6 + communicationQualityScore * 0.4);

  return {
    result: finalScore >= 70 ? 'success' : finalScore >= 60 ? 'partial_success' : 'failure',
    finalScore,
    angerImprovementScore,
    communicationQualityScore,
    angerCurve: roundResults.map((r, i) => ({ round: i + 1, angerLevel: r.anger_level })),
    dimensionScores: [
      { dimension: 'emotion_recognition', label: '情绪识别', score: 50, comment: '复盘数据不完整' },
      { dimension: 'empathy_response', label: '共情回应', score: 50, comment: '复盘数据不完整' },
      { dimension: 'responsibility', label: '责任承担', score: 50, comment: '复盘数据不完整' },
      { dimension: 'defense_control', label: '防御控制', score: 50, comment: '复盘数据不完整' },
      { dimension: 'specific_remedy', label: '具体补救', score: 50, comment: '复盘数据不完整' },
      { dimension: 'trust_repair', label: '信任修复', score: 50, comment: '复盘数据不完整' },
      { dimension: 'boundary_awareness', label: '边界意识', score: 50, comment: '复盘数据不完整' },
    ],
    turningPoints: [],
    strengths: ['完成了模拟练习，这本身就是一个好的开始'],
    improvements: ['复盘生成异常，建议重新练习以获取完整分析'],
    suggestions: ['下次可以尝试先回应对方感受，再解释事实'],
  };
}
