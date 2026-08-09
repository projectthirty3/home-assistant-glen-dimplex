/* Glen Dimplex DUOCOOL Fan Card
 * A custom Lovelace card with speed slider, presets, swing, lock,
 * display light, timer and battery status in one compact card.
 *
 * Install:
 *   1. Copy this file to /config/www/glen-dimplex-fan-card.js
 *   2. Settings -> Dashboards -> top-right menu -> Resources -> Add Resource
 *        URL: /local/glen-dimplex-fan-card.js
 *        Type: JavaScript Module
 *   3. Add a card to your dashboard with:
 *
 *        type: custom:glen-dimplex-fan-card
 *        entity: fan.lounge_tuya_fan
 *        swing_entity: select.lounge_lounge_duocool_fan
 *        timer_entity: select.lounge_lounge_duocool_fan_timer
 *        lock_entity: lock.lounge_lounge_duocool_fan
 *        light_entity: switch.lounge_lounge_duocool_fan_display_light
 *        battery_entity: sensor.lounge_lounge_duocool_fan_battery
 *        charging_entity: binary_sensor.lounge_lounge_duocool_fan_charging
 *        name: Lounge Fan
 */

class GlenDimplexFanCard extends HTMLElement {
  static getStubConfig(hass) {
    const fanEntities = hass ? Object.keys(hass.states).filter((e) => e.startsWith("fan.")) : [];
    return {
      entity: fanEntities[0] || "",
    };
  }

  setConfig(config) {
    // Don't throw here - an empty/stale entity shouldn't hard-crash the card.
    // We render a friendly message instead, in _updateFromState / _render.
    this._config = config || {};
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._updateFromState();
  }

  getCardSize() {
    return 4;
  }

  _render() {
    const root = this.attachShadow ? (this.shadowRoot || this.attachShadow({ mode: "open" })) : this;
    root.innerHTML = `
      <style>
        ha-card {
          padding: 16px;
          font-family: var(--paper-font-body1_-_font-family, inherit);
        }
        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 12px;
        }
        .title {
          font-size: 1.1em;
          font-weight: 500;
          color: var(--primary-text-color);
        }
        .battery {
          display: flex;
          align-items: center;
          gap: 4px;
          font-size: 0.9em;
          color: var(--secondary-text-color);
        }
        .battery ha-icon, .battery svg {
          width: 18px;
          height: 18px;
        }
        .charging {
          color: var(--state-icon-active-color, #f0a000);
        }
        .power-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 16px;
        }
        .power-btn {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          border: none;
          cursor: pointer;
          display: flex;
          align-items: center;
          justify-content: center;
          background: var(--secondary-background-color, #eee);
          color: var(--secondary-text-color);
          transition: background 0.2s, color 0.2s;
        }
        .power-btn.on {
          background: var(--primary-color, #03a9f4);
          color: white;
        }
        .power-btn svg {
          width: 26px;
          height: 26px;
        }
        .speed-label {
          font-size: 0.85em;
          color: var(--secondary-text-color);
          margin-bottom: 6px;
          display: flex;
          justify-content: space-between;
        }
        .speed-slider {
          width: 100%;
          -webkit-appearance: none;
          appearance: none;
          height: 6px;
          border-radius: 3px;
          background: var(--divider-color, #ddd);
          outline: none;
          margin-bottom: 18px;
        }
        .speed-slider::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: var(--primary-color, #03a9f4);
          cursor: pointer;
          border: 2px solid var(--card-background-color, white);
          box-shadow: 0 1px 3px rgba(0,0,0,0.3);
        }
        .speed-slider::-moz-range-thumb {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: var(--primary-color, #03a9f4);
          cursor: pointer;
          border: 2px solid var(--card-background-color, white);
        }
        .speed-slider:disabled {
          opacity: 0.4;
        }
        .presets {
          display: flex;
          gap: 8px;
          margin-bottom: 16px;
        }
        .preset-btn {
          flex: 1;
          padding: 8px 4px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, #ddd);
          background: var(--card-background-color, transparent);
          color: var(--primary-text-color);
          font-size: 0.85em;
          cursor: pointer;
          text-transform: capitalize;
        }
        .preset-btn.active {
          background: var(--primary-color, #03a9f4);
          border-color: var(--primary-color, #03a9f4);
          color: white;
        }
        .row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 0;
          border-top: 1px solid var(--divider-color, #eee);
        }
        .row .label {
          display: flex;
          align-items: center;
          gap: 8px;
          color: var(--primary-text-color);
          font-size: 0.9em;
        }
        .row select {
          background: var(--card-background-color, transparent);
          color: var(--primary-text-color);
          border: 1px solid var(--divider-color, #ddd);
          border-radius: 6px;
          padding: 4px 8px;
          font-size: 0.85em;
        }
        .toggle {
          width: 40px;
          height: 22px;
          border-radius: 11px;
          background: var(--divider-color, #ccc);
          position: relative;
          cursor: pointer;
          border: none;
          transition: background 0.2s;
        }
        .toggle.on {
          background: var(--primary-color, #03a9f4);
        }
        .toggle .knob {
          position: absolute;
          top: 2px;
          left: 2px;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: white;
          transition: transform 0.2s;
        }
        .toggle.on .knob {
          transform: translateX(18px);
        }
        .unavailable {
          color: var(--warning-color, #ff9800);
          font-size: 0.85em;
          text-align: center;
          padding: 12px 0;
        }
      </style>
      <ha-card>
        <div id="content"></div>
      </ha-card>
    `;
    this._content = root.getElementById("content");
  }

  _powerIcon() {
    return `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13,3H15V5H13V3M9,3H11V5H9V3M17,3H19V5H17V3M9,7H15A2,2 0 0,1 17,9V11A2,2 0 0,1 15,13H9A2,2 0 0,1 7,11V9A2,2 0 0,1 9,7M12,15A6,6 0 0,1 18,21H16A4,4 0 0,0 12,17A4,4 0 0,0 8,21H6A6,6 0 0,1 12,15Z"/></svg>`;
  }

  _updateFromState() {
    if (!this._hass || !this._config || !this._content) return;
    const hass = this._hass;
    const cfg = this._config;

    if (!cfg.entity) {
      this._content.innerHTML = `<div class="unavailable">Set 'entity' to a fan entity in the card config.</div>`;
      return;
    }

    const stateObj = hass.states[cfg.entity];

    if (!stateObj) {
      this._content.innerHTML = `<div class="unavailable">Entity ${cfg.entity} not found. Check the entity ID in the card config.</div>`;
      return;
    }

    const isOn = stateObj.state === "on";
    const percentage = stateObj.attributes.percentage || 0;
    const step = stateObj.attributes.percentage_step || 1;
    const presets = stateObj.attributes.preset_modes || [];
    const activePreset = stateObj.attributes.preset_mode;
    const name = cfg.name || stateObj.attributes.friendly_name || cfg.entity;

    const swingObj = cfg.swing_entity ? hass.states[cfg.swing_entity] : null;
    const timerObj = cfg.timer_entity ? hass.states[cfg.timer_entity] : null;
    const lockObj = cfg.lock_entity ? hass.states[cfg.lock_entity] : null;
    const lightObj = cfg.light_entity ? hass.states[cfg.light_entity] : null;
    const batteryObj = cfg.battery_entity ? hass.states[cfg.battery_entity] : null;
    const chargingObj = cfg.charging_entity ? hass.states[cfg.charging_entity] : null;
    const isCharging = chargingObj && chargingObj.state === "on";

    this._content.innerHTML = `
      <div class="header">
        <div class="title">${name}</div>
        ${batteryObj ? `
          <div class="battery ${isCharging ? "charging" : ""}">
            ${isCharging ? "⚡" : "🔋"} ${batteryObj.state}%
          </div>` : ""}
      </div>

      <div class="power-row">
        <div class="speed-label" style="flex:1;">
          ${isOn ? `Speed ${Math.round(percentage / step)} / ${Math.round(100 / step)}` : "Off"}
        </div>
        <button class="power-btn ${isOn ? "on" : ""}" id="power-btn">
          ${this._powerIcon()}
        </button>
      </div>

      <input type="range" class="speed-slider" id="speed-slider"
        min="0" max="${Math.round(100 / step)}" step="1"
        value="${Math.round(percentage / step)}"
        ${isOn ? "" : "disabled"} />

      ${presets.length ? `
        <div class="presets">
          ${presets.map(p => `
            <button class="preset-btn ${p === activePreset ? "active" : ""}" data-preset="${p}">
              ${p}
            </button>
          `).join("")}
        </div>` : ""}

      ${swingObj ? `
        <div class="row">
          <div class="label">↔️ Swing</div>
          <select id="swing-select">
            ${(swingObj.attributes.options || []).map(o => `
              <option value="${o}" ${o === swingObj.state ? "selected" : ""}>${o}</option>
            `).join("")}
          </select>
        </div>` : ""}

      ${timerObj ? `
        <div class="row">
          <div class="label">⏱️ Timer</div>
          <select id="timer-select">
            ${(timerObj.attributes.options || []).map(o => `
              <option value="${o}" ${o === timerObj.state ? "selected" : ""}>${o}</option>
            `).join("")}
          </select>
        </div>` : ""}

      ${lockObj ? `
        <div class="row">
          <div class="label">🔒 Lock</div>
          <button class="toggle ${lockObj.state === "locked" ? "on" : ""}" id="lock-toggle">
            <div class="knob"></div>
          </button>
        </div>` : ""}

      ${lightObj ? `
        <div class="row">
          <div class="label">💡 Display Light</div>
          <button class="toggle ${lightObj.state === "on" ? "on" : ""}" id="light-toggle">
            <div class="knob"></div>
          </button>
        </div>` : ""}
    `;

    this._attachHandlers(step);
  }

  _call(domain, service, data) {
    this._hass.callService(domain, service, data);
  }

  _attachHandlers(step) {
    const cfg = this._config;
    const root = this._content;

    const powerBtn = root.querySelector("#power-btn");
    if (powerBtn) {
      powerBtn.addEventListener("click", () => {
        const stateObj = this._hass.states[cfg.entity];
        const isOn = stateObj.state === "on";
        this._call("fan", isOn ? "turn_off" : "turn_on", { entity_id: cfg.entity });
      });
    }

    const slider = root.querySelector("#speed-slider");
    if (slider) {
      slider.addEventListener("change", (e) => {
        const stepsValue = parseInt(e.target.value, 10);
        const percentage = Math.min(100, Math.round(stepsValue * step));
        this._call("fan", "set_percentage", {
          entity_id: cfg.entity,
          percentage: percentage,
        });
      });
    }

    root.querySelectorAll(".preset-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        this._call("fan", "set_preset_mode", {
          entity_id: cfg.entity,
          preset_mode: btn.dataset.preset,
        });
      });
    });

    const swingSelect = root.querySelector("#swing-select");
    if (swingSelect && cfg.swing_entity) {
      swingSelect.addEventListener("change", (e) => {
        this._call("select", "select_option", {
          entity_id: cfg.swing_entity,
          option: e.target.value,
        });
      });
    }

    const timerSelect = root.querySelector("#timer-select");
    if (timerSelect && cfg.timer_entity) {
      timerSelect.addEventListener("change", (e) => {
        this._call("select", "select_option", {
          entity_id: cfg.timer_entity,
          option: e.target.value,
        });
      });
    }

    const lockToggle = root.querySelector("#lock-toggle");
    if (lockToggle && cfg.lock_entity) {
      lockToggle.addEventListener("click", () => {
        const lockObj = this._hass.states[cfg.lock_entity];
        const isLocked = lockObj.state === "locked";
        this._call("lock", isLocked ? "unlock" : "lock", { entity_id: cfg.lock_entity });
      });
    }

    const lightToggle = root.querySelector("#light-toggle");
    if (lightToggle && cfg.light_entity) {
      lightToggle.addEventListener("click", () => {
        this._call("switch", "toggle", { entity_id: cfg.light_entity });
      });
    }
  }
}

customElements.define("glen-dimplex-fan-card", GlenDimplexFanCard);

// Register with the Lovelace card picker
window.customCards = window.customCards || [];
window.customCards.push({
  type: "glen-dimplex-fan-card",
  name: "Glen Dimplex Fan Card",
  description: "Speed, presets, swing, lock, light and battery for the DUOCOOL fan.",
});
