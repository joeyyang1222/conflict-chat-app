import { NextRequest, NextResponse } from 'next/server';
import { TTSClient, Config, HeaderUtils } from 'coze-coding-dev-sdk';

export async function POST(request: NextRequest) {
  try {
    const { text } = (await request.json()) as { text: string };

    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return NextResponse.json(
        { error: '请提供要合成的文本' },
        { status: 400 }
      );
    }

    const customHeaders = HeaderUtils.extractForwardHeaders(request.headers);
    const config = new Config();
    const client = new TTSClient(config, customHeaders);

    const response = await client.synthesize({
      uid: 'gf_sim_user',
      text: text.trim(),
      speaker: 'zh_female_meilinvyou_saturn_bigtts', // 迷人女友音色
      audioFormat: 'mp3',
      sampleRate: 24000,
    });

    return NextResponse.json({ audioUri: response.audioUri });
  } catch (error) {
    console.error('TTS 合成失败:', error);
    return NextResponse.json(
      { error: '语音合成失败' },
      { status: 500 }
    );
  }
}
