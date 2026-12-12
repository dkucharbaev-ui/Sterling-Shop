import { PrismButton } from '../glass/PrismButton';
import { useLayoutEffect, useRef, useState } from 'react';
import { Glass } from 'glisse';
import { CalendarDays, ChevronDown, ChevronRight, Monitor, ShieldCheck, Smartphone, Tv } from 'lucide-react';

const months = ['1 месяц', '3 месяца', '6 месяцев', '12 месяцев'];
const devices = ['iPhone / iPad', 'Android', 'Windows', 'macOS', 'Smart TV'];
const deviceKeys = ['ios', 'android', 'windows', 'macos', 'tv'];

function Wheel({ title, options, index, select, expanded, toggle, icon }: {
  title: string; options: string[]; index: number; select: (value: number) => void;
  expanded: boolean; toggle: () => void; icon: React.ReactNode;
}) {
  const track = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const row = 44;
  useLayoutEffect(() => {
    if (expanded && track.current) {
      track.current.scrollTop = index * row;
      track.current.focus({ preventScroll: true });
    }
  }, [expanded]);
  function finish() { toggle(); trigger.current?.focus(); }
  const id = 'vpn-' + (title === 'Срок подписки' ? 'term' : 'device');
  return <div className="vpn-wheel">
    <button type="button" className="vpn-wheel__trigger" ref={trigger} aria-expanded={expanded} aria-controls={expanded ? id : undefined} onClick={toggle}>
      {icon}<span><small>{title}</small><strong>{options[index]}</strong></span><ChevronDown size={18} />
    </button>
    {expanded && <div className="vpn-wheel__window">
      <ChevronRight className="vpn-wheel__pointer" size={16} aria-hidden="true" />
      <div id={id} ref={track} role="listbox" aria-label={title} aria-activedescendant={id + index} tabIndex={0} className="vpn-wheel__track"
        onScroll={e => select(Math.max(0, Math.min(options.length - 1, Math.round(e.currentTarget.scrollTop / row))))}
        onKeyDown={e => {
          if (['Enter', 'Escape', ' '].includes(e.key)) { e.preventDefault(); finish(); return; }
          const next = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: options.length - 1 }[e.key];
          if (next !== undefined) { e.preventDefault(); e.currentTarget.scrollTop = row * Math.max(0, Math.min(next, options.length - 1)); }
        }}>
        {options.map((option, i) => <div key={option} id={id + i} role="option" aria-selected={i === index}
          onClick={() => { select(i); finish(); }}>{option}</div>)}
      </div>
    </div>}
  </div>;
}

export function VpnSetup({ openLink, haptic }: { openLink: (url: string) => void; haptic: (style: 'light') => void }) {
  const [term, setTerm] = useState(0);
  const [device, setDevice] = useState(0);
  const [picker, setPicker] = useState<'term' | 'device' | null>(null);
  const Icon = device < 2 ? Smartphone : device === 4 ? Tv : Monitor;
  return <section className="vpn-setup">
    <ShieldCheck size={42} aria-hidden="true" />
    <h1>Настройка VPN</h1>
    <p>Выберите срок подписки и устройство для подключения.</p>
    <Glass variant="regular" className="vpn-controls">
      <Wheel title="Срок подписки" icon={<CalendarDays />} options={months} index={term} select={setTerm}
        expanded={picker === 'term'} toggle={() => setPicker(picker === 'term' ? null : 'term')} />
      <Wheel title="Устройство" icon={<Icon />} options={devices} index={device} select={setDevice}
        expanded={picker === 'device'} toggle={() => setPicker(picker === 'device' ? null : 'device')} />
    </Glass>
    <PrismButton onClick={() => {
      haptic('light');
      openLink('https://t.me/SterlingStarBot?start=vpn_' + [1, 3, 6, 12][term] + '_' + deviceKeys[device]);
    }}>Продолжить в боте <ChevronRight size={17} /></PrismButton>
  </section>;
}
