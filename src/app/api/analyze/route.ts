import { NextRequest, NextResponse } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { buildAnalyzeSystemPrompt } from '@/lib/prompts';
import type { SceneAnalysis } from '@/lib/types';

/** 基于关键词的本地场景分析降级方案 */
function localAnalyze(description: string): SceneAnalysis {
  const text = description.toLowerCase();

  // 冲突类型判断
  let conflictType: SceneAnalysis['conflictType'] = 'custom';
  let conflictLabel = '自定义场景';
  let severity: SceneAnalysis['severity'] = 'medium';
  let initialAngerLevel = 60;
  let trainingFocus = ['情绪识别', '共情回应', '责任承担'];
  let scoringWeights: Record<string, number> = {
    情绪识别: 25,
    共情回应: 25,
    责任承担: 20,
    具体补救: 20,
    长期改进: 10,
  };

  // 忽视感类关键词
  if (
    text.includes('礼物') ||
    text.includes('纪念日') ||
    text.includes('生日') ||
    text.includes('忘记') ||
    text.includes('忘了')
  ) {
    conflictType = 'neglect';
    conflictLabel = '重要日子没准备礼物';
    severity = 'medium';
    initialAngerLevel = 65;
    trainingFocus = ['情绪识别', '共情回应', '责任承担', '具体补救'];
    scoringWeights = {
      情绪识别: 25,
      共情回应: 25,
      责任承担: 20,
      具体补救: 20,
      长期改进: 10,
    };
  } else if (
    text.includes('手机') ||
    text.includes('玩') ||
    text.includes('冷落') ||
    text.includes('忽视')
  ) {
    conflictType = 'neglect';
    conflictLabel = '约会总玩手机';
    severity = 'medium';
    initialAngerLevel = 60;
    trainingFocus = ['情绪识别', '共情回应', '行为停止', '后续约定'];
    scoringWeights = {
      情绪识别: 20,
      共情回应: 20,
      行为停止: 25,
      责任承担: 15,
      后续约定: 20,
    };
  }
  // 信任受损类关键词
  else if (
    text.includes('答应') ||
    text.includes('承诺') ||
    text.includes('没做到') ||
    text.includes('失约')
  ) {
    conflictType = 'trust';
    conflictLabel = '答应的事没做到';
    severity = 'medium';
    initialAngerLevel = 65;
    trainingFocus = ['责任承担', '影响理解', '防御控制', '具体补救'];
    scoringWeights = {
      责任承担: 25,
      影响理解: 20,
      防御控制: 20,
      具体补救: 20,
      信任重建: 15,
    };
  } else if (
    text.includes('异性') ||
    text.includes('聊天') ||
    text.includes('暧昧') ||
    text.includes('隐瞒')
  ) {
    conflictType = 'trust';
    conflictLabel = '被发现和异性聊天';
    severity = 'high';
    initialAngerLevel = 75;
    trainingFocus = ['情绪承认', '事实澄清', '边界意识', '信任修复'];
    scoringWeights = {
      情绪承认: 20,
      事实澄清: 20,
      防御控制: 20,
      边界意识: 20,
      信任修复: 20,
    };
  }

  // 严重程度调整
  if (text.includes('多次') || text.includes('一直') || text.includes('总是') || text.includes('每次')) {
    severity = 'high';
    initialAngerLevel = Math.min(85, initialAngerLevel + 10);
  }
  if (text.includes('一点') || text.includes('偶尔') || text.includes('稍微')) {
    severity = 'low';
    initialAngerLevel = Math.max(40, initialAngerLevel - 15);
  }

  // 操控目标检测
  const isManipulativeGoal =
    text.includes('让她闭嘴') ||
    text.includes('让她内疚') ||
    text.includes('让她别追问') ||
    text.includes('让她原谅') ||
    text.includes('哄过去') ||
    text.includes('她的问题');

  const manipulativeSuggestion = isManipulativeGoal
    ? '这个练习不支持让对方停止表达、产生内疚或被迫原谅的目标。你可以改成练习：如何说明事实、回应她的不安、承担自己的责任。'
    : undefined;

  // 描述是否过于模糊
  const needsClarification =
    description.trim().length < 10 ||
    text === '她生气了' ||
    text === '我不知道怎么办' ||
    text === '她不开心';

  return {
    conflictType,
    conflictLabel,
    severity,
    initialAngerLevel,
    trainingFocus,
    scoringWeights,
    needsClarification,
    clarificationQuestion: needsClarification
      ? '她大概是因为什么生气？比如被忽视、信任受损、承诺没做到，还是其他原因？'
      : undefined,
    isUnsafeInput: false,
    isManipulativeGoal,
    manipulativeSuggestion,
  };
}

export async function POST(request: NextRequest) {
  try {
    const { description } = (await request.json()) as { description: string };

    if (!description || typeof description !== 'string' || description.trim().length === 0) {
      return NextResponse.json(
        { error: '请输入场景描述' },
        { status: 400 }
      );
    }

    // 先尝试 LLM 分析，失败则降级到本地分析
    try {
      const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
      const config = new Config();
      const client = new LLMClient(config, customHeaders);

      const systemPrompt = buildAnalyzeSystemPrompt();
      const messages = [
        { role: 'system' as const, content: systemPrompt },
        {
          role: 'user' as const,
          content: `请分析以下场景描述：\n\n${description.trim()}`,
        },
      ];

      const response = await client.invoke(messages, {
        model: 'doubao-seed-2-0-pro-260215',
        temperature: 0.3,
      });

      // 解析模型返回的 JSON
      try {
        const content = response.content.trim();
        const jsonMatch = content.match(/```json\s*([\s\S]*?)\s*```/);
        const jsonStr = jsonMatch ? jsonMatch[1] : content;
        const analysis = JSON.parse(jsonStr) as SceneAnalysis;
        return NextResponse.json({ analysis });
      } catch {
        // JSON 解析失败，降级到本地分析
        const analysis = localAnalyze(description);
        return NextResponse.json({ analysis });
      }
    } catch {
      // LLM 调用失败，降级到本地分析
      const analysis = localAnalyze(description);
      return NextResponse.json({ analysis });
    }
  } catch (error) {
    console.error('场景分析失败:', error);
    return NextResponse.json(
      { error: '场景分析失败，请重试' },
      { status: 500 }
    );
  }
}
