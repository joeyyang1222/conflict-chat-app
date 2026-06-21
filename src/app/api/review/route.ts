import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { buildReviewSystemPrompt } from '@/lib/prompts';
import type { ReviewReport, SceneAnalysis } from '@/lib/types';

/** 基于对话数据的本地复盘报告降级方案 */
function localReview(
  roundResults: Array<{
    angerLevel: number;
    angerDelta: number;
    hitPositivePoints: string[];
    hitNegativePoints: string[];
    changeReason: string;
  }>,
  messages: Array<{ role: string; content: string }>,
  initialAngerLevel: number,
  finalAngerLevel: number,
  analysis: SceneAnalysis
): ReviewReport {
  const angerImprovement = initialAngerLevel - finalAngerLevel;
  const angerImprovementPercent = Math.max(0, (angerImprovement / initialAngerLevel) * 100);
  const angerImprovementScore = Math.min(100, Math.round((angerImprovementPercent / 60) * 100));

  // 基于每轮数据简单计算沟通质量得分
  const totalPositive = roundResults.reduce((sum, r) => sum + r.hitPositivePoints.length, 0);
  const totalNegative = roundResults.reduce((sum, r) => sum + r.hitNegativePoints.length, 0);
  const positiveRatio = roundResults.length > 0
    ? totalPositive / (totalPositive + totalNegative + 1)
    : 0.5;
  const communicationQualityScore = Math.round(positiveRatio * 100);

  const finalScore = Math.round(angerImprovementScore * 0.6 + communicationQualityScore * 0.4);
  const result = finalScore >= 70 ? 'success' as const : finalScore >= 60 ? 'partial_success' as const : 'failure' as const;

  // 收集所有加分和扣分项
  const allPositivePoints = roundResults.flatMap((r) => r.hitPositivePoints);
  const allNegativePoints = roundResults.flatMap((r) => r.hitNegativePoints);

  // 生成转折点
  const turningPoints = roundResults
    .map((r, i) => {
      const isPositive = r.angerDelta < -10;
      const isNegative = r.angerDelta > 10;
      if (!isPositive && !isNegative) return null;

      const userMsg = messages.filter((m) => m.role === 'user')[i]?.content || '';

      return {
        round: i + 1,
        userMessage: userMsg,
        type: (isPositive ? 'positive' : 'negative') as 'positive' | 'negative',
        description: isPositive
          ? `第${i + 1}轮的回复让她的情绪有所缓和`
          : `第${i + 1}轮的回复让她的情绪变得更差`,
      };
    })
    .filter((tp): tp is NonNullable<typeof tp> => tp !== null);

  // 生成简评
  const strengths = allPositivePoints.length > 0
    ? [...new Set(allPositivePoints)].slice(0, 3).map((p) => `你在对话中展现了"${p}"的能力，这是一个好的沟通方式`)
    : ['完成了模拟练习，这本身就是一个好的开始'];

  const improvements = allNegativePoints.length > 0
    ? [...new Set(allNegativePoints)].slice(0, 3).map((p) => `对话中出现了"${p}"的行为，这可能会让对方情绪恶化`)
    : ['建议在回应时先关注对方感受，再解释事实'];

  const suggestions = result === 'failure'
    ? [
        '下次可以先回应对方的感受，比如"我理解你现在很失望"',
        '避免急着解释自己的理由，先承认你的行为造成的影响',
        '提出具体的补救行动，而不是空泛地承诺',
      ]
    : result === 'partial_success'
      ? [
          '你已经做对了一些事情，可以尝试更具体地承认对方感受',
          '补救行动可以更具体，让对方看到你的诚意',
        ]
      : ['你做得很棒！继续保持这种沟通方式'];

  // 简单的分维度评分
  const dimensionScores = [
    {
      dimension: 'emotion_recognition',
      label: '情绪识别',
      score: Math.min(100, Math.round(50 + positiveRatio * 40)),
      comment: allPositivePoints.includes('准确命名情绪')
        ? '你能够识别对方的真实情绪'
        : '可以尝试更准确地理解对方生气背后的真正原因',
    },
    {
      dimension: 'empathy_response',
      label: '共情回应',
      score: Math.min(100, Math.round(45 + positiveRatio * 45)),
      comment: allPositivePoints.includes('不急着辩解')
        ? '你先回应了感受再解释，这很好'
        : '建议先回应对方的感受，而不是急着解释事实',
    },
    {
      dimension: 'responsibility',
      label: '责任承担',
      score: Math.min(100, Math.round(40 + positiveRatio * 50)),
      comment: allNegativePoints.includes('推卸责任')
        ? '有些表达可能让对方觉得你在弱化自己的责任'
        : '你在承担责任方面做得不错',
    },
    {
      dimension: 'defense_control',
      label: '防御控制',
      score: Math.min(100, Math.round(55 + (1 - positiveRatio) * 30)),
      comment: allNegativePoints.includes('否认对方感受')
        ? '避免否定对方的感受，即使你觉得自己没错'
        : '你在控制防御性回应方面做得不错',
    },
    {
      dimension: 'specific_remedy',
      label: '具体补救',
      score: Math.min(100, Math.round(40 + positiveRatio * 50)),
      comment: allPositivePoints.includes('具体补救')
        ? '你提出了具体的补救方案'
        : '建议提出更具体、可执行的补救行动',
    },
    {
      dimension: 'trust_repair',
      label: '信任修复',
      score: Math.min(100, Math.round(35 + positiveRatio * 55)),
      comment: analysis.conflictType === 'trust'
        ? '信任类场景需要更注重透明度和边界意识'
        : '你在信任修复方面可以进一步练习',
    },
    {
      dimension: 'boundary_awareness',
      label: '边界意识',
      score: Math.min(100, Math.round(45 + positiveRatio * 45)),
      comment: allPositivePoints.includes('尊重边界')
        ? '你展现了良好的边界意识'
        : '在亲密关系中，理解对方的边界很重要',
    },
  ];

  return {
    result,
    finalScore,
    angerImprovementScore,
    communicationQualityScore,
    angerCurve: roundResults.map((r, i) => ({
      round: i + 1,
      angerLevel: r.angerLevel,
    })),
    dimensionScores,
    turningPoints,
    strengths,
    improvements,
    suggestions,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      sceneDescription: string;
      analysis: SceneAnalysis;
      messages: Array<{ role: string; content: string }>;
      roundResults: Array<{
        angerLevel: number;
        angerDelta: number;
        hitPositivePoints: string[];
        hitNegativePoints: string[];
        changeReason: string;
      }>;
      initialAngerLevel: number;
      finalAngerLevel: number;
    };

    const {
      sceneDescription,
      analysis,
      messages,
      roundResults,
      initialAngerLevel,
      finalAngerLevel,
    } = body;

    // 先尝试 LLM 生成复盘，失败则降级到本地
    try {
      const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
      const config = new Config();
      const client = new LLMClient(config, customHeaders);

      const systemPrompt = buildReviewSystemPrompt(
        sceneDescription,
        analysis,
        messages,
        roundResults,
        initialAngerLevel,
        finalAngerLevel
      );

      const llmMessages = [
        { role: 'system' as const, content: systemPrompt },
        {
          role: 'user' as const,
          content: '请基于以上完整对话记录生成复盘报告。',
        },
      ];

      const response = await client.invoke(llmMessages, {
        model: 'doubao-seed-2-0-pro-260215',
        temperature: 0.3,
      });

      let reviewData: Partial<ReviewReport>;
      try {
        const content = response.content.trim();
        const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
        const jsonStr = jsonMatch ? jsonMatch[1] : content;
        reviewData = JSON.parse(jsonStr) as Partial<ReviewReport>;
      } catch {
        reviewData = {};
      }

      // 计算生气程度改善得分
      const angerImprovement = initialAngerLevel - finalAngerLevel;
      const angerImprovementPercent = Math.max(0, (angerImprovement / initialAngerLevel) * 100);
      const angerImprovementScore = Math.min(100, Math.round((angerImprovementPercent / 60) * 100));
      const communicationQualityScore = reviewData.communicationQualityScore ?? 50;
      const finalScore = Math.round(angerImprovementScore * 0.6 + communicationQualityScore * 0.4);

      const result: ReviewReport = {
        result:
          finalScore >= 70
            ? 'success'
            : finalScore >= 60
              ? 'partial_success'
              : 'failure',
        finalScore,
        angerImprovementScore,
        communicationQualityScore,
        angerCurve: roundResults.map((r, i) => ({
          round: i + 1,
          angerLevel: r.angerLevel,
        })),
        dimensionScores: reviewData.dimensionScores ?? [
          {
            dimension: 'emotion_recognition',
            label: '情绪识别',
            score: 50,
            comment: '复盘生成异常，无法评估',
          },
        ],
        turningPoints: reviewData.turningPoints ?? [],
        strengths: reviewData.strengths ?? ['完成了模拟练习'],
        improvements: reviewData.improvements ?? ['复盘生成异常，建议重新练习'],
        suggestions: reviewData.suggestions ?? ['下次可以尝试先回应对方感受'],
      };

      return NextResponse.json({ review: result });
    } catch {
      // LLM 调用失败，降级到本地复盘
      const review = localReview(roundResults, messages, initialAngerLevel, finalAngerLevel, analysis);
      return NextResponse.json({ review });
    }
  } catch (error) {
    console.error('复盘生成失败:', error);
    return NextResponse.json(
      { error: '复盘生成失败，请重试' },
      { status: 500 }
    );
  }
}
