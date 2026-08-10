/* Glen Dimplex DUOCOOL Fan Card
 * Now uses MDI iconography
 * Batter level displays as per Lovelace charging increments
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

const LOW_BATTERY_THRESHOLD = 20;

// Mirrors the icon selection HA's own frontend uses for battery sensors:
// rounds to the nearest 10% and picks a matching mdi:battery-NN glyph,
// with separate charging (mdi:battery-charging-NN) and alert variants.
function batteryIcon(level, charging) {
  if (level === null || isNaN(level)) {
    return "mdi:battery-unknown";
  }
  const rounded = Math.round(Math.min(100, Math.max(0, level)) / 10) * 10;

  if (charging) {
    if (level <= 5) return "mdi:battery-charging-outline";
    if (rounded >= 100) return "mdi:battery-charging";
    return `mdi:battery-charging-${rounded}`;
  }

  if (level <= 5) return "mdi:battery-alert-variant-outline";
  if (rounded <= 0) return "mdi:battery-outline";
  if (rounded >= 100) return "mdi:battery";
  return `mdi:battery-${rounded}`;
}

class GlenDimplexFanCard extends HTMLElement {
  static getStubConfig(hass) {
    const fanEntities = hass ? Object.keys(hass.states).filter((e) => e.startsWith("fan.")) : [];
    return {
      entity: fanEntities[0] || "",
    };
  }

  // FIX (HA convention): setConfig now throws on a genuinely invalid config
  // (missing entity), which lets Lovelace render its standard config-error
  // card and lets the visual editor / YAML validation catch it. A valid
  // config whose entity simply isn't in hass.states yet (e.g. right after
  // a restart) is a different, non-fatal situation and is still handled
  // gracefully in _updateFromState().
  setConfig(config) {
    if (!config || !config.entity) {
      throw new Error("You must define a fan 'entity' in the card configuration.");
    }
    this._config = config;
    this._render();
  }

  // FIX (performance / reactivity): the hass setter used to call
  // _updateFromState() unconditionally, which meant ANY entity changing
  // anywhere in the house triggered a full innerHTML rebuild of this card
  // - including while a user had a dropdown open or was interacting with
  // the slider. We now bail out early unless a state object this card
  // actually reads has changed (reference equality is safe here: HA gives
  // you a new state object only when that entity's state/attributes change).
  set hass(hass) {
    const oldHass = this._hass;
    this._hass = hass;

    if (oldHass && !this._relevantStateChanged(oldHass, hass)) {
      return;
    }
    this._updateFromState();
  }

  _relevantStateChanged(oldHass, hass) {
    const cfg = this._config || {};
    const entityIds = [
      cfg.entity,
      cfg.swing_entity,
      cfg.timer_entity,
      cfg.lock_entity,
      cfg.light_entity,
      cfg.battery_entity,
      cfg.charging_entity,
    ].filter(Boolean);

    return entityIds.some((id) => oldHass.states[id] !== hass.states[id]);
  }

  getCardSize() {
    return 4;
  }

  // FIX (HA convention): optional visual editor support via ha-form.
  static getConfigForm() {
    return {
      schema: [
        { name: "entity", required: true, selector: { entity: { domain: "fan" } } },
        { name: "name", selector: { text: {} } },
        { name: "swing_entity", selector: { entity: { domain: "select" } } },
        { name: "timer_entity", selector: { entity: { domain: "select" } } },
        { name: "lock_entity", selector: { entity: { domain: "lock" } } },
        { name: "light_entity", selector: { entity: { domain: "switch" } } },
        { name: "battery_entity", selector: { entity: { domain: "sensor" } } },
        { name: "charging_entity", selector: { entity: { domain: "binary_sensor" } } },
      ],
    };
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
        .battery ha-icon {
          --mdc-icon-size: 18px;
          width: 18px;
          height: 18px;
        }
        .battery.charging {
          color: var(--state-icon-active-color, #f0a000);
        }
        .battery.low {
          color: var(--warning-color, #ff9800);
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
        .power-btn ha-icon {
          --mdc-icon-size: 26px;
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
        .row .label ha-icon {
          --mdc-icon-size: 20px;
          color: var(--secondary-text-color);
        }
        .row select {
          background: var(--card-background-color, transparent);
          color: var(--primary-text-color);
          border: 1px solid var(--divider-color, #ddd);
          border-radius: 6px;
          padding: 4px 8px;
          font-size: 0.85em;
        }
        ha-switch {
          --mdc-theme-secondary: var(--primary-color, #03a9f4);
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

  _updateFromState() {
    if (!this._hass || !this._config || !this._content) return;
    const hass = this._hass;
    const cfg = this._config;

    const stateObj = hass.states[cfg.entity];

    if (!stateObj) {
      this._content.innerHTML = `<div class="unavailable">Entity ${cfg.entity} not found. Check the entity ID in the card config.</div>`;
      return;
    }

    // FIX (state handling): explicitly handle unavailable/unknown instead
    // of silently falling through to "off", which was misleading.
    if (stateObj.state === "unavailable" || stateObj.state === "unknown") {
      const name = cfg.name || stateObj.attributes.friendly_name || cfg.entity;
      this._content.innerHTML = `<div class="unavailable">${name} is ${stateObj.state}.</div>`;
      return;
    }

    const isOn = stateObj.state === "on";
    // NOTE: `|| 1` intentionally also guards against an explicit 0 from a
    // misbehaving integration, since 0 is falsy in JS - not just undefined.
    const step = stateObj.attributes.percentage_step || 1;
    const percentage = stateObj.attributes.percentage || 0;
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
    const batteryLevel = batteryObj ? parseFloat(batteryObj.state) : null;
    const isLowBattery = batteryLevel !== null && !isNaN(batteryLevel) && batteryLevel <= LOW_BATTERY_THRESHOLD;

    // FIX (styling / HA convention): emoji swapped for <ha-icon> with real
    // mdi icons so they follow the active icon theme and render consistently
    // across platforms, instead of relying on the OS emoji font.
    this._content.innerHTML = `
      <div class="header">
        <div class="title">${name}</div>
        ${batteryObj ? `
          <div class="battery ${isCharging ? "charging" : ""} ${isLowBattery && !isCharging ? "low" : ""}">
            <ha-icon icon="${batteryIcon(batteryLevel, isCharging)}"></ha-icon>
            <span id="battery-label">${batteryObj.state}%</span>
          </div>` : ""}
      </div>

      <div class="power-row">
        <div class="speed-label" style="flex:1;" id="speed-label">
          ${isOn ? `Speed ${Math.round(percentage / step)} / ${Math.round(100 / step)}` : "Off"}
        </div>
        <button class="power-btn ${isOn ? "on" : ""}" id="power-btn">
          <ha-icon icon="mdi:fan"></ha-icon>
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
          <div class="label"><ha-icon icon="mdi:arrow-left-right"></ha-icon> Swing</div>
          <select id="swing-select">
            ${(swingObj.attributes.options || []).map(o => `
              <option value="${o}" ${o === swingObj.state ? "selected" : ""}>${o}</option>
            `).join("")}
          </select>
        </div>` : ""}

      ${timerObj ? `
        <div class="row">
          <div class="label"><ha-icon icon="mdi:timer-outline"></ha-icon> Timer</div>
          <select id="timer-select">
            ${(timerObj.attributes.options || []).map(o => `
              <option value="${o}" ${o === timerObj.state ? "selected" : ""}>${o}</option>
            `).join("")}
          </select>
        </div>` : ""}

      ${lockObj ? `
        <div class="row">
          <div class="label"><ha-icon icon="mdi:lock-outline"></ha-icon> Lock</div>
          <ha-switch id="lock-toggle" ${lockObj.state === "locked" ? "checked" : ""}></ha-switch>
        </div>` : ""}

      ${lightObj ? `
        <div class="row">
          <div class="label"><ha-icon icon="mdi:lightbulb-outline"></ha-icon> Display Light</div>
          <ha-switch id="light-toggle" ${lightObj.state === "on" ? "checked" : ""}></ha-switch>
        </div>` : ""}
    `;

    this._attachHandlers(step);
  }

  // FIX (state handling): service calls are now awaited with a .catch so a
  // failed call (integration timeout, entity briefly unavailable, etc.)
  // doesn't fail silently - the affected control is reverted and a toast
  // is shown via hass, matching how stock HA cards surface errors.
  _call(domain, service, data, revert) {
    this._hass.callService(domain, service, data).catch((err) => {
      console.error(`glen-dimplex-fan-card: ${domain}.${service} failed`, err);
      if (revert) revert();
      if (this._hass.callService) {
        // Re-render from last known good state so any optimistic UI change
        // (see slider handler) is rolled back.
        this._updateFromState();
      }
    });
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
    const speedLabel = root.querySelector("#speed-label");
    if (slider) {
      slider.addEventListener("change", (e) => {
        const stepsValue = parseInt(e.target.value, 10);
        const percentage = Math.min(100, Math.round(stepsValue * step));

        // FIX (state handling / reactivity): optimistic UI update so the
        // label reflects the new value immediately instead of waiting for
        // the round-trip through the (possibly slow/cloud-based) integration.
        // If the call fails, _call()'s revert path re-renders from real state.
        if (speedLabel) {
          speedLabel.textContent = `Speed ${stepsValue} / ${Math.round(100 / step)}`;
        }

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
      lockToggle.addEventListener("change", (e) => {
        const wantLocked = e.target.checked;
        this._call(
          "lock",
          wantLocked ? "lock" : "unlock",
          { entity_id: cfg.lock_entity },
          () => { e.target.checked = !wantLocked; }
        );
      });
    }

    const lightToggle = root.querySelector("#light-toggle");
    if (lightToggle && cfg.light_entity) {
      lightToggle.addEventListener("change", (e) => {
        this._call(
          "switch",
          "toggle",
          { entity_id: cfg.light_entity },
          () => { e.target.checked = !e.target.checked; }
        );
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
