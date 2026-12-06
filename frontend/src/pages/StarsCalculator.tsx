import React, { useState, useEffect } from 'react';
import { Button, Glass, Input, Slider } from 'glisse';
import telegramStars from "../assets/telegram-stars.svg";
import { ChevronRight } from 'lucide-react';
import { ru } from '../i18n/ru';
import { api } from '../api/client';
import { Product } from '../types';

interface StarsCalculatorProps {
  product: Product;
  onProceedToCheckout: (productId: string, quantity: number) => void;
  haptic: (style: 'light' | 'medium' | 'heavy') => void;
}

const PRESET_AMOUNTS = [50, 100, 250, 500, 1000, 2500];

export const StarsCalculator: React.FC<StarsCalculatorProps> = ({
  product,
  onProceedToCheckout,
  haptic,
}) => {
  const [quantity, setQuantity] = useState<number>(product.default_quantity || 100);
  const [calculatedPrice, setCalculatedPrice] = useState<number>(0);
  const [pricePerStar, setPricePerStar] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const minQuantity = product.min_quantity || 50;
  const maxQuantity = product.max_quantity || 100000;
  const sliderMax = Math.max(minQuantity, Math.min(5000, maxQuantity));

  useEffect(() => {
    let active = true;
    const fetchPrice = async () => {
      setLoading(true);
      try {
        const res = await api.calculateStars(quantity, 'RUB');
        if (active) {
          setCalculatedPrice(res.price);
          setPricePerStar(res.price_per_star);
        }
      } catch (e) {
        // Fallback local estimation
        if (active) {
          const approx = quantity * 2.15;
          setCalculatedPrice(approx);
          setPricePerStar(2.15);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    const timer = setTimeout(fetchPrice, 150);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [quantity]);

  const handleSelectPreset = (amount: number) => {
    haptic('light');
    setQuantity(amount);
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div>
        <h2 className="text-xl font-bold flex items-center space-x-2">
          <img src={telegramStars} alt="" width={28} height={28} />
          <span>{ru.calculator.title}</span>
        </h2>
        <p className="text-xs text-slate-400 mt-1">{ru.calculator.subtitle}</p>
      </div>

      {/* Preset Buttons */}
      <div>
        <label className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-2">
          Быстрый выбор
        </label>
        <div className="stars-presets grid grid-cols-3 gap-2">
          {PRESET_AMOUNTS.map((amt) => {
            const isSelected = quantity === amt;
            return (
              <Button
                key={amt}
                type="button"
                size="lg"
                variant={isSelected ? 'filled' : 'glass'}
                tint={isSelected ? '#4773c3' : undefined}
                aria-pressed={isSelected}
                disabled={amt < minQuantity || amt > maxQuantity}
                onClick={() => handleSelectPreset(amt)}
                icon={<img src={telegramStars} alt="" width={17} height={17} />}
              >
                {amt.toLocaleString('ru-RU')}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Custom Amount Input & Slider */}
      <Glass variant="regular" className="sterling-glass-card stars-ice-card p-4">
        <label htmlFor="stars-quantity" className="text-xs font-semibold text-slate-300 block mb-2">
          {ru.calculator.customAmount}
        </label>
        <div className="flex items-center space-x-3 mb-3">
          <Input
            type="number"
            id="stars-quantity"
            min={minQuantity}
            max={maxQuantity}
            value={String(quantity)}
            onValueChange={(value) => {
              const val = Math.max(1, Math.min(maxQuantity, Math.trunc(Number(value)) || 1));
              setQuantity(val);
            }}
            size="lg"
            className="w-full"
          />
          <img src={telegramStars} alt="" width={23} height={23} />
        </div>

        {sliderMax > minQuantity && (
          <>
            <div
              className="sterling-stars-slider"
              onPointerUpCapture={(event) => {
                if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                const thumb = event.currentTarget.querySelector('.lg-slider-thumb');
                thumb?.animate(
                  [{ scale: '1.14 .88' }, { scale: '.94 1.07', offset: .48 }, { scale: '1.02 .99', offset: .78 }, { scale: '1' }],
                  { duration: 320, easing: 'ease-out' },
                );
              }}
            >
              <img src={telegramStars} alt="" width={15} height={15} />
              <Slider
                aria-label={ru.calculator.customAmount}
                min={minQuantity}
                max={sliderMax}
                step={1}
                value={Math.max(minQuantity, Math.min(sliderMax, quantity))}
                onValueChange={setQuantity}
              />
              <img src={telegramStars} alt="" width={21} height={21} />
            </div>
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>{minQuantity.toLocaleString('ru-RU')} Stars</span>
              <span>{sliderMax.toLocaleString('ru-RU')} Stars</span>
            </div>
          </>
        )}
      </Glass>

      {/* Price Summary Card */}
      <Glass variant="regular" className="sterling-glass-card stars-ice-card p-4">
        <div className="flex justify-between items-center text-xs text-slate-400 mb-1">
          <span>{ru.calculator.pricePerStar}</span>
          <span className="font-semibold text-slate-300">~{pricePerStar} ₽</span>
        </div>
        <div className="flex justify-between items-center text-lg font-extrabold">
          <span>{ru.calculator.totalAmount}</span>
          <span className="text-2xl text-blue-500">
            {loading ? '...' : `${calculatedPrice.toLocaleString('ru-RU')} ₽`}
          </span>
        </div>
      </Glass>

      {/* Action Button */}
      <Button
        disabled={quantity < minQuantity || quantity > maxQuantity}
        onClick={() => {
          haptic('medium');
          onProceedToCheckout(product.id, quantity);
        }}
        variant="filled" size="lg" className="w-full"
      >
        <span>Перейти к оформлению</span>
        <ChevronRight aria-hidden="true" />
      </Button>
    </div>
  );
};
