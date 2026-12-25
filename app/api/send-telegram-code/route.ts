import { NextRequest, NextResponse } from 'next/server';

const TELEGRAM_BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_API = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}`;

export async function POST(request: NextRequest) {
  if (request.method !== 'POST') {
    return NextResponse.json({ error: 'Method not allowed' }, { status: 405 });
  }

  try {
    const body = await request.json();
    const rawTelegramId = body.telegramId;
    const telegramId = typeof rawTelegramId === 'string' ? rawTelegramId.trim() : String(rawTelegramId ?? '');
    const code = body.code;

    if (!telegramId || !code) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    if (!/^-?\d+$/.test(telegramId)) {
      return NextResponse.json(
        { error: 'Invalid telegram chat id', telegram_error: 'chat_id должен быть числом' },
        { status: 400 }
      );
    }

    const message = `Ваш временный пароль для входа: ${code}\nПароль действителен до 13:00 следующего дня.`;

    const response = await fetch(`${TELEGRAM_API}/sendMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: telegramId,
        text: message,
      }),
      cache: 'no-store'
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      console.error('Telegram API error:', errorData);
      return NextResponse.json(
        {
          error: 'Failed to send verification code',
          telegram_error: errorData?.description || 'Неизвестная ошибка Telegram API'
        },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error sending Telegram message:', error);
    return NextResponse.json(
      { error: 'Failed to send verification code' },
      { status: 500 }
    );
  }
}
