import { Glass, Button, Input, RadioGroup, SegmentedControl } from 'glisse';
import React, { useState, useEffect } from 'react';
import { User as UserIcon, CheckCircle2, AlertCircle, CreditCard, ChevronLeft, Loader2 } from 'lucide-react';
import { ru } from '../i18n/ru';
import { api } from '../api/client';
import { Product, User } from '../types';

interface CheckoutProps {
  product: Product;
  quantity: number;
  currentUser: User | null;
  canPurchase: boolean;
  onBack: () => void;
  onOrderSuccess: (orderId: string) => void;
  haptic: (style: 'light' | 'medium' | 'heavy') => void;
  hapticNotification: (type: 'error' | 'success' | 'warning') => void;
  openLink: (url: string) => void;
}

export const Checkout: React.FC<CheckoutProps> = ({
  product,
  quantity,
  currentUser,
  canPurchase,
  onBack,
  onOrderSuccess,
  haptic,
  hapticNotification,
  openLink,
}) => {
  const [recipientMode, setRecipientMode] = useState<'self' | 'gift'>('self');
  const [recipientUsername, setRecipientUsername] = useState<string>(currentUser?.username || '');
  const [validating, setValidating] = useState<boolean>(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [validatedUsername, setValidatedUsername] = useState<string | null>(null);
  const [paymentProvider, setPaymentProvider] = useState<'LAVAPAY' | 'COINSO'>('LAVAPAY');

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isPremiumProduct = product.product_type === 'PREMIUM_MONTHS';
  const cleanUsername = recipientUsername.trim().replace(/^@/, '');
  const isValidated = validatedUsername === cleanUsername;

  const [bonus, setBonus] = useState(0);
  useEffect(() => {
    let active = true;
    if (canPurchase && product.product_type.startsWith('STARS_')) {
      api.surveyStatus().then(status => { if (active) setBonus(status.balance); }).catch(() => {});
    }
    return () => { active = false; };
  }, [canPurchase, product.product_type]);

  // Recipient validation effect
  useEffect(() => {
    if (!canPurchase) return;
    let active = true;
    const validate = async () => {
      const clean = recipientUsername.trim().replace(/^@/, '');
      if (clean.length < 5) {
        setValidating(false);
        setValidatedUsername(null);
        setValidationError(clean.length > 0 ? 'Минимум 5 символов' : null);
        return;
      }

      setValidating(true);
      setValidationError(null);
      try {
        const res = await api.validateRecipient(clean, product.id);
        if (active) {
          if (!res.is_valid) {
            setValidationError(res.error_message || 'Пользователь не найден');
            setValidatedUsername(null);
          } else if (res.has_active_premium && isPremiumProduct) {
            setValidationError('На этом аккаунте уже активна подписка Premium!');
            setValidatedUsername(null);
          } else {
            setValidationError(null);
            setValidatedUsername(clean);
          }
        }
      } catch (e: any) {
        if (active) {
          setValidationError(e.message || 'Ошибка проверки username');
          setValidatedUsername(null);
        }
      } finally {
        if (active) setValidating(false);
      }
    };

    const timer = setTimeout(validate, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [canPurchase, recipientUsername, product.id, isPremiumProduct]);

  const handleSelectSelf = () => {
    haptic('light');
    setRecipientMode('self');
    setRecipientUsername(currentUser?.username || '');
  };

  const handleSelectGift = () => {
    haptic('light');
    setRecipientMode('gift');
    setRecipientUsername('');
    setValidatedUsername(null);
  };

  const handleCreateOrder = async () => {
    if (!canPurchase || submitting || validating || validationError || !isValidated) {
      setError('Укажите корректный @username получателя');
      hapticNotification('error');
      return;
    }

    const started = performance.now();
    setSubmitting(true);
    setError(null);
    haptic('heavy');

    try {
      const order = await api.createOrder({
        product_id: product.id,
        quantity,
        recipient_username: cleanUsername,
        payment_provider: paymentProvider,
        currency: 'RUB',
        is_gift: recipientMode === 'gift',
      });

      hapticNotification('success');

      // If payment URL returned immediately, open it
      if (order.payment_url) {
        const remaining = 320 - (performance.now() - started);
        if (remaining > 0 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          await new Promise(resolve => window.setTimeout(resolve, remaining));
        }
        openLink(order.payment_url);
      }
      onOrderSuccess(order.id);
    } catch (e: any) {
      hapticNotification('error');
      setError(e.message || 'Не удалось создать заказ');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Back button & Title */}
      <div className="flex items-center space-x-3">
        <Button
          onClick={() => {
            haptic('light');
            onBack();
          }}
          aria-label={ru.common.back}
          icon={<ChevronLeft aria-hidden="true" />}
        />
        <h2 className="text-xl font-bold">{ru.checkout.title}</h2>
      </div>

      {/* Recipient Selection */}
      <Glass className="p-5 rounded-2xl sterling-purchase-surface space-y-4">
        <h3 className="font-bold text-sm flex items-center space-x-2">
          <UserIcon className="w-4 h-4 text-blue-400" />
          <span>{ru.checkout.recipientTitle}</span>
        </h3>

        <SegmentedControl
          aria-label={ru.checkout.recipientTitle}
          className="sterling-segments sterling-segments--two"
          size="lg"
          items={[
            { value: 'self', label: ru.common.self },
            { value: 'gift', label: ru.common.gift },
          ]}
          value={recipientMode}
          onValueChange={(value) => value === 'self' ? handleSelectSelf() : handleSelectGift()}
        />

        {/* Username input */}
        <div>
          <label htmlFor="checkout-recipient" className="text-xs text-slate-300 block mb-1.5">
            {ru.checkout.recipientHint}
          </label>
          <Input
            id="checkout-recipient"
            placeholder="username"
            value={recipientUsername}
            disabled={recipientMode === 'self' && !!currentUser?.username}
            onValueChange={setRecipientUsername}
            aria-invalid={Boolean(validationError)}
            autoCapitalize="none"
            size="lg"
            className="w-full"
            icon={<span aria-hidden="true">@</span>}
            trailing={validating ? <Loader2 className="animate-spin" aria-hidden="true" /> :
              isValidated ? <CheckCircle2 className="text-emerald-400" aria-hidden="true" /> :
              validationError ? <AlertCircle className="text-red-400" aria-hidden="true" /> : undefined}
          />
          {validationError && (
            <p className="text-xs text-red-400 mt-1.5 flex items-center space-x-1">
              <span>{validationError}</span>
            </p>
          )}
          {isValidated && (
            <p className="text-xs text-emerald-400 mt-1.5 flex items-center space-x-1">
              <span>{ru.checkout.usernameValid}</span>
            </p>
          )}
        </div>
      </Glass>

      {/* Payment Provider Selection */}
      <Glass className="p-5 rounded-2xl sterling-purchase-surface space-y-3">
        <h3 className="font-bold text-sm flex items-center space-x-2">
          <CreditCard className="w-4 h-4 text-blue-400" />
          <span>{ru.checkout.paymentMethodTitle}</span>
        </h3>

        <RadioGroup
          aria-label={ru.checkout.paymentMethodTitle}
          className="sterling-payment-options"
          value={paymentProvider}
          items={[
            { value: 'LAVAPAY', label: <><strong>{ru.checkout.lavapayName}</strong><small>Карты РФ и СБП</small></> },
            { value: 'COINSO', label: <><strong>Coinso</strong><small>Криптовалюта от 100 ₽</small></> },
          ]}
          onValueChange={(value) => {
            if (value !== 'LAVAPAY' && value !== 'COINSO') return;
            haptic('light');
            setError(null);
            setPaymentProvider(value);
          }}
        />
      </Glass>

      {/* Order Summary & Notice */}
      <Glass className="sterling-purchase-surface p-5 space-y-2">
        <h4 className="font-semibold text-xs text-slate-400 uppercase tracking-wider mb-2">
          {ru.checkout.orderSummary}
        </h4>
        <div className="flex justify-between text-xs">
          <span className="text-slate-400">{ru.checkout.item}</span>
          <span className="font-bold">{product.name} ({quantity} шт.)</span>
        </div>
        <div className="flex justify-between text-xs">
          <span className="text-slate-400">{ru.checkout.recipient}</span>
          <span className="font-bold">@{recipientUsername || '...'}</span>
        </div>
        {bonus > 0 && <div className="flex justify-between text-sm text-blue-200">
          <span>Бонус за опрос</span><strong>+{bonus} Stars</strong>
        </div>}
        <div className="border-t border-slate-700/50 pt-2 flex justify-between text-base font-extrabold">
          <span>{ru.checkout.total}</span>
          <span className="sterling-purchase-total">
            {product.estimated_price_rub ? `${(product.estimated_price_rub * (quantity / (product.default_quantity || 1))).toFixed(0)} ₽` : '...'}
          </span>
        </div>
        <p className="text-[11px] text-slate-400 text-center pt-2">
          ⏱️ {ru.checkout.orderTimeoutNotice}
        </p>
      </Glass>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/20 border border-red-500/30 text-xs text-red-400 text-center">
          {error}
        </div>
      )}
      {!canPurchase && (
        <p className="text-sm text-slate-300">
          {product.id.startsWith('mock-') ? 'Каталог магазина недоступен. Сейчас открыт предпросмотр.' : 'Для оплаты откройте магазин из Telegram.'}
        </p>
      )}

      <div
        className="sterling-pay"
        aria-busy={submitting}
        onClickCapture={event => {
          const box = event.currentTarget.getBoundingClientRect();
          event.currentTarget.style.setProperty('--wave-x', event.detail ? `${event.clientX - box.left}px` : '50%');
          event.currentTarget.style.setProperty('--wave-y', event.detail ? `${event.clientY - box.top}px` : '50%');
        }}
      >
        <Button
          onClick={handleCreateOrder}
          disabled={!canPurchase || validating || !isValidated || Boolean(validationError)}
          loading={submitting}
          variant="filled"
          size="lg"
          className="sterling-glass-primary w-full"
        >
          {submitting ? 'Создание счёта...' : ru.common.pay}
        </Button>
        <span className="sterling-pay__wave" aria-hidden="true" />
      </div>
    </div>
  );
};
