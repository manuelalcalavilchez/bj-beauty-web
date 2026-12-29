import React, { useState } from 'react';
import {
  CheckIcon as Check,
  ArrowSquareOutIcon as ExternalLink,
  MonitorIcon as Monitor,
  DeviceMobileIcon as Smartphone
} from '@phosphor-icons/react';
import { DEFAULT_THEME, THEMES } from '../../website.js';
import { apiService } from '../data/api';
import { BettyLogo } from './BettyLogo';
import { Hero } from './HomeViewV2';

type Props = {
  content: Record<string, string>;
  logo: string;
  whatsapp: string;
  onPublished: (theme: string) => void;
};

export function AppearancePanel({ content, logo, whatsapp, onPublished }: Props) {
  const active = content.web_theme || DEFAULT_THEME;
  const [selected, setSelected] = useState(active);
  const [mobile, setMobile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const theme = THEMES.find(t => t.id === selected) || THEMES[0];

  async function publish() {
    setSaving(true);
    setMessage('');
    const response = await apiService.updateContent({ web_theme: selected });
    setSaving(false);
    if ('content' in response && response.success && response.content.web_theme === selected) {
      onPublished(selected);
      setMessage(`Apariencia ${theme.label.toLowerCase()} publicada. Ya está disponible en la web.`);
    } else {
      setMessage(response.error || 'No se pudo publicar la apariencia. Vuelve a intentarlo.');
    }
  }

  return <section className="appearance">
    <div className="appearance-head">
      <div>
        <h2>Apariencia de la web</h2>
        <p>Prueba cada estilo con tus textos. Los visitantes verán el cambio cuando lo publiques.</p>
      </div>
      <button className="action solid" disabled={saving || selected === active} onClick={publish}>
        {saving ? 'Publicando…' : selected === active ? 'Estilo publicado' : 'Publicar estilo'}
      </button>
    </div>
    <p role="status" className="text-sm font-bold">{message}</p>
    <div className="style-options" role="group" aria-label="Estilos de la web">
      {THEMES.map(item =>
        <button key={item.id} data-theme={item.id} aria-pressed={selected === item.id} disabled={saving}
          onClick={() => { setSelected(item.id); setMessage(''); }}>
          <span className="sample-title">{item.label} {selected === item.id && <Check size={17} />}</span>
          <span className="swatches"><i /><i /><i />{item.id === active && <small>En uso</small>}</span>
        </button>
      )}
    </div>
    <div className="preview-tools">
      <p>{theme.description}</p>
      <div className="flex items-center gap-2">
        <button aria-pressed={!mobile} aria-label="Vista de escritorio" onClick={() => setMobile(false)}><Monitor size={18} /></button>
        <button aria-pressed={mobile} aria-label="Vista móvil" onClick={() => setMobile(true)}><Smartphone size={18} /></button>
        <a href={`/?preview=${selected}`} target="_blank" rel="noopener noreferrer">Abrir vista previa <ExternalLink size={15} /></a>
      </div>
    </div>
    <div className="preview-area">
      <div className={`preview-site ${mobile ? 'is-mobile' : ''}`} data-theme={selected} inert>
        <div className="preview-bar"><BettyLogo logoIcon={logo} /></div>
        <Hero theme={selected} content={content} logo={logo} whatsappUrl={whatsapp ? '#' : ''} />
      </div>
    </div>
    <p className="mt-4 text-xs">Puedes cambiar el logotipo y las fotos de los servicios en Configuración, y los textos en Contenidos.</p>
  </section>;
}
