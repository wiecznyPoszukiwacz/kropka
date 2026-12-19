import type { AlarmState, DeviceName, StationState } from './types.mjs'

/** Level in percent at which the high alarm is raised and the pump trips. */
export const HIGH_ALARM = 90
/** Level in percent at which the low alarm is raised and the heater trips. */
export const LOW_ALARM = 10
/** How far the level has to move back past a threshold before its alarm clears. */
export const ALARM_HYSTERESIS = 5
/** Half-width of the band around the setpoint in which automatic mode leaves the pump alone. */
export const LEVEL_BAND = 4
/** Lowest and highest setpoint the operator can choose, in percent. */
export const SETPOINT_MIN = 20
export const SETPOINT_MAX = 80
/** Temperature in °C automatic mode holds, and the half-width of its dead band. */
export const TARGET_TEMPERATURE = 45
export const TEMPERATURE_BAND = 2
/** Temperature in °C at which the heater trips in any mode. */
export const MAX_TEMPERATURE = 85

/** Tank fill rate with the pump running, in percent per second. */
const PUMP_RATE = 7
/** Outflow through the open valve: a constant part plus a part proportional to the level. */
const OUTFLOW_BASE = 1.2
const OUTFLOW_PER_LEVEL = 0.03
/** Temperature of the water the pump delivers and of the surroundings, in °C. */
const INLET_TEMPERATURE = 12
const AMBIENT_TEMPERATURE = 18
/** Heating rate in °C per second for a tank at 60 %; less water heats faster. */
const HEAT_RATE = 3
/** Fraction of the difference to ambient lost per second. */
const COOLING_RATE = 0.01

/** A small water tank fed by a pump, drained through a valve and warmed by a heater.
 *  Pure simulation: no DOM, no timers. Every method that can change something returns
 *  the messages for the event log, in the order they happened. */
export class PumpStation {

	private level: number = 55
	private temperature: number = 38
	private pump: boolean = false
	private valve: boolean = true
	private heater: boolean = false
	private auto: boolean = true
	private setpoint: number = 60
	private alarm: AlarmState = 'none'
	/** Simulated seconds since start; drives the slow variation of the demand. */
	private elapsed: number = 0

	/** Creates a station, optionally overriding parts of the initial state (used by tests). */
	public constructor(initial: Partial<StationState> = {}) {
		this.level       = initial.level       ?? this.level
		this.temperature = initial.temperature ?? this.temperature
		this.pump        = initial.pump        ?? this.pump
		this.valve       = initial.valve       ?? this.valve
		this.heater      = initial.heater      ?? this.heater
		this.auto        = initial.auto        ?? this.auto
		this.setpoint    = initial.setpoint    ?? this.setpoint
	}

	/** Current state of the station. */
	public get state(): StationState {
		return {
			level: this.level,
			temperature: this.temperature,
			pump: this.pump,
			valve: this.valve,
			heater: this.heater,
			auto: this.auto,
			setpoint: this.setpoint,
			alarm: this.alarm,
		}
	}

	/** Advances the simulation by `dt` seconds.
	 *  @returns Messages for everything that switched or tripped during the step. */
	public step(dt: number): string[] {
		const events: string[] = []
		this.elapsed += dt

		if (this.auto) this.runAutomatic(events)

		const inflow = this.pump ? PUMP_RATE : 0
		// Consumers draw more or less water over time, so the level never settles completely.
		const demand = 1 + 0.5 * Math.sin(this.elapsed / 6)
		const outflow = this.valve && this.level > 0 ? (OUTFLOW_BASE + OUTFLOW_PER_LEVEL * this.level) * demand : 0

		// Cold inlet water mixes with what is already in the tank.
		if (inflow > 0 && this.level > 1) {
			this.temperature += (INLET_TEMPERATURE - this.temperature) * Math.min(1, inflow * dt / this.level)
		}
		if (this.heater) this.temperature += HEAT_RATE * dt * 60 / Math.max(this.level, 20)
		this.temperature -= COOLING_RATE * (this.temperature - AMBIENT_TEMPERATURE) * dt

		this.level = Math.max(0, Math.min(100, this.level + (inflow - outflow) * dt))

		this.runProtections(events)
		return events
	}

	/** Switches a device on or off, as the operator asks.
	 *  Taking over the pump or the heater by hand ends automatic mode.
	 *  A device locked by an alarm stays off and the refusal is reported. */
	public toggle(device: DeviceName): string[] {
		const events: string[] = []
		if (this.auto && device !== 'valve') {
			this.auto = false
			events.push('MODE MANUAL')
		}
		if (device === 'pump') {
			if (!this.pump && this.alarm === 'high') return [...events, 'PUMP LOCKED']
			this.pump = !this.pump
			events.push(this.pump ? 'PUMP ON' : 'PUMP OFF')
		} else if (device === 'heater') {
			if (!this.heater && this.level <= LOW_ALARM) return [...events, 'HEATER LOCKED']
			this.heater = !this.heater
			events.push(this.heater ? 'HEATER ON' : 'HEATER OFF')
		} else {
			this.valve = !this.valve
			events.push(this.valve ? 'VALVE OPEN' : 'VALVE CLOSED')
		}
		return events
	}

	/** Switches between automatic and manual mode. Nothing is reported if the mode does not change. */
	public setAuto(value: boolean): string[] {
		if (this.auto === value) return []
		this.auto = value
		return [value ? 'MODE AUTO' : 'MODE MANUAL']
	}

	/** Moves the setpoint by `delta` percent, within SETPOINT_MIN…SETPOINT_MAX. */
	public adjustSetpoint(delta: number): string[] {
		const next = Math.max(SETPOINT_MIN, Math.min(SETPOINT_MAX, this.setpoint + delta))
		if (next === this.setpoint) return []
		this.setpoint = next
		return [`SETPOINT ${next}%`]
	}

	/** Automatic mode: holds the level inside the band around the setpoint and the temperature at its target. */
	private runAutomatic(events: string[]): void {
		if (!this.pump && this.level < this.setpoint - LEVEL_BAND && this.alarm !== 'high') {
			this.pump = true
			events.push('PUMP ON')
		} else if (this.pump && this.level > this.setpoint + LEVEL_BAND) {
			this.pump = false
			events.push('PUMP OFF')
		}
		if (!this.heater && this.temperature < TARGET_TEMPERATURE - TEMPERATURE_BAND && this.level > LOW_ALARM) {
			this.heater = true
			events.push('HEATER ON')
		} else if (this.heater && this.temperature > TARGET_TEMPERATURE + TEMPERATURE_BAND) {
			this.heater = false
			events.push('HEATER OFF')
		}
	}

	/** Protections that hold in every mode: level alarms with their trips, and the over-temperature trip. */
	private runProtections(events: string[]): void {
		if (this.alarm !== 'high' && this.level >= HIGH_ALARM) {
			this.alarm = 'high'
			events.push('ALARM: HIGH')
			if (this.pump) {
				this.pump = false
				events.push('PUMP TRIPPED')
			}
		} else if (this.alarm !== 'low' && this.level <= LOW_ALARM) {
			this.alarm = 'low'
			events.push('ALARM: LOW')
			if (this.heater) {
				this.heater = false
				events.push('HEATER TRIPPED')
			}
		} else if (
			(this.alarm === 'high' && this.level < HIGH_ALARM - ALARM_HYSTERESIS) ||
			(this.alarm === 'low' && this.level > LOW_ALARM + ALARM_HYSTERESIS)
		) {
			this.alarm = 'none'
			events.push('ALARM CLEARED')
		}
		if (this.heater && this.temperature >= MAX_TEMPERATURE) {
			this.heater = false
			events.push('OVERTEMP TRIP')
		}
	}
}
