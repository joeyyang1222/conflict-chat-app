import { NextRequest, NextResponse } from 'next/server';
import { ASRClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

export async function POST(request: NextRequest) {
  try {
    const { audioData } = (await request.json()) as { audioData?: string };

    if (!audioData) {
      return NextResponse.json(
        { error: '请提供音频数据' },
        { status: 400 }
      );
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new ASRClient(config, customHeaders);

    const result = await client.recognize({
      uid: 'gf_sim_user',
      base64Data: audioData,
    });

    return NextResponse.json({ text: result.text });
  } catch (error) {
    console.error('ASR 识别失败:', error);
    return NextResponse.json(
      { error: '语音识别失败' },
      { status: 500 }
    );
  }
}
