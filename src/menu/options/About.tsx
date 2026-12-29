import type { ReactNode } from 'react';
import { VERSION } from '../../core/version.ts';
import { t } from '../../words/index.ts';

const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noopener" tabIndex={-1} data-f="" data-press="" data-bare="" data-k={to}>{children}</a>;

export const About = () => {
  const a = t().options.about;
  return (
    <div className="about">
      <h2>D Point <small>{VERSION.split(' ')[0]}</small></h2>
      <p>{a.intro}</p>
      <h2>{a.madeBy}</h2>
      <p className="links"><Out to="https://muratozcan.me">muratozcan.me</Out><Out to="https://github.com/MuratOzc/D-Point">{a.onGithub}</Out></p>
      <h2>{a.credits}</h2>
      <dl>{a.creditRows.map(([what, who]) => <div key={what}><dt>{what}</dt><dd>{who}</dd></div>)}</dl>
      <p>{a.disclaimer}</p>
      <p className="links"><Out to="/assets/CREDITS.md">{a.allSources}</Out><Out to="/fonts/OFL.txt">{a.fontLicence}</Out><Out to="/privacy.html">{t().start.privacy}</Out></p>
    </div>
  );
};
