import { Button, Dialog, Glass, Input, SegmentedControl, Switch } from 'glisse';
import React, { useState } from 'react';
import { Shield, TrendingUp, DollarSign, Wallet, Send, RefreshCw, AlertTriangle } from 'lucide-react';
import { ru } from '../i18n/ru';
import { User } from '../types';

interface AdminProps {
  currentUser: User | null;
  haptic: (style: 'light' | 'medium' | 'heavy') => void;
}

const adminSections = [
  { value: 'stats', label: ru.admin.dashboard },
  { value: 'orders', label: ru.admin.orders },
  { value: 'settings', label: ru.admin.settings },
  { value: 'broadcast', label: ru.admin.broadcast },
] as const;

export const Admin: React.FC<AdminProps> = ({ currentUser, haptic }) => {
  const [activeTab, setActiveTab] = useState<'stats' | 'orders' | 'broadcast' | 'settings'>('stats');
  const [notice, setNotice] = useState<string | null>(null);
  const [broadcastText, setBroadcastText] = useState<string>('');
  const [broadcasting, setBroadcasting] = useState<boolean>(false);
  const [maintenance, setMaintenance] = useState<boolean>(false);
  const [marginStars, setMarginStars] = useState<number>(15);
  const [marginPremium, setMarginPremium] = useState<number>(18);

  if (!currentUser?.is_admin) {
    return (
      <Glass className="p-8 rounded-2xl text-center sterling-glass-card" variant="regular">
        <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
        <h3 className="text-lg font-bold">Доступ ограничен</h3>
        <p className="text-xs text-slate-400 mt-1">
          Этот раздел доступен только администраторам магазина.
        </p>
      </Glass>
    );
  }

  const handleSendBroadcast = async () => {
    if (!broadcastText.trim()) return;
    haptic('heavy');
    setBroadcasting(true);
    // Simulated broadcast trigger
    setTimeout(() => {
      setBroadcasting(false);
      setBroadcastText('');
      setNotice('Рассылка успешно запущена с лимитом 25 сообщений/сек!');
    }, 1000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold flex items-center space-x-2">
          <Shield className="w-5 h-5 text-red-500" />
          <span>{ru.admin.title}</span>
        </h2>
      </div>

      <SegmentedControl
        aria-label={ru.admin.title}
        className="sterling-segments sterling-segments--four"
        items={[...adminSections]}
        value={activeTab}
        onValueChange={(value) => {
          const tab = adminSections.find((section) => section.value === value);
          if (tab) setActiveTab(tab.value);
        }}
      />

      {/* Stats Tab */}
      {activeTab === 'stats' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Glass className="p-4 rounded-2xl sterling-glass-card" variant="regular">
              <div className="flex items-center space-x-2 text-slate-400 text-xs mb-1">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                <span>{ru.admin.revenue}</span>
              </div>
              <span className="text-xl font-extrabold text-emerald-400">148 500 ₽</span>
            </Glass>

            <Glass className="p-4 rounded-2xl sterling-glass-card" variant="regular">
              <div className="flex items-center space-x-2 text-slate-400 text-xs mb-1">
                <TrendingUp className="w-4 h-4 text-blue-400" />
                <span>{ru.admin.profit}</span>
              </div>
              <span className="text-xl font-extrabold text-blue-400">22 275 ₽</span>
            </Glass>

            <Glass className="p-4 rounded-2xl sterling-glass-card" variant="regular">
              <div className="flex items-center space-x-2 text-slate-400 text-xs mb-1">
                <Wallet className="w-4 h-4 text-amber-400" />
                <span>{ru.admin.tonBalance}</span>
              </div>
              <span className="text-xl font-extrabold text-amber-400">42.85 TON</span>
            </Glass>

            <Glass className="p-4 rounded-2xl sterling-glass-card" variant="regular">
              <div className="flex items-center space-x-2 text-slate-400 text-xs mb-1">
                <RefreshCw className="w-4 h-4 text-purple-400" />
                <span>Всего заказов</span>
              </div>
              <span className="text-xl font-extrabold text-purple-400">312 шт.</span>
            </Glass>
          </div>
        </div>
      )}

      {/* Settings Tab */}
      {activeTab === 'settings' && (
        <Glass className="p-5 rounded-2xl sterling-glass-card space-y-4 text-xs" variant="regular">
          <div>
            <label htmlFor="margin-stars" className="font-semibold text-slate-300 block mb-1">Наценка на Stars (%)</label>
            <Input
              id="margin-stars"
              type="number"
              value={String(marginStars)}
              onValueChange={(value) => setMarginStars(Number(value))}
              className="w-full"
            />
          </div>

          <div>
            <label htmlFor="margin-premium" className="font-semibold text-slate-300 block mb-1">Наценка на Premium (%)</label>
            <Input
              id="margin-premium"
              type="number"
              value={String(marginPremium)}
              onValueChange={(value) => setMarginPremium(Number(value))}
              className="w-full"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-slate-700/50">
            <div>
              <span className="font-bold block text-sm">{ru.admin.maintenance}</span>
              <span className="text-slate-400 text-[11px]">Блокирует создание новых заказов</span>
            </div>
            <Switch
              aria-label={ru.admin.maintenance}
              checked={maintenance}
              onCheckedChange={setMaintenance}
            />
          </div>

          <Button
            onClick={() => {
              haptic('medium');
              setNotice('Настройки сохранены!');
            }}
            variant="filled" size="lg" className="w-full"
          >
            {ru.admin.save}
          </Button>
        </Glass>
      )}

      {/* Broadcast Tab */}
      {activeTab === 'broadcast' && (
        <Glass className="p-5 rounded-2xl sterling-glass-card space-y-3 text-xs" variant="regular">
          <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-blue-300 text-[11px]">
            ⚡ Рассылка отправляется через aiogram фоновым пулом с автоматическим ограничением скорости (макс. 25 сообщ./сек) во избежание Telegram FloodWait.
          </div>

          <textarea
            rows={5}
            placeholder="Текст рассылки для всех пользователей (поддерживает Markdown/HTML)..."
            value={broadcastText}
            onChange={(e) => setBroadcastText(e.target.value)}
            aria-label="Текст рассылки"
            className="sterling-glass-textarea"
          />

          <Button
            onClick={handleSendBroadcast}
            disabled={!broadcastText.trim()}
            loading={broadcasting}
            icon={<Send aria-hidden="true" />}
            variant="filled" size="lg" className="w-full"
          >
            <span>{broadcasting ? 'Отправка...' : 'Запустить рассылку'}</span>
          </Button>
        </Glass>
      )}
      <Dialog
        open={notice !== null}
        onOpenChange={(open) => { if (!open) setNotice(null); }}
        title={notice}
        actions={<Button variant="filled" onClick={() => setNotice(null)}>ОК</Button>}
      />
    </div>
  );
};
