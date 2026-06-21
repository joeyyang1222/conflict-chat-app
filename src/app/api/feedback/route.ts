import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const feedback = (await request.json()) as {
      helpfulScore?: number;
      wouldPracticeAgain?: string;
      realismScore?: number;
      reviewUsefulScore?: number;
      improvementSuggestion?: string;
    };

    // MVP 第一版只记录日志，不做持久化存储
    console.log('收到匿名反馈:', JSON.stringify(feedback));

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('反馈提交失败:', error);
    return NextResponse.json(
      { error: '反馈提交失败' },
      { status: 500 }
    );
  }
}
