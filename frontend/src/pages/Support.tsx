import { Button, Glass } from 'glisse';
import React, { useState } from 'react';
import { MessageCircle, HelpCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { ru } from '../i18n/ru';

interface SupportProps {
  haptic: (style: 'light' | 'medium' | 'heavy') => void;
}

const FAQS = [
  {
    q: 'Как быстро начисляются Telegram Stars и Premium?',
    a: 'Выдача происходит автоматически через защищенный смарт-контракт сразу после подтверждения оплаты. Обычно это занимает от 30 секунд до 2 минут.',
  },
  {
    q: 'Нужен ли пароль от Telegram аккаунта?',
    a: 'Нет! Никогда и никому не сообщайте пароли. Выдача производится исключительно по вашему публичному @username.',
  },
  {
    q: 'Можно ли купить Stars или Premium в подарок другу?',
    a: 'Да! При оформлении заказа выберите пункт «В подарок» и введите @username получателя.',
  },
  {
    q: 'Что делать, если заказ не пришёл или возникла ошибка?',
    a: 'Система автоматически фиксирует любые сбои. Если выдача не удалась, заказ переходит в статус ожидания возврата, а наша поддержка мгновенно поможет вам.',
  },
];

export const Support: React.FC<SupportProps> = ({ haptic }) => {
  const [openIdx, setOpenIdx] = useState<number | null>(null);

  const toggle = (idx: number) => {
    haptic('light');
    setOpenIdx(openIdx === idx ? null : idx);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold flex items-center space-x-2">
          <HelpCircle className="w-5 h-5 text-blue-400" />
          <span>{ru.home.faq}</span>
        </h2>
        <p className="text-xs text-slate-400 mt-1">Ответы на популярные вопросы о покупке и доставке</p>
      </div>

      <div className="space-y-2.5">
        {FAQS.map((faq, idx) => {
          const isOpen = openIdx === idx;
          return (
            <Glass
              key={idx}
              className="rounded-2xl border transition-all sterling-glass-card" variant="regular"
            >
              <Button
                onClick={() => toggle(idx)}
                aria-expanded={isOpen}
                aria-controls={`faq-${idx}`}
                className="sterling-faq-trigger"
              >
                <span>{faq.q}</span>
                {isOpen ? <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />}
              </Button>
              <div id={`faq-${idx}`} hidden={!isOpen} className="px-4 pb-4 text-xs text-slate-300 leading-relaxed pt-3">
                  {faq.a}
              </div>
            </Glass>
          );
        })}
      </div>

      {/* Operator button */}
      <Glass className="p-6 rounded-2xl text-center sterling-glass-card space-y-3" variant="regular">
        <div className="w-12 h-12 rounded-full bg-blue-500/20 text-blue-400 mx-auto flex items-center justify-center">
          <MessageCircle className="w-6 h-6" />
        </div>
        <h3 className="font-bold text-base">Остались вопросы?</h3>
        <p className="text-xs text-slate-400 max-w-xs mx-auto">
          Наша служба заботы на связи 24/7 и с радостью ответит на любые вопросы
        </p>
        <a
          href="https://t.me/PsychoSupport"
          target="_blank"
          rel="noreferrer"
          className="sterling-glass-link"
        >
          <MessageCircle className="w-4 h-4" />
          <span>Связаться с оператором</span>
        </a>
      </Glass>
    </div>
  );
};
