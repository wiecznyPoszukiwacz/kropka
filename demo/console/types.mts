import type { DecoratedWindowLayer } from '../../src/ui/layers/index.mjs'

/** A device of the pump station that can be switched on and off. */
export type DeviceName = 'pump' | 'valve' | 'heater'

/** Level alarm currently raised by the station. */
export type AlarmState = 'none' | 'high' | 'low'

/** Snapshot of everything the console shows about the station. */
export interface StationState {
	/** Tank level in percent, 0–100. */
	readonly level: number
	/** Water temperature in °C. */
	readonly temperature: number
	/** True while the feed pump is running. */
	readonly pump: boolean
	/** True while the outlet valve is open. */
	readonly valve: boolean
	/** True while the heater is on. */
	readonly heater: boolean
	/** True in automatic mode: the station runs the pump and the heater itself. */
	readonly auto: boolean
	/** Level the automatic mode holds, in percent. */
	readonly setpoint: number
	/** Level alarm currently raised. */
	readonly alarm: AlarmState
}

/** One point of the trend chart. */
export interface TrendSample {
	level: number
	temperature: number
	setpoint: number
}

/** A console window together with the function that brings its contents up to date. */
export interface ConsoleWindow<Args extends unknown[]> {
	/** The window layer, for registering with the window manager. */
	readonly window: DecoratedWindowLayer
	/** Redraws whatever changed. */
	update(...args: Args): void
}

/** Operator commands the control window and the keyboard can issue. */
export interface OperatorCommands {
	/** Switches a device on or off. */
	toggle(device: DeviceName): void
	/** Switches between automatic and manual mode. */
	toggleMode(): void
	/** Changes the level setpoint by the given number of percent. */
	adjustSetpoint(delta: number): void
}
