import type { ReactNode } from 'react';
import { VERSION } from '../../core/version.ts';

const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noopener" tabIndex={-1} data-f="" data-press="" data-bare="" data-k={to}>{children}</a>;
const CREDITS: readonly [string, string][] = [
  ['Ground, walls and plants', 'Poly Haven and ambientCG'],
  ['Crew', 'MakeHuman community'],
  ['Sounds', 'Joseph Sardin of BigSoundBank, the Sonniss GDC bundles, US Department of Defense footage from DVIDS, pdsounds.org'],
  ['Orchestra', 'Versilian Studios'],
  ['Radio voices', 'Qwen3-TTS by the Qwen team'],
  ['Fonts', 'Archivo, Sofia Sans, Big Shoulders and B612'],
  ['Built with', 'three.js, React, postprocessing and N8AO'],
];

export const About = () => (
  <div className="about">
    <h2>D Point <small>{VERSION.split(' ')[0]}</small></h2>
    <p>Tanks, planes and helicopters fight for three sites, right in your browser. Nothing to install, no account.</p>
    <h2>Made by Murat Özcan</h2>
    <p className="links"><Out to="https://muratozcan.me">muratozcan.me</Out><Out to="https://github.com/MuratOzc/D-Point">D Point on GitHub</Out></p>
    <h2>Credits</h2>
    <dl>{CREDITS.map(([what, who]) => <div key={what}><dt>{what}</dt><dd>{who}</dd></div>)}</dl>
    <p>Inspired by War Thunder. D Point is a fan-made game of its own, is not connected to Gaijin Entertainment and uses nothing from its games.</p>
    <p className="links"><Out to="/assets/CREDITS.md">All sources</Out><Out to="/fonts/OFL.txt">Font licence</Out><Out to="/privacy.html">Privacy</Out></p>
  </div>
);
