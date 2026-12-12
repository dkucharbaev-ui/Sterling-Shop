import { PrismButton } from '../glass/PrismButton';
import React, { useState, useEffect } from 'react';
import { Glass, Button, Input, Slider } from 'glisse';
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
  const sliderQuantity = Math.max(minQuantity, Math.min(sliderMax, quantity));

  useEffect(() => {
    let active = true;
    const fetchPrice = async () => {
      setLoading(true);
      try {
        const res = await api.calculateStars(quantity, 'RUB');
        if (active) {
          setCalculatedPrice(Number(res.price));
          setPricePerStar(Number(res.price_per_star));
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
    <div className="stars-calculator">
      {/* Title */}
      <div>
        <h2 className="text-xl font-bold flex items-center space-x-2">
          <img src={telegramStars} alt="" width={28} height={28} />
          <span>{ru.calculator.title}</span>
        </h2>
        <p className="text-xs text-neutral-400 mt-1">{ru.calculator.subtitle}</p>
      </div>

      {/* Preset Buttons */}
      <div>
        <p id="stars-presets-label" className="text-xs font-semibold text-neutral-400 uppercase tracking-wider block mb-2">
          Быстрый выбор
        </p>
        <div className="stars-presets grid grid-cols-3 gap-2" role="group" aria-labelledby="stars-presets-label">
          {PRESET_AMOUNTS.map((amt) => {
            const isSelected = quantity === amt;
            return (
              <Button
                key={amt}
                type="button"
                size="lg"
                variant="glass"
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
      <Glass className="sterling-purchase-surface p-4">
        <label htmlFor="stars-quantity" className="text-xs font-semibold text-neutral-300 block mb-2">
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
            <div className="sterling-stars-slider">
              <img src={telegramStars} alt="" width={15} height={15} />
              <Slider
                aria-label={ru.calculator.customAmount}
                min={minQuantity}
                max={sliderMax}
                step={1}
                value={sliderQuantity}
                onValueChange={setQuantity}
              />
              <img src={telegramStars} alt="" width={21} height={21} />
            </div>
            <div className="flex justify-between text-[11px] text-neutral-400 mt-1">
              <span>{minQuantity.toLocaleString('ru-RU')} Stars</span>
              <span>{sliderMax.toLocaleString('ru-RU')} Stars</span>
            </div>
          </>
        )}
      </Glass>

      {/* Price Summary Card */}
      <Glass className="sterling-purchase-surface p-4">
        <div className="flex justify-between items-center text-xs text-neutral-400 mb-1">
          <span>{ru.calculator.pricePerStar}</span>
          <span className="font-semibold text-neutral-300">~{pricePerStar} ₽</span>
        </div>
        <div className="flex justify-between items-center text-lg font-extrabold">
          <span>{ru.calculator.totalAmount}</span>
          <span className="sterling-purchase-total text-2xl">
            {loading ? '...' : `${calculatedPrice.toLocaleString('ru-RU')} ₽`}
          </span>
        </div>
      </Glass>

      {/* Action Button */}
      <PrismButton
        fluid
        disabled={quantity < minQuantity || quantity > maxQuantity}
        onClick={() => {
          haptic('medium');
          onProceedToCheckout(product.id, quantity);
        }}
      >
        <span>Перейти к оформлению</span>
        <ChevronRight aria-hidden="true" />
      </PrismButton>
    </div>
  );
};
