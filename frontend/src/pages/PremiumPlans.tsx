import { PrismButton } from '../glass/PrismButton';
import { Glass } from 'glisse';
import React from 'react';
import { ChevronRight } from 'lucide-react';
import premiumStar from '../assets/telegram-premium.svg';
import { ru } from '../i18n/ru';
import { Product } from '../types';

interface PremiumPlansProps {
  products: Product[];
  onSelectPlan: (productId: string, months: number) => void;
  haptic: (style: 'light' | 'medium' | 'heavy') => void;
}

export const PremiumPlans: React.FC<PremiumPlansProps> = ({
  products,
  onSelectPlan,
  haptic,
}) => {
  const sortedProducts = [...products].sort((a, b) => a.default_quantity - b.default_quantity);

  return (
    <section className="space-y-5">
      <header className="flex items-center gap-3 pt-2">
        <img className="grayscale" src={premiumStar} alt="" width={46} height={44} />
        <h2 className="text-2xl font-semibold tracking-tight">{ru.premium.title}</h2>
      </header>

      <Glass className="sterling-purchase-surface px-4">
        {sortedProducts.map((plan) => {
          const months = plan.default_quantity;
          const term = new Intl.NumberFormat('ru', { style: 'unit', unit: 'month', unitDisplay: 'long' }).format(months);
          const savings = months === 12 ? 35 : months === 6 ? 15 : null;
          return (
            <div key={plan.id} className="flex items-center justify-between gap-3 py-4 border-b border-white/10 last:border-b-0">
              <div>
                <h3 className="text-base font-semibold">{term}</h3>
                {savings && <p className="mt-1 text-xs text-neutral-300">Экономия {savings}%</p>}
              </div>
              <PrismButton
                compact
                aria-label={`Выбрать ${term}${plan.estimated_price_rub ? ' за ' + plan.estimated_price_rub + ' ₽' : ''}`}
                onClick={() => {
                  haptic('medium');
                  onSelectPlan(plan.id, months);
                }}
              >
                {plan.estimated_price_rub ? `${plan.estimated_price_rub.toLocaleString('ru-RU')} ₽` : 'Выбрать'}
                <ChevronRight aria-hidden="true" />
              </PrismButton>
            </div>
          );
        })}
      </Glass>

      <details className="px-1 text-sm text-neutral-200">
        <summary className="cursor-pointer py-3 font-medium">Что входит в Premium</summary>
        <ul className="list-disc space-y-2 pl-5 text-neutral-300">
          <li>Удвоенные лимиты каналов, чатов и папок</li>
          <li>Загрузка файлов до 4 ГБ</li>
          <li>Максимальная скорость скачивания</li>
          <li>Расшифровка голосовых и видеосообщений</li>
          <li>Дополнительные реакции и анимированные эмодзи</li>
          <li>Значок Premium в профиле</li>
        </ul>
      </details>
    </section>
  );
};
