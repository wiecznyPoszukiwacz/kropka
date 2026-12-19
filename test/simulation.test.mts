import { describe, expect, it } from 'vitest'
import { HIGH_ALARM, LEVEL_BAND, LOW_ALARM, MAX_TEMPERATURE, PumpStation, SETPOINT_MAX, SETPOINT_MIN, TARGET_TEMPERATURE } from '../demo/console/simulation.mjs'

/** Runs the station for `seconds` in 0.1 s steps and returns every message it reported. */
function run(station: PumpStation, seconds: number): string[] {
	const events: string[] = []
	for (let step = 0; step < Math.round(seconds * 10); step++) events.push(...station.step(0.1))
	return events
}

describe('PumpStation in manual mode', () => {
	it('fills with the pump on and the valve shut, and holds its level with both off', () => {
		const station = new PumpStation({ auto: false, level: 30, pump: true, valve: false })
		run(station, 2)
		expect(station.state.level).toBeCloseTo(44, 5)

		station.toggle('pump')
		const level = station.state.level
		run(station, 5)
		expect(station.state.level).toBe(level)
	})

	it('drains through the open valve, faster when the tank is fuller', () => {
		const full = new PumpStation({ auto: false, level: 80, valve: true })
		const low = new PumpStation({ auto: false, level: 30, valve: true })
		run(full, 1)
		run(low, 1)
		expect(80 - full.state.level).toBeGreaterThan(30 - low.state.level)
		expect(30 - low.state.level).toBeGreaterThan(0)
	})

	it('never leaves the 0–100 range', () => {
		const empty = new PumpStation({ auto: false, level: 2, valve: true })
		run(empty, 30)
		expect(empty.state.level).toBe(0)
	})

	it('raises the high alarm, trips the pump and keeps it locked until the level falls', () => {
		const station = new PumpStation({ auto: false, level: 85, pump: true, valve: false })
		const events = run(station, 2)
		expect(events).toEqual(['ALARM: HIGH', 'PUMP TRIPPED'])
		expect(station.state.alarm).toBe('high')
		expect(station.state.pump).toBe(false)

		expect(station.toggle('pump')).toEqual(['PUMP LOCKED'])
		expect(station.state.pump).toBe(false)

		station.toggle('valve')
		expect(run(station, 5)).toContain('ALARM CLEARED')
		expect(station.state.alarm).toBe('none')
		expect(station.toggle('pump')).toEqual(['PUMP ON'])
	})

	it('raises the low alarm, trips the heater and refuses to restart it', () => {
		const station = new PumpStation({ auto: false, level: 14, valve: true, heater: true })
		const events = run(station, 6)
		expect(events).toEqual(['ALARM: LOW', 'HEATER TRIPPED'])
		expect(station.state.level).toBeLessThanOrEqual(LOW_ALARM)
		expect(station.toggle('heater')).toEqual(['HEATER LOCKED'])
		expect(station.state.heater).toBe(false)
	})

	it('reports each alarm once, not on every step', () => {
		const station = new PumpStation({ auto: false, level: HIGH_ALARM + 2, valve: false })
		const events = run(station, 3)
		expect(events.filter(event => event === 'ALARM: HIGH')).toHaveLength(1)
	})

	it('heats with the heater on and trips at the maximum temperature', () => {
		const station = new PumpStation({ auto: false, level: 60, valve: false, heater: true, temperature: 40 })
		run(station, 1)
		expect(station.state.temperature).toBeGreaterThan(42)

		const events = run(station, 30)
		expect(events).toContain('OVERTEMP TRIP')
		expect(station.state.heater).toBe(false)
		expect(station.state.temperature).toBeLessThan(MAX_TEMPERATURE + 1)
	})

	it('cools when cold water is pumped in', () => {
		const station = new PumpStation({ auto: false, level: 40, valve: false, pump: true, temperature: 60 })
		run(station, 2)
		expect(station.state.temperature).toBeLessThan(55)
	})
})

describe('PumpStation in automatic mode', () => {
	it('keeps the level inside the band around the setpoint', () => {
		const station = new PumpStation({ level: 30, setpoint: 60 })
		run(station, 30)
		for (let step = 0; step < 600; step++) {
			station.step(0.1)
			expect(station.state.level).toBeGreaterThan(60 - LEVEL_BAND - 2)
			expect(station.state.level).toBeLessThan(60 + LEVEL_BAND + 2)
		}
	})

	it('follows a new setpoint', () => {
		const station = new PumpStation({ level: 60, setpoint: 60 })
		expect(station.adjustSetpoint(-20)).toEqual(['SETPOINT 40%'])
		run(station, 40)
		expect(Math.abs(station.state.level - 40)).toBeLessThan(LEVEL_BAND + 2)
	})

	it('holds the temperature near its target', () => {
		const station = new PumpStation({ temperature: 20 })
		run(station, 120)
		expect(Math.abs(station.state.temperature - TARGET_TEMPERATURE)).toBeLessThan(8)
	})

	it('switches to manual when the operator takes over the pump or the heater, but not the valve', () => {
		const station = new PumpStation({ level: 60, setpoint: 60 })
		expect(station.toggle('valve')).toEqual(['VALVE CLOSED'])
		expect(station.state.auto).toBe(true)

		expect(station.toggle('pump')).toEqual(['MODE MANUAL', 'PUMP ON'])
		expect(station.state.auto).toBe(false)
	})

	it('reports a mode change only when the mode changes', () => {
		const station = new PumpStation()
		expect(station.setAuto(true)).toEqual([])
		expect(station.setAuto(false)).toEqual(['MODE MANUAL'])
		expect(station.setAuto(true)).toEqual(['MODE AUTO'])
	})
})

describe('PumpStation setpoint', () => {
	it('stays within its limits and reports only real changes', () => {
		const station = new PumpStation({ setpoint: 75 })
		expect(station.adjustSetpoint(5)).toEqual([`SETPOINT ${SETPOINT_MAX}%`])
		expect(station.adjustSetpoint(5)).toEqual([])
		expect(station.adjustSetpoint(-200)).toEqual([`SETPOINT ${SETPOINT_MIN}%`])
		expect(station.state.setpoint).toBe(SETPOINT_MIN)
	})
})
