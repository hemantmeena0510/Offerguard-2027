import { describe, expect, it } from 'vitest'
import { riskAwareAnomalyStatus } from './threatApi'

describe('riskAwareAnomalyStatus', () => {
  it('keeps LOW risk entries in monitoring regardless of hit count or prior status', () => {
    expect(riskAwareAnomalyStatus('LOW', 10, 'SPIKE_DETECTED')).toBe('MONITORING')
    expect(riskAwareAnomalyStatus('LOW', 10, 'REPORTED_1930')).toBe('MONITORING')
  })

  it('marks repeated MEDIUM and HIGH risk entries as spikes', () => {
    expect(riskAwareAnomalyStatus('MEDIUM', 3, 'MONITORING')).toBe('SPIKE_DETECTED')
    expect(riskAwareAnomalyStatus('HIGH', 3, 'MONITORING')).toBe('SPIKE_DETECTED')
  })

  it('preserves reported status and does not spike before three hits', () => {
    expect(riskAwareAnomalyStatus('HIGH', 8, 'REPORTED_1930')).toBe('REPORTED_1930')
    expect(riskAwareAnomalyStatus('MEDIUM', 2, 'MONITORING')).toBe('MONITORING')
  })
})
