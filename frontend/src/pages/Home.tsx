import sterlingGradient from '../assets/sterling-gradient.svg';
import { Button } from 'glisse';
import { ArrowUpRight, ShieldCheck } from 'lucide-react';
import { ru } from '../i18n/ru';
import sterlingCoins from '../assets/sterling-coins.jpg';
import sterlingMark from '../assets/telegram-cloud-photo-size-2-5222311281820378152-y.jpg';
import './home.css';

interface HomeProps {
  onBuyStars: () => void;
  onOpenVpn: () => void;
}

export function Home({ onBuyStars, onOpenVpn }: HomeProps) {
  return (
    <main className="sterling-home" aria-labelledby="sterling-title">
      <div className="sterling-home__scene" aria-hidden="true">
        <img className="sterling-home__gradient" src={sterlingGradient} alt="" data-glisse-backdrop="" />
        <div className="sterling-home__art">
          <img src={sterlingCoins} alt="" data-glisse-backdrop />
        </div>
      </div>

      <header className="sterling-home__header">
        <div className="sterling-home__brand">
          <span className="sterling-home__mark">
            <img src={sterlingMark} width="36" height="36" alt="" />
          </span>
          <span>{ru.home.brandName}</span>
        </div>
      </header>

      <div className="sterling-home__intro">
        <h1 id="sterling-title">
          {ru.home.headline[0]}<br />{ru.home.headline[1]}<br />{ru.home.headline[2]}
        </h1>
        <p>{ru.home.intro}</p>
      </div>

      <div className="sterling-home__actions">
        <Button
          type="button"
          variant="filled"
          tint="#e5edf8"
          className="sterling-action sterling-action--primary"
          onClick={onBuyStars}
        >
          <span>{ru.home.buyStars}</span>
          <ArrowUpRight size={19} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          className="sterling-action sterling-action--glass"
          onClick={onOpenVpn}
        >
          <span>{ru.home.chooseVpn}</span>
          <ShieldCheck size={18} aria-hidden="true" />
        </Button>
      </div>
      <footer className="sterling-home__legal">
        <a href="https://telegra.ph/Polzovatelskoe-soglashenie-11-17-65" target="_blank" rel="noopener noreferrer">
          Пользовательское соглашение
        </a>
        <span aria-hidden="true">·</span>
        <a href="https://telegra.ph/Politiki-konfidencialnosti-11-17" target="_blank" rel="noopener noreferrer">
          Политика конфиденциальности
        </a>
      </footer>
    </main>
  );
}
