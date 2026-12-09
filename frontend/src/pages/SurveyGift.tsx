import { FormEvent, useEffect, useState } from 'react';
import { Button, Input, Sheet } from 'glisse';
import { Gift } from 'lucide-react';
import { api, RewardStatus } from '../api/client';
import { User } from '../types';

const sources = [
  ['friends', 'От друзей'], ['channel', 'Telegram-канал'], ['search', 'Из поиска'],
  ['social', 'Из соцсетей'], ['other', 'Другое'],
];

export function SurveyGift({ user }: { user: User | null }) {
  const [open, setOpen] = useState(false);
  const [reward, setReward] = useState<RewardStatus | null>(null);
  const [source, setSource] = useState('');
  const [name, setName] = useState(user?.first_name ?? '');
  const [username, setUsername] = useState(user?.username ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (user) api.surveyStatus().then(value => { if (active) setReward(previous => previous?.claimed && !value.claimed ? previous : value); }).catch(() => {});
    return () => { active = false; };
  }, [user]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!user || busy) return;
    setBusy(true);
    setError('');
    try {
      setReward(await api.claimSurvey({ source, name: name.trim(), username: username.trim().replace(/^@/, '') }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить ответ. Попробуйте ещё раз.');
    } finally {
      setBusy(false);
    }
  }

  if (reward?.claimed && !reward.balance && !open) return null;
  return <>
    <button className="survey-ticket" onClick={() => setOpen(true)}>
      <Gift size={18} aria-hidden="true" />
      <span>{reward?.claimed ? 'Бонус на балансе' : 'За мини-опрос'}<strong>+10 звёзд</strong></span>
    </button>
    <Sheet open={open} onOpenChange={setOpen} title={reward?.claimed ? 'Ваш бонус' : '10 звёзд за мини-опрос'} closeButton>
      {reward?.claimed ? <div className="survey-confirm" role="status">
        <strong>{reward.balance ? '+10' : '✓'}</strong>
        <h3>{reward.balance ? 'На балансе 10 звёзд' : 'Бонус использован'}</h3>
        <p>{reward.balance ? 'Добавим их к следующей оплаченной покупке Stars.' : 'Подарок уже применён к заказу.'}</p>
        <Button onClick={() => setOpen(false)}>Готово</Button>
      </div> : <form className="survey-form" onSubmit={submit}>
        <fieldset><legend>Как вы о нас узнали?</legend>
          <div className="survey-choices">{sources.map(([value, label]) => <label key={value}>
            <input type="radio" name="source" required value={value} checked={source === value} onChange={() => setSource(value)} />
            <span>{label}</span>
          </label>)}</div>
        </fieldset>
        <label>Как вас зовут?<Input required maxLength={128} value={name} onValueChange={setName} autoComplete="given-name" /></label>
        <label>Ваш Telegram<Input required pattern="@?[a-zA-Z0-9_]{5,32}" value={username} onValueChange={setUsername} placeholder="@username" autoCapitalize="none" /></label>
        <p>{user ? 'Подарок прибавится к следующей покупке Stars.' : 'Чтобы получить бонус, откройте магазин в Telegram.'}</p>
        {error && <p role="alert">{error}</p>}
        <Button type="submit" variant="filled" disabled={!user || busy || !name.trim()} loading={busy}>Получить 10 звёзд</Button>
      </form>}
    </Sheet>
  </>;
}
