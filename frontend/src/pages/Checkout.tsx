import { Button, Glass, Input, RadioGroup, SegmentedControl } from 'glisse';
import React, { useState, useEffect } from 'react';
import { User as UserIcon, CheckCircle2, AlertCircle, CreditCard, ChevronLeft, Loader2 } from 'lucide-react';
import { ru } from '../i18n/ru';
import { api } from '../api/client';
import { PaymentProvider, Product, User } from '../types';

interface CheckoutProps {
  product: Product;
  quantity: number;
  currentUser: User | null;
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
  const [isValidated, setIsValidated] = useState<boolean>(false);

  const [paymentProvider, setPaymentProvider] = useState<PaymentProvider>('CRYPTOBOT');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const isPremiumProduct = product.product_type === 'PREMIUM_MONTHS';

  // Recipient validation effect
  useEffect(() => {
    let active = true;
    const validate = async () => {
      const clean = recipientUsername.trim().replace(/^@/, '');
      if (clean.length < 5) {
        setIsValidated(false);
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
            setIsValidated(false);
          } else if (res.has_active_premium && isPremiumProduct) {
            setValidationError('На этом аккаунте уже активна подписка Premium!');
            setIsValidated(false);
          } else {
            setValidationError(null);
            setIsValidated(true);
          }
        }
      } catch (e: any) {
        if (active) {
          setValidationError(e.message || 'Ошибка проверки username');
          setIsValidated(false);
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
  }, [recipientUsername, product.id, isPremiumProduct]);

  const handleSelectSelf = () => {
    haptic('light');
    setRecipientMode('self');
    setRecipientUsername(currentUser?.username || '');
  };

  const handleSelectGift = () => {
    haptic('light');
    setRecipientMode('gift');
    setRecipientUsername('');
    setIsValidated(false);
  };

  const handleCreateOrder = async () => {
    if (!isValidated && !recipientUsername) {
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
        recipient_username: recipientUsername.trim().replace(/^@/, ''),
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
      <Glass className="p-5 rounded-2xl sterling-glass-card space-y-4" variant="regular">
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
      <Glass className="p-5 rounded-2xl sterling-glass-card space-y-3" variant="regular">
        <h3 className="font-bold text-sm flex items-center space-x-2">
          <CreditCard className="w-4 h-4 text-blue-400" />
          <span>{ru.checkout.paymentMethodTitle}</span>
        </h3>

        <RadioGroup
          aria-label={ru.checkout.paymentMethodTitle}
          className="sterling-payment-options"
          value={paymentProvider}
          items={[
            { value: 'CRYPTOBOT', label: <><strong>{ru.checkout.cryptobotName}</strong><small>{ru.checkout.cryptobotDesc}</small></> },
            { value: 'LAVAPAY', label: <><strong>{ru.checkout.lavapayName}</strong><small>{ru.checkout.lavapayDesc}</small></> },
          ]}
          onValueChange={(value) => {
            if (value === 'CRYPTOBOT' || value === 'LAVAPAY') {
              haptic('light');
              setPaymentProvider(value);
            }
          }}
        />
      </Glass>

      {/* Order Summary & Notice */}
      <Glass className="p-5 rounded-2xl sterling-glass-card space-y-2" variant="regular">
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
        <div className="border-t border-slate-700/50 pt-2 flex justify-between text-base font-extrabold">
          <span>{ru.checkout.total}</span>
          <span className="text-blue-400">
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
          disabled={Boolean(validationError)}
          loading={submitting}
          variant="filled"
          size="lg"
          className="w-full"
        >
          {submitting ? 'Создание счёта...' : ru.common.pay}
        </Button>
        <span className="sterling-pay__wave" aria-hidden="true" />
      </div>
    </div>
  );
};
