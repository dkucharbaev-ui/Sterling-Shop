import { PrismButton } from '../glass/PrismButton';
import { useState, useEffect, type ReactNode } from 'react';
import { Glass, Button, SegmentedControl } from 'glisse';
import { Shield, UserRound } from 'lucide-react';
import type { TelegramProfile } from '../hooks/useTelegram';

import { api, type ProfileOverview } from '../api/client';

interface ProfileProps {
  account: TelegramProfile | null;
  authenticated: boolean;
  openLink: (url: string) => void;
  orders: ReactNode;
  support: ReactNode;
  onAdmin?: () => void;
}

export function ProfileAvatar({ account }: { account: TelegramProfile | null }) {
  const [failedPhoto, setFailedPhoto] = useState<string>();
  const photo = account?.photo_url;
  if (photo?.startsWith('https://') && photo !== failedPhoto) {
    return <img src={photo} alt="" referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)} />;
  }
  const initials = [account?.first_name, account?.last_name].map(part => part?.trim()[0]).join('');
  return initials ? <span aria-hidden="true">{initials}</span> : <UserRound aria-hidden="true" />;
}

export function Profile({ account, authenticated, openLink, orders, support, onAdmin }: ProfileProps) {
  const [section, setSection] = useState<'orders' | 'support'>('orders');
  const [overview, setOverview] = useState<ProfileOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setOverview(null);
    setFailed(false);
    if (authenticated) api.getProfileOverview().then(data => {
      if (active) setOverview(data);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [account?.id, authenticated, attempt]);

  const name = [account?.first_name, account?.last_name].filter(Boolean).join(' ');

  return (
    <div className="space-y-5">
      <h1 className="text-xl font-bold">Профиль</h1>
      <Glass className="sterling-purchase-surface sterling-profile-card">
        <div className="sterling-profile-card__avatar">
          <ProfileAvatar account={account} />
        </div>
        <div className="min-w-0">
          <h2 className="break-words text-lg font-bold">{name || 'Гость'}</h2>
          {account?.username && <p className="break-words text-sm text-neutral-200">@{account.username}</p>}
          {account ? (
            <p className="mt-1 text-xs text-neutral-300">
              Telegram ID {account.id}{account.is_premium && ' · Premium'}
            </p>
          ) : (
            <p className="mt-1 text-xs text-neutral-300">Открой Mini App в Telegram, чтобы увидеть свой аккаунт.</p>
          )}
        </div>
      </Glass>

      <Glass className="sterling-purchase-surface p-5">
        <h2 className="font-semibold">Мои покупки</h2>
        <dl className="mt-4 grid grid-cols-2 gap-y-4 gap-x-3">
          {([
            ['orders', 'Всего заказов'], ['stars', 'Куплено звёзд'],
            ['premium', 'Подписок Premium'], ['vpn_days', 'Дней подписки VPN'],
          ] as const).map(([key, label]) => (
            <div key={key} className="flex flex-col-reverse gap-1">
              <dt className="text-xs text-neutral-300">{label}</dt>
              <dd className="text-2xl font-semibold tabular-nums">{overview?.[key].toLocaleString('ru-RU') ?? '—'}</dd>
            </div>
          ))}
        </dl>
        {failed && <Button className="mt-3" onClick={() => setAttempt(v => v + 1)}>Обновить статистику</Button>}
      </Glass>

      <Glass className="sterling-purchase-surface p-5 space-y-3">
        <h2 className="font-semibold">Пригласить друзей</h2>
        <p className="text-sm text-neutral-300">{overview
          ? `По твоей ссылке зарегистрировались: ${overview.invited}`
          : 'Приглашения учитываются при первой регистрации в магазине.'}</p>
        <PrismButton disabled={!overview} onClick={() => {
          if (overview) openLink('https://t.me/share/url?' + new URLSearchParams({
            url: overview.invite_url, text: 'Приглашаю в Sterling Shop',
          }));
        }}>Поделиться ссылкой</PrismButton>
      </Glass>

      <SegmentedControl
        aria-label="Разделы профиля"
        className="sterling-section-picker"
        items={[
          { value: 'orders', label: 'Заказы' },
          { value: 'support', label: 'Помощь' },
        ]}
        value={section}
        onValueChange={(value) => {
          if (value === 'orders' || value === 'support') setSection(value);
        }}
      />
      <div key={section} className="sterling-panel-enter">
        {section === 'orders' ? orders : support}
      </div>
      {onAdmin && (
        <Button icon={<Shield aria-hidden="true" />} onClick={onAdmin}>
          Панель администратора
        </Button>
      )}
    </div>
  );
}
