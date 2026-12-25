"use client";

import { useState, useEffect, useCallback } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Users, Loader2, RotateCw, ShieldOff } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { User } from '@/types';

interface UsersDialogProps {
  currentUser: User | null;
}

export function UsersDialog({ currentUser }: UsersDialogProps) {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [editedUserId, setEditedUserId] = useState<string | null>(null);
  const [telegramInput, setTelegramInput] = useState('');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [resettingId, setResettingId] = useState<string | null>(null);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('role', 'user')
        .order('created_at', { ascending: false });

      if (error) throw error;
      setUsers(data || []);
    } catch (error) {
      console.error('Error fetching users:', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Обновляем данные КАЖДЫЙ раз при открытии окна —
    // защита от перезаписи актуальных данных устаревшим кэшем
    if (open) {
      fetchUsers();
    }
  }, [open, fetchUsers]);

  const startEdit = (user: User) => {
    setEditedUserId(user.id);
    setTelegramInput(user.telegram_id || '');
    setSaveError(null);
  };

  const cancelEdit = () => {
    setEditedUserId(null);
    setTelegramInput('');
    setSaveError(null);
  };

  const handleSave = async () => {
    if (!editedUserId) return;

    const raw = telegramInput.trim();
    if (raw && !/^-?\d+$/.test(raw)) {
      setSaveError(
        'Telegram ID должен быть числом (например, 5466256675). Пользователь должен написать боту команду /start, иначе бот не сможет отправлять ему пароли.'
      );
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      const { error } = await supabase
        .from('users')
        .update({ telegram_id: raw || null })
        .eq('id', editedUserId);

      if (error) throw error;

      const editedUser = users.find((u) => u.id === editedUserId);
      const changed = (editedUser?.telegram_id || '') !== raw;
      if (changed) {
        await supabase.from('logs').insert({
          user_id: currentUser?.id ?? null,
          action: 'Изменение пользователя',
          details: `Администратор ${currentUser?.username || '—'} изменил Telegram ID пользователя ${editedUser?.username || editedUserId} (было: ${editedUser?.telegram_id || 'не указан'}, стало: ${raw || 'не указан'})`,
          timestamp: new Date().toISOString(),
        });
      }

      await fetchUsers();
      cancelEdit();
    } catch (error) {
      console.error('Error updating user:', error);
      setSaveError('Не удалось сохранить изменения. Попробуйте ещё раз.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetAccess = async (user: User) => {
    if (
      !window.confirm(
        `Сбросить доступ для ${user.username || user.id}? Активный пароль и привязка устройства будут удалены — пользователь сможет сразу запросить новый пароль в Telegram.`
      )
    ) {
      return;
    }

    setResettingId(user.id);
    try {
      const { error } = await supabase
        .from('users')
        .update({
          daily_password: null,
          password_expires_at: null,
          password_requested_at: null,
          device_id: null,
        })
        .eq('id', user.id);

      if (error) throw error;

      await supabase.from('logs').insert({
        user_id: currentUser?.id ?? null,
        action: 'Сброс доступа',
        details: `Администратор ${currentUser?.username || '—'} сбросил пароль и привязку устройства пользователя ${user.username || user.id}`,
        timestamp: new Date().toISOString(),
      });

      await fetchUsers();
    } catch (error) {
      console.error('Error resetting user access:', error);
    } finally {
      setResettingId(null);
    }
  };

  const formatDate = (date: string | undefined | null) => {
    if (!date) return 'Не указано';
    return new Date(date).toLocaleString('ru-RU', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="gap-2 text-base">
          <Users className="w-4 h-4" />
          Пользователи
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[85vh] sm:max-h-[90vh] flex flex-col overflow-hidden p-4 sm:p-6 gap-0">
        <DialogHeader className="pb-3 border-b shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div>
              <DialogTitle className="text-base sm:text-lg">Управление пользователями</DialogTitle>
              <DialogDescription className="text-sm text-gray-500">
                Редактируется только Telegram ID. Пароли и привязки устройств меняются кнопкой «Сбросить доступ».
              </DialogDescription>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 text-gray-500 hover:text-gray-900 shrink-0"
              onClick={fetchUsers}
              disabled={loading}
              title="Обновить список"
            >
              <RotateCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1 sm:pr-2 my-3">
          {loading && users.length === 0 ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <div className="space-y-4">
              {users.map((user) => {
                const isEditing = editedUserId === user.id;
                return (
                  <div
                    key={user.id}
                    className="p-4 bg-gray-50 rounded-lg space-y-3 hover:bg-gray-100 transition-colors"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div className="space-y-1">
                        <h3 className="font-medium text-base">
                          Пользователь: {user.username || user.id}
                        </h3>
                        <p className="text-sm text-gray-500">Создан: {formatDate(user.created_at)}</p>
                      </div>
                      <div className="flex flex-wrap gap-2 justify-end">
                        {isEditing ? (
                          <>
                            <Button size="sm" onClick={handleSave} disabled={saving} className="text-base">
                              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Сохранить'}
                            </Button>
                            <Button size="sm" variant="outline" onClick={cancelEdit} className="text-base">
                              Отмена
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => startEdit(user)}
                              className="text-base"
                            >
                              Редактировать
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleResetAccess(user)}
                              disabled={resettingId === user.id}
                              title="Удалить активный пароль и привязку устройства"
                              className="text-base gap-1"
                            >
                              {resettingId === user.id ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <ShieldOff className="h-4 w-4 text-rose-600" />
                              )}
                              Сбросить доступ
                            </Button>
                          </>
                        )}
                      </div>
                    </div>

                    {isEditing && saveError && (
                      <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded p-2">
                        {saveError}
                      </p>
                    )}

                    <div className="grid gap-3 text-base">
                      <div className="grid grid-cols-2 gap-2 items-center">
                        <span className="text-base text-gray-500">Telegram ID:</span>
                        {isEditing ? (
                          <Input
                            value={telegramInput}
                            onChange={(e) => setTelegramInput(e.target.value)}
                            placeholder="Например, 5466256675"
                            inputMode="numeric"
                            className="h-8 text-base"
                          />
                        ) : (
                          <span className="text-base">{user.telegram_id || 'Не указан'}</span>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <span className="text-base text-gray-500">Временный пароль:</span>
                        <span className="text-base">
                          {user.daily_password ? 'Установлен' : 'Не установлен'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <span className="text-base text-gray-500">ID устройства:</span>
                        <span className="text-base">
                          {user.device_id ? `${user.device_id.slice(0, 8)}…` : 'Не привязано'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <span className="text-base text-gray-500">Время получения пароля:</span>
                        <span className="text-base">{formatDate(user.password_requested_at)}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <span className="text-base text-gray-500">Срок действия пароля:</span>
                        <span className="text-base">{formatDate(user.password_expires_at)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
