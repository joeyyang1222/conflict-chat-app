import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';

export async function GET(request: NextRequest) {
  const user = getCurrentUser(request);
  if (!user) {
    return NextResponse.json(
      { user: null },
      { status: 200 }
    );
  }
  return NextResponse.json({
    user: { id: user.userId, username: user.username },
  });
}
