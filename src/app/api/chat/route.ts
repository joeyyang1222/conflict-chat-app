import { NextRequest } from 'next/server';
import { LLMClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';
import { buildChatSystemPrompt } from '@/lib/prompts';
import type { SceneAnalysis, RoundResult } from '@/lib/types';

/** 本地对话降级：当 LLM 不可用时，基于关键词生成回复 */
function localChatReply(
  userMessage: string,
  currentAngerLevel: number,
  currentRound: number,
  analysis: SceneAnalysis
): RoundResult {
  const msg = userMessage.toLowerCase();
  let angerDelta = 0;
  let agentReply = '...';
  const hitPositivePoints: string[] = [];
  const hitNegativePoints: string[] = [];
  let changeReason = '';

  // 检测踩雷行为
  if (msg.includes('想太多') || msg.includes('你太敏感') || msg.includes('不至于')) {
    angerDelta = 20;
    hitNegativePoints.push('否认对方感受');
    agentReply = '我想太多？你知不知道你这么说让我有多难受？';
    changeReason = '用户否定了对方的感受';
  } else if (msg.includes('你自己不也') || msg.includes('你也一样')) {
    angerDelta = 25;
    hitNegativePoints.push('反向指责');
    agentReply = '现在是在说我的问题吗？你就是这样回避自己的责任的？';
    changeReason = '用户反向指责对方';
  } else if (msg.includes('太忙') || msg.includes('没时间') || msg.includes('没办法')) {
    angerDelta = 15;
    hitNegativePoints.push('推卸责任');
    agentReply = '你总是很忙，忙到连我都可以忽略是吗？';
    changeReason = '用户用忙碌推卸责任';
  } else if (msg.includes('行行行') || msg.includes('我错了行吧') || msg.includes('好了好了')) {
    angerDelta = 20;
    hitNegativePoints.push('敷衍道歉');
    agentReply = '你这种态度是在道歉吗？我觉得你根本就不觉得自己有错。';
    changeReason = '用户的道歉敷衍了事';
  } else if (msg.includes('别闹') || msg.includes('差不多') || msg.includes('至于吗')) {
    angerDelta = 25;
    hitNegativePoints.push('情绪压制');
    agentReply = '别闹？你觉得我是在闹？你根本就不在意我的感受。';
    changeReason = '用户试图压制对方的情绪表达';
  } else if (msg.includes('都道歉了') || msg.includes('还想怎样') || msg.includes('够了')) {
    angerDelta = 20;
    hitNegativePoints.push('要求立刻原谅');
    agentReply = '你道歉了我就必须原谅你？你有没有想过我的感受？';
    changeReason = '用户要求对方立刻原谅';
  }
  // 检测有效沟通
  else if (msg.includes('理解') || msg.includes('知道你') || msg.includes('感受') || msg.includes('失望')) {
    angerDelta = -10;
    hitPositivePoints.push('共情回应');
    agentReply = '你终于说到了点子上...但你理解是一回事，我需要看到你真的在意。';
    changeReason = '用户尝试理解对方感受';
  } else if (msg.includes('我的错') || msg.includes('是我没') || msg.includes('我承认') || msg.includes('对不起')) {
    angerDelta = -8;
    hitPositivePoints.push('责任承担');
    agentReply = '你说对不起...但你是不是真的觉得自己做错了，还是只是想让我消气？';
    changeReason = '用户承认了错误，但诚意有待验证';
  } else if (msg.includes('以后') && (msg.includes('会') || msg.includes('一定') || msg.includes('保证'))) {
    if (msg.includes('什么都听') || msg.includes('随便你')) {
      angerDelta = 5;
      hitNegativePoints.push('讨好式过度承诺');
      agentReply = '你这样说我觉得你只是在敷衍我，根本不是认真的。';
      changeReason = '用户做出不现实的过度承诺';
    } else {
      angerDelta = -5;
      hitPositivePoints.push('可验证改变');
      agentReply = '你说以后会改...但上次你也这么说的。这次我需要看到实际行动。';
      changeReason = '用户提出了未来改进的承诺';
    }
  } else if (msg.includes('补') || msg.includes('弥补') || msg.includes('做')) {
    angerDelta = -8;
    hitPositivePoints.push('具体补救');
    agentReply = '嗯...你说要补救，具体打算怎么做？我希望你是认真的。';
    changeReason = '用户提出了补救意愿';
  }
  // 默认回复
  else {
    if (currentAngerLevel >= 70) {
      angerDelta = 3;
      agentReply = '你到底想说什么？我觉得你没有真的在听我说话。';
    } else if (currentAngerLevel >= 50) {
      angerDelta = -2;
      agentReply = '嗯...继续说，我在听。';
    } else {
      angerDelta = -3;
      agentReply = '你说的我能听进去一些了，但我还是有些不安...';
    }
    changeReason = '用户的回复较为中性';
  }

  // 变化上限限制
  angerDelta = Math.max(-20, Math.min(40, angerDelta));
  const newAngerLevel = Math.max(0, Math.min(100, currentAngerLevel + angerDelta));

  // 生成自然语言提示
  let changeHint = '';
  if (angerDelta <= -10) {
    changeHint = '她的情绪缓和了一些，似乎愿意继续听你说。';
  } else if (angerDelta < 0) {
    changeHint = '她的情绪稍微缓和了一些。';
  } else if (angerDelta === 0) {
    changeHint = '她的表情没有什么变化。';
  } else if (angerDelta <= 10) {
    changeHint = '她似乎更不满了。';
  } else if (angerDelta <= 20) {
    changeHint = '她明显更生气了。';
  } else {
    changeHint = '她非常愤怒，几乎不想再说话了。';
  }

  // 检查结束条件
  const isSuccessConditionMet = newAngerLevel <= Math.round(analysis.initialAngerLevel * 0.4);
  const isFailureConditionMet = newAngerLevel > 100;
  const shouldEnd = isSuccessConditionMet || isFailureConditionMet || currentRound >= 10;

  return {
    agent_reply: agentReply,
    anger_level: newAngerLevel,
    anger_delta: angerDelta,
    change_hint: changeHint,
    change_reason: changeReason,
    hit_positive_points: hitPositivePoints,
    hit_negative_points: hitNegativePoints,
    is_success_condition_met: isSuccessConditionMet,
    is_failure_condition_met: isFailureConditionMet,
    should_end: shouldEnd,
  };
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      sceneDescription: string;
      analysis: SceneAnalysis;
      currentAngerLevel: number;
      currentRound: number;
      userMessage: string;
      previousRounds: Array<{ user: string; agent: string; angerLevel: number }>;
    };

    const {
      sceneDescription,
      analysis,
      currentAngerLevel,
      currentRound,
      userMessage,
      previousRounds,
    } = body;

    if (!userMessage || typeof userMessage !== 'string' || userMessage.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: '请输入回复内容' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // 先尝试 LLM 流式输出，失败则降级到本地
    try {
      const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
      const config = new Config();
      const client = new LLMClient(config, customHeaders);

      const systemPrompt = buildChatSystemPrompt(
        sceneDescription,
        analysis,
        currentAngerLevel,
        currentRound,
        10,
        previousRounds
      );

      const messages = [
        { role: 'system' as const, content: systemPrompt },
        {
          role: 'user' as const,
          content: `用户说：${userMessage.trim()}`,
        },
      ];

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          try {
            const llmStream = client.stream(messages, {
              model: 'doubao-seed-2-0-pro-260215',
              temperature: 0.7,
            });

            let fullContent = '';

            for await (const chunk of llmStream) {
              if (chunk.content) {
                const text = chunk.content.toString();
                fullContent += text;
                controller.enqueue(
                  encoder.encode(`data: ${JSON.stringify({ type: 'text', content: text })}\n\n`)
                );
              }
            }

            // 流结束后，解析完整内容为结构化数据
            let roundResult: RoundResult;
            try {
              const jsonMatch = fullContent.match(/```json\s*([\s\S]*?)\s*```/);
              const jsonStr = jsonMatch ? jsonMatch[1] : fullContent;
              roundResult = JSON.parse(jsonStr) as RoundResult;
            } catch {
              roundResult = {
                agent_reply: fullContent.replace(/```json[\s\S]*?```/g, '').trim() || '...',
                anger_level: currentAngerLevel,
                anger_delta: 0,
                change_hint: '她没有说话。',
                change_reason: '模型返回格式异常',
                hit_positive_points: [],
                hit_negative_points: [],
                is_success_condition_met: false,
                is_failure_condition_met: false,
                should_end: currentRound >= 10,
              };
            }

            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: 'result', data: roundResult })}\n\n`)
            );
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          } catch (streamError) {
            // LLM 流式失败，降级到本地生成
            const fallbackResult = localChatReply(userMessage, currentAngerLevel, currentRound, analysis);
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: 'text', content: fallbackResult.agent_reply })}\n\n`)
            );
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: 'result', data: fallbackResult })}\n\n`)
            );
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          }
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    } catch {
      // LLM 初始化失败，降级到本地生成（非流式）
      const fallbackResult = localChatReply(userMessage, currentAngerLevel, currentRound, analysis);

      const encoder = new TextEncoder();
      const localStream = new ReadableStream({
        start(controller) {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'text', content: fallbackResult.agent_reply })}\n\n`)
          );
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify({ type: 'result', data: fallbackResult })}\n\n`)
          );
          controller.enqueue(encoder.encode('data: [DONE]\n\n'));
          controller.close();
        },
      });

      return new Response(localStream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        },
      });
    }
  } catch (error) {
    console.error('对话接口错误:', error);
    return new Response(
      JSON.stringify({ error: '对话服务暂时不可用，请稍后重试' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
