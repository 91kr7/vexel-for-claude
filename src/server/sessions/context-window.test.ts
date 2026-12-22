import { describe, expect, it } from 'vitest';
import { contextWindowOf } from './context-window.js';

const LARGE = 1_000_000;
const SMALL = 200_000;

describe('contextWindowOf', () => {
  // plan-model_windows_prices/REQ-1: the current models
  it.each([
    'claude-opus-5-6',
    'claude-opus-5-5',
    'claude-opus-5',
    'claude-opus-4-8',
    'claude-opus-4-7',
    'claude-sonnet-5-6',
    'claude-sonnet-5-5',
    'claude-sonnet-5',
    'claude-haiku-5-5',
    'claude-fable-5',
    'claude-fable-5-1',
    'claude-fable-5-2',
    'claude-mythos-5',
    'claude-mythos-5-1',
    'claude-mythos-5-2',
  ])('gives 1,000,000 for %s, with or without a date suffix', (model) => {
    expect(contextWindowOf(model, 150_000)).toBe(LARGE);
    expect(contextWindowOf(`${model}-20261015`, 150_000)).toBe(LARGE);
    expect(contextWindowOf(`${model}@20261015`, 150_000)).toBe(LARGE);
  });

  // plan-model_windows_prices/REQ-2: a Claude model that is not in the known list
  it.each(['claude-unknown-9', 'claude-opus-7', 'claude-haiku-6-1-20270301', 'claude-opus-4-9', 'CLAUDE-UNKNOWN-9'])('gives 1,000,000 for the unknown Claude model %s', (model) => {
    expect(contextWindowOf(model, 150_000)).toBe(LARGE);
  });

  // plan-model_windows_prices/REQ-3, REQ-4: the 200,000 models, on the whole id with an optional date suffix
  it.each([
    'claude-opus-4-6',
    'claude-opus-4-5',
    'claude-opus-4-1',
    'claude-opus-4-0',
    'claude-opus-4',
    'claude-sonnet-4-6',
    'claude-sonnet-4-5',
    'claude-sonnet-4-0',
    'claude-sonnet-4',
    'claude-haiku-4-5',
  ])('gives 200,000 for %s, with or without a date suffix, in any letter case', (model) => {
    expect(contextWindowOf(model, 150_000)).toBe(SMALL);
    expect(contextWindowOf(`${model}-20250514`, 150_000)).toBe(SMALL);
    expect(contextWindowOf(`${model}@20250514`, 150_000)).toBe(SMALL);
    expect(contextWindowOf(model.toUpperCase(), 150_000)).toBe(SMALL);
  });

  // plan-model_windows_prices/REQ-4: Claude 3 and older match by prefix
  it.each(['claude-3-7-sonnet-20250219', 'claude-3-5-haiku-20241022', 'claude-3-5-sonnet-latest', 'claude-3-haiku@20240307', 'claude-2.1', 'claude-instant-1.2'])('gives 200,000 for %s', (model) => {
    expect(contextWindowOf(model, 150_000)).toBe(SMALL);
  });

  // plan-model_windows_prices/REQ-5: no model id, or a non-Claude id
  it.each(['', 'gpt-whatever', '<synthetic>'])('gives 200,000 for %j', (model) => {
    expect(contextWindowOf(model, 150_000)).toBe(SMALL);
  });

  // plan-model_windows_prices/REQ-3, assumption "[1m] marker": any id with the marker, in any letter case
  it.each(['claude-opus-4-6[1m]', 'claude-sonnet-4-6[1m]', 'claude-haiku-4-5[1m]', 'some-model[1M]'])('gives 1,000,000 for %s', (model) => {
    expect(contextWindowOf(model, 150_000)).toBe(LARGE);
  });

  // plan-model_windows_prices/REQ-6: above 200,000 used tokens the window is 1,000,000, at 200,000 it is not
  it.each(['claude-haiku-4-5', 'claude-opus-4-5', 'claude-3-haiku-20240307', 'gpt-whatever', ''])('gives 1,000,000 for %j only above 200,000 used tokens', (model) => {
    expect(contextWindowOf(model, 200_000)).toBe(SMALL);
    expect(contextWindowOf(model, 200_001)).toBe(LARGE);
  });
});
