import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import {
  comparePassword,
  createToken,
  setSessionCookie,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      username: string;
      password: string;
    };

    const { username, password } = body;

    // Validate input
    if (!username || typeof username !== 'string') {
      return NextResponse.json(
        { error: '请输入用户名' },
        { status: 400 }
      );
    }
    if (!password || typeof password !== 'string') {
      return NextResponse.json(
        { error: '请输入密码' },
        { status: 400 }
      );
    }

    const trimmedUsername = username.trim();
    const client = getSupabaseClient();

    // Find user by username
    const { data: user, error: queryError } = await client
      .from('users')
      .select('id, username, password')
      .eq('username', trimmedUsername)
      .maybeSingle();

    if (queryError) {
      console.error('Query error:', queryError);
      return NextResponse.json(
        { error: '登录失败，请重试' },
        { status: 500 }
      );
    }

    if (!user) {
      return NextResponse.json(
        { error: '用户名或密码错误' },
        { status: 401 }
      );
    }

    // Verify password
    const isValid = await comparePassword(password, user.password);
    if (!isValid) {
      return NextResponse.json(
        { error: '用户名或密码错误' },
        { status: 401 }
      );
    }

    // Create session token and set cookie
    const token = createToken({
      userId: user.id,
      username: user.username,
    });

    const response = NextResponse.json({
      success: true,
      user: { id: user.id, username: user.username },
    });
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error('Login error:', err);
    return NextResponse.json(
      { error: '服务器错误，请重试' },
      { status: 500 }
    );
  }
}
