import React from 'react';
import { ArrowRight, Gift, Snowflake, Sparkles, TreePine } from 'lucide-react';
import type { WorkspaceTab } from './Navbar';

interface HeroSectionProps {
  onSelectTab: (tab: WorkspaceTab) => void;
  onCreateDemo: () => Promise<void>;
  demoLoading: boolean;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onSelectTab, onCreateDemo, demoLoading }) => (
  <>
    <section id="top" className="ss-hero">
      <div className="ss-hero-copy">
        <div className="ss-eyebrow"><span className="ss-eyebrow-line" /> IL GIOCO PIÙ SEGRETO DEL NATALE <span className="ss-eyebrow-line" /></div>
        <h1>Un regalo,<br />mille <em>sorprese.</em></h1>
        <p className="ss-hero-description">
          Raduna gli amici, sorteggia i nomi e prepara il pacchetto.
          A chi toccherà fare il regalo? <strong>Shhh… è un segreto.</strong>
        </p>
        <div className="ss-hero-actions">
          <button type="button" className="ss-primary-button" onClick={() => onSelectTab('create')}>
            <Gift size={18} /> Crea un Secret Santa <ArrowRight size={17} />
          </button>
          <button type="button" className="ss-secondary-button" onClick={() => onSelectTab('join')}>
            Ho già un invito <span>→</span>
          </button>
        </div>
        <div className="ss-hero-note">
          <span className="ss-avatar-stack" aria-hidden="true"><span>🎅</span><span>🧝</span><span>🎄</span></span>
          <span>Zero stress, solo <strong>magia natalizia.</strong></span>
        </div>
        {/* NO DEMO
        <button type="button" className="ss-demo-link" onClick={onCreateDemo} disabled={demoLoading}>
          <Sparkles size={13} /> {demoLoading ? 'Preparazione del gruppo di prova…' : 'Vuoi dare un’occhiata? Prova un gruppo demo'}
        </button>
        */}
      </div>

      <div className="ss-hero-art" role="img" aria-label="Un elfo circondato da pacchi regalo in una foresta natalizia">
        <div className="ss-art-glow" />
        <div className="ss-moon">✦</div>
        <div className="ss-art-tag"><Sparkles size={14} /> PACCHI IN ARRIVO</div>
        <div className="ss-snow ss-snow-a">✳</div><div className="ss-snow ss-snow-b">✧</div><div className="ss-snow ss-snow-c">✳</div>
        <div className="ss-pine ss-pine-back">♠</div><div className="ss-pine ss-pine-left">♠</div><div className="ss-pine ss-pine-right">♠</div>
        <div className="ss-gift ss-gift-large"><span className="ss-ribbon-v" /><span className="ss-ribbon-h" /><span className="ss-bow">⌁</span></div>
        <div className="ss-gift ss-gift-small"><span className="ss-ribbon-v" /><span className="ss-ribbon-h" /></div>
        <div className="ss-gift ss-gift-gold"><span className="ss-ribbon-v" /><span className="ss-ribbon-h" /></div>
        <div className="ss-elf">
          <div className="ss-elf-hat"><span /></div><div className="ss-elf-ear ss-ear-left" /><div className="ss-elf-ear ss-ear-right" />
          <div className="ss-elf-face"><i /><i /><b /></div><div className="ss-elf-collar" /><div className="ss-elf-body"><span>✦</span></div><div className="ss-elf-arm" />
        </div>
        <div className="ss-art-ground" />
        <div className="ss-art-caption"><span>✦</span> Gli elfi sono già al lavoro… <span>✦</span></div>
      </div>
      <div className="ss-scroll-cue"><span /> SCOPRI LA MAGIA</div>
    </section>

    <section className="ss-steps-section" id="come-funziona">
      <div className="ss-section-heading">
        <span className="ss-section-kicker"><Snowflake size={14} /> FACILE COME SCARTARE UN REGALO</span>
        <h2>Tre passi. <em>Una gran sorpresa.</em></h2>
        <p>Niente bigliettini nel cappello, niente nomi pescati due volte.<br />Ci pensiamo noi. Tu prepara il fiocco.</p>
      </div>
      <div className="ss-steps-grid">
        <article className="ss-step-card"><div className="ss-step-number">01</div><div className="ss-step-icon"><TreePine size={25} /></div><h3>Raduna la banda</h3><p>Crea il tuo gruppo e invita amici, parenti o colleghi. Più siamo, più ci si diverte.</p><span className="ss-step-doodle">✳</span></article>
        <article className="ss-step-card ss-featured-step"><div className="ss-step-number">02</div><div className="ss-step-icon"><Sparkles size={25} /></div><h3>Lascia fare alla magia</h3><p>Il sorteggio abbina tutti in segreto, rispettando coppie ed eventuali esclusioni.</p><span className="ss-step-doodle">✦</span></article>
        <article className="ss-step-card"><div className="ss-step-number">03</div><div className="ss-step-icon"><Gift size={25} /></div><h3>Prepara la sorpresa</h3><p>Scopri in privato chi ti è capitato. E mi raccomando: bocca cucita!</p><span className="ss-step-doodle">✳</span></article>
      </div>
    </section>
  </>
);
