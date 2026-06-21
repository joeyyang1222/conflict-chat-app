import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseClient } from '@/storage/database/supabase-client';
import {
  hashPassword,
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
    if (!username || typeof username !== 'string' || username.trim().length < 2) {
      return NextResponse.json(
        { error: '用户名至少需要 2 个字符' },
        { status: 400 }
      );
    }
    if (!password || typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { error: '密码至少需要 6 个字符' },
        { status: 400 }
      );
    }

    const trimmedUsername = username.trim();
    const client = getSupabaseClient();

    // Check if username already exists
    const { data: existing, error: queryError } = await client
      .from('users')
      .select('id')
      .eq('username', trimmedUsername)
      .maybeSingle();

    if (queryError) {
      console.error('Query error:', queryError);
      return NextResponse.json(
        { error: '注册失败，请重试' },
        { status: 500 }
      );
    }

    if (existing) {
      return NextResponse.json(
        { error: '用户名已被注册' },
        { status: 409 }
      );
    }

    // Hash password and insert user
    const hashedPassword = await hashPassword(password);
    const { data: newUser, error: insertError } = await client
      .from('users')
      .insert({
        username: trimmedUsername,
        password: hashedPassword,
      })
      .select('id, username')
      .single();

    if (insertError) {
      // 23505 = unique constraint violation (username already exists)
      if (insertError.code === '23505') {
        return NextResponse.json(
          { error: '用户名已被注册' },
          { status: 409 }
        );
      }
      console.error('Insert error:', insertError);
      return NextResponse.json(
        { error: '注册失败，请重试' },
        { status: 500 }
      );
    }

    // Create session token and set cookie
    const token = createToken({
      userId: newUser.id,
      username: newUser.username,
    });

    const response = NextResponse.json({
      success: true,
      user: { id: newUser.id, username: newUser.username },
    });
    setSessionCookie(response, token);
    return response;
  } catch (err) {
    console.error('Register error:', err);
    return NextResponse.json(
      { error: '服务器错误，请重试' },
      { status: 500 }
    );
  }
}
