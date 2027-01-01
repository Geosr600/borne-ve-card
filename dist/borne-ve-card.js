/*
 * Borne VE Card : carte Home Assistant pour la borne RMS VE (intégration ve_router).
 * Aucune dépendance, licence MIT.
 */
const VERSION = '0.4.0';

const BUTTONS = {
  arret: { label: 'Arrêt', icon: 'mdi:stop-circle', mode: 'Arrêt', color: '#ef5350' },
  auto: { label: 'Auto', icon: 'mdi:solar-power-variant', mode: 'Auto', color: '#4caf50' },
  semi: { label: 'Semi-auto', icon: 'mdi:sync', mode: 'Semi-auto', color: '#29b6f6' },
  manuel: { label: 'Manuel', icon: 'mdi:hand-back-right', mode: 'Manuel', color: '#ffa726' },
  nuit: { label: 'Nuit', icon: 'mdi:weather-night', toggle: 'nuit', color: '#7e8cff' },
  hc: { label: 'HC/HP', icon: 'mdi:clock-outline', toggle: 'hc', color: '#ffd54f' },
  soc: { label: 'Limite SOC', icon: 'mdi:battery-check', toggle: 'soc_limit', color: '#26a69a' },
};

const TILES = {
  energie: 'Session',
  batterie: 'Batterie',
  duree: 'Durée',
  cout: 'Coût',
  puissance: 'Puissance',
  courant: 'Courant',
  mode: 'Mode',
};

const CONTROLS = {
  manuel: 'Courant de charge',
  nuit: 'Courant de nuit',
  max: 'Courant maximum',
};

const ESTIMATES = {
  energie: 'À recharger',
  duree: 'Restant',
  fin: 'Fin estimée',
  cout: 'Coût estimé',
};

const DEFAULTS = {
  title: 'Borne de recharge',
  show_title: true,
  show_status: true,
  show_scene: true,
  show_car_soc: true,
  buttons: ['arret', 'auto', 'semi', 'manuel', 'nuit'],
  tiles: ['energie', 'batterie', 'duree', 'cout'],
  tiles_unplugged: false,
  controls: ['manuel', 'nuit'],
  control_unit: 'A',
  controls_hidden: true,
  estimates: ['energie', 'duree', 'fin', 'cout'],
  show_target: true,
  car_color: [61, 111, 184],
  efficiency: 90,
  phases: '1',
  currency: '€',
  extra_entities: [],
};

// Entités de l'intégration ve_router : domaine + fin de l'identifiant unique.
const ENTITY_KEYS = {
  mode: ['select', 'mode_select'],
  state: ['sensor', 'state_code'],
  current: ['sensor', 'I_charge'],
  power: ['sensor', 'Puissance_charge_kW'],
  energy: ['sensor', 'EnergieCharge_Wh'],
  time: ['sensor', 'TempsCharge_ms'],
  voltage: ['sensor', 'U_reseau'],
  manuel: ['number', 'manual_current'],
  nuit_amp: ['number', 'I_charge_manual1'],
  max: ['number', 'I_max'],
  max_nuit: ['number', 'I_max1'],
  target: ['number', 'target_soc'],
  hc: ['switch', 'gpio5_hchp'],
  hc_plages: ['sensor', 'hc_periods'],
  secondary: ['switch', 'gpio14_secondary_current'],
  soc_limit: ['switch', 'soc_limit_enabled'],
  soc_ref: ['text', 'vehicle_soc_entity'],
};

const STATES = {
  A: { text: 'Aucune voiture', screen: 'PRÊTE', color: '#90a4ae' },
  B: { text: 'Voiture branchée', screen: 'BRANCHÉE', color: '#ffb300' },
  C: { text: 'Charge en cours', screen: 'CHARGE', color: '#43d17a' },
  F: { text: 'Défaut de la borne', screen: 'DÉFAUT', color: '#ef5350' },
  '?': { text: 'Borne injoignable', screen: '- - -', color: '#607d8b' },
};

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const fmt = (n, d = 1) =>
  n === null ? '–' : n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const fmtDuration = (h) => {
  const m = Math.round(h * 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}`;
};
// Réglages des anciennes versions, ignorés par la carte et retirés par l'éditeur.
const OLD_KEYS = ['night_start', 'night_end', 'price_night'];
const minutes = (t) => {
  const [h, m] = String(t || '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
// Minutes de « a » jusqu'à « b », en passant minuit si besoin.
const until = (a, b) => (b - a + 1440) % 1440;
const list = (v) => (Array.isArray(v) ? v : []);

const STYLE = `
:host { display: block; }
ha-card { padding: 14px 14px 16px; overflow: hidden; container-type: inline-size; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:focus-visible, input:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
.head { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 28px; margin-bottom: 8px; }
.title { font-size: 17px; font-weight: 600; color: var(--primary-text-color); }
.status { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--secondary-text-color); margin-left: auto; }
.dot { width: 9px; height: 9px; border-radius: 50%; background: var(--etat); flex: none; }
.more { flex: none; width: 36px; height: 36px; margin: -4px -6px -4px 0; border-radius: 50%; color: var(--secondary-text-color); }
.more ha-icon { --mdc-icon-size: 22px; }
.more[aria-expanded=true] { color: var(--primary-color); background: rgba(127,127,127,.12); }
.buttons { display: flex; gap: 4px; }
.btn { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 7px 2px; border-radius: 12px; font-size: 11px; line-height: 1.15; text-align: center; color: var(--primary-text-color); transition: background .2s; }
.btn ha-icon { --mdc-icon-size: 26px; color: var(--secondary-text-color); }
.btn:hover { background: rgba(127,127,127,.12); }
.btn.on { background: color-mix(in srgb, var(--c) 20%, transparent); }
.btn.on ha-icon { color: var(--c); }
.btn.wait { opacity: .5; }
.btn[disabled] { opacity: .35; cursor: default; }
.scene { position: relative; max-width: 560px; margin: 0 auto; }
.scene svg { display: block; width: 100%; height: auto; }
.scene .buttons { position: absolute; top: 0; right: 0; left: 25%; }
/* Au-delà de cinq boutons, ils passent sous le dessin. */
.buttons.many { flex-wrap: wrap; margin-top: 10px; }
.buttons.many .btn { flex-basis: 21%; }
.scene .hint-empty { position: absolute; left: 27%; right: 0; bottom: 16%; text-align: center; font-size: 13px; color: var(--secondary-text-color); }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(60px, 1fr)); gap: 6px; margin-top: 12px; }
.tile { background: rgba(127,127,127,.10); border-radius: 12px; padding: 9px 2px; text-align: center; min-width: 0; }
.tile b { display: block; font-size: 15px; font-weight: 600; color: var(--primary-text-color); white-space: nowrap; font-variant-numeric: tabular-nums; }
.tile span { display: block; font-size: 11px; color: var(--secondary-text-color); margin-top: 2px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.block { margin-top: 14px; }
.row { display: grid; grid-template-columns: 1fr auto; align-items: baseline; gap: 2px 10px; }
.row + .row { margin-top: 12px; }
.row label { font-size: 13.5px; color: var(--primary-text-color); }
.row .val { font-size: 16px; font-weight: 600; color: var(--primary-text-color); font-variant-numeric: tabular-nums; }
.row .val small { font-size: 12.5px; font-weight: 400; color: var(--secondary-text-color); margin-left: 6px; }
.slide { grid-column: 1 / -1; display: grid; grid-template-columns: 38px 1fr 38px; align-items: center; gap: 8px; }
.slide button { height: 38px; border-radius: 10px; background: rgba(127,127,127,.12); font-size: 20px; line-height: 1; color: var(--primary-text-color); }
.slide input { width: 100%; margin: 0; height: 38px; accent-color: var(--primary-color); touch-action: pan-y; }
.row .note { grid-column: 1 / -1; font-size: 12px; color: var(--secondary-text-color); }
.limit { display: flex; width: 100%; align-items: center; justify-content: space-between; min-height: 40px; margin-bottom: 6px; font-size: 13.5px; color: var(--primary-text-color); }
.limit i { position: relative; flex: none; width: 40px; height: 22px; border-radius: 11px; background: rgba(127,127,127,.35); transition: background .2s; }
.limit i::after { content: ''; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .2s; }
.limit.on i { background: #26a69a; }
.limit.on i::after { transform: translateX(18px); }
.limit.wait, .limit:disabled { opacity: .5; }
.est { font-size: 12.5px; color: var(--secondary-text-color); margin-top: 8px; }
.error { margin-top: 10px; font-size: 13px; color: var(--error-color, #ef5350); }
.error:empty, .est:empty, .note:empty { display: none; }
.car { transform-box: fill-box; }
.arrive .car { animation: arrive .9s cubic-bezier(.2,.8,.3,1) both; }
.arrive .cable { stroke-dasharray: 400; animation: brancher .6s .75s ease-out both; }
.flow { stroke-dasharray: 5 13; animation: flux .9s linear infinite; }
.pulse { animation: pulse 2s ease-in-out infinite; }
@keyframes arrive { from { transform: translateX(260px); } }
@keyframes brancher { from { stroke-dashoffset: 400; opacity: 0; } to { stroke-dashoffset: 0; opacity: 1; } }
@keyframes flux { to { stroke-dashoffset: -18; } }
@keyframes pulse { 50% { opacity: .45; } }
@container (min-width: 480px) { .btn { font-size: 13px; } .btn ha-icon { --mdc-icon-size: 32px; } .tile b { font-size: 18px; } }
@media (prefers-reduced-motion: reduce) { .arrive .car, .arrive .cable, .flow, .pulse { animation: none; } }
`;

function chargerSvg() {
  return `
  <g class="charger">
    <rect x="14" y="6" width="74" height="118" rx="17" fill="url(#bv-box)" stroke="#525b6b" stroke-width="1"/>
    <rect x="21" y="13" width="60" height="104" rx="12" fill="none" stroke="#fff" stroke-opacity=".08"/>
    <rect id="led-halo" x="44" y="22" width="14" height="50" rx="7" opacity=".28"/>
    <rect id="led" x="48" y="25" width="6" height="44" rx="3"/>
    <rect x="22" y="82" width="58" height="19" rx="5" fill="#0c1a22"/>
    <text id="screen" x="51" y="95" text-anchor="middle" font-size="9.5" font-weight="700" font-family="ui-monospace, Menlo, Consolas, monospace"></text>
  </g>`;
}

function carSvg(rgb) {
  const color = `rgb(${rgb.join(',')})`;
  const wheel = (x) => `
    <circle cx="${x}" cy="196" r="20" fill="#15181c"/>
    <circle cx="${x}" cy="196" r="12.5" fill="#aab2bd"/>
    <g stroke="#4d5661" stroke-width="2.4">${[0, 36, 72, 108, 144]
      .map((a) => `<path d="M${x} 185v22" transform="rotate(${a} ${x} 196)"/>`).join('')}</g>
    <circle cx="${x}" cy="196" r="3.4" fill="#39414b"/>`;
  return `
  <g class="car">
    <ellipse cx="267" cy="216" rx="126" ry="4.500" fill="#000" opacity=".25"/>
    <path d="M148 197 C145 188 145 176 147 166 C148 156 151 150 157 145 L172 121 C176 115 182 112 190 111 C208 108.500 232 108 247 110 C263 112 277 122 296 137 C326 140 356 145 374 152 C383 156 386 164 386 175 C386 184 386 191 383 197 L363 199 A25 25 0 0 0 313 199 L221 199 A25 25 0 0 0 171 199 Z" fill="${color}"/>
    <path d="M147 170 C220 176 310 176 386 170 C386 184 386 191 383 197 L363 199 A25 25 0 0 0 313 199 L221 199 A25 25 0 0 0 171 199 L148 197 C145 188 145 178 147 170 Z" fill="#000" opacity=".15"/>
    <path d="M221 199 H313 L315 193 H219 Z M148 197 L171 199 L173 191 L146 189 Z M363 199 L383 197 L385.500 188 L361 191 Z" fill="#1b2027"/>
    <path d="M171 199 A25 25 0 0 1 221 199 M313 199 A25 25 0 0 1 363 199" fill="none" stroke="#1b2027" stroke-width="4.500"/>
    <path d="M171 137 L180 121 C183 117 187 116 193 115.500 L217 114 L217 137 Z" fill="url(#bv-glass)"/>
    <path d="M222 113.800 C240 113 252 115 262 121 C270 126 277 131 284 137 L222 137 Z" fill="url(#bv-glass)"/>
    <path d="M163 142 C210 139 265 139 296 141 C326 143 350 147 368 152" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.300"/>
    <path d="M219.500 138 V192 M288 141 C294 156 294 174 306 180" fill="none" stroke="#000" stroke-opacity=".25" stroke-width="1.300"/>
    <path d="M274 138 C274 132 279 130 286 131 C289 132 290 135 289 139 Z" fill="${color}" stroke="#000" stroke-opacity=".3"/>
    <path d="M148.500 159 C149.500 153 153 149 158 147 L166 150 L160 159 Z" fill="#e53935"/>
    <path d="M355 151 C366 152 376 155 381 161 L362 159 Z" fill="#fff6cf"/>
    <circle cx="178" cy="155" r="6.500" fill="#1b2027"/><circle id="port" cx="178" cy="155" r="3.200"/>
    ${wheel(196)}${wheel(338)}
    <g id="bat">
      <rect x="219" y="150" width="90" height="25" rx="6" fill="#0b1420" fill-opacity=".72" stroke="#fff" stroke-width="1.600"/>
      <rect x="311" y="157.500" width="4" height="10" rx="1.500" fill="#fff"/>
      <rect id="bat-fill" x="221.500" y="152.500" width="0" height="20" rx="4"/>
      <text id="bat-text" x="264" y="167.300" text-anchor="middle" font-size="13" font-weight="700" fill="#fff" stroke="#0b1420" stroke-opacity=".55" stroke-width="2.500" paint-order="stroke"></text>
    </g>
  </g>`;
}

const SVG_DEFS = `<defs>
  <linearGradient id="bv-box" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a4150"/><stop offset="1" stop-color="#20242d"/></linearGradient>
  <linearGradient id="bv-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a9c6d8"/><stop offset="1" stop-color="#33485a"/></linearGradient>
</defs>`;

class BorneVeCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._ids = null;
    this._drafts = {};
    this._wait = {};
    this._open = false;
  }

  static getConfigElement() {
    return document.createElement('borne-ve-card-editor');
  }

  static getStubConfig(hass) {
    const night = Object.keys(hass?.states || {}).find((id) => /^input_boolean\..*charge_ve.*nuit/.test(id));
    return night ? { night_entity: night } : {};
  }

  setConfig(config) {
    if (!config) throw new Error('Configuration absente');
    const deviceChanged = this._config && this._config.device_id !== config.device_id;
    this._config = { ...DEFAULTS, ...config };
    if (deviceChanged) this._ids = null;
    this._signature = null;
    if (this._hass) this._refresh();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._config) this._refresh();
  }

  getCardSize() { return 6; }

  getGridOptions() { return { columns: 12, min_columns: 6 }; }

  disconnectedCallback() {
    Object.values(this._drafts).forEach((d) => clearTimeout(d.timer));
    Object.values(this._wait).forEach((t) => clearTimeout(t));
    this._drafts = {};
    this._wait = {};
  }

  // ---------- Entités ----------

  async _resolve() {
    if (this._resolving) return;
    this._resolving = true;
    try {
      const all = await this._hass.callWS({ type: 'config/entity_registry/list' });
      let mine = all.filter((e) => e.platform === 've_router' && !e.disabled_by);
      const device = this._config.device_id || mine.find((e) => e.unique_id.endsWith('_mode_select'))?.device_id;
      mine = mine.filter((e) => e.device_id === device);
      const ids = {};
      for (const [key, [domain, suffix]] of Object.entries(ENTITY_KEYS)) {
        ids[key] = mine.find(
          (e) => e.entity_id.startsWith(`${domain}.`) && e.unique_id.endsWith(`_${suffix}`),
        )?.entity_id;
      }
      this._ids = ids;
      this._fatal = ids.mode && ids.state ? '' : "Borne introuvable : l'intégration RMS VE doit être installée.";
    } catch (err) {
      this._ids = {};
      this._fatal = `Lecture des entités impossible : ${err?.message || err}`;
    } finally {
      this._resolving = false;
      this._refresh();
    }
  }

  _id(key) {
    if (key === 'nuit') return this._config.night_entity;
    if (key === 'soc') return this._config.soc_entity || this._raw(this._ids.soc_ref) || undefined;
    if (key === 'power') return this._config.power_entity || this._ids.power;
    return this._ids[key];
  }

  _raw(id) {
    const s = id && this._hass.states[id]?.state;
    return s === undefined || s === 'unknown' || s === 'unavailable' ? undefined : s;
  }

  _num(id) { return num(this._raw(id)); }

  // Un réglage accepte une entité ou un nombre.
  _value(v) {
    if (v === undefined || v === null || v === '') return null;
    return num(String(v).replace(',', '.')) ?? this._num(String(v));
  }

  // ---------- Données ----------

  _data() {
    const raw = this._raw(this._id('state'));
    const code = STATES[raw] ? raw : '?';
    const plugged = code === 'B' || code === 'C';
    const mode = this._raw(this._id('mode'));
    const isOn = (key) => this._raw(this._id(key)) === 'on';
    const phases = Number(this._config.phases) || 1;
    const volts = (this._num(this._id('voltage')) || 230) * phases;

    const powerId = this._id('power');
    let watts = this._num(powerId);
    if (watts !== null && this._hass.states[powerId]?.attributes?.unit_of_measurement === 'kW') watts *= 1000;

    // 0 % est la valeur donnée par les capteurs quand aucune voiture n'est identifiée.
    const soc = this._num(this._id('soc'));
    const price = this._value(this._config.price);
    const wh = this._num(this._id('energy'));
    return {
      code, plugged, mode, volts, watts, price,
      charging: code === 'C',
      soc: soc > 0 && soc <= 100 ? soc : null,
      kwh: wh === null ? null : wh / 1000,
      amps: this._num(this._id('current')),
      secondary: isOn('secondary'),
      night: isOn('nuit'),
      hc: isOn('hc'),
    };
  }

  // Le second jeu (GPIO 14) est actif : le courant réglé tout de suite est celui de la nuit.
  _controlRows(d) {
    const rows = list(this._config.controls).filter((c) => CONTROLS[c]);
    return rows.filter((c) => !(d.secondary && c === 'manuel' && rows.includes('nuit')));
  }

  _controlTarget(key, d) {
    if (key === 'nuit') return d.secondary ? this._ids.manuel : this._ids.nuit_amp;
    return this._ids[key];
  }

  _controlRange(key, id) {
    const a = this._hass.states[id]?.attributes || {};
    let min = num(a.min) ?? 6;
    let max = num(a.max) ?? 32;
    if (key !== 'target') {
      min = Math.max(min, 6);
      const cap = key === 'nuit' ? this._num(this._ids.max_nuit) : null;
      if (cap) max = Math.min(max, cap);
    }
    return { min, max };
  }

  _plannedAmps(d) {
    if (d.secondary && (d.hc || d.mode === 'Manuel')) return this._num(this._ids.manuel);
    if (d.night && !d.hc) return this._num(this._ids.nuit_amp);
    if (d.hc || d.mode === 'Manuel' || d.mode === 'Semi-auto') return this._num(this._ids.manuel);
    return null;
  }

  // Plage HC en cours, sinon la prochaine, d'après l'action HC/HP de la borne.
  // null si l'intégration ne donne pas les plages (avant la 0.19.0).
  _hcPeriod() {
    const id = this._ids.hc_plages;
    if (this._raw(id) === undefined) return null;
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const all = list(this._hass.states[id].attributes?.plages).map(({ debut, fin }) => {
      const start = minutes(debut);
      const length = until(start, minutes(fin)) || 1440;
      const active = until(start, nowMin) < length;
      const wait = active ? 0 : until(nowMin, start);
      return { debut, fin, active, wait, left: active ? length - until(start, nowMin) : length };
    });
    return all.sort((a, b) => a.wait - b.wait)[0] || null;
  }

  _socLimitOff() { return this._raw(this._ids.soc_limit) === 'off'; }

  _estimate(d) {
    const cap = this._value(this._config.capacity);
    // Sans la limite SOC, la borne ne s'arrête pas au niveau réglé : la voiture charge jusqu'à 100 %.
    const target = this._socLimitOff() ? 100 : this._drafts.target?.value ?? this._num(this._ids.target) ?? 100;
    if (d.soc === null) return { note: 'Le niveau de batterie de la voiture est inconnu.' };
    if (!cap) {
      return {
        note: this._config.capacity
          ? 'La capacité de la batterie est inconnue.'
          : "Indiquez la capacité de la batterie dans l'éditeur de la carte pour calculer la recharge.",
      };
    }
    const eff = Math.min(100, Math.max(50, Number(this._config.efficiency) || 90)) / 100;
    if (d.soc >= target) return { kwh: 0, hours: 0, cost: 0, note: `Objectif de ${target} % atteint.` };

    const kwh = (cap * (target - d.soc)) / 100 / eff;
    // Demande en attente : le prix des heures creuses n'est pas encore connu.
    const waiting = d.night && !d.hc && !d.charging;
    const out = { kwh, cost: waiting || d.price === null ? null : kwh * d.price };

    let kw = null;
    if (d.charging && d.watts > 500) kw = d.watts / 1000;
    else {
      const amps = this._plannedAmps(d);
      if (amps) kw = (amps * d.volts) / 1000;
    }
    if (!kw || (d.mode === 'Arrêt' && !waiting)) {
      out.note = d.mode === 'Arrêt' ? 'La borne est en Arrêt.' : 'La durée dépend du soleil.';
      return out;
    }
    out.hours = kwh / kw;
    const hc = d.night ? this._hcPeriod() : null;
    if (!waiting || hc) out.end = new Date(Date.now() + ((waiting ? hc.wait : 0) + out.hours * 60) * 60000);
    const base = d.charging && d.watts > 500 ? 'puissance mesurée' : 'puissance prévue';
    out.note = `Estimation à ${fmt(kw)} kW (${base})${
      waiting ? `, départ ${hc ? `à ${hc.debut}` : 'au début des heures creuses'}` : ''}.`;
    if (hc && (waiting || (d.hc && hc.active)) && out.hours * 60 > hc.left) {
      const reached = Math.floor(d.soc + ((hc.left / 60) * kw * eff * 100) / cap);
      out.note += ` À ${hc.fin}, elle sera à environ ${reached} %.`;
    }
    return out;
  }

  // ---------- Affichage ----------

  _refresh() {
    if (!this._hass || !this._config) return;
    if (!this._ids) { this._resolve(); return; }
    if (this._fatal) {
      this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card><div class="error">${esc(this._fatal)}</div></ha-card>`;
      this._signature = null;
      return;
    }
    const d = this._data();
    const signature = [d.plugged, this._controlRows(d).join()].join('|');
    if (signature !== this._signature) {
      const arrived = this._wasPlugged === false && d.plugged;
      this._build(d, arrived);
      this._signature = signature;
    }
    this._wasPlugged = d.plugged;
    this._update(d);
  }

  _buttonsHtml() {
    const items = list(this._config.buttons).filter((b) => BUTTONS[b] && (b !== 'nuit' || this._config.night_entity));
    if (!items.length) return '';
    return `<div class="buttons ${items.length > 5 ? 'many' : ''}">${items.map((b) => `
      <button class="btn" data-btn="${b}" style="--c:${BUTTONS[b].color}">
        <ha-icon icon="${BUTTONS[b].icon}"></ha-icon><span>${BUTTONS[b].label}</span>
      </button>`).join('')}</div>`;
  }

  _slider(key, label) {
    return `<div class="row" data-row="${key}">
      <label for="s-${key}">${label}</label><div class="val"></div>
      <div class="slide">
        <button data-step="-1" aria-label="Diminuer : ${label}">−</button>
        <input id="s-${key}" type="range" step="1">
        <button data-step="1" aria-label="Augmenter : ${label}">+</button>
      </div><div class="note"></div></div>`;
  }

  _build(d, arrived) {
    const c = this._config;
    const rgb = (Array.isArray(c.car_color) && c.car_color.length === 3 ? c.car_color : DEFAULTS.car_color).map((v) => Number(v) || 0);
    const buttons = this._buttonsHtml();
    const showTiles = d.plugged || c.tiles_unplugged;
    const tiles = showTiles
      ? [
        ...list(c.tiles).filter((t) => TILES[t]).map((t) => [`t:${t}`, TILES[t]]),
        ...list(c.extra_entities).map((id) => [`e:${id}`, this._hass.states[id]?.attributes?.friendly_name || id]),
      ]
      : [];
    const estimates = d.plugged ? list(c.estimates).filter((e) => ESTIMATES[e]) : [];
    const target = d.plugged && c.show_target && this._ids.target;

    const below = buttons.includes('"buttons many"');
    const rows = this._controlRows(d).map((k) => this._slider(k, CONTROLS[k])).join('');
    const limit = this._ids.soc_limit && !list(c.buttons).includes('soc')
      ? '<button class="limit" data-btn="soc"><span>Limite SOC</span><i></i></button>'
      : '';
    const settings = (rows ? `<div class="block">${rows}</div>` : '')
      + (target ? `<div class="block">${limit}${this._slider('target', 'Charger jusqu’à')}</div>` : '');
    const more = settings && c.controls_hidden;

    let scene = buttons;
    if (c.show_scene) {
      const cable = d.plugged
        ? `<path class="cable" d="M51 124 C51 196 118 205 150 172 C160 162 165 155 178 155" fill="none" stroke="#3b424d" stroke-width="6" stroke-linecap="round"/>
           <path id="flow" class="flow" d="M51 124 C51 196 118 205 150 172 C160 162 165 155 178 155" fill="none" stroke-width="2.600" stroke-linecap="round"/>`
        : `<path d="M51 124 C51 141 98 141 98 118 V70" fill="none" stroke="#3b424d" stroke-width="6" stroke-linecap="round"/>
           <rect x="91.500" y="50" width="13" height="24" rx="4" fill="#2b313b" stroke="#525b6b"/>`;
      scene = `<div class="scene ${arrived ? 'arrive' : ''}">
        <svg viewBox="0 0 400 ${d.plugged ? 222 : 142}" role="img" aria-label="Borne de recharge">
          ${SVG_DEFS}${d.plugged ? carSvg(rgb) : ''}${cable}${chargerSvg()}
        </svg>${below ? '' : buttons}${d.plugged ? '' : '<div class="hint-empty"></div>'}</div>${below ? buttons : ''}`;
    }

    this.shadowRoot.innerHTML = `<style>${STYLE}</style><ha-card>
      ${c.show_title || c.show_status || more ? `<div class="head">
        ${c.show_title ? `<div class="title">${esc(c.title)}</div>` : ''}
        ${c.show_status ? '<div class="status"><span class="dot"></span><span class="status-text"></span></div>' : ''}
        ${more ? `<button class="more" aria-label="Réglages" aria-controls="settings" aria-expanded="${this._open}"${c.show_status ? '' : ' style="margin-left:auto"'}><ha-icon icon="mdi:tune-variant"></ha-icon></button>` : ''}
      </div>` : ''}
      ${scene}
      <div class="error" role="alert"></div>
      ${tiles.length ? `<div class="tiles">${tiles.map(([k, l]) => `<div class="tile" data-tile="${esc(k)}"><b></b><span>${esc(l)}</span></div>`).join('')}</div>` : ''}
      ${settings ? `<div id="settings"${c.controls_hidden && !this._open ? ' hidden' : ''}>${settings}</div>` : ''}
      ${estimates.length ? `<div class="tiles">${estimates.map((e) => `<div class="tile" data-est="${e}"><b></b><span>${ESTIMATES[e]}</span></div>`).join('')}</div><div class="est"></div>` : ''}
    </ha-card>`;

    this.shadowRoot.querySelector('.more')?.addEventListener('click', (ev) => {
      this._open = !this._open;
      this.shadowRoot.querySelector('#settings').hidden = !this._open;
      ev.currentTarget.setAttribute('aria-expanded', String(this._open));
    });
    this.shadowRoot.querySelectorAll('[data-btn]').forEach((el) => {
      el.addEventListener('click', () => this._press(el.dataset.btn));
    });
    this.shadowRoot.querySelectorAll('[data-row]').forEach((row) => {
      const key = row.dataset.row;
      const input = row.querySelector('input');
      input.addEventListener('input', () => this._draft(key, Number(input.value), 1200));
      input.addEventListener('change', () => this._draft(key, Number(input.value), 500));
      row.querySelectorAll('[data-step]').forEach((b) => b.addEventListener('click', () => {
        const next = Number(input.value) + Number(b.dataset.step);
        this._draft(key, Math.min(Number(input.max), Math.max(Number(input.min), next)), 900);
      }));
    });
  }

  _update(d) {
    const $ = (s) => this.shadowRoot.querySelector(s);
    const text = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
    const c = this._config;
    const s = STATES[d.code];
    const nightWait = d.code === 'B' && d.night && !d.hc;
    const stateText = nightWait ? 'Charge HC demandée' : s.text;
    const color = nightWait ? BUTTONS.nuit.color : s.color;

    $('ha-card').style.setProperty('--etat', color);
    text($('.status-text'), stateText);
    text($('.hint-empty'), d.code !== 'A' ? s.text : d.night ? 'Branchez la voiture pour charger en heures creuses' : 'Aucune voiture branchée');

    if (c.show_scene) {
      const kw = d.watts === null ? null : d.watts / 1000;
      text($('#screen'), d.charging && kw > 0 ? `${fmt(kw)} kW` : nightWait ? this._hcPeriod()?.debut || 'ATTEND HC' : s.screen);
      $('#screen').setAttribute('fill', color);
      for (const id of ['#led', '#led-halo', '#port', '#bat-fill']) $(id)?.setAttribute('fill', color);
      $('#led-halo').classList.toggle('pulse', d.charging);
      const flow = $('#flow');
      if (flow) { flow.setAttribute('stroke', color); flow.style.display = d.charging ? '' : 'none'; }
      const bat = $('#bat');
      if (bat) {
        bat.style.display = c.show_car_soc && d.soc !== null ? '' : 'none';
        $('#bat-fill').setAttribute('width', String(((d.soc || 0) / 100) * 85));
        text($('#bat-text'), `${fmt(d.soc, 0)} %`);
      }
    }

    this.shadowRoot.querySelectorAll('[data-btn]').forEach((el) => {
      const b = BUTTONS[el.dataset.btn];
      const id = this._id(b.mode ? 'mode' : b.toggle);
      const on = b.mode ? d.mode === b.mode : this._raw(id) === 'on';
      if (el._on !== on && this._wait[el.dataset.btn]) {
        clearTimeout(this._wait[el.dataset.btn]);
        delete this._wait[el.dataset.btn];
      }
      el._on = on;
      el.classList.toggle('on', on);
      el.classList.toggle('wait', Boolean(this._wait[el.dataset.btn]));
      el.setAttribute('aria-pressed', String(on));
      el.disabled = this._raw(id) === undefined;
    });

    const values = {
      energie: d.kwh === null ? '–' : `${fmt(d.kwh)} kWh`,
      batterie: d.soc === null ? '–' : `${fmt(d.soc, 0)} %`,
      duree: this._sessionTime(),
      cout: d.kwh === null || d.price === null ? '–' : `${fmt(d.kwh * d.price, 2)} ${c.currency}`,
      puissance: d.watts === null ? '–' : `${fmt(d.watts / 1000)} kW`,
      courant: d.amps === null ? '–' : `${fmt(d.amps)} A`,
      mode: d.mode || '–',
    };
    this.shadowRoot.querySelectorAll('[data-tile]').forEach((el) => {
      const key = el.dataset.tile.slice(2);
      let v = values[key];
      if (el.dataset.tile.startsWith('e:')) {
        const st = this._hass.states[key];
        v = !st || this._raw(key) === undefined ? '–' : this._hass.formatEntityState?.(st) ?? `${st.state} ${st.attributes.unit_of_measurement || ''}`;
      }
      text(el.querySelector('b'), v);
    });

    this.shadowRoot.querySelectorAll('[data-row]').forEach((row) => this._updateRow(row, d));
    this._updateEstimate(d);
    text($('.error'), this._error || '');
  }

  _sessionTime() {
    const raw = this._raw(this._id('time'));
    if (!raw) return '–';
    const [h, m] = raw.split(':').map(Number);
    return h || m ? fmtDuration(h + m / 60) : '–';
  }

  _updateRow(row, d) {
    const key = row.dataset.row;
    const id = this._controlTarget(key, d);
    const input = row.querySelector('input');
    const current = this._num(id);
    const draft = this._drafts[key];
    // La valeur demandée est arrivée dans Home Assistant.
    if (draft && draft.sent && current === draft.value) { clearTimeout(draft.timer); delete this._drafts[key]; }
    const value = this._drafts[key]?.value ?? current;
    const { min, max } = this._controlRange(key, id);
    input.min = min;
    input.max = max;
    row.querySelectorAll('input, button').forEach((el) => { el.disabled = current === null; });
    if (value !== null && Number(input.value) !== value) input.value = value;

    const val = row.querySelector('.val');
    if (value === null) { val.textContent = '–'; return; }
    if (key === 'target') {
      val.textContent = `${fmt(value, 0)} %`;
      const hint = row.querySelector('.note');
      if (hint) hint.textContent = this._socLimitOff() ? 'Limite SOC désactivée : la voiture charge jusqu’à 100 %.' : '';
      return;
    }
    const a = `${fmt(value, 0)} A`;
    const kw = `${fmt((value * d.volts) / 1000)} kW`;
    const [main, second] = this._config.control_unit === 'kW' ? [kw, a] : [a, kw];
    val.innerHTML = `${main}<small>${second}</small>`;

    let note = '';
    if (key === 'nuit') note = d.secondary ? 'Appliqué tout de suite.' : 'Appliqué à la prochaine charge de nuit.';
    if (key === 'manuel' && d.mode === 'Auto' && !d.hc) note = 'En Auto, le soleil règle le courant. Ce réglage sert en Manuel et en Semi-auto.';
    if (key === 'manuel' && d.mode === 'Arrêt') note = 'La borne est en Arrêt.';
    row.querySelector('.note').textContent = note;
  }

  _updateEstimate(d) {
    const tiles = this.shadowRoot.querySelectorAll('[data-est]');
    if (!tiles.length) return;
    const e = this._estimate(d);
    const v = {
      energie: e.kwh === undefined ? '–' : `${fmt(e.kwh)} kWh`,
      duree: e.hours === undefined ? '–' : fmtDuration(e.hours),
      fin: e.end ? e.end.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '–',
      cout: e.cost === undefined || e.cost === null ? '–' : `${fmt(e.cost, 2)} ${this._config.currency}`,
    };
    tiles.forEach((el) => { el.querySelector('b').textContent = v[el.dataset.est]; });
    this.shadowRoot.querySelector('.est').textContent = e.note || '';
  }

  // ---------- Commandes ----------

  async _call(domain, service, data) {
    this._error = '';
    try {
      await this._hass.callService(domain, service, data);
      return true;
    } catch (err) {
      this._error = `Commande refusée : ${err?.message || err}`;
      return false;
    }
  }

  async _press(key) {
    const b = BUTTONS[key];
    const entity_id = this._id(b.mode ? 'mode' : b.toggle);
    if (!entity_id || this._wait[key]) return;
    if (b.mode && this._raw(entity_id) === b.mode) return;
    this._wait[key] = setTimeout(() => { delete this._wait[key]; this._refresh(); }, 6000);
    this._refresh();
    const ok = b.mode
      ? await this._call('select', 'select_option', { entity_id, option: b.mode })
      : await this._call('homeassistant', this._raw(entity_id) === 'on' ? 'turn_off' : 'turn_on', { entity_id });
    if (!ok) { clearTimeout(this._wait[key]); delete this._wait[key]; }
    this._refresh();
  }

  // Attend la fin du geste avant d'envoyer une seule commande à la borne.
  _draft(key, value, delay) {
    clearTimeout(this._drafts[key]?.timer);
    this._drafts[key] = { value, sent: false, timer: setTimeout(() => this._send(key), delay) };
    this._refresh();
  }

  async _send(key) {
    const draft = this._drafts[key];
    if (!draft) return;
    const entity_id = this._controlTarget(key, this._data());
    if (this._num(entity_id) === draft.value) { delete this._drafts[key]; this._refresh(); return; }
    draft.sent = true;
    const ok = await this._call('number', 'set_value', { entity_id, value: draft.value });
    if (this._drafts[key] !== draft) return;
    if (ok) draft.timer = setTimeout(() => { if (this._drafts[key] === draft) { delete this._drafts[key]; this._refresh(); } }, 6000);
    else delete this._drafts[key];
    this._refresh();
  }
}

// ---------- Éditeur ----------

const options = (o, label = (v) => v) => Object.entries(o).map(([value, v]) => ({ value, label: label(v) }));
const pick = (o, label) => ({ select: { multiple: true, reorder: true, mode: 'list', options: options(o, label) } });

const SCHEMA = [
  { name: 'device_id', selector: { device: { integration: 've_router' } } },
  { name: 'title', selector: { text: {} } },
  { type: 'grid', name: '', schema: [
    { name: 'show_title', selector: { boolean: {} } },
    { name: 'show_status', selector: { boolean: {} } },
    { name: 'show_scene', selector: { boolean: {} } },
    { name: 'show_car_soc', selector: { boolean: {} } },
    { name: 'tiles_unplugged', selector: { boolean: {} } },
    { name: 'show_target', selector: { boolean: {} } },
    { name: 'controls_hidden', selector: { boolean: {} } },
  ] },
  { name: 'car_color', selector: { color_rgb: {} } },
  { name: 'buttons', selector: pick(BUTTONS, (b) => b.label) },
  { name: 'night_entity', selector: { entity: { domain: ['input_boolean', 'switch'] } } },
  { name: 'tiles', selector: pick(TILES) },
  { name: 'extra_entities', selector: { entity: { multiple: true } } },
  { name: 'controls', selector: pick(CONTROLS) },
  { name: 'control_unit', selector: { select: { mode: 'dropdown', options: [{ value: 'A', label: 'Ampères' }, { value: 'kW', label: 'Kilowatts' }] } } },
  { name: 'estimates', selector: pick(ESTIMATES) },
  { type: 'grid', name: '', schema: [
    { name: 'capacity', selector: { text: {} } },
    { name: 'efficiency', selector: { number: { min: 50, max: 100, step: 1, mode: 'box', unit_of_measurement: '%' } } },
    { name: 'price', selector: { text: {} } },
    { name: 'currency', selector: { text: {} } },
    { name: 'phases', selector: { select: { mode: 'dropdown', options: [{ value: '1', label: 'Monophasé' }, { value: '3', label: 'Triphasé' }] } } },
  ] },
  { name: 'soc_entity', selector: { entity: { domain: 'sensor' } } },
  { name: 'power_entity', selector: { entity: { domain: 'sensor', device_class: 'power' } } },
];

const LABELS = {
  device_id: 'Borne',
  title: 'Titre',
  show_title: 'Afficher le titre',
  show_status: "Afficher l'état",
  show_scene: 'Afficher le dessin',
  show_car_soc: 'Batterie sur la voiture',
  tiles_unplugged: 'Infos même sans voiture',
  show_target: 'Réglage du niveau à atteindre',
  controls_hidden: 'Réglages cachés derrière un bouton',
  car_color: 'Couleur de la voiture',
  buttons: 'Boutons à afficher',
  night_entity: 'Entité du bouton Nuit',
  tiles: 'Infos à afficher',
  extra_entities: 'Autres entités à afficher',
  controls: 'Réglages du courant',
  control_unit: 'Unité principale du réglage',
  estimates: 'Calcul de la recharge',
  capacity: 'Capacité batterie (kWh ou entité)',
  efficiency: 'Rendement de charge',
  price: 'Prix actuel du kWh (nombre ou entité)',
  currency: 'Monnaie',
  phases: 'Installation',
  soc_entity: 'Niveau de batterie de la voiture',
  power_entity: 'Puissance mesurée',
};

const HELPERS = {
  device_id: 'Facultatif : la borne est détectée toute seule.',
  night_entity: 'Sans entité, le bouton Nuit est masqué.',
  soc_entity: "Facultatif : reprend l'entité choisie dans l'intégration.",
  power_entity: "Facultatif : sinon, l'estimation de la borne est utilisée.",
};

class BorneVeCardEditor extends HTMLElement {
  setConfig(config) {
    this._config = config;
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement('ha-form');
      this._form.schema = SCHEMA;
      this._form.computeLabel = (s) => LABELS[s.name] || s.name;
      this._form.computeHelper = (s) => HELPERS[s.name];
      this._form.addEventListener('value-changed', (ev) => {
        ev.stopPropagation();
        const config = { ...ev.detail.value };
        for (const k of OLD_KEYS) delete config[k];
        for (const k of Object.keys(config)) if (config[k] === undefined || config[k] === '') delete config[k];
        // Un titre vidé reste vide au lieu de reprendre le titre par défaut.
        if (ev.detail.value.title === '') config.title = '';
        this._config = config;
        this.dispatchEvent(new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }));
      });
      this.appendChild(this._form);
    }
    this._form.hass = this._hass;
    this._form.data = { ...DEFAULTS, ...this._config };
  }
}

if (!customElements.get('borne-ve-card')) {
  customElements.define('borne-ve-card', BorneVeCard);
  customElements.define('borne-ve-card-editor', BorneVeCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: 'borne-ve-card',
    name: 'Borne VE (RMS)',
    description: 'Borne RMS VE : voiture et câble animés, boutons, courant et calcul de recharge.',
    preview: true,
  });
  console.info(`borne-ve-card ${VERSION}`);
}
